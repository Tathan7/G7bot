import React, { useMemo, useState } from 'react';
import type {
  CoreAnalysisValidationMap,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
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
import {
  computeStudioSnapshot,
  downloadPresentationPptx,
  getMemberSlideSpecs,
} from '../utils/documentEngine';
import type { StoredCustomUploadedData } from '../utils/customUploadedDataStorage';
import { buildMemberRobotAnalysisSummary, buildRobotDiagnostics } from '../utils/robotEngine';
import { MemberSelectorHeader } from './team/MemberSelectorHeader';
import { MemberRobotAnalysisBox } from './team/MemberRobotAnalysisBox';
import { MemberDiagnosticsSection } from './team/MemberDiagnosticsSection';
import { MemberDataWorkshop } from './team/MemberDataWorkshop';
import { MemberCurvesSection } from './team/MemberCurvesSection';
import { MemberSlidesPreview } from './team/MemberSlidesPreview';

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
  customUploadedData?: StoredCustomUploadedData | null;
}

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
  customUploadedData,
}) => {
  const isFuturistic = uiMode === 'futuristic';

  const [datasetUnit, setDatasetUnit] = useState('M$');
  const [applyMode, setApplyMode] = useState<MemberCustomSeries['applyMode']>('supplemental_chart');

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

  const memberPiece = snapshot.puzzlePieces.find((p) => p.owner === activeMember)!;
  const memberTasks = useMemo(
    () => tasks.filter((tk) => tk.owner === activeMember),
    [tasks, activeMember]
  );
  const memberDiagnostics = useMemo(
    () =>
      robotDiagnostics.filter((d) => activeMember === 'groupe' || d.owner === activeMember),
    [robotDiagnostics, activeMember]
  );
  const customAnalytics = snapshot.memberAnalytics[activeMember] ?? [];
  const isCoreValidated = Boolean(coreAnalysisValidated[activeMember]);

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

  const handlePrepareCsvUpload = (mode: MemberCustomSeries['applyMode'], unit?: string) => {
    setApplyMode(mode);
    if (unit) setDatasetUnit(unit);
  };

  const handleDownloadPptx = async () => {
    return downloadPresentationPptx(
      workspaceData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language,
      customUploadedData
    );
  };

  return (
    <div className="space-y-6">
      <div
        key={isFuturistic ? `member-${activeMember}` : 'base-member-wrap'}
        className={isFuturistic ? 'futuristic-dossier-open space-y-6' : 'space-y-6'}
      >
        <MemberSelectorHeader
          language={language}
          isFuturistic={isFuturistic}
          snapshot={snapshot}
          memberData={memberData}
          activeMember={activeMember}
          activeSubTab={activeSubTab}
          memberTasksCount={memberTasks.length}
          onChangeMember={onChangeMember}
          onChangeSubTab={onChangeSubTab}
          onShuffleOrphans={onShuffleOrphans}
          onCompleteMemberQuest={onCompleteMemberQuest}
          onNavigate={onNavigate}
          onOpenAssistant={onOpenAssistant}
        />

        <div
          key={isFuturistic ? `${activeMember}-${activeSubTab}` : 'base-subtab'}
          className={isFuturistic ? 'futuristic-member-open space-y-6' : 'space-y-6'}
        >
          {activeSubTab === 'robot_tasks' && (
            <div className="space-y-6">
              <MemberRobotAnalysisBox
                language={language}
                activeMember={activeMember}
                memberPiece={memberPiece}
                coreReport={coreReport}
                isCoreValidated={isCoreValidated}
                customAnalytics={customAnalytics}
                onToggleValidateCoreAnalysis={onToggleValidateCoreAnalysis}
                onToggleValidateDataset={onToggleValidateDataset}
              />

              <MemberDiagnosticsSection
                language={language}
                activeMember={activeMember}
                workspaceData={workspaceData}
                decisions={decisions}
                manualGoldOverrides={manualGoldOverrides}
                studioConfig={studioConfig}
                memberData={memberData}
                memberDiagnostics={memberDiagnostics}
                memberTasks={memberTasks}
                onShuffleOrphans={onShuffleOrphans}
                onToggleResolveAlarm={onToggleResolveAlarm}
                onUpdateDecisions={onUpdateDecisions}
                onUpdateStudioConfig={onUpdateStudioConfig}
                onSaveGoldOverrides={onSaveGoldOverrides}
                onAddMemberNote={onAddMemberNote}
                onUpdateTaskStatus={onUpdateTaskStatus}
                onAddTask={onAddTask}
                onDeleteTask={onDeleteTask}
                onReorderTask={onReorderTask}
                onAskAiTask={onAskAiTask}
                onPrepareCsvUpload={handlePrepareCsvUpload}
                onChangeSubTab={onChangeSubTab}
              />
            </div>
          )}

          {activeSubTab === 'add_data' && (
            <MemberDataWorkshop
              language={language}
              activeMember={activeMember}
              workspaceData={workspaceData}
              manualGoldOverrides={manualGoldOverrides}
              memberData={memberData}
              customAnalytics={customAnalytics}
              slidesCount={memberSlides.length}
              applyMode={applyMode}
              datasetUnit={datasetUnit}
              onChangeApplyMode={setApplyMode}
              onChangeDatasetUnit={setDatasetUnit}
              onAddMemberDataset={onAddMemberDataset}
              onDeleteMemberDataset={onDeleteMemberDataset}
              onToggleValidateDataset={onToggleValidateDataset}
              onAddMemberNote={onAddMemberNote}
              onDeleteMemberNote={onDeleteMemberNote}
              onChangeSubTab={onChangeSubTab}
            />
          )}

          {activeSubTab === 'curves_analysis' && (
            <div className="space-y-6">
              <MemberRobotAnalysisBox
                language={language}
                activeMember={activeMember}
                memberPiece={memberPiece}
                coreReport={coreReport}
                isCoreValidated={isCoreValidated}
                customAnalytics={customAnalytics}
                onToggleValidateCoreAnalysis={onToggleValidateCoreAnalysis}
                onToggleValidateDataset={onToggleValidateDataset}
              />

              <MemberCurvesSection
                language={language}
                activeMember={activeMember}
                workspaceData={workspaceData}
                decisions={decisions}
                manualGoldOverrides={manualGoldOverrides}
                studioConfig={studioConfig}
                memberData={memberData}
                snapshot={snapshot}
                customAnalytics={customAnalytics}
                onChangeSubTab={onChangeSubTab}
              />
            </div>
          )}

          {activeSubTab === 'my_slides' && (
            <MemberSlidesPreview
              language={language}
              memberSlides={memberSlides}
              onDownloadPptx={handleDownloadPptx}
            />
          )}
        </div>
      </div>
    </div>
  );
};
