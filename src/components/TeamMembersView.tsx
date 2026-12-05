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
  FilePlus2,
  FileText,
  FolderOpen,
  PauseCircle,
  Plus,
  Presentation,
  Puzzle,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  CoreAnalysisValidationMap,
  CountryCode,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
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
import { COUNTRY_META } from '../data/projectBlueprint';
import { TRANSLATIONS } from '../i18n/translations';
import {
  computeCountryModel,
  computeStudioSnapshot,
  downloadPresentationPptx,
  getMemberSlideSpecs,
  resolveGoldPrice,
} from '../utils/documentEngine';
import {
  buildMemberRobotAnalysisSummary,
  buildRobotDiagnostics,
  parseCustomCsvOrText,
} from '../utils/robotEngine';
import { DualSeriesSvgChart } from './SvgCharts';
import { runCountryEconometrics } from '../utils/econometrics';

export type MemberSubTab = 'robot_tasks' | 'add_data' | 'curves_analysis' | 'my_slides';

interface TeamMembersViewProps {
  language: LanguageCode;
  uiMode: UiMode;
  tasks: ProjectTask[];
  alarms: ResearchAlarm[];
  resolvedAlarmIds: string[];
  workspaceData: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  orphanAssignments: OrphanAssignmentMap;
  coreAnalysisValidated: CoreAnalysisValidationMap;
  activeMember: TeamMemberOwner;
  activeSubTab: MemberSubTab;
  onChangeMember: (member: TeamMemberOwner) => void;
  onChangeSubTab: (sub: MemberSubTab) => void;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onAddTask: (task: Omit<ProjectTask, 'id'>) => void;
  onDeleteTask: (id: string) => void;
  onReorderTask: (id: string, direction: 'up' | 'down') => void;
  onCompleteMemberQuest: (member: TeamMemberOwner) => void;
  onToggleValidateCoreAnalysis: (member: TeamMemberOwner) => void;
  onToggleValidateDataset: (member: TeamMemberOwner, datasetId: string) => void;
  onShuffleOrphans: () => void;
  onToggleResolveAlarm: (id: string) => void;
  onUpdateDecisions: (patch: Partial<ProjectDecisions>) => void;
  onUpdateStudioConfig: (patch: Partial<StudioConfig>) => void;
  onSaveGoldOverrides: (next: Record<number, number | null>) => void;
  onAddMemberDataset: (
    member: TeamMemberOwner,
    dataset: Omit<MemberCustomSeries, 'id' | 'createdAt'>
  ) => void;
  onDeleteMemberDataset: (member: TeamMemberOwner, datasetId: string) => void;
  onAddMemberNote: (member: TeamMemberOwner, note: Omit<MemberWrittenNote, 'id' | 'createdAt'>) => void;
  onDeleteMemberNote: (member: TeamMemberOwner, noteId: string) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onAskAiTask: (task: ProjectTask) => void;
  onOpenAssistant: (prompt?: string) => void;
}

const MEMBER_TABS: TeamMemberOwner[] = ['ethan', 'ono', 'luca', 'via', 'groupe'];

const EXAMPLE_CSV_BY_MEMBER: Record<
  TeamMemberOwner,
  { name: string; unit: string; mode: MemberCustomSeries['applyMode']; csv: string }
> = {
  ethan: {
    name: 'Canadian Mining M&A Deals (Custom)',
    unit: 'Deals',
    mode: 'ma_deals',
    csv: '2016, 18\n2017, 22\n2018, 19\n2019, 25\n2020, 29\n2021, 34\n2022, 31\n2023, 27\n2024, 38',
  },
  ono: {
    name: 'G7 Supplemental Outward Stock',
    unit: 'B USD',
    mode: 'supplemental_chart',
    csv: '2015, 6100\n2016, 6350\n2017, 6900\n2018, 6720\n2019, 7180\n2020, 7450\n2021, 8020\n2022, 8390\n2023, 8650\n2024, 9120',
  },
  luca: {
    name: 'Germany Mining Alternative Proxy',
    unit: 'M EUR',
    mode: 'supplemental_chart',
    csv: '2015, 420\n2016, 390\n2017, 455\n2018, 510\n2019, 480\n2020, 445\n2021, 530\n2022, 610\n2023, 590',
  },
  via: {
    name: 'LBMA Gold Verification Series',
    unit: 'USD/oz',
    mode: 'gold_override',
    csv: '2020, 1769.64\n2021, 1798.61\n2022, 1800.09\n2023, 1940.54\n2024, 2386.20\n2025, 3120.00',
  },
  groupe: {
    name: 'Global Geopolitical Risk Index',
    unit: 'Index',
    mode: 'supplemental_chart',
    csv: '2015, 92\n2016, 98\n2017, 105\n2018, 112\n2019, 108\n2020, 125\n2021, 118\n2022, 165\n2023, 148\n2024, 155',
  },
};

