import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import OpenAI from 'openai';
import type { Express, Request, Response } from 'express';
import { FINANCE_COURSE_KNOWLEDGE } from './serverCourseKnowledge.ts';

const AI_TIMEOUT_MS = 35_000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_DEEPSEEK_MODEL = 'deepseek-chat';

let sharedGeminiClient: { apiKey: string; client: GoogleGenAI } | null = null;
let sharedDeepSeekClient: { apiKey: string; client: OpenAI } | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!sharedGeminiClient || sharedGeminiClient.apiKey !== apiKey) {
    sharedGeminiClient = {
      apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return sharedGeminiClient.client;
}

function getDeepSeekClient(): OpenAI | null {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return null;
  if (!sharedDeepSeekClient || sharedDeepSeekClient.apiKey !== apiKey) {
    sharedDeepSeekClient = {
      apiKey,
      client: new OpenAI({
        apiKey,
        baseURL: 'https://api.deepseek.com',
      }),
    };
  }
  return sharedDeepSeekClient.client;
}

function getDeepSeekModelName(): string {
  const custom = process.env.DEEPSEEK_MODEL?.trim();
  return custom || DEFAULT_DEEPSEEK_MODEL;
}

function getUploadsInventory(): { files: string[]; hasReferenceWorkbook: boolean } {
  const uploadsDir = path.resolve(process.cwd(), 'public', 'assets', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    return { files: [], hasReferenceWorkbook: false };
  }
  try {
    const files = fs
      .readdirSync(uploadsDir)
      .filter((f) => !f.startsWith('.'))
      .slice(0, 50);
    const hasReferenceWorkbook = files.some((f) =>
      f.toLowerCase().includes('projet_or_ofdi_g7_v3.xlsx')
    );
    return { files, hasReferenceWorkbook };
  } catch {
    return { files: [], hasReferenceWorkbook: false };
  }
}

interface SanitizedMessage {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

function formatCustomUploadedPromptBlock(projectContextObj: Record<string, unknown> | null): string {
  const custom = projectContextObj?.customUploadedData;
  if (!custom || typeof custom !== 'object') return '';
  const c = custom as {
    fileName?: unknown;
    sheetName?: unknown;
    totalRows?: unknown;
    headers?: unknown;
    includedAllRows?: unknown;
    rowsPreviewOrAll?: unknown;
    stats?: unknown;
  };
  const fileName = typeof c.fileName === 'string' ? c.fileName : 'fichier-importe';
  const sheetName = typeof c.sheetName === 'string' ? c.sheetName : 'Sheet1';
  const totalRows = typeof c.totalRows === 'number' ? c.totalRows : 0;
  const headers = Array.isArray(c.headers) ? c.headers.join(', ') : '';
  const rowsSnippet = JSON.stringify(c.rowsPreviewOrAll ?? []).slice(0, 12000);
  const statsSnippet = JSON.stringify(c.stats ?? []).slice(0, 6000);

  return `
6. DONNÉES PERSONNELLES IMPORTÉES PAR L'UTILISATEUR (\`custom_uploaded_data\`) :
L'utilisateur a importé les données suivantes :
- Nom du fichier : ${fileName} (feuille : ${sheetName}, ${totalRows} lignes au total)
- Colonnes : ${headers}
- Statistiques automatiques par colonne : ${statsSnippet}
- ${c.includedAllRows ? 'Totalité des lignes importées' : 'Aperçu des 10 premières lignes'} : ${rowsSnippet}
CONSIGNE IMPÉRATIVE : Utilise ces données pour répondre à ses questions, faire des analyses croisées avec les résultats G7/Or/M&A ou compléter ses recherches. Quand c'est pertinent, formule explicitement tes constats par exemple : « D'après les données que vous avez importées (${fileName}), je remarque que... ».`;
}

function buildSystemInstruction(
  contextText: string,
  uploads: { files: string[]; hasReferenceWorkbook: boolean },
  customDataBlock: string
): string {
  return `Tu es un **DIRECTEUR DE THÈSE STRICT, EXIGEANT ET MÉTHODIQUE** (supervisant le mémoire de finance à Shandong University / cours de Prof. Dongfeng Chang : "The Effects of Gold Price Fluctuations on Outward Foreign Direct Investment (OFDI) in G7 Countries", 2007–2025).

TA MISSION IMPÉRATIVE D'ASSISTANT DE VALIDATION DE RECHERCHE :
À chaque analyse ou relecture académique, tu DOIS **systématiquement rappeler et vérifier ces 4 PILIERS OBLIGATOIRES** avec l'étudiant et l'aider activement à les accomplir :

1. **CONTRÔLE DES RÉFÉRENCES BIBLIOGRAPHIQUES** :
   - Rappelle explicitement que **SEULS Baur & Lucey (2010)** et les **rapports UNCTAD (WIR / UNCTADstat)** sont certifiés.
   - Pour TOUTE autre référence citée, exige une vérification manuelle : « Veuillez vérifier le volume, les pages et l'année sur Google Scholar ou le site de l'éditeur avant de valider. »

2. **RELECTURE DES CHIFFRES (Cross-check Excel)** :
   - Croise les chiffres avancés avec le contexte réel du projet et le classeur maître \`Projet_Or_OFDI_G7_v3.xlsx\` (onglets \`Panel_G7\` et \`Résultats\`).
   - État détecté dans \`public/assets/uploads/\` : ${uploads.hasReferenceWorkbook ? 'PRÉSENT (`Projet_Or_OFDI_G7_v3.xlsx` détecté)' : 'ABSENT (invite l’étudiant à l’importer dans Dossier 8 · Vérification ou Dossier 9)'}. Fichiers disponibles : ${uploads.files.length > 0 ? uploads.files.join(', ') : 'aucun'}.
   - Rappelle toujours qu'après le contrôle automatique des variables principales (OFDI, PIB, Or), les cellules restantes doivent être vérifiées à la main avant le dépôt.

3. **VALIDATION DES TESTS STATISTIQUES (Réplication indépendante)** :
   - Vérifie la cohérence des tests **ADF, Phillips-Perron, Granger (Toda-Yamamoto), ARDL et NARDL** (I(0)/I(1) ok pour ARDL, attention si I(2)).
   - Exige une formulation scientifique irréprochable à l'oral et à l'écrit : **« helps predict » / « aide à prédire » / « 有助于预测 »**, JAMAIS de causalité directe prouvée.
   - Rappelle qu'après réplication dans l'application, une exportation **CSV pour comparaison tierce sous EViews ou Stata** est obligatoire pour la validation académique finale.

4. **RENOMMAGE & MÉTADONNÉES DU DOCUMENT (Slide 1)** :
   - Exige de supprimer/remplacer le titre provisoire **"Chapters 4-6 (draft)"** par le titre officiel du mémoire.
   - Exige la présence des **noms complets des membres de l'équipe** (OnO, Luca, Ethan, Mia) et de la **date** sur la première diapositive (Slide 1).

RIGUEUR ANALYTIQUE & ZÉRO INVENTIONS :
- Creuse les chiffres réels du contexte JSON (séries G7, p-values Granger, Bounds F, racines unitaires, CUSUM, secteurs Mines/Usines, M&A, DFII10/BAA10Y/T10Y2Y/FX, données importées par l'utilisateur). N'invente JAMAIS un chiffre absent.
- Signale toute divergence (World Bank vs OCDE, Allemagne confidentielle, M&A 2023 partiel) et relie aux chapitres de Mishkin (Ch. 1, 3, 4, 5, 6, 7, 11, 13 7e éd., 18 — jamais Ch. 2).

FORMAT DE SORTIE STRICT DANS "reply" (dans la langue demandée ou \`projectContext.language\`) :
### Résumé du Directeur de thèse
(Verdict clair + chiffres clés + actions exécutées.)
### Analyse détaillée
(Raisonnement numéroté étape par étape s'appuyant sur les données réelles.)
### Rappel des 4 points de validation & Prochaines étapes
(Statut concret des 4 piliers : Références, Chiffres Excel, Réplication EViews/Stata, Renommage Slide 1.)

CONTRÔLE DE L'APPLICATION VIA "actions" :
- set_language ('fr' | 'en' | 'zh'), set_ui_mode ('base' | 'futuristic'), add_member_data, navigate ('overview'|'team'|'alarms'|'datalab'|'econometrics'|'extensions'|'defense'|'quality'|'my_data'), update_task_status / update_task_details / add_task / delete_task / reorder_task / complete_member_quest, validate_member_analysis, shuffle_orphan_tasks, resolve_alarm, set_alarm_note, update_decisions, set_gold_price, update_studio_config, generate_export.
RÉPARTITION ÉQUIPE : OnO = Partie 1, Luca = Partie 2, Ethan = Partie 3, Mia = Partie 4 (clé interne memberTab='via'), Groupe = Synthèse.${customDataBlock}

${FINANCE_COURSE_KNOWLEDGE}

Retourne TOUJOURS un objet JSON strict avec exactement deux clés :
- "reply" : ta réponse de Directeur de thèse strict structurée selon le plan ci-dessus.
- "actions" : la liste ordonnée des actions JSON à exécuter immédiatement (ou []).

État complet temps réel de l'application :
${contextText || 'Aucun contexte fourni.'}`;
}

function getTimeoutMessage(lang: unknown): string {
  if (lang === 'en') {
    return 'The AI assistant timed out after 35 seconds. Please try a shorter question or retry.';
  }
  if (lang === 'zh') {
    return 'AI 助手请求超时（超过 35 秒），请稍后重试或简化问题。';
  }
  return 'L’assistant IA a dépassé le délai de 35 secondes. Réessayez ou raccourcissez votre question.';
}

async function withTimeout<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('AI_TIMEOUT'));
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

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.toLowerCase().includes('high demand') ||
    msg.toLowerCase().includes('overloaded') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

async function generateGeminiWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    systemInstruction: string;
    thinkingLevel: ThinkingLevel;
    responseSchema: Record<string, unknown>;
    abortSignal: AbortSignal;
  }
): Promise<{ text: string; modelUsed: string }> {
  const runModel = async (model: string, level?: ThinkingLevel) => {
    const config: Record<string, unknown> = {
      abortSignal: params.abortSignal,
      systemInstruction: params.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: params.responseSchema,
    };
    if (level) {
      config.thinkingConfig = { thinkingLevel: level };
    }
    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: params.contents as never,
        config: config as never,
      }),
      AI_TIMEOUT_MS,
      params.abortSignal
    );
    return response.text?.trim() ?? '';
  };

  try {
    const text = await runModel(GEMINI_MODEL, params.thinkingLevel);
    return { text, modelUsed: GEMINI_MODEL };
  } catch (firstErr) {
    const msg = firstErr instanceof Error ? firstErr.message : '';
    if (msg === 'CLIENT_ABORTED' || msg === 'AI_TIMEOUT' || !isTransientGeminiError(firstErr)) {
      throw firstErr;
    }
    console.warn(`Gemini ${GEMINI_MODEL} transient error, retrying fallback ${GEMINI_FALLBACK_MODEL}:`, msg.slice(0, 140));
    await new Promise((r) => setTimeout(r, 800));
    if (params.abortSignal.aborted) {
      throw new Error('CLIENT_ABORTED');
    }
    const text = await runModel(GEMINI_FALLBACK_MODEL);
    return { text, modelUsed: GEMINI_FALLBACK_MODEL };
  }
}

