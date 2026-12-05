import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  PauseCircle,
  Plus,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  ProjectDecisions,
  ProjectTask,
  RobotDiagnosticItem,
  StudioConfig,
  TaskPhase,
  TaskStatus,
  TeamMemberOwner,
  WorkspaceApiResponse,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import { resolveGoldPrice } from '../../utils/documentEngine';
import type { MemberSubTab } from '../TeamMembersView';

interface MemberDiagnosticsSectionProps {
  language: LanguageCode;
  activeMember: TeamMemberOwner;
  workspaceData: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  memberDiagnostics: RobotDiagnosticItem[];
  memberTasks: ProjectTask[];
  onShuffleOrphans: () => void;
  onToggleResolveAlarm: (id: string) => void;
  onUpdateDecisions: (patch: Partial<ProjectDecisions>) => void;
  onUpdateStudioConfig: (patch: Partial<StudioConfig>) => void;
  onSaveGoldOverrides: (next: Record<number, number | null>) => void;
  onAddMemberNote: (member: TeamMemberOwner, note: Omit<MemberWrittenNote, 'id' | 'createdAt'>) => void;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onAddTask: (task: Omit<ProjectTask, 'id'>) => void;
  onDeleteTask: (id: string) => void;
  onReorderTask: (id: string, direction: 'up' | 'down') => void;
  onAskAiTask: (task: ProjectTask) => void;
  onPrepareCsvUpload: (mode: MemberCustomSeries['applyMode'], unit?: string) => void;
  onChangeSubTab: (sub: MemberSubTab) => void;
}

