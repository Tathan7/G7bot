import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, CheckCircle2, Loader2, Send, Sparkles, Trash2, User, X, Zap } from 'lucide-react';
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  taskTitle?: string;
  executedLabels?: string[];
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

function renderFormattedText(text: string) {
  return text.split('\n').map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={pIdx} className="font-bold text-stone-950">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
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
  const lastNonceRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: TRANSLATIONS[language].bot.welcome } : m))
    );
  }, [language]);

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

  const sendMessage = async (textToSend: string, taskTitle?: string) => {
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

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setErrorMsg(null);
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
        anyI2: r?.anyI2Risk ?? false,
        cusumStable: r?.diagnostics.cusumStable ?? null,
      }));

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 30_000);
      let res: Response;
      try {
        res = await fetch('/api/assistant', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: nextHistory,
            projectContext: {
              language,
              activeTab,
              activeMember,
              decisions,
              studioConfig,
              manualGoldOverrides,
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
              tasks: tasks.map((t, index) => ({
                order: index + 1,
                id: t.id,
                title: t.title,
                description: t.description,
                status: t.status,
                owner: t.owner,
                phase: t.phase,
                targetTab: t.targetTab,
              })),
            },
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        actions?: BotAction[];
        error?: string;
      };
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
        },
      ]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg(
          language === 'en'
            ? 'Request timed out (30s). Check your connection and retry.'
            : language === 'zh'
            ? '请求超时（30秒），请检查网络后重试。'
            : 'La requête a expiré (30s). Vérifiez votre connexion et réessayez.'
        );
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Impossible de joindre l’assistant IA.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt && pendingPrompt.nonce !== lastNonceRef.current) {
      lastNonceRef.current = pendingPrompt.nonce;
      void sendMessage(pendingPrompt.text, pendingPrompt.taskTitle);
    }
  }, [pendingPrompt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, isOpen]);

  if (!isOpen) return null;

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
        <div className="bg-stone-800 border-b-2 border-orange-500 px-5 py-4 flex items-center justify-between gap-3">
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
                {t.bot.thinking}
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
