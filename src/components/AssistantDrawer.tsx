import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
  Zap,
} from 'lucide-react';
import type {
  BotAction,
  CoreAnalysisValidationMap,
  LanguageCode,
  MemberDataMap,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  ResearchAlarm,
  StudioConfig,
  TeamMemberOwner,
  WorkspaceApiResponse,
  WorkspaceTab,
} from '../types/research';
import { TRANSLATIONS } from '../i18n/translations';
import { computeStudioSnapshot } from '../utils/documentEngine';
import {
  buildAssistantCustomDataContext,
  CUSTOM_UPLOADED_DATA_EVENT,
  CUSTOM_UPLOADED_DATA_STORAGE_KEY,
  loadCustomUploadedData,
  type StoredCustomUploadedData,
} from '../utils/customUploadedDataStorage';

type AiProvider = 'gemini' | 'deepseek';

interface ProvidersStatus {
  gemini: boolean;
  deepseek: boolean;
  defaultProvider: AiProvider;
  geminiModel: string;
  deepseekModel: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  taskTitle?: string;
  executedLabels?: string[];
  provider?: AiProvider;
  model?: string;
}

interface AssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  language: LanguageCode;
  pendingPrompt: { text: string; taskTitle?: string; nonce: number } | null;
  activeTab: WorkspaceTab;
  activeMember: TeamMemberOwner;
  tasks: ProjectTask[];
  alarms: ResearchAlarm[];
  alarmNotes: Record<string, string>;
  decisions: ProjectDecisions;
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  orphanAssignments: OrphanAssignmentMap;
  coreAnalysisValidated: CoreAnalysisValidationMap;
  workspaceData: WorkspaceApiResponse | null;
  manualGoldOverrides: Record<number, number | null>;
  onExecuteActions: (actions: BotAction[]) => Promise<string[]>;
}

function renderInlineFormatting(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, pIdx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={pIdx} className="font-bold text-stone-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={pIdx}
          className="px-1 py-0.5 rounded bg-stone-800 text-orange-200 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={pIdx}>{part}</span>;
  });
}

function renderFormattedText(text: string) {
  return text.split('\n').map((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={lineIdx} className="h-1.5" />;
    }
    if (trimmed.startsWith('### ')) {
      return (
        <h4
          key={lineIdx}
          className="text-xs font-extrabold text-orange-950 uppercase tracking-wide pt-1.5 pb-0.5 border-b border-orange-300"
        >
          {renderInlineFormatting(trimmed.slice(4))}
        </h4>
      );
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h3 key={lineIdx} className="text-[13px] font-extrabold text-stone-950 pt-1.5">
          {renderInlineFormatting(trimmed.slice(3))}
        </h3>
      );
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 pl-1 leading-relaxed">
          <span className="text-orange-700 font-bold mt-0.5">•</span>
          <div className="flex-1">{renderInlineFormatting(trimmed.slice(2))}</div>
        </div>
      );
    }
    return (
      <div key={lineIdx} className="leading-relaxed">
        {renderInlineFormatting(line)}
      </div>
    );
  });
}

