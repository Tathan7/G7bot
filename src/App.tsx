import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type {
  LanguageCode,
  ProjectTask,
  TeamMemberOwner,
  UiMode,
  WorkspaceTab,
} from './types/research';
import { buildDynamicAlarms } from './data/projectBlueprint';
import { ControlCenterView } from './components/ControlCenterView';
import type { MemberSubTab } from './components/TeamMembersView';
import { TopHeader } from './components/layout/TopHeader';
import { DossierTabsBar } from './components/layout/DossierTabsBar';
import { ViewErrorBoundary } from './components/shared/ViewErrorBoundary';
import { ViewSkeleton } from './components/shared/ViewSkeleton';
import { useWorkspaceData } from './hooks/useWorkspaceData';
import { useTeamSyncWorkspace } from './hooks/useTeamSyncWorkspace';
import { useBotActionExecutor } from './hooks/useBotActionExecutor';
import { safeGetStorage, safeSetStorage, STORAGE_KEYS } from './utils/workspaceStorage';
import {
  CUSTOM_UPLOADED_DATA_EVENT,
  loadCustomUploadedData,
  type StoredCustomUploadedData,
} from './utils/customUploadedDataStorage';
import { DataUploader } from './components/DataUploader';
import { TeamDataFetcher } from './components/TeamDataFetcher';

const TeamMembersView = lazy(() =>
  import('./components/TeamMembersView').then((m) => ({ default: m.TeamMembersView }))
);
const AlarmsView = lazy(() =>
  import('./components/AlarmsView').then((m) => ({ default: m.AlarmsView }))
);
const DataLabView = lazy(() =>
  import('./components/DataLabView').then((m) => ({ default: m.DataLabView }))
);
const EconometricsView = lazy(() =>
  import('./components/EconometricsView').then((m) => ({ default: m.EconometricsView }))
);
const ExtensionsView = lazy(() =>
  import('./components/ExtensionsView').then((m) => ({ default: m.ExtensionsView }))
);
const PaperDefenseView = lazy(() =>
  import('./components/PaperDefenseView').then((m) => ({ default: m.PaperDefenseView }))
);
const QualityCheckerView = lazy(() =>
  import('./components/QualityCheckerView').then((m) => ({ default: m.QualityCheckerView }))
);
const AssistantDrawer = lazy(() =>
  import('./components/AssistantDrawer').then((m) => ({ default: m.AssistantDrawer }))
);
const TeamSyncModal = lazy(() =>
  import('./components/TeamSyncModal').then((m) => ({ default: m.TeamSyncModal }))
);

