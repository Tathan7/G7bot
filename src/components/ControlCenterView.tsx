import React, { useMemo } from 'react';
import type {
  CoreAnalysisValidationMap,
  LanguageCode,
  MemberDataMap,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  ResearchAlarm,
  StudioConfig,
  TaskStatus,
  TeamMemberOwner,
  UiMode,
  WorkspaceApiResponse,
  WorkspaceTab,
} from '../types/research';
import { computeStudioSnapshot } from '../utils/documentEngine';
import { buildRobotDiagnostics } from '../utils/robotEngine';
import type { StoredCustomUploadedData } from '../utils/customUploadedDataStorage';
import type { MemberSubTab } from './TeamMembersView';
import { MemberFoldersGrid } from './control-center/MemberFoldersGrid';
import { DeliverablesEngineBanner } from './control-center/DeliverablesEngineBanner';
import { RobotVsNeedsPanel } from './control-center/RobotVsNeedsPanel';
import { DownstreamFoldersGrid } from './control-center/DownstreamFoldersGrid';
import { TaskBoardSection } from './control-center/TaskBoardSection';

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
  customUploadedData?: StoredCustomUploadedData | null;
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
  customUploadedData,
}) => {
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

  const doneCount = useMemo(
    () => tasks.filter((tk) => tk.status === 'done').length,
    [tasks]
  );
  const activeAlarmTotal = useMemo(
    () =>
      alarms.filter((a) => !a.isResolved && (a.severity === 'critical' || a.severity === 'warning'))
        .length,
    [alarms]
  );

  const wbOk = workspaceData?.external.worldBank.status === 'ok';
  const goldOk = workspaceData?.external.gold.status === 'ok';
  const isFuturistic = uiMode === 'futuristic';

  return (
    <div className="space-y-7">
      <MemberFoldersGrid
        language={language}
        isFuturistic={isFuturistic}
        snapshot={snapshot}
        memberData={memberData}
        diagnostics={diagnostics}
        onShuffleOrphans={onShuffleOrphans}
        onOpenAssistant={onOpenAssistant}
        onOpenMemberTab={onOpenMemberTab}
        onCompleteMemberQuest={onCompleteMemberQuest}
      />

      <DeliverablesEngineBanner
        language={language}
        doneCount={doneCount}
        totalTasks={tasks.length}
        snapshot={snapshot}
        workspaceData={workspaceData}
        decisions={decisions}
        manualGoldOverrides={manualGoldOverrides}
        studioConfig={studioConfig}
        memberData={memberData}
        customUploadedData={customUploadedData}
      />

      <RobotVsNeedsPanel
        language={language}
        snapshot={snapshot}
        diagnostics={diagnostics}
        onShuffleOrphans={onShuffleOrphans}
        onCompleteMemberQuest={onCompleteMemberQuest}
        onOpenMemberTab={onOpenMemberTab}
        onOpenAssistant={onOpenAssistant}
      />

      <DownstreamFoldersGrid
        language={language}
        isFuturistic={isFuturistic}
        snapshot={snapshot}
        activeAlarmTotal={activeAlarmTotal}
        wbOk={wbOk}
        goldOk={goldOk}
        decisions={decisions}
        onNavigate={onNavigate}
        onUpdateDecisions={onUpdateDecisions}
      />

      <TaskBoardSection
        language={language}
        tasks={tasks}
        onUpdateTaskStatus={onUpdateTaskStatus}
        onUpdateTaskOwner={onUpdateTaskOwner}
        onAddTask={onAddTask}
        onDeleteTask={onDeleteTask}
        onReorderTask={onReorderTask}
        onNavigate={onNavigate}
        onAskAiTask={onAskAiTask}
      />
    </div>
  );
};
