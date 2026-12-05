import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  PauseCircle,
  Plus,
  Presentation,
  Puzzle,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  CoreAnalysisValidationMap,
  LanguageCode,
  MemberDataMap,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  ResearchAlarm,
  StudioConfig,
  TaskPhase,
  TaskStatus,
  TeamMemberOwner,
  UiMode,
  WorkspaceApiResponse,
  WorkspaceTab,
} from '../types/research';
import { TRANSLATIONS } from '../i18n/translations';
import {
  computeStudioSnapshot,
  downloadPaperAsWordDoc,
  downloadPresentationPptx,
  triggerDownloadMasterCsv,
} from '../utils/documentEngine';
import { buildRobotDiagnostics } from '../utils/robotEngine';
import type { MemberSubTab } from './TeamMembersView';

interface ControlCenterViewProps {
  language: LanguageCode;
  uiMode: UiMode;
  tasks: ProjectTask[];
  alarms: ResearchAlarm[];
  resolvedAlarmIds: string[];
  decisions: ProjectDecisions;
  workspaceData: WorkspaceApiResponse | null;
  manualGoldOverrides: Record<number, number | null>;
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  orphanAssignments: OrphanAssignmentMap;
  coreAnalysisValidated: CoreAnalysisValidationMap;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onUpdateTaskOwner: (id: string, owner: TeamMemberOwner) => void;
  onAddTask: (task: Omit<ProjectTask, 'id'>) => void;
  onDeleteTask: (id: string) => void;
  onReorderTask: (id: string, direction: 'up' | 'down') => void;
  onCompleteMemberQuest: (member: TeamMemberOwner | 'all') => void;
  onShuffleOrphans: () => void;
  onUpdateDecisions: (patch: Partial<ProjectDecisions>) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenMemberTab: (member: TeamMemberOwner, subTab?: MemberSubTab) => void;
  onAskAiTask: (task: ProjectTask) => void;
  onOpenAssistant: (prompt?: string) => void;
}