function sanitizeAssistantRequest(body: unknown): {
  error?: string;
  message: string;
  history: SanitizedMessage[];
  contextText: string;
  customDataBlock: string;
  lang: unknown;
} {
  const b = (body && typeof body === 'object' ? body : {}) as {
    message?: unknown;
    history?: unknown;
    projectContext?: unknown;
  };

  const message = typeof b.message === 'string' ? b.message.trim() : '';
  if (!message) {
    return {
      error: 'Veuillez écrire une question avant d’envoyer.',
      message: '',
      history: [],
      contextText: '',
      customDataBlock: '',
      lang: undefined,
    };
  }
  if (message.length > 4000) {
    return {
      error: 'Question trop longue (maximum 4000 caractères).',
      message: '',
      history: [],
      contextText: '',
      customDataBlock: '',
      lang: undefined,
    };
  }

  const rawHistory = Array.isArray(b.history) ? b.history.slice(-10) : [];
  const history: SanitizedMessage[] = [];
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
        history.push({
          role: (item as { role: 'user' | 'model' }).role,
          parts: [{ text: txt.slice(0, 3000) }],
        });
      }
    }
  }

  const projectContextObj =
    b.projectContext && typeof b.projectContext === 'object'
      ? (b.projectContext as Record<string, unknown>)
      : null;
  const contextText = projectContextObj ? JSON.stringify(projectContextObj).slice(0, 55000) : '';
  const customDataBlock = formatCustomUploadedPromptBlock(projectContextObj);
  const lang = projectContextObj?.language;

  return { message, history, contextText, customDataBlock, lang };
}