export const TeamMembersView: React.FC<TeamMembersViewProps> = ({
  language,
  uiMode,
  tasks,
  resolvedAlarmIds,
  workspaceData,
  decisions,
  manualGoldOverrides,
  studioConfig,
  memberData,
  orphanAssignments,
  coreAnalysisValidated,
  activeMember,
  activeSubTab,
  onChangeMember,
  onChangeSubTab,
  onUpdateTaskStatus,
  onAddTask,
  onDeleteTask,
  onReorderTask,
  onCompleteMemberQuest,
  onToggleValidateCoreAnalysis,
  onToggleValidateDataset,
  onShuffleOrphans,
  onToggleResolveAlarm,
  onUpdateDecisions,
  onUpdateStudioConfig,
  onSaveGoldOverrides,
  onAddMemberDataset,
  onDeleteMemberDataset,
  onAddMemberNote,
  onDeleteMemberNote,
  onNavigate,
  onAskAiTask,
  onOpenAssistant,
}) => {
  const t = TRANSLATIONS[language];
  const isFuturistic = uiMode === 'futuristic';

  // Task creation state
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPhase, setNewPhase] = useState<TaskPhase>('extensions');

  // Inline "Corriger ici" state
  const [expandedFixId, setExpandedFixId] = useState<string | null>(null);
  const [inlineGoldYear, setInlineGoldYear] = useState<number>(2025);
  const [inlineGoldVal, setInlineGoldVal] = useState<string>('');

  // Custom CSV upload & text entry state
  const [datasetName, setDatasetName] = useState('');
  const [datasetUnit, setDatasetUnit] = useState('M$');
  const [applyMode, setApplyMode] = useState<MemberCustomSeries['applyMode']>('supplemental_chart');
  const [csvInputText, setCsvInputText] = useState('');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);

  // Written Note state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [includeInPaper, setIncludeInPaper] = useState(true);

  // Curve inspector state per member
  const [onoCountry, setOnoCountry] = useState<CountryCode>('CAN');
  const [lucaCountry, setLucaCountry] = useState<'CAN' | 'USA' | 'JPN'>('CAN');
  const [viaMacroCol, setViaMacroCol] = useState<'DFII10' | 'BAA10Y' | 'T10Y2Y' | 'DTWEXBGS'>(
    'DFII10'
  );
  const [pptMsg, setPptMsg] = useState<string | null>(null);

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

  const robotDiagnostics = useMemo(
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

  const coreReport = useMemo(() => {
    const canSector = snapshot.sectorResults.find((s) => s.country === 'CAN');
    return buildMemberRobotAnalysisSummary(
      activeMember,
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      memberData,
      {
        nCountriesReady: Object.values(snapshot.g7Results).filter(Boolean).length,
        predictiveList: snapshot.predictiveCountries,
        cointList: snapshot.cointegratedCountries,
        canCorr: snapshot.g7Results.CAN ? snapshot.g7Results.CAN.corrYX.toFixed(3) : 'n/a',
        usaCorr: snapshot.g7Results.USA ? snapshot.g7Results.USA.corrYX.toFixed(3) : 'n/a',
        canMiningR: canSector?.mining ? canSector.mining.corrYX.toFixed(3) : 'n/a',
        canMfgR: canSector?.mfg ? canSector.mfg.corrYX.toFixed(3) : 'n/a',
        maN: snapshot.maSummary.n,
        maDealsR: snapshot.maSummary.dealsCorrR.toFixed(3),
        maValR: snapshot.maSummary.valueCorrR.toFixed(3),
      }
    );
  }, [
    activeMember,
    workspaceData,
    decisions,
    manualGoldOverrides,
    studioConfig,
    memberData,
    snapshot,
  ]);

  const memberInfo = t.roster[activeMember];
  const memberPiece = snapshot.puzzlePieces.find((p) => p.owner === activeMember)!;
  const memberTasks = tasks.filter((tk) => tk.owner === activeMember);
  const memberDiagnostics = robotDiagnostics.filter(
    (d) => activeMember === 'groupe' || d.owner === activeMember
  );
  const contrib = memberData[activeMember] ?? { datasets: [], notes: [] };
  const customAnalytics = snapshot.memberAnalytics[activeMember] ?? [];
  const isCoreValidated = Boolean(coreAnalysisValidated[activeMember]);

  const parsedPreviewPoints = useMemo(() => parseCustomCsvOrText(csvInputText), [csvInputText]);

  const memberSlides = useMemo(
    () =>
      getMemberSlideSpecs(
        activeMember,
        workspaceData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language
      ),
    [
      activeMember,
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language,
    ]
  );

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

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvInputText(text);
    if (!datasetName.trim()) {
      setDatasetName(file.name.replace(/\.[^.]+$/, ''));
    }
    e.target.value = '';
  };

  const handleSaveDataset = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedPreviewPoints.length === 0) {
      setCsvFeedback(
        language === 'fr'
          ? 'Aucune ligne "Année, Valeur" valide détectée (ex: 2020, 1769.6).'
          : language === 'zh'
          ? '未检测到有效的“年份, 数值”格式行（例如：2020, 1769.6）。'
          : 'No valid "Year, Value" rows detected (e.g., 2020, 1769.6).'
      );
      return;
    }
    const cleanName =
      datasetName.trim() || `${memberInfo.name} Series (${parsedPreviewPoints.length}y)`;
    onAddMemberDataset(activeMember, {
      name: cleanName,
      unit: datasetUnit.trim() || 'Unit',
      applyMode,
      points: parsedPreviewPoints,
    });
    setCsvInputText('');
    setDatasetName('');
    setCsvFeedback(
      language === 'fr'
        ? `Série "${cleanName}" (${parsedPreviewPoints.length} années) intégrée au Robot ! Analyse recalculée ci-dessous pour vérification et validation.`
        : language === 'zh'
        ? `已将 "${cleanName}" (${parsedPreviewPoints.length} 个年份) 发送给机器人，请核对并确认下方自动生成的分析结果！`
        : `Dataset "${cleanName}" (${parsedPreviewPoints.length} yrs) sent to Robot! Recomputed analysis awaits your validation.`
    );
    setTimeout(() => setCsvFeedback(null), 5000);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    onAddMemberNote(activeMember, {
      title: noteTitle.trim() || `${memberInfo.name} Finding`,
      content: noteContent.trim(),
      includeInPaper,
    });
    setNoteTitle('');
    setNoteContent('');
  };

  const handleDownloadMemberPptx = async () => {
    await downloadPresentationPptx(
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language
    );
    setPptMsg(
      language === 'fr'
        ? 'PowerPoint complet (.pptx) téléchargé avec tes slides !'
        : language === 'zh'
        ? '已下载包含你所有最新内容的完整 PPT (.pptx)！'
        : 'Full PowerPoint (.pptx) downloaded with your slides!'
    );
    setTimeout(() => setPptMsg(null), 3500);
  };

  // Reusable per-member Robot Analysis Verification & Validation Panel
  const renderRobotAnalysesValidationBox = () => {
    const coreHeadline =
      language === 'fr'
        ? coreReport.headlineFr
        : language === 'zh'
        ? coreReport.headlineZh
        : coreReport.headlineEn;
    const coreVerdict =
      language === 'fr'
        ? coreReport.verdictFr
        : language === 'zh'
        ? coreReport.verdictZh
        : coreReport.verdictEn;
    const coreCourse =
      language === 'fr'
        ? coreReport.courseLinkFr
        : language === 'zh'
        ? coreReport.courseLinkZh
        : coreReport.courseLinkEn;

    return (
      <section className="bg-[#f2e4d8] border-2 border-orange-500 rounded-xl overflow-hidden">
        <div className="px-5 py-4 bg-stone-800 text-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-orange-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-orange-400" />
              <span>
                {t.team.botAnalysisHeading} · {memberInfo.name}
              </span>
            </h3>
            <p className="text-xs text-stone-300 mt-0.5">{t.team.botAnalysisSub}</p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-bold ${
              memberPiece.pendingAnalysesCount === 0
                ? 'bg-emerald-700 text-white'
                : 'bg-orange-600 text-white'
            }`}
          >
            {memberPiece.pendingAnalysesCount === 0
              ? t.home.allAnalysesValid
              : `${memberPiece.pendingAnalysesCount} ${t.home.pendingAnalysesLabel}`}
          </span>
        </div>

        <div className="p-5 space-y-4">
          {/* Core Robot Analysis Card for this Member */}
          <div
            className={`p-4 rounded-xl border-2 space-y-3 ${
              isCoreValidated
                ? 'bg-emerald-200/45 border-emerald-600'
                : 'bg-orange-200/70 border-orange-500'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-orange-900">
                  {t.team.coreAnalysisTitle} {memberInfo.name}
                </div>
                <div className="text-sm font-bold text-stone-950">{coreHeadline}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                    isCoreValidated
                      ? 'bg-emerald-700 text-white'
                      : 'bg-stone-800 text-orange-200'
                  }`}
                >
                  {isCoreValidated
                    ? t.team.analysisValidatedBadge
                    : t.team.analysisPendingBadge}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleValidateCoreAnalysis(activeMember)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    isCoreValidated
                      ? 'bg-[#e6dad1] border border-stone-500 text-stone-900 hover:bg-orange-100'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isCoreValidated ? t.team.recheckAnalysisBtn : t.team.validateAnalysisBtn}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {coreReport.metrics.map((m) => (
                <div
                  key={m.label}
                  className="p-2.5 rounded-lg bg-[#e6dad1] border border-stone-400"
                >
                  <div className="text-[10px] font-bold text-stone-700">{m.label}</div>
                  <div className="text-xs font-bold font-mono tabular-nums text-stone-950 mt-0.5">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-stone-900 leading-relaxed">{coreVerdict}</p>
            <div className="text-[11px] font-semibold text-orange-950 bg-[#e6dad1] border border-orange-400 rounded-lg px-3 py-2 flex items-start gap-2">
              <BookOpen className="w-3.5 h-3.5 text-orange-700 shrink-0 mt-0.5" />
              <span>{coreCourse}</span>
            </div>
          </div>

          {/* Dedicated Robot Analysis Cards for Each Added Custom CSV/Dataset */}
          {customAnalytics.map(({ dataset, analytics }) => {
            const dsValid = Boolean(dataset.analysisValidated);
            return (
              <div
                key={dataset.id}
                className={`p-4 rounded-xl border-2 space-y-3 ${
                  dsValid
                    ? 'bg-emerald-200/45 border-emerald-600'
                    : 'bg-orange-200/75 border-orange-600'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-orange-900">
                      CSV · {dataset.unit} · {dataset.applyMode}
                    </div>
                    <div className="text-sm font-bold text-stone-950">{dataset.name}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                        dsValid ? 'bg-emerald-700 text-white' : 'bg-orange-600 text-white'
                      }`}
                    >
                      {dsValid ? t.team.analysisValidatedBadge : t.team.analysisPendingBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleValidateDataset(activeMember, dataset.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                        dsValid
                          ? 'bg-[#e6dad1] border border-stone-500 text-stone-900 hover:bg-orange-100'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {dsValid ? t.team.recheckAnalysisBtn : t.team.validateAnalysisBtn}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">N (Years)</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.n}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">Mean</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.mean.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">Min / Max</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.min.toFixed(1)} / {analytics.max.toFixed(1)}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">Corr r(ln Gold)</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.corrWithGoldR !== null ? analytics.corrWithGoldR.toFixed(3) : 'n/a'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">p-value</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.corrWithGoldP !== null ? analytics.corrWithGoldP.toFixed(3) : 'n/a'}
                    </div>
                  </div>
                </div>

                {analytics.n < 8 && (
                  <div className="text-[11px] font-semibold text-orange-950 bg-[#f2e4d8] border border-orange-500 rounded px-2.5 py-1.5">
                    {language === 'fr'
                      ? `Attention échantillon court (N=${analytics.n} < 8) : le Robot conserve cette série à titre descriptif sans sur-interpréter une régression ARDL.`
                      : language === 'zh'
                      ? `注意样本较短 (N=${analytics.n} < 8)：机器人仅作描述性统计展示，不对短序列做过度ARDL因果推断。`
                      : `Short sample notice (N=${analytics.n} < 8): Robot reports descriptive & correlation metrics safely without over-fitting ARDL.`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const renderOfficialMemberCharts = () => {
    if (!workspaceData) return null;

    if (activeMember === 'ono') {
      const model = computeCountryModel(
        workspaceData,
        decisions,
        manualGoldOverrides,
        onoCountry,
        studioConfig.preferredControl,
        'pct_gdp',
        memberData
      );
      return (
        <div className="space-y-4">
          <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-stone-950">
              {t.roster.ono.part} — {t.team.curvesTitle}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {workspaceData.countries.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setOnoCountry(c)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                    onoCountry === c
                      ? 'bg-orange-600 text-white'
                      : 'bg-[#e6dad1] border border-stone-400 text-stone-900 hover:bg-orange-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          {model && (
            <DualSeriesSvgChart
              title={`${COUNTRY_META[onoCountry].nameEn} (${onoCountry}) — ${model.yLabel} vs Gold ($/oz)`}
              subtitle={`N=${model.nEffective} (${model.sampleRange}) · r=${model.corrYX.toFixed(3)} · Granger Gold→OFDI p=${model.grangerGoldToOfdi.pValue.toFixed(3)} · Bounds F=${model.ardl.boundsF.toFixed(2)}`}
              points={model.seriesPoints.map((pt) => ({
                year: pt.year,
                leftValue: pt.y,
                rightValue: pt.goldPrice,
              }))}
              leftLabel={model.yLabel}
              rightLabel="Gold ($/oz)"
            />
          )}
        </div>
      );
    }

    if (activeMember === 'luca') {
      const rows = workspaceData.localCsv.oecdSector;
      const extract = (isMining: boolean) => {
        const yrs: number[] = [];
        const vals: number[] = [];
        const golds: number[] = [];
        for (const r of rows) {
          const val =
            lucaCountry === 'CAN'
              ? isMining
                ? r.CAN_mining
                : r.CAN_mfg
              : lucaCountry === 'USA'
              ? isMining
                ? r.USA_mining
                : r.USA_mfg
              : isMining
              ? r.JPN_mining
              : r.JPN_mfg;
          const g = resolveGoldPrice(workspaceData, manualGoldOverrides, r.year, memberData);
          if (val !== null && g !== null && g > 0) {
            yrs.push(r.year);
            vals.push(val);
            golds.push(g);
          }
        }
        const eco =
          yrs.length >= 8
            ? runCountryEconometrics({
                country: `${lucaCountry} ${isMining ? 'Mining' : 'Mfg'}`,
                years: yrs,
                yValues: vals,
                goldPrices: golds,
                controlValues: null,
                yLabel: isMining ? 'Mining (M$)' : 'Mfg (M$)',
                controlLabel: '',
              })
            : null;
        return { yrs, vals, golds, eco };
      };
      const mining = extract(true);
      const mfg = extract(false);

      return (
        <div className="space-y-4">
          <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-stone-950">{t.roster.luca.part}</div>
            <div className="flex gap-1.5">
              {(['CAN', 'USA', 'JPN'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setLucaCountry(sc)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg ${
                    lucaCountry === sc
                      ? 'bg-orange-600 text-white'
                      : 'bg-[#e6dad1] border border-stone-400 text-stone-900 hover:bg-orange-200'
                  }`}
                >
                  {sc}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <DualSeriesSvgChart
              title={`${lucaCountry} — Mining & Quarrying OFDI vs Gold`}
              subtitle={`N=${mining.yrs.length} · r=${mining.eco?.corrYX.toFixed(3) ?? 'n/a'} (p=${mining.eco?.corrYX_p.toFixed(3) ?? 'n/a'})`}
              points={mining.yrs.map((yr, i) => ({
                year: yr,
                leftValue: mining.vals[i],
                rightValue: mining.golds[i],
              }))}
              leftLabel="Mining OFDI (M$)"
              rightLabel="Gold ($/oz)"
            />
            <DualSeriesSvgChart
              title={`${lucaCountry} — Manufacturing OFDI vs Gold`}
              subtitle={`N=${mfg.yrs.length} · r=${mfg.eco?.corrYX.toFixed(3) ?? 'n/a'} (p=${mfg.eco?.corrYX_p.toFixed(3) ?? 'n/a'})`}
              points={mfg.yrs.map((yr, i) => ({
                year: yr,
                leftValue: mfg.vals[i],
                rightValue: mfg.golds[i],
              }))}
              leftLabel="Mfg OFDI (M$)"
              rightLabel="Gold ($/oz)"
              leftColor="#EA580C"
            />
          </div>
        </div>
      );
    }

    if (activeMember === 'ethan') {
      const maRows = workspaceData.localCsv.deMa.annual.filter((r) =>
        studioConfig.excludePartial2023Ma ? !r.isPartial : true
      );
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <DualSeriesSvgChart
              title="Germany Outbound M&A Deals Count vs Gold"
              subtitle={`N=${snapshot.maSummary.n} · r=${snapshot.maSummary.dealsCorrR.toFixed(3)} (p=${snapshot.maSummary.dealsCorrP.toFixed(3)})`}
              points={maRows.map((r) => ({
                year: r.year,
                leftValue: r.totalDeals,
                rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, r.year, memberData),
              }))}
              leftLabel="M&A Deals"
              rightLabel="Gold ($/oz)"
            />
            <DualSeriesSvgChart
              title="Germany Outbound M&A Value ($B) vs Gold"
              subtitle={`N=${snapshot.maSummary.n} · r=${snapshot.maSummary.valueCorrR.toFixed(3)} (p=${snapshot.maSummary.valueCorrP.toFixed(3)})`}
              points={maRows.map((r) => ({
                year: r.year,
                leftValue: r.totalValueBUsd,
                rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, r.year, memberData),
              }))}
              leftLabel="M&A Value ($B)"
              rightLabel="Gold ($/oz)"
              leftColor="#EA580C"
            />
          </div>
        </div>
      );
    }

    if (activeMember === 'via') {
      return (
        <div className="space-y-4">
          <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-stone-950">{t.roster.via.part}</div>
            <div className="flex flex-wrap gap-1.5">
              {(['DFII10', 'BAA10Y', 'T10Y2Y', 'DTWEXBGS'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setViaMacroCol(col)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg ${
                    viaMacroCol === col
                      ? 'bg-orange-600 text-white'
                      : 'bg-[#e6dad1] border border-stone-400 text-stone-900 hover:bg-orange-200'
                  }`}
                >
                  {col}
                </button>
              ))}
            </div>
          </div>
          <DualSeriesSvgChart
            title={`FRED ${viaMacroCol} (Annual Mean) vs World Gold Price ($/oz)`}
            subtitle="5,195 FRED daily rows averaged (2007–2025)"
            points={workspaceData.years.map((y) => ({
              year: y,
              leftValue: workspaceData.localCsv.macro.annual[y]?.[viaMacroCol] ?? null,
              rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, y, memberData),
            }))}
            leftLabel={viaMacroCol}
            rightLabel="Gold ($/oz)"
          />
        </div>
      );
    }

    // Groupe summary chart
    return (
      <div className="space-y-4">
        <DualSeriesSvgChart
          title="World Gold Price ($/oz) & Canada OFDI/GDP (%)"
          subtitle="Core G7 benchmark overview — open Folder 5 for all 7 curves side by side"
          points={workspaceData.years.map((y) => ({
            year: y,
            leftValue: snapshot.g7Results.CAN?.seriesPoints.find((p) => p.year === y)?.y ?? null,
            rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, y, memberData),
          }))}
          leftLabel="CAN OFDI/GDP (%)"
          rightLabel="Gold ($/oz)"
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Member Switcher Tabs */}
      <section className="bg-[#d7c6b9] border-2 border-stone-500 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-orange-800" />
            <h1 className="text-base font-bold text-stone-950">{t.team.headerTitle}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onShuffleOrphans}
              className="px-3 py-1.5 text-xs font-bold bg-[#f2e4d8] border border-stone-500 text-stone-950 rounded-lg hover:bg-orange-100 flex items-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5 text-orange-700" />
              <span>{t.home.shuffleOrphansBtn}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenAssistant(
                  `Audit ${memberInfo.name} (${memberInfo.part}): what data or verification is missing, and how can I enrich it?`
                )
              }
              className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
            >
              <Bot className="w-4 h-4 text-orange-400" />
              <span>
                {t.team.askBotMember} {memberInfo.name}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {MEMBER_TABS.map((key) => {
            const info = t.roster[key];
            const piece = snapshot.puzzlePieces.find((p) => p.owner === key)!;
            const customCount =
              (memberData[key]?.datasets.length ?? 0) + (memberData[key]?.notes.length ?? 0);
            const isActive = activeMember === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeMember(key)}
                className={`text-left p-3 rounded-xl border-2 transition-all ${
                  isFuturistic ? 'futuristic-folder-tab' : ''
                } ${
                  isActive
                    ? 'bg-orange-600 text-white border-stone-900 shadow-sm'
                    : 'bg-[#f2e4d8] text-stone-900 border-stone-400 hover:bg-orange-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold truncate flex items-center gap-1">
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>{info.name}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {customCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-200 text-stone-950">
                        +{customCount}
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums ${
                        piece.isComplete
                          ? 'bg-emerald-700 text-white'
                          : isActive
                          ? 'bg-stone-900 text-orange-200'
                          : 'bg-orange-200 text-orange-950'
                      }`}
                    >
                      {piece.doneTasks}/{piece.totalTasks}
                    </span>
                  </div>
                </div>
                <div
                  className={`text-[11px] mt-1 truncate ${
                    isActive ? 'text-orange-100' : 'text-stone-700'
                  }`}
                >
                  {info.part}
                </div>
                {piece.pendingAnalysesCount > 0 && (
                  <div
                    className={`text-[10px] font-bold mt-1 ${
                      isActive ? 'text-orange-100' : 'text-orange-800'
                    }`}
                  >
                    {piece.pendingAnalysesCount} {t.home.pendingAnalysesLabel}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Member Folder Container (Animated on member switch in Futuristic mode) */}
      <div
        key={isFuturistic ? `member-${activeMember}` : 'base-member-wrap'}
        className={isFuturistic ? 'futuristic-dossier-open space-y-6' : 'space-y-6'}
      >
        {/* Active Member Banner + 4 Workshop Sub-Tabs */}
        <section className="bg-orange-200 border-2 border-orange-500 rounded-xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-950 bg-[#f2e4d8] px-2.5 py-1 rounded-md border border-orange-500">
                <Puzzle className="w-3.5 h-3.5 text-orange-700" />
                <span>
                  {t.team.puzzlePiece}: {memberPiece.pct}% ({memberPiece.doneTasks}/
                  {memberPiece.totalTasks} {t.team.quests})
                </span>
              </div>
              <h2 className="text-xl font-bold text-stone-950">
                {memberInfo.name} — {memberInfo.part}
              </h2>
              <p className="text-xs text-stone-800 max-w-3xl leading-relaxed">{memberInfo.scope}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!memberPiece.isComplete && memberTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onCompleteMemberQuest(activeMember)}
                  className="px-4 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {t.team.validateMemberBtn} {memberInfo.name}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    activeMember === 'ono' || activeMember === 'via'
                      ? 'datalab'
                      : activeMember === 'groupe'
                      ? 'econometrics'
                      : 'extensions'
                  )
                }
                className="px-4 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
              >
                <span>{memberInfo.action}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4 Interactive Sub-tabs inside Member Folder */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-orange-400">
            {(
              [
                { id: 'robot_tasks', label: t.team.subTabs.robot_tasks, Icon: Cpu },
                { id: 'add_data', label: t.team.subTabs.add_data, Icon: FilePlus2 },
                { id: 'curves_analysis', label: t.team.subTabs.curves_analysis, Icon: BarChart3 },
                { id: 'my_slides', label: t.team.subTabs.my_slides, Icon: Presentation },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeSubTab(id)}
                  className={`px-3 py-2.5 rounded-xl border-2 text-xs font-bold flex items-center gap-2 transition-colors ${
                    isFuturistic ? 'futuristic-folder-tab' : ''
                  } ${
                    active
                      ? 'bg-stone-800 text-orange-200 border-stone-950'
                      : 'bg-[#f2e4d8] text-stone-900 border-stone-400 hover:bg-orange-100'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-orange-400' : 'text-orange-700'}`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Sub-Tab Animated Body */}
        <div
          key={isFuturistic ? `${activeMember}-${activeSubTab}` : 'base-subtab'}
          className={isFuturistic ? 'futuristic-member-open space-y-6' : 'space-y-6'}
        >
          {/* SUB-TAB 1: ROBOT TASKS, ANALYSES TO VALIDATE & MISSING DATA DIAGNOSTICS */}
          {activeSubTab === 'robot_tasks' && (
            <div className="space-y-6">
              {/* Robot Analyses to Verify & Validate */}
              {renderRobotAnalysesValidationBox()}

              {/* Robot Diagnostic Cards */}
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
                      language === 'fr'
                        ? diag.titleFr
                        : language === 'zh'
                        ? diag.titleZh
                        : diag.titleEn;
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
                                  setApplyMode('gold_override');
                                  setDatasetUnit('USD/oz');
                                } else if (diag.owner === 'ethan') {
                                  setApplyMode('ma_deals');
                                  setDatasetUnit('Deals');
                                } else {
                                  setApplyMode('supplemental_chart');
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
                            <div className="font-bold text-stone-950">
                              {t.team.robotAutoDoneHeading}
                            </div>
                            <p className="text-stone-800 mt-1 leading-relaxed">{robotDid}</p>
                          </div>
                          <div className="p-3 rounded-lg bg-[#f2e4d8] border border-orange-400">
                            <div className="font-bold text-orange-950">
                              {t.home.robotNeedsTitle}
                            </div>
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
                                  Japan M&A BCG file is unreadable. Confirm focusing M&A regressions
                                  on Germany (2008–2022) or upload a Japan CSV.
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
                                  Agnico Eagle sheet contained no deal values. Add qualitative
                                  Chapter 5 note or upload deal counts CSV.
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
                                  Prof. Chang Check: 2-variable topic approved, single electronic
                                  paper submission, and English oral defense on the 16th of final
                                  week.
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

              {/* Member Checklist Tasks */}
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
            </div>
          )}

          {/* SUB-TAB 2: ADD DATA DIRECTLY (CSV UPLOAD + WRITTEN TEXT NOTES) */}
          {activeSubTab === 'add_data' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* CSV / Typed Data Injector */}
                <form
                  onSubmit={handleSaveDataset}
                  className="lg:col-span-7 bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-5 space-y-4"
                >
                  <div className="border-b border-stone-400 pb-3">
                    <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                      <Upload className="w-4 h-4 text-orange-700" />
                      <span>{t.team.uploadCsvTitle}</span>
                    </h3>
                    <p className="text-xs text-stone-700 mt-1">{t.team.uploadCsvDesc}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-900 mb-1">
                        {t.team.datasetNameLabel}
                      </label>
                      <input
                        type="text"
                        value={datasetName}
                        onChange={(e) => setDatasetName(e.target.value)}
                        placeholder={EXAMPLE_CSV_BY_MEMBER[activeMember].name}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-900 mb-1">
                        {t.team.unitLabel}
                      </label>
                      <input
                        type="text"
                        value={datasetUnit}
                        onChange={(e) => setDatasetUnit(e.target.value)}
                        placeholder="M$, Deals, USD/oz..."
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-900 mb-1">
                      {t.team.modeLabel}
                    </label>
                    <select
                      value={applyMode}
                      onChange={(e) =>
                        setApplyMode(e.target.value as MemberCustomSeries['applyMode'])
                      }
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950 font-semibold"
                    >
                      <option value="supplemental_chart">{t.team.modeSupplemental}</option>
                      <option value="gold_override">{t.team.modeGold}</option>
                      <option value="ma_deals">{t.team.modeMa}</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-orange-400" />
                      <span>{t.team.importFileLabel}</span>
                      <input
                        type="file"
                        accept=".csv,.tsv,.txt"
                        onChange={(e) => void handleCsvFileUpload(e)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const ex = EXAMPLE_CSV_BY_MEMBER[activeMember];
                        setDatasetName(ex.name);
                        setDatasetUnit(ex.unit);
                        setApplyMode(ex.mode);
                        setCsvInputText(ex.csv);
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-orange-200 border border-orange-500 text-stone-950 rounded-lg hover:bg-orange-300"
                    >
                      {t.team.loadExampleBtn}
                    </button>
                    {parsedPreviewPoints.length > 0 && (
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-200 px-2.5 py-1 rounded-md">
                        ✓ {parsedPreviewPoints.length} yrs ({parsedPreviewPoints[0].year}–
                        {parsedPreviewPoints[parsedPreviewPoints.length - 1].year})
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={6}
                    value={csvInputText}
                    onChange={(e) => setCsvInputText(e.target.value)}
                    placeholder={t.team.pastePlaceholder}
                    className="w-full p-3 text-xs font-mono rounded-lg border-2 border-stone-500 bg-[#e6dad1] text-stone-950 placeholder:text-stone-600 focus:outline-none focus:border-orange-600"
                  />

                  {csvFeedback && (
                    <div className="p-2.5 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
                      {csvFeedback}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t.team.saveDatasetBtn}</span>
                  </button>
                </form>

                {/* Written Text Note Injector */}
                <form
                  onSubmit={handleSaveNote}
                  className="lg:col-span-5 bg-orange-200/80 border-2 border-orange-500 rounded-xl p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="border-b border-orange-400 pb-3">
                      <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-orange-800" />
                        <span>{t.team.writeNoteTitle}</span>
                      </h3>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-stone-900 mb-1">
                        {t.team.noteTitleLabel}
                      </label>
                      <input
                        type="text"
                        value={noteTitle}
                        onChange={(e) => setNoteTitle(e.target.value)}
                        placeholder={`${memberInfo.name} Analysis Note`}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-stone-900 mb-1">
                        {t.team.noteBodyLabel}
                      </label>
                      <textarea
                        rows={6}
                        required
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        placeholder="..."
                        className="w-full p-3 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeInPaper}
                        onChange={(e) => setIncludeInPaper(e.target.checked)}
                        className="accent-orange-600"
                      />
                      <span>PPT & Word Paper Auto-Include</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="w-full px-4 py-2.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4 text-orange-400" />
                    <span>{t.team.saveNoteBtn}</span>
                  </button>
                </form>
              </div>

              {/* Instant Robot Recalculation Strip (Curves + Text + Slides updated live!) */}
              {(customAnalytics.length > 0 || contrib.notes.length > 0) && (
                <section className="bg-orange-200 border-2 border-orange-600 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-orange-400 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-orange-700" />
                        <span>{t.team.recalcLiveTitle}</span>
                      </h3>
                      <p className="text-xs text-stone-800 mt-0.5">{t.team.recalcLiveDesc}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeSubTab('curves_analysis')}
                        className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700"
                      >
                        {t.team.viewCurvesBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeSubTab('my_slides')}
                        className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700"
                      >
                        {t.team.viewSlidesBtn} ({memberSlides.length})
                      </button>
                    </div>
                  </div>

                  {customAnalytics[0] && (
                    <DualSeriesSvgChart
                      title={`${customAnalytics[0].dataset.name} (${customAnalytics[0].dataset.unit}) vs Gold`}
                      subtitle={`N=${customAnalytics[0].analytics.n} · Mean=${customAnalytics[0].analytics.mean.toFixed(2)} · ${
                        customAnalytics[0].analytics.corrWithGoldR !== null
                          ? `r(ln Gold)=${customAnalytics[0].analytics.corrWithGoldR.toFixed(3)} (p=${customAnalytics[0].analytics.corrWithGoldP?.toFixed(3)})`
                          : 'N < 4 paired years'
                      }`}
                      points={customAnalytics[0].dataset.points.map((pt) => ({
                        year: pt.year,
                        leftValue: pt.value,
                        rightValue: resolveGoldPrice(
                          workspaceData,
                          manualGoldOverrides,
                          pt.year,
                          memberData
                        ),
                      }))}
                      leftLabel={customAnalytics[0].dataset.name}
                      rightLabel="Gold ($/oz)"
                    />
                  )}
                </section>
              )}

              {/* Saved Datasets & Written Notes for This Member */}
              <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-stone-950">
                  {t.team.myDataTitle} ({contrib.datasets.length + contrib.notes.length})
                </h3>
                {contrib.datasets.length === 0 && contrib.notes.length === 0 ? (
                  <p className="text-xs text-stone-700">{t.team.noCustomData}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {customAnalytics.map(({ dataset, analytics }) => {
                      const dsValid = Boolean(dataset.analysisValidated);
                      return (
                        <div
                          key={dataset.id}
                          className={`p-4 rounded-xl border-2 space-y-2.5 text-xs ${
                            dsValid
                              ? 'bg-emerald-200/45 border-emerald-600'
                              : 'bg-[#e6dad1] border-orange-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-stone-950">{dataset.name}</span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  dsValid
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-orange-600 text-white'
                                }`}
                              >
                                {dsValid
                                  ? t.team.analysisValidatedBadge
                                  : t.team.analysisPendingBadge}
                              </span>
                              <button
                                type="button"
                                onClick={() => onDeleteMemberDataset(activeMember, dataset.id)}
                                className="p-1 text-stone-600 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          <div className="font-mono text-stone-800">
                            N={analytics.n} · Mean={analytics.mean.toFixed(2)} {dataset.unit} · Min=
                            {analytics.min.toFixed(2)} · Max={analytics.max.toFixed(2)}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-orange-800">
                              {analytics.corrWithGoldR !== null
                                ? `Corr vs ln(Gold): r = ${analytics.corrWithGoldR.toFixed(3)} (p = ${analytics.corrWithGoldP?.toFixed(3)})`
                                : 'N < 4 paired years with Gold'}
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleValidateDataset(activeMember, dataset.id)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                dsValid
                                  ? 'bg-[#f2e4d8] border border-stone-500 text-stone-900'
                                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
                              }`}
                            >
                              {dsValid ? t.team.recheckAnalysisBtn : t.team.validateAnalysisBtn}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {contrib.notes.map((n) => (
                      <div
                        key={n.id}
                        className="p-4 rounded-xl bg-orange-200/70 border border-orange-500 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-stone-950">{n.title}</span>
                          <button
                            type="button"
                            onClick={() => onDeleteMemberNote(activeMember, n.id)}
                            className="p-1 text-stone-600 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-stone-800 leading-relaxed">{n.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SUB-TAB 3: ALL CURVES, ROBOT ANALYSES TO VALIDATE & LIVE CALCULATIONS */}
          {activeSubTab === 'curves_analysis' && (
            <div className="space-y-6">
              {/* Robot Analyses Verification Box right inside Curves & Analyses */}
              {renderRobotAnalysesValidationBox()}

              <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-stone-950">{t.team.curvesTitle}</h3>
                  <p className="text-xs text-stone-700">{t.team.curvesDesc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('add_data')}
                  className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.team.subTabs.add_data}</span>
                </button>
              </div>

              {renderOfficialMemberCharts()}

              {customAnalytics.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-stone-950 px-1">
                    + {customAnalytics.length} Custom Series Added by {memberInfo.name}
                  </h3>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {customAnalytics.map(({ dataset, analytics }) => (
                      <DualSeriesSvgChart
                        key={dataset.id}
                        title={`${dataset.name} (${dataset.unit}) vs Gold`}
                        subtitle={`N=${analytics.n} · Mean=${analytics.mean.toFixed(2)} · ${
                          analytics.corrWithGoldR !== null
                            ? `r(ln Gold)=${analytics.corrWithGoldR.toFixed(3)} (p=${analytics.corrWithGoldP?.toFixed(3)})`
                            : 'Insufficient overlap'
                        }`}
                        points={dataset.points.map((pt) => ({
                          year: pt.year,
                          leftValue: pt.value,
                          rightValue: resolveGoldPrice(
                            workspaceData,
                            manualGoldOverrides,
                            pt.year,
                            memberData
                          ),
                        }))}
                        leftLabel={dataset.name}
                        rightLabel="Gold ($/oz)"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 4: MEMBER SLIDES & AUTO-DRAFTED CONTENT */}
          {activeSubTab === 'my_slides' && (
            <div className="space-y-6">
              <div className="bg-orange-200 border-2 border-orange-500 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-stone-950">{t.team.slidesPreviewTitle}</h3>
                  <p className="text-xs text-stone-800 mt-0.5">{t.team.slidesPreviewDesc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadMemberPptx()}
                  className="px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5 shrink-0"
                >
                  <Presentation className="w-4 h-4" />
                  <span>{t.team.downloadMemberPptBtn}</span>
                </button>
              </div>

              {pptMsg && (
                <div className="p-3 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
                  {pptMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-6">
                {memberSlides.map((slide) => (
                  <div
                    key={slide.id}
                    className="rounded-xl border-2 border-stone-600 overflow-hidden shadow-sm bg-[#f2e4d8]"
                  >
                    {/* PPT Slide Header Bar */}
                    <div className="bg-stone-800 border-b-4 border-orange-600 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-orange-200">{slide.title}</h4>
                        <p className="text-xs text-stone-300 mt-0.5">{slide.subtitle}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-orange-600 text-white text-[11px] font-bold">
                        {slide.badge}
                      </span>
                    </div>

                    <div className="p-6 space-y-4">
                      {slide.bullets.length > 0 && (
                        <ul className="space-y-2 text-xs text-stone-900">
                          {slide.bullets.map((b, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-bold text-orange-700">•</span>
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {slide.tableHeaders && slide.tableRows && (
                        <div className="overflow-x-auto border border-stone-400 rounded-lg">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="bg-stone-800 text-orange-200">
                                {slide.tableHeaders.map((h) => (
                                  <th key={h} className="text-left py-2 px-3 font-bold">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-400 font-mono tabular-nums">
                              {slide.tableRows.map((row, idx) => (
                                <tr key={idx} className="bg-[#e6dad1]">
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="py-1.5 px-3 text-stone-900">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