export default function App() {
  const [language, setLanguage] = useState<LanguageCode>(() => {
    const saved = safeGetStorage(STORAGE_KEYS.language);
    return saved === 'en' || saved === 'zh' ? saved : 'fr';
  });
  const [uiMode, setUiMode] = useState<UiMode>(() => {
    const saved = safeGetStorage(STORAGE_KEYS.uiMode);
    return saved === 'futuristic' ? 'futuristic' : 'base';
  });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [activeMember, setActiveMember] = useState<TeamMemberOwner>('ethan');
  const [activeMemberSubTab, setActiveMemberSubTab] = useState<MemberSubTab>('robot_tasks');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<{
    text: string;
    taskTitle?: string;
    nonce: number;
  } | null>(null);

  const [customUploadedData, setCustomUploadedData] = useState<StoredCustomUploadedData | null>(() =>
    loadCustomUploadedData()
  );

  useEffect(() => {
    const syncCustom = () => setCustomUploadedData(loadCustomUploadedData());
    window.addEventListener(CUSTOM_UPLOADED_DATA_EVENT, syncCustom);
    window.addEventListener('storage', syncCustom);
    return () => {
      window.removeEventListener(CUSTOM_UPLOADED_DATA_EVENT, syncCustom);
      window.removeEventListener('storage', syncCustom);
    };
  }, []);

  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.language, language);
  }, [language]);

  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.uiMode, uiMode);
  }, [uiMode]);

  const { workspaceData, loading, refreshing, fetchError, fetchWorkspace } = useWorkspaceData();
  const syncState = useTeamSyncWorkspace();

  const {
    tasks,
    setTasks,
    decisions,
    setDecisions,
    resolvedAlarmIds,
    setResolvedAlarmIds,
    alarmNotes,
    setAlarmNotes,
    manualGoldOverrides,
    setManualGoldOverrides,
    studioConfig,
    setStudioConfig,
    memberData,
    setMemberData,
    orphanAssignments,
    coreAnalysisValidated,
    setCoreAnalysisValidated,
    selectedMemberSlot,
    displayName,
    setDisplayName,
    activeWorkspace,
    wsConnected,
    syncedMembers,
    syncBusy,
    syncError,
    syncContextRef,
    connectOpenWorkspace,
    handleChangeMemberSlot,
    handleUpdateTaskStatus,
    handleUpdateTaskOwner,
    handleAddTask,
    handleDeleteTask,
    handleReorderTask,
    handleCompleteMemberQuest,
    handleToggleValidateCoreAnalysis,
    handleToggleValidateDataset,
    handleShuffleOrphans,
    handleUpdateDecisions,
    handleUpdateStudioConfig,
    handleToggleResolveAlarm,
    handleUpdateAlarmNote,
    handleSaveGoldWithInvalidation,
    handleAddMemberDataset,
    handleDeleteMemberDataset,
    handleAddMemberNote,
    handleDeleteMemberNote,
  } = syncState;

  const alarms = useMemo(
    () => buildDynamicAlarms(workspaceData, decisions, manualGoldOverrides, resolvedAlarmIds),
    [workspaceData, decisions, manualGoldOverrides, resolvedAlarmIds]
  );

  const activeAlarmsCount = useMemo(
    () =>
      alarms.filter((a) => !a.isResolved && (a.severity === 'critical' || a.severity === 'warning'))
        .length,
    [alarms]
  );

  const todoTasksCount = useMemo(
    () => tasks.filter((tk) => tk.status !== 'done').length,
    [tasks]
  );

  const handleOpenMemberTab = useCallback(
    (member: TeamMemberOwner, subTab: MemberSubTab = 'robot_tasks') => {
      setActiveMember(member);
      setActiveMemberSubTab(subTab);
      setActiveTab('team');
    },
    []
  );

  const handleOpenAssistantPrompt = useCallback((promptText?: string) => {
    setAssistantOpen(true);
    if (promptText && promptText.trim()) {
      setPendingAiPrompt({
        text: promptText.trim(),
        nonce: Date.now(),
      });
    }
  }, []);

  const handleAskAiTask = useCallback((task: ProjectTask) => {
    setAssistantOpen(true);
    setPendingAiPrompt({
      taskTitle: task.title,
      text: `Help me with this quest: "${task.title}" (${task.description})`,
      nonce: Date.now(),
    });
  }, []);

  const handleExecuteBotActions = useBotActionExecutor({
    language,
    activeMember,
    tasks,
    decisions,
    studioConfig,
    manualGoldOverrides,
    memberData,
    coreAnalysisValidated,
    resolvedAlarmIds,
    alarmNotes,
    workspaceData,
    customUploadedData,
    syncContextRef,
    setLanguage,
    setUiMode,
    setActiveTab,
    setActiveMember,
    setTasks,
    setDecisions,
    setStudioConfig,
    setManualGoldOverrides,
    setMemberData,
    setCoreAnalysisValidated,
    setResolvedAlarmIds,
    setAlarmNotes,
    handleShuffleOrphans,
    handleCompleteMemberQuest,
  });

  const handleRetryData = useCallback(() => {
    void fetchWorkspace(true);
  }, [fetchWorkspace]);

  const handleReturnHome = useCallback(() => {
    setActiveTab('overview');
  }, []);

  return (
    <div className="min-h-screen bg-[#e6dad1] text-stone-900 flex flex-col">
      <TopHeader
        language={language}
        uiMode={uiMode}
        activeTab={activeTab}
        activeWorkspace={activeWorkspace}
        syncedMembersCount={syncedMembers.length}
        refreshing={refreshing}
        onSelectOverview={handleReturnHome}
        onChangeUiMode={setUiMode}
        onChangeLanguage={setLanguage}
        onOpenSyncModal={() => setSyncModalOpen(true)}
        onOpenAssistant={() => setAssistantOpen(true)}
        onRefreshWorkspace={handleRetryData}
      />

      <DossierTabsBar
        language={language}
        uiMode={uiMode}
        activeTab={activeTab}
        todoTasksCount={todoTasksCount}
        activeAlarmsCount={activeAlarmsCount}
        onSelectTab={setActiveTab}
      />

      <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1360px] w-full mx-auto">
        {fetchError && (
          <div className="mb-6 p-4 bg-red-200 border-2 border-red-600 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-red-950">
              <span className="font-bold">Connection error:</span> {fetchError}
            </div>
            <button
              type="button"
              onClick={handleRetryData}
              className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !workspaceData ? (
          <ViewSkeleton language={language} variant="default" />
        ) : (
          <div
            key={uiMode === 'futuristic' ? activeTab : 'base-folder-frame'}
            className={
              uiMode === 'futuristic'
                ? 'futuristic-dossier-open futuristic-beam-track rounded-2xl'
                : ''
            }
          >
            {activeTab === 'overview' && (
              <ViewErrorBoundary
                language={language}
                viewName="Control Center"
                onRetryData={handleRetryData}
              >
                <ControlCenterView
                  language={language}
                  uiMode={uiMode}
                  tasks={tasks}
                  alarms={alarms}
                  resolvedAlarmIds={resolvedAlarmIds}
                  decisions={decisions}
                  workspaceData={workspaceData}
                  manualGoldOverrides={manualGoldOverrides}
                  studioConfig={studioConfig}
                  memberData={memberData}
                  orphanAssignments={orphanAssignments}
                  coreAnalysisValidated={coreAnalysisValidated}
                  onUpdateTaskStatus={handleUpdateTaskStatus}
                  onUpdateTaskOwner={handleUpdateTaskOwner}
                  onAddTask={handleAddTask}
                  onDeleteTask={handleDeleteTask}
                  onReorderTask={handleReorderTask}
                  onCompleteMemberQuest={handleCompleteMemberQuest}
                  onShuffleOrphans={handleShuffleOrphans}
                  onUpdateDecisions={handleUpdateDecisions}
                  onNavigate={setActiveTab}
                  onOpenMemberTab={handleOpenMemberTab}
                  onAskAiTask={handleAskAiTask}
                  onOpenAssistant={handleOpenAssistantPrompt}
                  customUploadedData={customUploadedData}
                />
              </ViewErrorBoundary>
            )}

            {activeTab === 'team' && (
              <ViewErrorBoundary
                language={language}
                viewName="Team Members"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <Suspense fallback={<ViewSkeleton language={language} variant="default" />}>
                  <TeamMembersView
                    language={language}
                    uiMode={uiMode}
                    tasks={tasks}
                    alarms={alarms}
                    resolvedAlarmIds={resolvedAlarmIds}
                    workspaceData={workspaceData}
                    decisions={decisions}
                    manualGoldOverrides={manualGoldOverrides}
                    studioConfig={studioConfig}
                    memberData={memberData}
                    orphanAssignments={orphanAssignments}
                    coreAnalysisValidated={coreAnalysisValidated}
                    activeMember={activeMember}
                    activeSubTab={activeMemberSubTab}
                    onChangeMember={setActiveMember}
                    onChangeSubTab={setActiveMemberSubTab}
                    onUpdateTaskStatus={handleUpdateTaskStatus}
                    onAddTask={handleAddTask}
                    onDeleteTask={handleDeleteTask}
                    onReorderTask={handleReorderTask}
                    onCompleteMemberQuest={handleCompleteMemberQuest}
                    onToggleValidateCoreAnalysis={handleToggleValidateCoreAnalysis}
                    onToggleValidateDataset={handleToggleValidateDataset}
                    onShuffleOrphans={handleShuffleOrphans}
                    onToggleResolveAlarm={handleToggleResolveAlarm}
                    onUpdateDecisions={handleUpdateDecisions}
                    onUpdateStudioConfig={handleUpdateStudioConfig}
                    onSaveGoldOverrides={handleSaveGoldWithInvalidation}
                    onAddMemberDataset={handleAddMemberDataset}
                    onDeleteMemberDataset={handleDeleteMemberDataset}
                    onAddMemberNote={handleAddMemberNote}
                    onDeleteMemberNote={handleDeleteMemberNote}
                    onNavigate={setActiveTab}
                    onAskAiTask={handleAskAiTask}
                    onOpenAssistant={handleOpenAssistantPrompt}
                    customUploadedData={customUploadedData}
                  />
                </Suspense>
              </ViewErrorBoundary>
            )}

            {activeTab === 'alarms' && (
              <ViewErrorBoundary
                language={language}
                viewName="Alarms"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <Suspense fallback={<ViewSkeleton language={language} variant="default" />}>
                  <AlarmsView
                    language={language}
                    alarms={alarms}
                    alarmNotes={alarmNotes}
                    onToggleResolveAlarm={handleToggleResolveAlarm}
                    onUpdateAlarmNote={handleUpdateAlarmNote}
                    onNavigate={setActiveTab}
                  />
                </Suspense>
              </ViewErrorBoundary>
            )}

            {activeTab === 'datalab' && (
              <ViewErrorBoundary
                language={language}
                viewName="Data Lab"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <div className="space-y-6">
                  <TeamDataFetcher language={language} />
                  <Suspense fallback={<ViewSkeleton language={language} variant="table" />}>
                    <DataLabView
                      language={language}
                      data={workspaceData}
                      decisions={decisions}
                      manualGoldOverrides={manualGoldOverrides}
                      onSaveGoldOverrides={handleSaveGoldWithInvalidation}
                      onRetryData={handleRetryData}
                    />
                  </Suspense>
                </div>
              </ViewErrorBoundary>
            )}

            {activeTab === 'econometrics' && (
              <ViewErrorBoundary
                language={language}
                viewName="Econometrics"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <Suspense fallback={<ViewSkeleton language={language} variant="charts" />}>
                  <EconometricsView
                    language={language}
                    data={workspaceData}
                    decisions={decisions}
                    manualGoldOverrides={manualGoldOverrides}
                    onRetryData={handleRetryData}
                  />
                </Suspense>
              </ViewErrorBoundary>
            )}

            {activeTab === 'extensions' && (
              <ViewErrorBoundary
                language={language}
                viewName="Extensions"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <Suspense fallback={<ViewSkeleton language={language} variant="charts" />}>
                  <ExtensionsView
                    language={language}
                    data={workspaceData}
                    manualGoldOverrides={manualGoldOverrides}
                  />
                </Suspense>
              </ViewErrorBoundary>
            )}

            {activeTab === 'defense' && (
              <ViewErrorBoundary
                language={language}
                viewName="Paper & Defense"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <Suspense fallback={<ViewSkeleton language={language} variant="document" />}>
                  <PaperDefenseView
                    language={language}
                    data={workspaceData}
                    decisions={decisions}
                    manualGoldOverrides={manualGoldOverrides}
                    tasks={tasks}
                    studioConfig={studioConfig}
                    memberData={memberData}
                    customUploadedData={customUploadedData}
                    onUpdateStudioConfig={handleUpdateStudioConfig}
                    onOpenAssistant={handleOpenAssistantPrompt}
                    onRetryData={handleRetryData}
                  />
                </Suspense>
              </ViewErrorBoundary>
            )}

            {activeTab === 'quality' && (
              <ViewErrorBoundary
                language={language}
                viewName="Quality Checker"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <Suspense fallback={<ViewSkeleton language={language} variant="default" />}>
                  <QualityCheckerView customUploadedData={customUploadedData} />
                </Suspense>
              </ViewErrorBoundary>
            )}

            {activeTab === 'my_data' && (
              <ViewErrorBoundary
                language={language}
                viewName="Import & Mes Données"
                onRetryData={handleRetryData}
                onReturnHome={handleReturnHome}
              >
                <DataUploader language={language} onDataChange={setCustomUploadedData} />
              </ViewErrorBoundary>
            )}
          </div>
        )}
      </main>

      {assistantOpen && (
        <Suspense fallback={null}>
          <AssistantDrawer
            isOpen={assistantOpen}
            onClose={() => setAssistantOpen(false)}
            language={language}
            pendingPrompt={pendingAiPrompt}
            activeTab={activeTab}
            activeMember={activeMember}
            tasks={tasks}
            alarms={alarms}
            alarmNotes={alarmNotes}
            decisions={decisions}
            studioConfig={studioConfig}
            memberData={memberData}
            orphanAssignments={orphanAssignments}
            coreAnalysisValidated={coreAnalysisValidated}
            workspaceData={workspaceData}
            manualGoldOverrides={manualGoldOverrides}
            onExecuteActions={handleExecuteBotActions}
          />
        </Suspense>
      )}

      {syncModalOpen && (
        <Suspense fallback={null}>
          <TeamSyncModal
            isOpen={syncModalOpen}
            onClose={() => setSyncModalOpen(false)}
            language={language}
            activeWorkspace={activeWorkspace}
            wsConnected={wsConnected}
            syncedMembers={syncedMembers}
            syncBusy={syncBusy}
            syncError={syncError}
            selectedMemberSlot={selectedMemberSlot}
            displayName={displayName}
            onChangeDisplayName={setDisplayName}
            onChangeMemberSlot={handleChangeMemberSlot}
            onReconnectOpenWorkspace={() => void connectOpenWorkspace()}
          />
        </Suspense>
      )}
    </div>
  );
}