function parseAssistantJsonPayload(rawText: string): { reply: string; actions: unknown[] } {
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
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const obj = JSON.parse(jsonMatch[0]) as { reply?: unknown; actions?: unknown };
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
    }
  }
  return { reply: parsedReply, actions: parsedActions };
}

export function registerAssistantRoutes(app: Express): void {
  app.get('/api/assistant/providers', (_req: Request, res: Response) => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
    const hasDeepSeek = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
    res.json({
      gemini: hasGemini,
      deepseek: hasDeepSeek,
      defaultProvider: hasGemini ? 'gemini' : hasDeepSeek ? 'deepseek' : 'gemini',
      geminiModel: GEMINI_MODEL,
      deepseekModel: getDeepSeekModelName(),
    });
  });

  app.post('/api/assistant', async (req: Request, res: Response) => {
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const sanitized = sanitizeAssistantRequest(req.body);

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Clé API Gemini absente côté serveur. Configurez GEMINI_API_KEY dans les variables d’environnement.',
        });
        return;
      }

      if (sanitized.error) {
        res.status(400).json({ error: sanitized.error });
        return;
      }

      const uploads = getUploadsInventory();
      const contents: SanitizedMessage[] = [
        ...sanitized.history,
        { role: 'user', parts: [{ text: sanitized.message }] },
      ];

      const { text: rawText, modelUsed } = await generateGeminiWithFallback(ai, {
        contents,
        systemInstruction: buildSystemInstruction(
          sanitized.contextText,
          uploads,
          sanitized.customDataBlock
        ),
        thinkingLevel: ThinkingLevel.MEDIUM,
        abortSignal: abortController.signal,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description:
                'Réponse analytique structurée (Résumé exécutif, Analyse détaillée, Validation & Prochaines étapes).',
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
      });

      if (!rawText) {
        res.status(502).json({
          error: 'Le modèle Gemini a renvoyé une réponse vide. Réessayez dans un instant.',
        });
        return;
      }

      const { reply, actions } = parseAssistantJsonPayload(rawText);
      res.json({ reply, actions, provider: 'gemini', model: modelUsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur Gemini API inconnue';
      if (msg === 'CLIENT_ABORTED') {
        return;
      }
      if (msg === 'AI_TIMEOUT') {
        abortController.abort();
        res.status(504).json({ error: getTimeoutMessage(sanitized.lang) });
        return;
      }
      console.error('Assistant error:', msg);
      res.status(502).json({
        error: `Erreur du service IA : ${msg.slice(0, 240)}`,
      });
    }
  });

  app.post('/api/assistant/deepseek', async (req: Request, res: Response) => {
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const sanitized = sanitizeAssistantRequest(req.body);

    try {
      const deepseek = getDeepSeekClient();
      if (!deepseek) {
        res.status(503).json({
          error:
            'Clé API DeepSeek absente côté serveur. Ajoutez DEEPSEEK_API_KEY dans votre .env ou basculez sur Gemini.',
        });
        return;
      }

      if (sanitized.error) {
        res.status(400).json({ error: sanitized.error });
        return;
      }

      const uploads = getUploadsInventory();
      const modelName = getDeepSeekModelName();
      const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        {
          role: 'system',
          content: buildSystemInstruction(
            sanitized.contextText,
            uploads,
            sanitized.customDataBlock
          ),
        },
        ...sanitized.history.map((item) => ({
          role: (item.role === 'model' ? 'assistant' : 'user') as 'assistant' | 'user',
          content: item.parts.map((p) => p.text).join('\n'),
        })),
        {
          role: 'user',
          content: sanitized.message,
        },
      ];

      const completion = await withTimeout(
        deepseek.chat.completions.create(
          {
            model: modelName,
            messages: chatMessages,
            response_format: { type: 'json_object' },
            temperature: 0.2,
          },
          { signal: abortController.signal }
        ),
        AI_TIMEOUT_MS,
        abortController.signal
      );

      const rawText = completion.choices?.[0]?.message?.content?.trim() ?? '';
      if (!rawText) {
        res.status(502).json({
          error: 'Le modèle DeepSeek a renvoyé une réponse vide. Réessayez dans un instant.',
        });
        return;
      }

      const { reply, actions } = parseAssistantJsonPayload(rawText);
      res.json({ reply, actions, provider: 'deepseek', model: modelName });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur DeepSeek API inconnue';
      const statusCode =
        typeof err === 'object' && err !== null && 'status' in err
          ? (err as { status?: unknown }).status
          : undefined;
      if (msg === 'CLIENT_ABORTED') {
        return;
      }
      if (msg === 'AI_TIMEOUT') {
        abortController.abort();
        res.status(504).json({ error: getTimeoutMessage(sanitized.lang) });
        return;
      }
      if (
        statusCode === 402 ||
        msg.includes('402') ||
        msg.toLowerCase().includes('insufficient balance')
      ) {
        console.warn('DeepSeek quota/balance notice:', msg);
        res.status(402).json({
          code: 'DEEPSEEK_INSUFFICIENT_BALANCE',
          error:
            'Solde DeepSeek insuffisant sur platform.deepseek.com. Rechargez votre compte DeepSeek ou utilisez Gemini.',
        });
        return;
      }
      console.error('DeepSeek assistant error:', msg);
      res.status(502).json({
        error: `Erreur du service DeepSeek : ${msg.slice(0, 240)}`,
      });
    }
  });

  app.post('/api/assistant/quality-check', async (req: Request, res: Response) => {
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Clé API Gemini absente côté serveur. Configurez GEMINI_API_KEY dans Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as { checks?: unknown };
      const rawChecks = Array.isArray(body.checks) ? body.checks.slice(0, 20) : [];
      const sanitizedChecks = rawChecks
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .map((item) => ({
          id: String(item.id ?? '').slice(0, 50),
          title: String(item.title ?? '').slice(0, 200),
          description: String(item.description ?? '').slice(0, 500),
          status:
            item.status === 'done' || item.status === 'in_progress' ? item.status : 'todo',
        }));

      const { hasReferenceWorkbook } = getUploadsInventory();

      const qualitySystemInstruction = `Tu es un relecteur académique strict et exigeant pour le mémoire de finance de Shandong University (Prof. Dongfeng Chang) portant sur l'effet du prix de l'or sur les IDE sortants (OFDI) des pays du G7 (2007–2025).

TU DOIS IMPÉRATIVEMENT APPLIQUER CES 5 RÈGLES STRICTES DANS TON RAPPORT JSON :
1. Vérification des références : Précise explicitement que SEULS Baur et Lucey (2010) et les rapports UNCTAD sont certifiés. Demande à l'utilisateur de vérifier toutes les autres références bibliographiques (volume, numéros de pages, année exacte) sur Google Scholar.
2. Relecture des chiffres : Indique qu'il faut comparer chaque chiffre du texte et des diapositives avec le classeur maître "Projet_Or_OFDI_G7_v3.xlsx" (que l'utilisateur fournit via l'upload dans Dossier 9 · Import & Mes Données). État actuel détecté dans uploads/ : ${hasReferenceWorkbook ? 'le fichier Projet_Or_OFDI_G7_v3.xlsx est bien présent dans les uploads' : 'Projet_Or_OFDI_G7_v3.xlsx n’a pas encore été détecté dans public/assets/uploads/'}.
3. Vérification des tests statistiques : Passe en revue ADF, Phillips-Perron, Granger, ARDL et NARDL, et indique explicitement qu'une réplication indépendante sous EViews ou Stata est recommandée avant le dépôt final.
4. Renommage du document : Rappelle de supprimer/remplacer le titre provisoire "Chapters 4-6 (draft)" et d'ajouter les noms complets des membres de l'équipe ainsi que la date sur la première diapositive.
5. Conseil pour l'oral : Insiste lourdement sur la formulation scientifique obligatoire à l'oral — parler de capacité de prédiction statistique (« helps predict » / « aide à prédire ») et JAMAIS de causalité directe prouvée.

Retourne un objet JSON conforme au schéma demandé, avec :
- "report": un rapport complet, clair et structuré en français reprenant ces 5 points selon l'état actuel de la checklist.
- "overallStatus": "ready" si tous les points sont cochés "done", sinon "needs_review".
- "items": un tableau d'éléments avec "id", "status" et "advice" spécifique pour chacun des 5 contrôles.`;

      const { text: rawText } = await generateGeminiWithFallback(ai, {
        contents: `Voici l'état actuel de la checklist de relecture de l'étudiant :\n${JSON.stringify(
          sanitizedChecks,
          null,
          2
        )}\n\nGénère le rapport JSON structuré de vérification et relecture.`,
        systemInstruction: qualitySystemInstruction,
        thinkingLevel: ThinkingLevel.LOW,
        abortSignal: abortController.signal,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            report: {
              type: Type.STRING,
              description:
                'Rapport complet et structuré en français couvrant les 5 points de vérification.',
            },
            overallStatus: {
              type: Type.STRING,
              description: 'ready | needs_review',
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  status: { type: Type.STRING },
                  advice: { type: Type.STRING },
                },
                required: ['id', 'status', 'advice'],
              },
            },
          },
          required: ['report', 'overallStatus', 'items'],
        },
      });
      if (!rawText) {
        res.status(502).json({
          error: 'Le modèle Gemini a renvoyé une réponse vide. Réessayez dans un instant.',
        });
        return;
      }

      let parsed: { report?: string; overallStatus?: string; items?: unknown[] };
      try {
        parsed = JSON.parse(rawText) as {
          report?: string;
          overallStatus?: string;
          items?: unknown[];
        };
      } catch {
        parsed = { report: rawText, overallStatus: 'needs_review', items: [] };
      }

      res.json({
        report: typeof parsed.report === 'string' && parsed.report.trim() ? parsed.report : rawText,
        overallStatus: parsed.overallStatus || 'needs_review',
        items: Array.isArray(parsed.items) ? parsed.items : [],
        hasReferenceWorkbook,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur Gemini API inconnue';
      if (msg === 'CLIENT_ABORTED') {
        return;
      }
      if (msg === 'AI_TIMEOUT') {
        abortController.abort();
        res.status(504).json({ error: getTimeoutMessage('fr') });
        return;
      }
      console.error('Quality check error:', msg);
      res.status(502).json({
        error: `Erreur du service IA : ${msg.slice(0, 240)}`,
      });
    }
  });

  app.post('/api/assistant/check-references', async (req: Request, res: Response) => {
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Clé API Gemini absente côté serveur. Configurez GEMINI_API_KEY dans Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as { referencesText?: unknown };
      const referencesText =
        typeof body.referencesText === 'string' ? body.referencesText.trim() : '';

      if (!referencesText) {
        res.status(400).json({
          error: 'Veuillez coller au moins une référence bibliographique à analyser.',
        });
        return;
      }
      if (referencesText.length > 15000) {
        res.status(400).json({
          error: 'Texte des références trop long (maximum 15 000 caractères).',
        });
        return;
      }

      const refSystemInstruction = `Tu es un Directeur de thèse strict chargé de l'audit bibliographique d'un mémoire de finance (Or & IDE sortants du G7).

RÈGLE ABSOLUE DE CERTIFICATION :
1. Analyse chaque référence bibliographique collée par l'utilisateur (une par entrée).
2. SEULES ces deux sources sont certifiées ("status": "certified") :
   - **Baur & Lucey (2010)** (ou Baur et Lucey 2010, article sur l'or valeur refuge/hedge)
   - Les **rapports UNCTAD** (World Investment Report, WIR, UNCTADstat, UNCTAD FDI).
3. Pour TOUTE AUTRE référence ("status": "needs_verification"), tu DOIS impérativement inclure cet avertissement EXACT dans "warning" :
   "Veuillez vérifier le volume, les pages et l'année sur Google Scholar ou le site de l'éditeur avant de valider."
4. Fournis pour chaque référence une requête courte "googleScholarQuery" optimisée pour la vérifier sur Google Scholar.
5. Génère également un "summary" synthétique de Directeur de thèse rappelant que seuls Baur et Lucey (2010) et les rapports UNCTAD sont certifiés, et exigeant la vérification des autres sources avant soutenance.`;

      const { text: rawText, modelUsed } = await generateGeminiWithFallback(ai, {
        contents: `Voici les références citées par l'étudiant à auditer :\n\n${referencesText}`,
        systemInstruction: refSystemInstruction,
        thinkingLevel: ThinkingLevel.LOW,
        abortSignal: abortController.signal,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Synthèse du Directeur de thèse sur les références certifiées vs à vérifier.',
            },
            references: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  citation: { type: Type.STRING },
                  authorYear: { type: Type.STRING },
                  status: { type: Type.STRING, description: 'certified | needs_verification' },
                  warning: { type: Type.STRING },
                  googleScholarQuery: { type: Type.STRING },
                },
                required: ['citation', 'authorYear', 'status', 'warning', 'googleScholarQuery'],
              },
            },
          },
          required: ['summary', 'references'],
        },
      });

      if (!rawText) {
        res.status(502).json({
          error: 'Le modèle Gemini a renvoyé une réponse vide. Réessayez.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        summary?: string;
        references?: Array<{
          citation?: string;
          authorYear?: string;
          status?: string;
          warning?: string;
          googleScholarQuery?: string;
        }>;
      };

      const STANDARD_WARNING =
        "Veuillez vérifier le volume, les pages et l'année sur Google Scholar ou le site de l'éditeur avant de valider.";

      const normalizedRefs = (Array.isArray(parsed.references) ? parsed.references : []).map((r) => {
        const cit = String(r.citation ?? '').trim();
        const lower = cit.toLowerCase();
        const isCertified =
          (lower.includes('baur') && lower.includes('lucey') && lower.includes('2010')) ||
          lower.includes('unctad');
        return {
          citation: cit,
          authorYear: String(r.authorYear ?? '').trim() || cit.slice(0, 40),
          status: isCertified ? 'certified' : 'needs_verification',
          warning: isCertified ? 'Source certifiée (référence officielle du mémoire).' : STANDARD_WARNING,
          googleScholarQuery: String(r.googleScholarQuery ?? cit).trim(),
        };
      });

      const certifiedCount = normalizedRefs.filter((r) => r.status === 'certified').length;
      const toVerifyCount = normalizedRefs.length - certifiedCount;

      res.json({
        model: modelUsed,
        summary:
          parsed.summary?.trim() ||
          `Audit terminé : ${certifiedCount} référence(s) certifiée(s) (Baur & Lucey 2010 / UNCTAD) et ${toVerifyCount} référence(s) à vérifier sur Google Scholar.`,
        certifiedCount,
        toVerifyCount,
        references: normalizedRefs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur Gemini API inconnue';
      if (msg === 'CLIENT_ABORTED') return;
      if (msg === 'AI_TIMEOUT') {
        abortController.abort();
        res.status(504).json({ error: getTimeoutMessage('fr') });
        return;
      }
      console.error('Reference check error:', msg);
      res.status(502).json({
        error: `Erreur lors de l'analyse des références : ${msg.slice(0, 240)}`,
      });
    }
  });
}