export const ControlCenterView: React.FC<ControlCenterViewProps> = ({
  language,
  uiMode,
  tasks,
  alarms,
  resolvedAlarmIds,
  decisions,
  workspaceData,
  manualGoldOverrides,
  studioConfig,
  memberData,
  orphanAssignments,
  coreAnalysisValidated,
  onUpdateTaskStatus,
  onUpdateTaskOwner,
  onAddTask,
  onDeleteTask,
  onReorderTask,
  onCompleteMemberQuest,
  onShuffleOrphans,
  onUpdateDecisions,
  onNavigate,
  onOpenMemberTab,
  onAskAiTask,
  onOpenAssistant,
}) => {
  const t = TRANSLATIONS[language];

  const [phaseFilter, setPhaseFilter] = useState<TaskPhase | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [ownerFilter, setOwnerFilter] = useState<TeamMemberOwner | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPhase, setNewPhase] = useState<TaskPhase>('extensions');
  const [newOwner, setNewOwner] = useState<TeamMemberOwner>('ethan');
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const snapshot = useMemo(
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
    [
      workspaceData,
      decisions,
      manualGoldOverrides,
      tasks,
      studioConfig,
      memberData,
      coreAnalysisValidated,
    ]
  );

  const diagnostics = useMemo(
    () =>
      buildRobotDiagnostics(
        workspaceData,
        decisions,
        manualGoldOverrides,
        memberData,
        resolvedAlarmIds,
        studioConfig,
        orphanAssignments
      ),
    [
      workspaceData,
      decisions,
      manualGoldOverrides,
      memberData,
      resolvedAlarmIds,
      studioConfig,
      orphanAssignments,
    ]
  );

  const doneCount = tasks.filter((tk) => tk.status === 'done').length;
  const unresolvedCritical = alarms.filter((a) => !a.isResolved && a.severity === 'critical').length;
  const unresolvedWarnings = alarms.filter((a) => !a.isResolved && a.severity === 'warning').length;
  const activeAlarmTotal = unresolvedCritical + unresolvedWarnings;

  const wbOk = workspaceData?.external.worldBank.status === 'ok';
  const goldOk = workspaceData?.external.gold.status === 'ok';

  const phaseLabels: Record<TaskPhase | 'all', string> = {
    all: t.alarms.all,
    cadrage: '1. Setup',
    collecte: '2. Excel / CSV',
    econometrie: '3. ARDL',
    extensions: '4. Sectors / M&A',
    redaction: '5. PPT & Paper',
  };

  const statusMeta: Record<
    TaskStatus,
    { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    todo: {
      label: language === 'fr' ? 'À faire' : language === 'zh' ? '待办' : 'To do',
      colorClass: 'text-stone-700',
      Icon: Circle,
    },
    in_progress: {
      label: language === 'fr' ? 'En cours' : language === 'zh' ? '进行中' : 'In progress',
      colorClass: 'text-orange-800',
      Icon: Clock,
    },
    done: {
      label: language === 'fr' ? 'Fait !' : language === 'zh' ? '已完成' : 'Done',
      colorClass: 'text-emerald-800',
      Icon: CheckCircle2,
    },
    blocked: {
      label: language === 'fr' ? 'Bloqué' : language === 'zh' ? '受阻' : 'Blocked',
      colorClass: 'text-red-800',
      Icon: PauseCircle,
    },
  };

  const filteredTasks = tasks.filter((tk) => {
    if (phaseFilter !== 'all' && tk.phase !== phaseFilter) return false;
    if (statusFilter !== 'all' && tk.status !== statusFilter) return false;
    if (ownerFilter !== 'all' && tk.owner !== ownerFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (!tk.title.toLowerCase().includes(q) && !tk.description.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask({
      phase: newPhase,
      title: newTitle.trim(),
      description: newDesc.trim() || t.roster[newOwner].part,
      owner: newOwner,
      status: 'todo',
      isCustom: true,
    });
    setNewTitle('');
    setNewDesc('');
    setShowNewForm(false);
  };

  const handleOneClickPptx = async () => {
    await downloadPresentationPptx(
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language
    );
    setExportMsg('PowerPoint (.pptx) ready!');
    setTimeout(() => setExportMsg(null), 3000);
  };

  const handleOneClickPaper = () => {
    downloadPaperAsWordDoc(
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language
    );
    setExportMsg('Word Paper (.doc) downloaded!');
    setTimeout(() => setExportMsg(null), 3000);
  };

  const handleOneClickBundle = async () => {
    await downloadPresentationPptx(
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language
    );
    downloadPaperAsWordDoc(
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language
    );
    if (workspaceData) {
      triggerDownloadMasterCsv(workspaceData, decisions, manualGoldOverrides, memberData);
    }
    setExportMsg('PPTX + Word (.doc) + CSV downloaded!');
    setTimeout(() => setExportMsg(null), 3500);
  };

  const folderCards: Array<{
    tab: WorkspaceTab;
    num: string;
    title: string;
    desc: string;
    stat: string;
    tabColor: string;
    bodyBg: string;
    border: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      tab: 'team',
      num: t.folders.team.num,
      title: t.folders.team.label,
      desc: t.team.headerTitle,
      stat: `${snapshot.overallPct}% · +${snapshot.customEnrichmentCount}`,
      tabColor: 'bg-orange-600 text-white',
      bodyBg: 'bg-orange-200/80 hover:bg-orange-200',
      border: 'border-orange-500',
      Icon: Users,
    },
    {
      tab: 'alarms',
      num: t.folders.alarms.num,
      title: t.folders.alarms.label,
      desc: t.alarms.sub,
      stat: `${activeAlarmTotal} ${t.alarms.active}`,
      tabColor: 'bg-stone-700 text-orange-200',
      bodyBg: 'bg-[#f2e4d8] hover:bg-orange-100',
      border: 'border-stone-500',
      Icon: ShieldAlert,
    },
    {
      tab: 'datalab',
      num: t.folders.datalab.num,
      title: t.folders.datalab.label,
      desc: t.datalab.sub,
      stat: wbOk && goldOk ? '19/19 yrs' : 'Partial',
      tabColor: 'bg-orange-600 text-white',
      bodyBg: 'bg-orange-100 hover:bg-orange-200/80',
      border: 'border-orange-500',
      Icon: FileSpreadsheet,
    },
    {
      tab: 'econometrics',
      num: t.folders.econometrics.num,
      title: t.folders.econometrics.label,
      desc: t.econometrics.sub,
      stat: `${snapshot.predictiveCountries.length}/7 Granger`,
      tabColor: 'bg-stone-700 text-orange-200',
      bodyBg: 'bg-[#f2e4d8] hover:bg-orange-100',
      border: 'border-stone-500',
      Icon: BarChart3,
    },
    {
      tab: 'extensions',
      num: t.folders.extensions.num,
      title: t.folders.extensions.label,
      desc: t.extensions.sub,
      stat: 'Luca + Ethan',
      tabColor: 'bg-orange-600 text-white',
      bodyBg: 'bg-orange-200/70 hover:bg-orange-200',
      border: 'border-orange-500',
      Icon: Layers,
    },
    {
      tab: 'defense',
      num: t.folders.defense.num,
      title: t.folders.defense.label,
      desc: t.defense.sub,
      stat: `10+${snapshot.customEnrichmentCount > 0 ? ' Bonus' : ''} Slides`,
      tabColor: 'bg-stone-700 text-orange-200',
      bodyBg: 'bg-[#f2e4d8] hover:bg-orange-100',
      border: 'border-stone-500',
      Icon: BookOpen,
    },
  ];

  const isFuturistic = uiMode === 'futuristic';

  return (
    <div className="space-y-7">
      {/* 1. MEMBER FOLDERS FIRST — PRIMARY WORKSPACE ENTRY */}
      <section className="bg-orange-200 border-2 border-orange-500 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-stone-800 text-orange-200 px-3 py-1 rounded-md">
              <FolderOpen className="w-4 h-4 text-orange-400" />
              <span>
                {t.home.robotBadge} · {snapshot.overallPct}%
              </span>
            </div>
            <h1 className="text-xl font-bold text-stone-950">{t.home.memberFoldersTitle}</h1>
            <p className="text-xs text-stone-800 max-w-3xl leading-relaxed">
              {t.home.memberFoldersSub}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onShuffleOrphans}
              className="px-3 py-2 text-xs font-bold bg-[#f2e4d8] border-2 border-stone-500 text-stone-950 rounded-lg hover:bg-orange-100 flex items-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5 text-orange-700" />
              <span>{t.home.shuffleOrphansBtn}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenAssistant(
                  'Explique-moi simplement les quêtes et ce que chaque membre doit vérifier dans son dossier.'
                )
              }
              className="px-3 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
            >
              <Bot className="w-3.5 h-3.5 text-orange-400" />
              <span>Bot AI</span>
            </button>
          </div>
        </div>

        {/* 5 Visual Folder Cards (OnO, Luca, Ethan, Mia, Groupe) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {snapshot.puzzlePieces.map((piece) => {
            const rosterInfo = t.roster[piece.owner];
            const isEthan = piece.owner === 'ethan';
            const customCount =
              (memberData[piece.owner]?.datasets.length ?? 0) +
              (memberData[piece.owner]?.notes.length ?? 0);
            const randomCount = diagnostics.filter(
              (d) => d.owner === piece.owner && d.isRandomlyAssigned && !d.resolved
            ).length;

            return (
              <div
                key={piece.owner}
                className={`flex flex-col ${isFuturistic ? 'futuristic-folder-tab' : ''}`}
              >
                {/* Folder Ear Tab */}
                <div className="flex items-center justify-between pr-2">
                  <button
                    type="button"
                    onClick={() => onOpenMemberTab(piece.owner, 'robot_tasks')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg text-[11px] font-bold border-2 border-b-0 ${
                      piece.isComplete
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : isEthan
                        ? 'bg-orange-600 text-white border-orange-700'
                        : 'bg-stone-800 text-orange-200 border-stone-800'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>{rosterInfo.name}</span>
                  </button>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono tabular-nums ${
                      piece.isComplete ? 'bg-emerald-700 text-white' : 'bg-stone-800 text-orange-200'
                    }`}
                  >
                    {piece.isComplete ? t.home.lockedBadge : `${piece.pct}%`}
                  </span>
                </div>

                {/* Folder Body */}
                <div
                  className={`flex-1 rounded-b-xl rounded-tr-xl p-3.5 border-2 flex flex-col justify-between transition-colors ${
                    piece.isComplete
                      ? 'bg-emerald-200/75 border-emerald-600'
                      : isEthan
                      ? 'bg-[#f2e4d8] border-orange-600'
                      : 'bg-[#f2e4d8] border-stone-500'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-orange-900">{rosterInfo.part}</div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded bg-[#e6dad1] border border-stone-400 text-stone-900 font-mono tabular-nums">
                        {piece.doneTasks}/{piece.totalTasks} {t.team.quests}
                      </span>
                      {customCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-orange-200 border border-orange-500 text-orange-950 font-mono tabular-nums">
                          +{customCount} CSV
                        </span>
                      )}
                      {randomCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-stone-800 text-orange-200">
                          +{randomCount} {t.home.randomlyAssignedBadge}
                        </span>
                      )}
                    </div>

                    {/* Robot Analysis Validation Status */}
                    <div
                      className={`text-[11px] font-bold px-2 py-1 rounded-md border ${
                        piece.pendingAnalysesCount > 0
                          ? 'bg-orange-200/80 border-orange-500 text-orange-950'
                          : 'bg-emerald-200/70 border-emerald-600 text-emerald-950'
                      }`}
                    >
                      {piece.pendingAnalysesCount > 0
                        ? `${piece.pendingAnalysesCount} ${t.home.pendingAnalysesLabel}`
                        : t.home.allAnalysesValid}
                    </div>

                    <div className="w-full h-2 bg-[#ddcfc4] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          piece.isComplete ? 'bg-emerald-700' : 'bg-orange-600'
                        }`}
                        style={{ width: `${piece.pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 mt-3 pt-2.5 border-t border-stone-400/60">
                    <button
                      type="button"
                      onClick={() => onOpenMemberTab(piece.owner, 'robot_tasks')}
                      className="px-2 py-1 text-[11px] font-bold bg-stone-800 text-orange-200 rounded hover:bg-stone-700"
                    >
                      {t.home.openMemberFolder}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenMemberTab(piece.owner, 'add_data')}
                        className="px-2 py-1 text-[10px] font-bold bg-[#e6dad1] border border-stone-500 text-stone-950 rounded hover:bg-orange-100"
                      >
                        {t.home.addCsvShort}
                      </button>
                      {!piece.isComplete && (
                        <button
                          type="button"
                          onClick={() => onCompleteMemberQuest(piece.owner)}
                          className="px-2 py-1 text-[10px] font-bold bg-orange-600 text-white rounded hover:bg-orange-700"
                        >
                          {t.home.validateBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Downstream Flow Indicator: From Member Folders -> Robot Engine & All Deliverables */}
      <div className="bg-stone-800 text-stone-100 rounded-xl px-5 py-3.5 border-2 border-orange-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs">
          <ArrowDown className="w-4 h-4 text-orange-400 shrink-0" />
          <span className="font-bold text-orange-200">{t.home.downstreamTitle}</span>
        </div>
        <span className="text-[11px] text-stone-300">{t.home.downstreamArrow}</span>
      </div>

      {/* 2. ROBOT ENGINE & AUTOMATIC DELIVERABLES */}
      <section className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-orange-200 border border-orange-500 text-stone-950 px-3 py-1 rounded-md">
              <Puzzle className="w-4 h-4 text-orange-700" />
              <span>
                {doneCount} / {tasks.length} {t.home.questsLocked} · {snapshot.overallPct}%
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-950">{t.home.heroTitle}</h2>
            <p className="text-xs text-stone-800 max-w-3xl leading-relaxed">{t.home.heroDesc}</p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-1.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOneClickPptx()}
                className="px-3.5 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
              >
                <Presentation className="w-4 h-4" />
                <span>{t.home.btnPptx}</span>
              </button>
              <button
                type="button"
                onClick={handleOneClickPaper}
                className="px-3.5 py-2.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4 text-orange-400" />
                <span>{t.home.btnWord}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOneClickBundle()}
                className="px-4 py-2.5 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{t.home.btnAll}</span>
              </button>
            </div>
            <span className="text-[11px] font-semibold text-stone-800">
              {t.home.exportEnglishNote}
            </span>
          </div>
        </div>

        {/* Global Puzzle Progress Bar */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs font-bold text-stone-900 mb-1.5">
            <span>
              {doneCount} / {tasks.length} {t.home.questsLocked}
            </span>
            <span className="text-[11px] text-orange-950">
              {snapshot.allQuestsComplete ? t.home.puzzleDone : t.home.puzzleHint}
            </span>
          </div>
          <div className="w-full h-3.5 bg-[#e6dad1] border-2 border-stone-500 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                snapshot.allQuestsComplete ? 'bg-emerald-700' : 'bg-orange-600'
              }`}
              style={{ width: `${snapshot.overallPct}%` }}
            />
          </div>
        </div>

        {exportMsg && (
          <div className="p-3 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
            {exportMsg}
          </div>
        )}
      </section>

      {/* 3. Robot Automated vs Human Missing-Data Quests Panel (with Random Orphan Gaps) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-stone-400 pb-3">
            <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-orange-700" />
              <span>{t.home.robotDidTitle}</span>
            </h2>
            <button
              type="button"
              onClick={() =>
                onOpenAssistant(
                  'Explain what the Robot already calculated and what we still need to verify.'
                )
              }
              className="px-2.5 py-1 text-[11px] font-bold bg-stone-800 text-orange-200 rounded-md hover:bg-stone-700 flex items-center gap-1"
            >
              <Bot className="w-3.5 h-3.5 text-orange-400" />
              <span>Bot AI</span>
            </button>
          </div>
          <ul className="space-y-2 text-xs text-stone-800">
            {diagnostics.map((d) => (
              <li key={d.id} className="p-2.5 rounded-lg bg-[#e6dad1] border border-stone-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-orange-900">{t.roster[d.owner].name}</span>
                  {d.isRandomlyAssigned && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-800 text-orange-200">
                      {t.home.randomlyAssignedBadge}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 leading-relaxed">
                  {language === 'fr' ? d.robotDidFr : language === 'zh' ? d.robotDidZh : d.robotDidEn}
                </div>
              </li>
            ))}
          </ul>
          {!snapshot.allQuestsComplete && (
            <button
              type="button"
              onClick={() => onCompleteMemberQuest('all')}
              className="w-full px-3.5 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.home.validateAllBtn}</span>
            </button>
          )}
        </div>

        <div className="lg:col-span-7 bg-[#f2e4d8] border-2 border-orange-500 rounded-xl p-5 space-y-3">
          <div className="border-b border-stone-400 pb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-orange-700" />
              <span>{t.home.robotNeedsTitle}</span>
            </h2>
            <button
              type="button"
              onClick={onShuffleOrphans}
              className="px-2.5 py-1 text-[11px] font-bold bg-[#e6dad1] border border-stone-500 text-stone-900 rounded-md hover:bg-orange-200 flex items-center gap-1"
            >
              <Shuffle className="w-3 h-3 text-orange-700" />
              <span>{t.home.shuffleOrphansBtn}</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {diagnostics.map((d) => (
              <div
                key={d.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs ${
                  d.resolved
                    ? 'bg-emerald-200/45 border-emerald-600'
                    : 'bg-orange-200/75 border-orange-500'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-stone-800 text-orange-200 font-bold text-[10px]">
                      {t.roster[d.owner].name}
                    </span>
                    {d.isRandomlyAssigned && (
                      <span className="px-2 py-0.5 rounded bg-orange-600 text-white font-bold text-[10px]">
                        {t.home.randomlyAssignedBadge}
                      </span>
                    )}
                    <span className="font-bold text-stone-950">
                      {language === 'fr' ? d.titleFr : language === 'zh' ? d.titleZh : d.titleEn}
                    </span>
                  </div>
                  <p className="text-stone-800 mt-1 leading-relaxed">
                    {language === 'fr' ? d.reasonFr : language === 'zh' ? d.reasonZh : d.reasonEn}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenMemberTab(d.owner, 'add_data')}
                    className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t.home.importCsvBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMemberTab(d.owner, 'robot_tasks')}
                    className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>{t.home.fixHereBtn}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Visual Project Folders Grid (Downstream Tool Folders) */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-orange-700" />
            <span>{t.home.openFolderHeading}</span>
          </h2>
          <p className="text-xs text-stone-700 mt-0.5">{t.home.openFolderSub}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {folderCards.map((fc) => {
            const Icon = fc.Icon;
            return (
              <button
                key={fc.tab}
                type="button"
                onClick={() => onNavigate(fc.tab)}
                className={`text-left group focus:outline-none ${
                  isFuturistic ? 'futuristic-folder-tab' : ''
                }`}
              >
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg text-[11px] font-bold border-2 border-b-0 ${fc.border} ${fc.tabColor}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{fc.num}</span>
                </div>
                <div
                  className={`p-4 rounded-b-xl rounded-tr-xl border-2 ${fc.border} ${fc.bodyBg} transition-colors h-[138px] flex flex-col justify-between`}
                >
                  <div>
                    <div className="text-sm font-bold text-stone-950 group-hover:text-orange-800 transition-colors">
                      {fc.title}
                    </div>
                    <p className="text-xs text-stone-700 mt-1.5 leading-relaxed line-clamp-2">
                      {fc.desc}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-stone-400/70 text-xs font-bold text-stone-900">
                    <span className="truncate font-mono tabular-nums text-[11px]">{fc.stat}</span>
                    <ArrowRight className="w-4 h-4 text-orange-700 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. 3 Quick Engine Settings */}
      <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-6">
        <div className="pb-4 border-b border-stone-400 flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-orange-700" />
          <div>
            <h2 className="text-base font-bold text-stone-950">{t.home.settingsHeading}</h2>
            <p className="text-xs text-stone-700">{t.home.settingsSub}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-5">
          <div>
            <div className="text-xs font-bold text-stone-900 mb-2">
              1. {t.roster.ono.name} · {t.roster.ono.part}
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onUpdateDecisions({ primaryOfdiSource: 'worldbank' })}
                className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                  decisions.primaryOfdiSource === 'worldbank'
                    ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                    : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                }`}
              >
                <div>World Bank (2007–2025 · 19y)</div>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDecisions({ primaryOfdiSource: 'oecd' })}
                className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                  decisions.primaryOfdiSource === 'oecd'
                    ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                    : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                }`}
              >
                <div>OECD CSV (2013–2025 · 13y)</div>
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-stone-900 mb-2">
              2. {t.roster.luca.name} & {t.roster.ethan.name}
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onUpdateDecisions({ scopeMode: 'fast_track' })}
                className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                  decisions.scopeMode === 'fast_track'
                    ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                    : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                }`}
              >
                <div>G7 + Mining/Mfg + DE M&A (Recommended)</div>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDecisions({ scopeMode: 'g7_only' })}
                className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                  decisions.scopeMode === 'g7_only'
                    ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                    : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                }`}
              >
                <div>G7 Core Only</div>
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-stone-900 mb-2">
              3. {t.roster.via.name} · Macro / FX
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onUpdateDecisions({ fxControlMode: 'common_macro' })}
                className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                  decisions.fxControlMode === 'common_macro'
                    ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                    : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                }`}
              >
                <div>US Real Rate DFII10 (Recommended)</div>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDecisions({ fxControlMode: 'bilateral_fx' })}
                className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                  decisions.fxControlMode === 'bilateral_fx'
                    ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                    : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                }`}
              >
                <div>Bilateral FX (1/DEXUSEU, 1/DEXUSUK)</div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Full Task Board */}
      <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b-2 border-stone-400 bg-stone-800 text-stone-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-orange-200">{t.home.tasksHeading}</h2>
            <p className="text-xs text-stone-300 mt-0.5">{t.home.tasksSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.home.searchPlaceholder}
              className="px-3 py-1.5 text-xs border-2 border-stone-600 rounded-lg bg-stone-700 text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-orange-500"
            />
            <button
              type="button"
              onClick={() => setShowNewForm((s) => !s)}
              className="px-3.5 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.home.addTaskBtn}</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-3 border-b border-stone-400 bg-[#ddcfc4] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(phaseLabels) as Array<TaskPhase | 'all'>).map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => setPhaseFilter(ph)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    phaseFilter === ph
                      ? 'bg-orange-600 text-white'
                      : 'bg-[#f2e4d8] border border-stone-400 text-stone-800 hover:bg-orange-200'
                  }`}
                >
                  {phaseLabels[ph]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'todo', 'in_progress', 'done', 'blocked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-stone-800 text-orange-200'
                      : 'bg-[#f2e4d8] border border-stone-400 text-stone-800 hover:bg-orange-200'
                  }`}
                >
                  {st === 'all' ? t.alarms.all : statusMeta[st].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-400/60">
            {(['all', 'ethan', 'ono', 'luca', 'via', 'groupe'] as const).map((ow) => (
              <button
                key={ow}
                type="button"
                onClick={() => setOwnerFilter(ow)}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  ownerFilter === ow
                    ? 'bg-orange-600 text-white'
                    : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-200'
                }`}
              >
                {ow === 'all' ? t.alarms.all : t.roster[ow].name}
              </button>
            ))}
          </div>
        </div>

        {showNewForm && (
          <form
            onSubmit={handleCreateTask}
            className="px-6 py-4 border-b border-stone-400 bg-orange-200/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.home.addTaskBtn}
                className="w-full px-3 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              />
            </div>
            <div className="md:col-span-4">
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="..."
                className="w-full px-3 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              />
            </div>
            <div className="md:col-span-2">
              <select
                value={newPhase}
                onChange={(e) => setNewPhase(e.target.value as TaskPhase)}
                className="w-full px-2.5 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              >
                <option value="cadrage">1. Setup</option>
                <option value="collecte">2. Excel</option>
                <option value="econometrie">3. ARDL</option>
                <option value="extensions">4. Sectors / M&A</option>
                <option value="redaction">5. PPT / Paper</option>
              </select>
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <select
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value as TeamMemberOwner)}
                className="w-full px-2 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              >
                {(['ethan', 'ono', 'luca', 'via', 'groupe'] as const).map((m) => (
                  <option key={m} value={m}>
                    {t.roster[m].name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700"
              >
                OK
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-stone-400">
          {filteredTasks.map((task) => {
            const meta = statusMeta[task.status];
            const StatusIcon = meta.Icon;
            const rowTint =
              task.status === 'done'
                ? 'bg-emerald-200/45'
                : task.status === 'in_progress'
                ? 'bg-orange-200/65'
                : task.status === 'blocked'
                ? 'bg-red-200/60'
                : 'bg-[#f2e4d8]';

            return (
              <div
                key={task.id}
                className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-orange-200/45 transition-colors ${rowTint}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-700">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                        task.owner === 'ethan'
                          ? 'bg-orange-600 text-white'
                          : 'bg-stone-800 text-orange-200'
                      }`}
                    >
                      {t.roster[task.owner].name}
                    </span>
                    <span className="font-bold text-orange-800">{phaseLabels[task.phase]}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-1 font-bold ${meta.colorClass}`}>
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                  <div
                    className={`text-sm font-bold mt-1 ${
                      task.status === 'done' ? 'text-stone-600 line-through' : 'text-stone-950'
                    }`}
                  >
                    {task.title}
                  </div>
                  <p className="text-xs text-stone-800 mt-1 max-w-3xl leading-relaxed">
                    {task.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onReorderTask(task.id, 'up')}
                    className="p-1.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-800 hover:bg-orange-200"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onReorderTask(task.id, 'down')}
                    className="p-1.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-800 hover:bg-orange-200"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <select
                    aria-label={`Owner for ${task.title}`}
                    value={task.owner}
                    onChange={(e) => onUpdateTaskOwner(task.id, e.target.value as TeamMemberOwner)}
                    className="px-2.5 py-1.5 text-xs font-medium border border-stone-500 rounded-lg bg-[#e6dad1] text-stone-900"
                  >
                    {(['ono', 'luca', 'ethan', 'via', 'groupe'] as const).map((m) => (
                      <option key={m} value={m}>
                        {t.roster[m].name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={`Status for ${task.title}`}
                    value={task.status}
                    onChange={(e) => onUpdateTaskStatus(task.id, e.target.value as TaskStatus)}
                    className="px-2.5 py-1.5 text-xs font-bold border border-stone-500 rounded-lg bg-[#e6dad1] text-stone-950"
                  >
                    <option value="todo">{statusMeta.todo.label}</option>
                    <option value="in_progress">{statusMeta.in_progress.label}</option>
                    <option value="done">{statusMeta.done.label}</option>
                    <option value="blocked">{statusMeta.blocked.label}</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => onAskAiTask(task)}
                    className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 transition-colors flex items-center gap-1.5"
                  >
                    <Bot className="w-3.5 h-3.5 text-orange-400" />
                    <span>Bot AI</span>
                  </button>

                  {task.targetTab && (
                    <button
                      type="button"
                      onClick={() => onNavigate(task.targetTab!)}
                      className="px-3.5 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
                    >
                      <span>{task.actionLabel || 'Open'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {task.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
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
    </div>
  );
};
