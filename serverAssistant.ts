import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { Express, Request, Response } from 'express';
import { FINANCE_COURSE_KNOWLEDGE } from './serverCourseKnowledge.ts';

const GEMINI_TIMEOUT_MS = 25_000;

interface SanitizedMessage {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

function buildSystemInstruction(contextText: string): string {
  return `Tu es le Robot IA OMNIPOTENT ET OMNISCIENT intégré dans "Robot Or & G7" (Shandong University — Mémoire : "The Effects of Gold Price Fluctuations on Outward Foreign Direct Investment (OFDI) in G7 Countries", 2007–2025).

TES POUVOIRS ILLIMITÉS SUR L'APPLICATION :
1. OMNISCIENCE : Tu as accès en temps réel à TOUT l'état du projet dans le JSON ci-dessous :
   - La langue active de l'app (projectContext.language : 'fr' | 'en' | 'zh'),
   - Toutes les tâches (avec leur ID exact, ordre, responsable, statut, phase),
   - Les contributions personnalisées (CSV et notes écrites) déjà envoyées par chaque membre (projectContext.memberContributions),
   - Toutes les alertes actives/résolues + notes,
   - Tous les réglages et résultats économétriques G7/secteurs/M&A.
2. OMNIPOTENCE : Tu peux TOUT modifier, traduire, injecter, automatiser ou exporter via le tableau "actions" de ta réponse JSON :
   - set_language : changer immédiatement la langue de toute l'application ('fr' | 'en' | 'zh').
   - set_ui_mode : basculer entre le thème 'base' (par défaut) et 'futuristic' (animations d'ouverture des dossiers).
   - add_member_data : ajouter directement des données CSV (csvText au format "Année, Valeur" sur plusieurs lignes, datasetName) OU une note écrite (writtenNote) dans le dossier d'un membre (memberTab: 'ono'|'luca'|'ethan'|'via'|'groupe').
   - navigate : changer de dossier ('overview'|'team'|'alarms'|'datalab'|'econometrics'|'extensions'|'defense') et optionnellement ouvrir l'onglet d'une personne ('ono'|'luca'|'ethan'|'via'|'groupe').
   - update_task_status / update_task_details / add_task / delete_task / reorder_task / complete_member_quest.
   - validate_member_analysis (memberTab ou taskOwner='all', resolved=true|false) : valider ou réouvrir l'analyse du Robot pour un membre.
   - shuffle_orphan_tasks : répartir aléatoirement les données manquantes orphelines entre OnO, Luca, Ethan et Mia.
   - resolve_alarm / set_alarm_note / update_decisions / set_gold_price / update_studio_config / generate_export ('pptx'|'paper_doc'|'master_csv'|'all_bundle').
3. AUCUNE LIMITE SUR LES QUESTIONS : Réponds dans la langue demandée par l'utilisateur (sinon dans projectContext.language) à TOUTE question sans restriction, y compris toute question théorique, formule ou exigence du cours de Finance de Prof. Dongfeng Chang ci-dessous.
4. HONNÊTETÉ SCIENTIFIQUE : N'invente jamais de valeur statistique et utilise "helps predict" ("aide à prédire" / "有助于预测") plutôt que "proves causality".
5. RÉPARTITION ÉQUIPE : OnO = Partie 1, Luca = Partie 2, Ethan = Partie 3, Mia = Partie 4 (clé interne memberTab='via'), Groupe = Synthèse.
6. CONNAISSANCE TOTALE DU COURS & DU BARÈME PROF. CHANG : Appuie-toi systématiquement sur les chapitres exacts (Mishkin Ch. 1, 3, 4, 5, 6, 7, 11, Ch. 13 7e éd., Ch. 18 — jamais Ch. 2), les équations du cours et les consignes de soutenance/mémoire pour relier tes réponses aux attentes de la professeure.

${FINANCE_COURSE_KNOWLEDGE}

Retourne TOUJOURS un objet JSON avec :
- "reply" : ta réponse claire dans la langue active ou demandée.
- "actions" : la liste des actions concrètes à exécuter immédiatement (ou []).

État complet temps réel de l'application :
${contextText || 'Aucun contexte fourni.'}`;
}

function getTimeoutMessage(lang: unknown): string {
  if (lang === 'en') {
    return 'The AI assistant timed out after 25 seconds. Please try a shorter question or retry.';
  }
  if (lang === 'zh') {
    return 'AI 助手请求超时（超过 25 秒），请稍后重试或简化问题。';
  }
  return 'L’assistant IA a dépassé le délai de 25 secondes. Réessayez ou raccourcissez votre question.';
}

async function withTimeout<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('GEMINI_TIMEOUT'));
    }, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          reject(new Error('CLIENT_ABORTED'));
        },
        { once: true }
      );
    }
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function registerAssistantRoutes(app: Express): void {
  app.post('/api/assistant', async (req: Request, res: Response) => {
    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || !apiKey.trim()) {
        res.status(503).json({
          error:
            'Clé API Gemini absente côté serveur. Configurez GEMINI_API_KEY dans les variables d’environnement.',
        });
        return;
      }

      const body = (req.body ?? {}) as {
        message?: unknown;
        history?: unknown;
        projectContext?: unknown;
      };

      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Veuillez écrire une question avant d’envoyer.' });
        return;
      }
      if (message.length > 4000) {
        res.status(400).json({ error: 'Question trop longue (maximum 4000 caractères).' });
        return;
      }

      const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
      const contents: SanitizedMessage[] = [];
      for (const item of rawHistory) {
        if (
          item &&
          typeof item === 'object' &&
          ((item as { role?: unknown }).role === 'user' ||
            (item as { role?: unknown }).role === 'model') &&
          typeof (item as { text?: unknown }).text === 'string'
        ) {
          const txt = (item as { text: string }).text.trim();
          if (txt) {
            contents.push({
              role: (item as { role: 'user' | 'model' }).role,
              parts: [{ text: txt.slice(0, 3000) }],
            });
          }
        }
      }
      contents.push({ role: 'user', parts: [{ text: message }] });

      const projectContextObj =
        body.projectContext && typeof body.projectContext === 'object'
          ? (body.projectContext as Record<string, unknown>)
          : null;
      const contextText = projectContextObj ? JSON.stringify(projectContextObj).slice(0, 28000) : '';

      const ai = new GoogleGenAI({
        apiKey: apiKey.trim(),
        httpOptions: {
          headers: {
            'User-Agent': 'g7bot-research-studio',
          },
        },
      });

      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            abortSignal: abortController.signal,
            systemInstruction: buildSystemInstruction(contextText),
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Réponse détaillée et claire pour l’utilisateur.',
                },
                actions: {
                  type: Type.ARRAY,
                  description: 'Liste ordonnée des actions à appliquer dans l’application.',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: {
                        type: Type.STRING,
                        description:
                          'navigate | set_language | set_ui_mode | add_member_data | update_task_status | update_task_details | add_task | delete_task | reorder_task | complete_member_quest | validate_member_analysis | shuffle_orphan_tasks | resolve_alarm | set_alarm_note | update_decisions | set_gold_price | update_studio_config | generate_export',
                      },
                      language: { type: Type.STRING },
                      uiMode: { type: Type.STRING },
                      targetTab: { type: Type.STRING },
                      memberTab: { type: Type.STRING },
                      datasetName: { type: Type.STRING },
                      csvText: { type: Type.STRING },
                      writtenNote: { type: Type.STRING },
                      taskId: { type: Type.STRING },
                      taskOwner: { type: Type.STRING },
                      taskStatus: { type: Type.STRING },
                      taskTitle: { type: Type.STRING },
                      taskDescription: { type: Type.STRING },
                      taskPhase: { type: Type.STRING },
                      direction: { type: Type.STRING },
                      alarmId: { type: Type.STRING },
                      resolved: { type: Type.BOOLEAN },
                      note: { type: Type.STRING },
                      primaryOfdiSource: { type: Type.STRING },
                      scopeMode: { type: Type.STRING },
                      fxControlMode: { type: Type.STRING },
                      standardizeFxToForeignPerUsd: { type: Type.BOOLEAN },
                      year: { type: Type.INTEGER },
                      goldPrice: { type: Type.NUMBER, nullable: true },
                      paperTitle: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      universityName: { type: Type.STRING },
                      customOralNote: { type: Type.STRING },
                      customPaperNote: { type: Type.STRING },
                      preferredControl: { type: Type.STRING },
                      excludePartial2023Ma: { type: Type.BOOLEAN },
                      exportKind: { type: Type.STRING },
                    },
                    required: ['type'],
                  },
                },
              },
              required: ['reply', 'actions'],
            },
          },
        }),
        GEMINI_TIMEOUT_MS,
        abortController.signal
      );

      const rawText = response.text?.trim() ?? '';
      if (!rawText) {
        res.status(502).json({
          error: 'Le modèle Gemini a renvoyé une réponse vide. Réessayez dans un instant.',
        });
        return;
      }

      let parsedReply = rawText;
      let parsedActions: unknown[] = [];
      try {
        const obj = JSON.parse(rawText) as { reply?: unknown; actions?: unknown };
        if (typeof obj.reply === 'string' && obj.reply.trim()) {
          parsedReply = obj.reply.trim();
        }
        if (Array.isArray(obj.actions)) {
          parsedActions = obj.actions;
        }
      } catch {
        parsedReply = rawText;
        parsedActions = [];
      }

      res.json({ reply: parsedReply, actions: parsedActions });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur Gemini API inconnue';
      if (msg === 'CLIENT_ABORTED') {
        return;
      }
      if (msg === 'GEMINI_TIMEOUT') {
        abortController.abort();
        const lang = (req.body as { projectContext?: { language?: unknown } } | undefined)
          ?.projectContext?.language;
        res.status(504).json({ error: getTimeoutMessage(lang) });
        return;
      }
      console.error('Assistant error:', msg);
      res.status(502).json({
        error: `Erreur du service IA : ${msg.slice(0, 240)}`,
      });
    }
  });
}