export const AssistantDrawer: React.FC<AssistantDrawerProps> = ({
  isOpen,
  onClose,
  language,
  pendingPrompt,
  activeTab,
  activeMember,
  tasks,
  alarms,
  alarmNotes,
  decisions,
  studioConfig,
  memberData,
  orphanAssignments,
  coreAnalysisValidated,
  workspaceData,
  manualGoldOverrides,
  onExecuteActions,
}) => {
  const t = TRANSLATIONS[language];
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: t.bot.welcome,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [providers, setProviders] = useState<ProvidersStatus>({
    gemini: true,
    deepseek: false,
    defaultProvider: 'gemini',
    geminiModel: 'gemini-4-hydrogen',
    deepseekModel: 'deepseek-chat',
  });
  const [selectedProvider, setSelectedProvider] = useState<AiProvider>('gemini');
  const [deepseekBalanceEmpty, setDeepseekBalanceEmpty] = useState(false);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [customUploaded, setCustomUploaded] = useState<StoredCustomUploadedData | null>(() =>
    loadCustomUploadedData()
  );
  const lastNonceRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncCustom = () => setCustomUploaded(loadCustomUploadedData());
    if (isOpen) syncCustom();
    const onStorage = (e: StorageEvent) => {
      if (e.key === CUSTOM_UPLOADED_DATA_STORAGE_KEY) syncCustom();
    };
    window.addEventListener(CUSTOM_UPLOADED_DATA_EVENT, syncCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CUSTOM_UPLOADED_DATA_EVENT, syncCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, [isOpen]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: TRANSLATIONS[language].bot.welcome } : m))
    );
  }, [language]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch('/api/assistant/providers')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ProvidersStatus | null) => {
        if (!cancelled && data) {
          setProviders(data);
          setSelectedProvider((prev) => {
            if (prev === 'deepseek' && data.deepseek) return 'deepseek';
            if (prev === 'gemini' && data.gemini) return 'gemini';
            return data.defaultProvider || 'gemini';
          });
        }
      })
      .catch(() => {
        // Keep default Gemini availability
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const liveSnapshot = useMemo(
    () =>
      computeStudioSnapshot(
        workspaceData,
        decisions,
        manualGoldOverrides,
        tasks,
        studioConfig,
        memberData,
        coreAnalysisValidated
      ),
    [workspaceData, decisions, manualGoldOverrides, tasks, studioConfig, memberData, coreAnalysisValidated]
  );

  const sendMessage = useCallback(
    async (textToSend: string, taskTitle?: string) => {
      const clean = textToSend.trim();
      if (!clean || sending) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: clean,
        taskTitle,
      };

      const nextHistory = messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      const activeProvider: AiProvider =
        selectedProvider === 'deepseek' && providers.deepseek && !deepseekBalanceEmpty
          ? 'deepseek'
          : 'gemini';
      const endpoint =
        activeProvider === 'deepseek' ? '/api/assistant/deepseek' : '/api/assistant';

      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setErrorMsg(null);
      setProviderNotice(null);
      setSending(true);

      try {
        const g7Brief = Object.entries(liveSnapshot.g7Results).map(([c, r]) => ({
          country: c,
          n: r?.nEffective ?? 0,
          corr: r ? Number(r.corrYX.toFixed(3)) : null,
          grangerGoldToOfdiP: r ? Number(r.grangerGoldToOfdi.pValue.toFixed(3)) : null,
          helpsPredict: r?.grangerGoldToOfdi.helpsPredict ?? false,
          reverseP: r ? Number(r.grangerOfdiToGold.pValue.toFixed(3)) : null,
          boundsF: r ? Number(r.ardl.boundsF.toFixed(2)) : null,
          cointegration: r?.ardl.cointegrationVerdict ?? 'n/a',
          r2: r ? Number(r.ardl.r2.toFixed(3)) : null,
          adjR2: r ? Number(r.ardl.adjR2.toFixed(3)) : null,
          longRunGoldCoef:
            r?.ardl.longRunGoldCoef !== null && r?.ardl.longRunGoldCoef !== undefined
              ? Number(r.ardl.longRunGoldCoef.toFixed(4))
              : null,
          longRunGoldP:
            r?.ardl.longRunGoldP !== null && r?.ardl.longRunGoldP !== undefined
              ? Number(r.ardl.longRunGoldP.toFixed(3))
              : null,
          ecmLambda:
            r?.ardl.ecmLambda !== null && r?.ardl.ecmLambda !== undefined
              ? Number(r.ardl.ecmLambda.toFixed(3))
              : null,
          unitRootY: r?.unitRootY.orderVerdict ?? null,
          unitRootX: r?.unitRootX.orderVerdict ?? null,
          anyI2: r?.anyI2Risk ?? false,
          bgLmP: r ? Number(r.diagnostics.bgLmP.toFixed(3)) : null,
          archP: r ? Number(r.diagnostics.archP.toFixed(3)) : null,
          jbP: r ? Number(r.diagnostics.jbP.toFixed(3)) : null,
          cusumStable: r?.diagnostics.cusumStable ?? null,
        }));

        const payloadBody = JSON.stringify({
              message: clean,
              history: nextHistory,
              projectContext: {
                language,
                activeTab,
                activeMember,
                decisions,
                studioConfig,
                manualGoldOverrides,
                goldPrices: workspaceData?.external.gold?.prices ?? null,
                customUploadedData: buildAssistantCustomDataContext(
                  loadCustomUploadedData() ?? customUploaded
                ),
                puzzleOverallPct: liveSnapshot.overallPct,
                puzzlePieces: liveSnapshot.puzzlePieces,
                orphanAssignments,
                coreAnalysisValidated,
                memberContributions: Object.fromEntries(
                  Object.entries(memberData).map(([k, v]) => [
                    k,
                    {
                      datasets: v.datasets.map((d) => ({
                        name: d.name,
                        unit: d.unit,
                        applyMode: d.applyMode,
                        pointsCount: d.points.length,
                        analysisValidated: d.analysisValidated === true,
                      })),
                      notes: v.notes.map((n) => ({ title: n.title, content: n.content })),
                    },
                  ])
                ),
                g7Brief,
                maSummary: liveSnapshot.maSummary,
                sectorSummary: liveSnapshot.sectorResults.map((s) => ({
                  country: s.country,
                  miningR: s.mining ? Number(s.mining.corrYX.toFixed(3)) : null,
                  mfgR: s.mfg ? Number(s.mfg.corrYX.toFixed(3)) : null,
                })),
                alarms: alarms.map((a) => ({
                  id: a.id,
                  severity: a.severity,
                  category: a.category,
                  title: a.title,
                  isResolved: a.isResolved,
                  userNote: alarmNotes[a.id] ?? '',
                })),
                tasks: tasks.map((tk, index) => ({
                  order: index + 1,
                  id: tk.id,
                  title: tk.title,
                  description: tk.description,
                  status: tk.status,
                  owner: tk.owner,
                  phase: tk.phase,
                  targetTab: tk.targetTab,
                })),
              },
            });

        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 40_000);
        let res: Response;
        let usedProvider: AiProvider = activeProvider;
        try {
          res = await fetch(endpoint, {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: payloadBody,
          });
        } finally {
          window.clearTimeout(timeoutId);
        }

        let data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          actions?: BotAction[];
          provider?: AiProvider;
          model?: string;
          code?: string;
          error?: string;
        };

        if (
          activeProvider === 'deepseek' &&
          (res.status === 402 || data.code === 'DEEPSEEK_INSUFFICIENT_BALANCE')
        ) {
          setDeepseekBalanceEmpty(true);
          setSelectedProvider('gemini');
          if (providers.gemini) {
            setProviderNotice(
              'Solde DeepSeek insuffisant sur platform.deepseek.com — basculé automatiquement sur Gemini.'
            );
            usedProvider = 'gemini';
            const fbController = new AbortController();
            const fbTimeout = window.setTimeout(() => fbController.abort(), 40_000);
            try {
              res = await fetch('/api/assistant', {
                method: 'POST',
                signal: fbController.signal,
                headers: { 'Content-Type': 'application/json' },
                body: payloadBody,
              });
            } finally {
              window.clearTimeout(fbTimeout);
            }
            data = (await res.json().catch(() => ({}))) as typeof data;
          }
        }

        if (!res.ok || !data.reply) {
          throw new Error(data.error || `Erreur serveur HTTP ${res.status}`);
        }

        let executedLabels: string[] = [];
        if (Array.isArray(data.actions) && data.actions.length > 0) {
          executedLabels = await onExecuteActions(data.actions);
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'model',
            text: data.reply!,
            executedLabels,
            provider: data.provider || usedProvider,
            model: data.model,
          },
        ]);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setErrorMsg(
            language === 'en'
              ? 'Request timed out (40s). Check your connection and retry.'
              : language === 'zh'
              ? '请求超时（40秒），请检查网络后重试。'
              : 'La requête a expiré (40s). Vérifiez votre connexion et réessayez.'
          );
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Impossible de joindre l’assistant IA.'
          );
        }
      } finally {
        setSending(false);
      }
    },
    [
      activeMember,
      activeTab,
      alarmNotes,
      alarms,
      coreAnalysisValidated,
      customUploaded,
      decisions,
      language,
      liveSnapshot,
      manualGoldOverrides,
      memberData,
      messages,
      onExecuteActions,
      orphanAssignments,
      providers.deepseek,
      providers.gemini,
      deepseekBalanceEmpty,
      selectedProvider,
      sending,
      studioConfig,
      tasks,
      workspaceData,
    ]
  );

  useEffect(() => {
    if (pendingPrompt && pendingPrompt.nonce !== lastNonceRef.current) {
      lastNonceRef.current = pendingPrompt.nonce;
      void sendMessage(pendingPrompt.text, pendingPrompt.taskTitle);
    }
  }, [pendingPrompt, sendMessage]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, isOpen]);

  if (!isOpen) return null;

  const activeModelLabel =
    selectedProvider === 'deepseek' && providers.deepseek
      ? `DeepSeek (${providers.deepseekModel})`
      : `Gemini (${providers.geminiModel})`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-stone-900/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label="Bot IA Omnipotent"
        className="relative z-10 w-full max-w-md h-full bg-[#e8dbd0] border-l-2 border-orange-500 flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="bg-stone-800 border-b-2 border-orange-500 px-5 py-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-orange-100 flex items-center gap-1.5">
                  <span>{t.bot.title}</span>
                  <Zap className="w-3.5 h-3.5 text-orange-400" />
                </h2>
                <p className="text-[11px] text-stone-300">{t.bot.sub}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMessages((prev) => prev.slice(0, 1));
                  setErrorMsg(null);
                }}
                title="Clear"
                className="p-2 rounded-lg text-stone-300 hover:bg-stone-700 hover:text-orange-300 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-2 rounded-lg text-stone-300 hover:bg-stone-700 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Model Indicator & Switcher */}
          <div className="flex items-center justify-between gap-2 bg-stone-900/90 border border-stone-700 rounded-lg px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-[11px] text-orange-200 font-semibold">
              <Cpu className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span>Moteur : {activeModelLabel}</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!providers.gemini || sending}
                onClick={() => setSelectedProvider('gemini')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  selectedProvider === 'gemini'
                    ? 'bg-orange-600 text-white'
                    : 'bg-stone-800 text-stone-300 hover:bg-stone-700 disabled:opacity-40'
                }`}
              >
                Gemini
              </button>
              <button
                type="button"
                disabled={!providers.deepseek || deepseekBalanceEmpty || sending}
                title={
                  deepseekBalanceEmpty
                    ? 'Solde insuffisant sur platform.deepseek.com'
                    : providers.deepseek
                    ? `Basculer vers ${providers.deepseekModel}`
                    : 'Ajoutez DEEPSEEK_API_KEY dans .env pour activer DeepSeek'
                }
                onClick={() => setSelectedProvider('deepseek')}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  selectedProvider === 'deepseek' && providers.deepseek && !deepseekBalanceEmpty
                    ? 'bg-orange-600 text-white'
                    : 'bg-stone-800 text-stone-400 hover:bg-stone-700 disabled:opacity-50 disabled:cursor-not-allowed'
                }`}
              >
                {deepseekBalanceEmpty
                  ? 'DeepSeek (solde 0)'
                  : providers.deepseek
                  ? 'DeepSeek'
                  : 'DeepSeek (clé requise)'}
              </button>
            </div>
          </div>
          {providerNotice && (
            <div className="px-2.5 py-1.5 rounded-lg bg-amber-200/95 border border-orange-500 text-[11px] font-semibold text-stone-950">
              {providerNotice}
            </div>
          )}
          {customUploaded && (
            <div className="px-2.5 py-1 rounded-lg bg-emerald-900/80 border border-emerald-500/70 text-[11px] text-emerald-100 flex items-center justify-between gap-2">
              <span className="truncate font-semibold">
                Fichier importé lu par l’IA : {customUploaded.file.originalName}
              </span>
              <span className="font-mono text-[10px] shrink-0">
                {customUploaded.totalRows} lignes
              </span>
            </div>
          )}
        </div>

        {/* Starter Chips */}
        <div className="px-4 py-3 bg-[#ddcfc4] border-b border-stone-400">
          <div className="text-[11px] font-bold text-stone-800 mb-2 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-orange-700" />
            <span>{t.bot.quickTitle}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {t.bot.starters.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(q)}
                className="text-left px-2.5 py-1 text-[11px] font-semibold bg-orange-200 border border-orange-500 text-stone-900 rounded-lg hover:bg-orange-300 disabled:opacity-60 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    isUser
                      ? 'bg-orange-600 text-white'
                      : 'bg-stone-700 text-orange-300'
                  }`}
                >
                  {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs border ${
                    isUser
                      ? 'bg-orange-200 border-orange-500 text-stone-950'
                      : 'bg-[#f2e4d8] border-stone-400 text-stone-900'
                  }`}
                >
                  {msg.taskTitle && (
                    <div className="text-[10px] font-bold text-orange-800 mb-1 uppercase tracking-wide">
                      Tâche : {msg.taskTitle}
                    </div>
                  )}
                  {!isUser && msg.provider && (
                    <div className="text-[10px] font-bold text-stone-600 mb-1 uppercase tracking-wide">
                      {msg.provider === 'deepseek' ? 'DeepSeek' : 'Gemini'}
                      {msg.model ? ` · ${msg.model}` : ''}
                    </div>
                  )}
                  <div className="space-y-1">{renderFormattedText(msg.text)}</div>

                  {msg.executedLabels && msg.executedLabels.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-orange-400/70 space-y-1">
                      <div className="text-[10px] font-bold text-orange-900 uppercase">
                        {t.bot.actionsApplied}
                      </div>
                      {msg.executedLabels.map((lbl, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 bg-emerald-200/80 border border-emerald-600 px-2 py-1 rounded"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{lbl}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-stone-700 text-orange-300 flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <div className="rounded-xl px-3.5 py-2.5 text-xs bg-[#f2e4d8] border border-stone-400 text-stone-800 font-medium">
                {t.bot.thinking} ({activeModelLabel})
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-200/90 border border-red-600 text-xs text-red-950 font-medium">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 bg-[#ddcfc4] border-t-2 border-stone-400 flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder={t.bot.placeholder}
            className="flex-1 px-3 py-2 text-xs rounded-lg border-2 border-stone-500 bg-[#f2e4d8] text-stone-950 placeholder:text-stone-600 focus:outline-none focus:border-orange-600 resize-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-3.5 py-2.5 rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50 font-bold text-xs flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.bot.send}</span>
          </button>
        </form>
      </aside>
    </div>
  );
};