export const MemberDiagnosticsSection: React.FC<MemberDiagnosticsSectionProps> = React.memo(
  ({
    language,
    activeMember,
    workspaceData,
    decisions,
    manualGoldOverrides,
    studioConfig,
    memberData,
    memberDiagnostics,
    memberTasks,
    onShuffleOrphans,
    onToggleResolveAlarm,
    onUpdateDecisions,
    onUpdateStudioConfig,
    onSaveGoldOverrides,
    onAddMemberNote,
    onUpdateTaskStatus,
    onAddTask,
    onDeleteTask,
    onReorderTask,
    onAskAiTask,
    onPrepareCsvUpload,
    onChangeSubTab,
  }) => {
    const t = TRANSLATIONS[language];
    const memberInfo = t.roster[activeMember];

    const [newTitle, setNewTitle] = useState('');
    const [newDesc, setNewDesc] = useState('');
    const [newPhase, setNewPhase] = useState<TaskPhase>('extensions');
    const [expandedFixId, setExpandedFixId] = useState<string | null>(null);
    const [inlineGoldYear, setInlineGoldYear] = useState<number>(2025);
    const [inlineGoldVal, setInlineGoldVal] = useState<string>('');

    const statusBadge: Record<
      TaskStatus,
      { label: string; cls: string; Icon: React.ComponentType<{ className?: string }> }
    > = {
      todo: {
        label: language === 'fr' ? 'À faire' : language === 'zh' ? '待办' : 'To do',
        cls: 'bg-stone-300 text-stone-900 border-stone-500',
        Icon: Circle,
      },
      in_progress: {
        label: language === 'fr' ? 'En cours' : language === 'zh' ? '进行中' : 'In progress',
        cls: 'bg-orange-200 text-orange-950 border-orange-500',
        Icon: Clock,
      },
      done: {
        label: language === 'fr' ? 'Validé' : language === 'zh' ? '已完成' : 'Done',
        cls: 'bg-emerald-200 text-emerald-950 border-emerald-600',
        Icon: CheckCircle2,
      },
      blocked: {
        label: language === 'fr' ? 'Bloqué' : language === 'zh' ? '受阻' : 'Blocked',
        cls: 'bg-red-200 text-red-950 border-red-600',
        Icon: PauseCircle,
      },
    };

    const handleQuickAddTask = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTitle.trim()) return;
      onAddTask({
        phase: newPhase,
        title: newTitle.trim(),
        description: newDesc.trim() || `${memberInfo.name} — ${memberInfo.part}`,
        owner: activeMember,
        status: 'todo',
        targetTab: 'team',
        actionLabel: memberInfo.action,
        isCustom: true,
      });
      setNewTitle('');
      setNewDesc('');
    };

    return (
      <>
        <section className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-stone-800 text-stone-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-orange-400" />
              <h3 className="text-sm font-bold text-orange-200">
                {t.team.robotNeedsHeading} {memberInfo.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={onShuffleOrphans}
              className="px-2.5 py-1 text-[11px] font-bold bg-stone-700 text-orange-200 rounded-md hover:bg-stone-600 flex items-center gap-1"
            >
              <Shuffle className="w-3 h-3 text-orange-400" />
              <span>{t.home.shuffleOrphansBtn}</span>
            </button>
          </div>

          <div className="p-5 space-y-4">
            {memberDiagnostics.map((diag) => {
              const title =
                language === 'fr' ? diag.titleFr : language === 'zh' ? diag.titleZh : diag.titleEn;
              const reason =
                language === 'fr'
                  ? diag.reasonFr
                  : language === 'zh'
                  ? diag.reasonZh
                  : diag.reasonEn;
              const robotDid =
                language === 'fr'
                  ? diag.robotDidFr
                  : language === 'zh'
                  ? diag.robotDidZh
                  : diag.robotDidEn;

              return (
                <div
                  key={diag.id}
                  className={`p-4 rounded-xl border-2 space-y-3 ${
                    diag.resolved
                      ? 'bg-emerald-200/50 border-emerald-600'
                      : 'bg-orange-200/75 border-orange-500'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 font-bold text-sm text-stone-950">
                      {diag.resolved ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-orange-800 shrink-0" />
                      )}
                      <span>{title}</span>
                      {diag.isRandomlyAssigned && (
                        <span className="px-2 py-0.5 rounded bg-orange-600 text-white text-[10px] font-bold">
                          {t.home.randomlyAssignedBadge}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (diag.owner === 'via') {
                            onPrepareCsvUpload('gold_override', 'USD/oz');
                          } else if (diag.owner === 'ethan') {
                            onPrepareCsvUpload('ma_deals', 'Deals');
                          } else {
                            onPrepareCsvUpload('supplemental_chart');
                          }
                          onChangeSubTab('add_data');
                        }}
                        className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{t.home.importCsvBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFixId((prev) => (prev === diag.id ? null : diag.id))
                        }
                        className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1"
                      >
                        <span>{t.home.fixHereBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleResolveAlarm(diag.id)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
                          diag.resolved
                            ? 'bg-[#f2e4d8] border-stone-500 text-stone-900'
                            : 'bg-emerald-700 border-emerald-800 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {diag.resolved ? t.alarms.reopenBtn : t.alarms.verifyBtn}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-[#e6dad1] border border-stone-400">
                      <div className="font-bold text-stone-950">{t.team.robotAutoDoneHeading}</div>
                      <p className="text-stone-800 mt-1 leading-relaxed">{robotDid}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-[#f2e4d8] border border-orange-400">
                      <div className="font-bold text-orange-950">{t.home.robotNeedsTitle}</div>
                      <p className="text-stone-800 mt-1 leading-relaxed">{reason}</p>
                    </div>
                  </div>

                  {expandedFixId === diag.id && (
                    <div className="p-3.5 rounded-xl bg-stone-800 text-stone-100 border border-orange-500 space-y-2.5 text-xs">
                      {diag.id === 'alarm-oecd-short-sample' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-orange-200">
                            Active source:{' '}
                            {decisions.primaryOfdiSource === 'worldbank'
                              ? 'World Bank (19y)'
                              : 'OECD (13y)'}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateDecisions({ primaryOfdiSource: 'worldbank' });
                                if (!diag.resolved) onToggleResolveAlarm(diag.id);
                              }}
                              className="px-3 py-1.5 rounded-lg font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              World Bank (2007–2025)
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateDecisions({ primaryOfdiSource: 'oecd' })}
                              className="px-3 py-1.5 rounded-lg font-bold bg-stone-700 text-stone-100 hover:bg-stone-600"
                            >
                              OECD (2013–2025)
                            </button>
                          </div>
                        </div>
                      )}

                      {diag.id === 'alarm-dead-csv-branches' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-stone-200">
                            Germany Mining has 4 confidential years (2016, 2019, 2021, 2023).
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onAddMemberNote('luca', {
                                  title: 'Germany Mining Exclusion Confirmed',
                                  content:
                                    'Confirmed: Germany Mining OFDI is excluded cleanly due to 4 OECD confidential years without artificial interpolation.',
                                  includeInPaper: true,
                                });
                                if (!diag.resolved) onToggleResolveAlarm(diag.id);
                              }}
                              className="px-3 py-1.5 rounded-lg font-bold bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              Confirm Exclusion & Add to Paper
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeSubTab('add_data')}
                              className="px-3 py-1.5 rounded-lg font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              {t.home.importCsvBtn}
                            </button>
                          </div>
                        </div>
                      )}

                      {diag.id === 'alarm-de-ma-2023-partial' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-stone-200">
                            DE M&A Window:{' '}
                            <strong className="text-orange-300">
                              {studioConfig.excludePartial2023Ma
                                ? '2008–2022 (2023 excluded)'
                                : '2008–2023 (partial included)'}
                            </strong>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateStudioConfig({
                                  excludePartial2023Ma: !studioConfig.excludePartial2023Ma,
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              {studioConfig.excludePartial2023Ma
                                ? 'Include 2023'
                                : 'Exclude 2023 (Safe)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeSubTab('add_data')}
                              className="px-3 py-1.5 rounded-lg font-bold bg-stone-700 text-orange-200 hover:bg-stone-600"
                            >
                              {t.home.importCsvBtn}
                            </button>
                          </div>
                        </div>
                      )}

                      {(diag.id === 'alarm-gold-missing' ||
                        diag.id === 'alarm-gold-june2025-shift') && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-orange-200">Gold ($/oz):</span>
                            <select
                              value={inlineGoldYear}
                              onChange={(e) => setInlineGoldYear(Number(e.target.value))}
                              className="px-2 py-1 rounded bg-stone-700 text-white border border-stone-500"
                            >
                              {(workspaceData?.years ?? [2023, 2024, 2025]).map((yr) => (
                                <option key={yr} value={yr}>
                                  {yr}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              step="0.01"
                              value={inlineGoldVal}
                              onChange={(e) => setInlineGoldVal(e.target.value)}
                              placeholder={String(
                                resolveGoldPrice(
                                  workspaceData,
                                  manualGoldOverrides,
                                  inlineGoldYear,
                                  memberData
                                )?.toFixed(2) ?? '3120.00'
                              )}
                              className="w-28 px-2 py-1 rounded bg-stone-700 text-white border border-stone-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const num = Number(inlineGoldVal);
                                if (Number.isFinite(num) && num > 0) {
                                  onSaveGoldOverrides({
                                    ...manualGoldOverrides,
                                    [inlineGoldYear]: num,
                                  });
                                  setInlineGoldVal('');
                                }
                              }}
                              className="px-3 py-1 rounded font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              Save Gold {inlineGoldYear}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (!diag.resolved) onToggleResolveAlarm(diag.id);
                            }}
                            className="px-3 py-1.5 rounded-lg font-bold bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            {t.alarms.verifyBtn}
                          </button>
                        </div>
                      )}

                      {diag.id === 'orphan-jpn-ma' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-stone-200">
                            Japan M&A BCG file is unreadable. Confirm focusing M&A regressions on
                            Germany (2008–2022) or upload a Japan CSV.
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onAddMemberNote(diag.owner, {
                                  title: 'Japan M&A Exclusion Note',
                                  content:
                                    'Japan outbound M&A Drive PDF/CSV was unreadable; M&A empirical analysis strictly covers audited Germany annual series (2008–2022).',
                                  includeInPaper: true,
                                });
                                if (!diag.resolved) onToggleResolveAlarm(diag.id);
                              }}
                              className="px-3 py-1.5 rounded-lg font-bold bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              Confirm DE M&A Only & Note
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeSubTab('add_data')}
                              className="px-3 py-1.5 rounded-lg font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              {t.home.importCsvBtn}
                            </button>
                          </div>
                        </div>
                      )}

                      {diag.id === 'orphan-agnico-ma' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-stone-200">
                            Agnico Eagle sheet contained no deal values. Add qualitative Chapter 5
                            note or upload deal counts CSV.
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onAddMemberNote(diag.owner, {
                                  title: 'Canadian Gold Miners (Agnico & Barrick) Scope',
                                  content:
                                    'Canadian mining M&A firms (Barrick Gold, Agnico Eagle) are discussed qualitatively as capital-market valuation & equity-funded acquisition transmission mechanisms (Mishkin Ch. 7), avoiding fabricated deal tables.',
                                  includeInPaper: true,
                                });
                                if (!diag.resolved) onToggleResolveAlarm(diag.id);
                              }}
                              className="px-3 py-1.5 rounded-lg font-bold bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              Confirm Ch. 5 Note & Resolve
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeSubTab('add_data')}
                              className="px-3 py-1.5 rounded-lg font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              {t.home.importCsvBtn}
                            </button>
                          </div>
                        </div>
                      )}

                      {diag.id === 'orphan-eu-sectoral' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-stone-200">
                            OECD sectoral CSV covers CAN, USA, DEU, JPN only (no FRA/GBR/ITA).
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onAddMemberNote(diag.owner, {
                                  title: 'Sectoral Scope Confirmation (CAN/USA/JPN)',
                                  content:
                                    'Confirmed: Sectoral Mining vs. Manufacturing OFDI comparison covers Canada, USA, and Japan without extrapolating missing France/UK/Italy series.',
                                  includeInPaper: true,
                                });
                                if (!diag.resolved) onToggleResolveAlarm(diag.id);
                              }}
                              className="px-3 py-1.5 rounded-lg font-bold bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              Confirm CAN/USA/JPN & Note
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeSubTab('add_data')}
                              className="px-3 py-1.5 rounded-lg font-bold bg-orange-600 text-white hover:bg-orange-700"
                            >
                              {t.home.importCsvBtn}
                            </button>
                          </div>
                        </div>
                      )}

                      {diag.id === 'orphan-shandong-topic' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-stone-200">
                            Prof. Chang Check: 2-variable topic approved, single electronic paper
                            submission, and English oral defense on the 16th of final week.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onAddMemberNote(diag.owner, {
                                title: 'Prof. Dongfeng Chang Rubric Confirmed',
                                content:
                                  'Shandong Finance course alignment confirmed: 2-variable empirical design (Gold -> G7 OFDI), Course Ch. 4/6/7/13/18 theoretical links, single final file submission, English slides & defense on the 16th.',
                                includeInPaper: true,
                              });
                              if (!diag.resolved) onToggleResolveAlarm(diag.id);
                            }}
                            className="px-3 py-1.5 rounded-lg font-bold bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            Confirm Rubric & Resolve
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-stone-800 text-stone-100 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-orange-200">
              {memberInfo.name} · {memberTasks.length} {t.team.quests}
            </h3>
          </div>

          <form
            onSubmit={handleQuickAddTask}
            className="px-5 py-3.5 bg-[#ddcfc4] border-b border-stone-400 grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
          >
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={`${t.home.addTaskBtn} (${memberInfo.name})...`}
              className="md:col-span-5 px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="..."
              className="md:col-span-4 px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
            />
            <select
              value={newPhase}
              onChange={(e) => setNewPhase(e.target.value as TaskPhase)}
              className="md:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
            >
              <option value="cadrage">1. Setup</option>
              <option value="collecte">2. CSV / Excel</option>
              <option value="econometrie">3. ARDL</option>
              <option value="extensions">4. Sectors / M&A</option>
              <option value="redaction">5. PPT / Paper</option>
            </select>
            <button
              type="submit"
              className="md:col-span-1 px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>OK</span>
            </button>
          </form>

          <div className="divide-y divide-stone-400">
            {memberTasks.map((tk) => {
              const st = statusBadge[tk.status];
              const StIcon = st.Icon;
              const isDone = tk.status === 'done';
              return (
                <div
                  key={tk.id}
                  className={`p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${
                    isDone ? 'bg-emerald-200/40' : 'bg-[#f2e4d8]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onUpdateTaskStatus(tk.id, isDone ? 'todo' : 'done')}
                      className={`mt-0.5 px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 shrink-0 ${st.cls}`}
                    >
                      <StIcon className="w-3.5 h-3.5" />
                      <span>{st.label}</span>
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-bold ${
                          isDone ? 'line-through text-stone-600' : 'text-stone-950'
                        }`}
                      >
                        {tk.title}
                      </div>
                      <p className="text-xs text-stone-800 mt-0.5 leading-relaxed">
                        {tk.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReorderTask(tk.id, 'up')}
                      className="p-1.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-800 hover:bg-orange-200"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderTask(tk.id, 'down')}
                      className="p-1.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-800 hover:bg-orange-200"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskAiTask(tk)}
                      className="px-2.5 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1"
                    >
                      <Bot className="w-3.5 h-3.5 text-orange-400" />
                      <span>Bot AI</span>
                    </button>
                    {tk.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteTask(tk.id)}
                        className="p-1.5 text-stone-600 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </>
    );
  }
);
