import { useCallback } from 'react';
import type React from 'react';
import type {
  BotAction,
  CoreAnalysisValidationMap,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  TeamMemberOwner,
  UiMode,
  WorkspaceApiResponse,
  WorkspaceTab,
} from '../types/research';
import {
  computeStudioSnapshot,
  downloadPaperAsWordDoc,
  downloadPresentationPptx,
  triggerDownloadMasterCsv,
} from '../utils/documentEngine';
import type { StoredCustomUploadedData } from '../utils/customUploadedDataStorage';
import { parseCustomCsvOrText } from '../utils/robotEngine';
import {
  syncAddDataset,
  syncAddNote,
  syncBatchTasks,
  syncCreateTask,
  syncDeleteTask,
  syncUpdateDatasetValidation,
  syncUpdateTask,
  syncWorkspaceFields,
  type ActiveWorkspaceLink,
} from '../utils/teamSync';

interface UseBotActionExecutorParams {
  language: LanguageCode;
  activeMember: TeamMemberOwner;
  tasks: ProjectTask[];
  decisions: ProjectDecisions;
  studioConfig: StudioConfig;
  manualGoldOverrides: Record<number, number | null>;
  memberData: MemberDataMap;
  coreAnalysisValidated: CoreAnalysisValidationMap;
  resolvedAlarmIds: string[];
  alarmNotes: Record<string, string>;
  workspaceData: WorkspaceApiResponse | null;
  customUploadedData?: StoredCustomUploadedData | null;
  syncContextRef: React.RefObject<{ workspace: ActiveWorkspaceLink | null; slot: TeamMemberOwner }>;
  setLanguage: (lang: LanguageCode) => void;
  setUiMode: (mode: UiMode) => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  setActiveMember: (member: TeamMemberOwner) => void;
  setTasks: React.Dispatch<React.SetStateAction<ProjectTask[]>>;
  setDecisions: React.Dispatch<React.SetStateAction<ProjectDecisions>>;
  setStudioConfig: React.Dispatch<React.SetStateAction<StudioConfig>>;
  setManualGoldOverrides: React.Dispatch<React.SetStateAction<Record<number, number | null>>>;
  setMemberData: React.Dispatch<React.SetStateAction<MemberDataMap>>;
  setCoreAnalysisValidated: React.Dispatch<React.SetStateAction<CoreAnalysisValidationMap>>;
  setResolvedAlarmIds: React.Dispatch<React.SetStateAction<string[]>>;
  setAlarmNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  handleShuffleOrphans: () => void;
  handleCompleteMemberQuest: (member: TeamMemberOwner | 'all') => void;
}

export function useBotActionExecutor(params: UseBotActionExecutorParams) {
  const {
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
  } = params;

  return useCallback(
    async (actions: BotAction[]): Promise<string[]> => {
      const labels: string[] = [];
      let nextTasks = [...tasks];
      let nextDecisions = { ...decisions };
      let nextStudio = { ...studioConfig };
      let nextGold = { ...manualGoldOverrides };
      let nextMemberData = { ...memberData };
      let nextCoreVal = { ...coreAnalysisValidated };
      let nextResolvedAlarms = [...resolvedAlarmIds];
      let nextAlarmNotes = { ...alarmNotes };
      let nextLang: LanguageCode = language;

      const workspacePatch: Partial<{
        decisions: ProjectDecisions;
        studioConfig: StudioConfig;
        coreAnalysisValidated: CoreAnalysisValidationMap;
        resolvedAlarmIds: string[];
        alarmNotes: Record<string, string>;
        manualGoldOverrides: Record<number, number | null>;
      }> = {};
      const addedTasks: Array<{ task: ProjectTask; orderIndex: number }> = [];
      const deletedTaskIds: string[] = [];
      const updatedTaskIds = new Set<string>();
      let batchTasksNeeded = false;
      const addedDatasets: Array<{ target: TeamMemberOwner; ds: MemberCustomSeries }> = [];
      const addedNotes: Array<{ target: TeamMemberOwner; note: MemberWrittenNote }> = [];
      const datasetValidations: Array<{ id: string; val: boolean; at: string }> = [];

      for (const act of actions) {
        if (act.type === 'set_language' && act.language) {
          if (act.language === 'fr' || act.language === 'en' || act.language === 'zh') {
            nextLang = act.language;
            setLanguage(act.language);
            labels.push(`Language → ${act.language.toUpperCase()}`);
          }
        } else if (act.type === 'set_ui_mode' && act.uiMode) {
          if (act.uiMode === 'base' || act.uiMode === 'futuristic') {
            setUiMode(act.uiMode);
            labels.push(`UI Mode → ${act.uiMode}`);
          }
        } else if (act.type === 'shuffle_orphan_tasks') {
          handleShuffleOrphans();
          labels.push('Orphan missing gaps randomly redistributed');
        } else if (act.type === 'validate_member_analysis') {
          const who = act.memberTab ?? act.taskOwner ?? 'all';
          const val = act.resolved ?? true;
          const nowIso = new Date().toISOString();
          nextCoreVal =
            who === 'all'
              ? { ono: val, luca: val, ethan: val, via: val, groupe: val }
              : { ...nextCoreVal, [who]: val };
          setCoreAnalysisValidated(nextCoreVal);
          workspacePatch.coreAnalysisValidated = nextCoreVal;

          const owners: TeamMemberOwner[] =
            who === 'all' ? ['ono', 'luca', 'ethan', 'via', 'groupe'] : [who as TeamMemberOwner];
          for (const ow of owners) {
            const cur = nextMemberData[ow] ?? { datasets: [], notes: [] };
            nextMemberData = {
              ...nextMemberData,
              [ow]: {
                ...cur,
                datasets: cur.datasets.map((ds) => {
                  const at = val ? nowIso : '';
                  datasetValidations.push({ id: ds.id, val, at });
                  return {
                    ...ds,
                    analysisValidated: val,
                    analysisValidatedAt: val ? nowIso : undefined,
                  };
                }),
              },
            };
          }
          setMemberData(nextMemberData);
          labels.push(`Robot analysis validated (${who})`);
        } else if (act.type === 'add_member_data') {
          const who: TeamMemberOwner = act.memberTab ?? activeMember;
          const currentContrib = nextMemberData[who] ?? { datasets: [], notes: [] };
          let updatedDatasets = [...currentContrib.datasets];
          let updatedNotes = [...currentContrib.notes];

          if (act.csvText) {
            const pts = parseCustomCsvOrText(act.csvText);
            if (pts.length > 0) {
              const ds: MemberCustomSeries = {
                id: `bot-ds-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                name: act.datasetName ?? `AI Dataset (${who})`,
                unit: 'Unit',
                applyMode: 'supplemental_chart',
                points: pts,
                createdAt: new Date().toISOString(),
                analysisValidated: false,
              };
              updatedDatasets = [ds, ...updatedDatasets];
              addedDatasets.push({ target: who, ds });
              nextCoreVal = { ...nextCoreVal, [who]: false, groupe: false };
              setCoreAnalysisValidated(nextCoreVal);
              workspacePatch.coreAnalysisValidated = nextCoreVal;
              labels.push(`CSV injected for ${who} (${pts.length} yrs)`);
            }
          }
          if (act.writtenNote) {
            const note: MemberWrittenNote = {
              id: `bot-note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              title: act.datasetName ?? `AI Note (${who})`,
              content: act.writtenNote,
              includeInPaper: true,
              createdAt: new Date().toISOString(),
            };
            updatedNotes = [note, ...updatedNotes];
            addedNotes.push({ target: who, note });
            labels.push(`Note added for ${who}`);
          }
          nextMemberData = {
            ...nextMemberData,
            [who]: { datasets: updatedDatasets, notes: updatedNotes },
          };
          setMemberData(nextMemberData);
        } else if (act.type === 'navigate') {
          if (act.targetTab) {
            setActiveTab(act.targetTab);
            labels.push(`Folder → ${act.targetTab}`);
          }
          if (act.memberTab) {
            setActiveMember(act.memberTab);
            if (!act.targetTab) setActiveTab('team');
            labels.push(`Member → ${act.memberTab}`);
          }
        } else if (act.type === 'update_task_status') {
          const st = act.taskStatus ?? 'done';
          if (act.taskId) {
            nextTasks = nextTasks.map((tk) => (tk.id === act.taskId ? { ...tk, status: st } : tk));
            updatedTaskIds.add(act.taskId);
            labels.push(`Task ${act.taskId} → ${st}`);
          } else if (act.taskOwner) {
            nextTasks = nextTasks.map((tk) =>
              act.taskOwner === 'all' || tk.owner === act.taskOwner ? { ...tk, status: st } : tk
            );
            batchTasksNeeded = true;
            labels.push(`Tasks (${act.taskOwner}) → ${st}`);
          }
        } else if (act.type === 'complete_member_quest') {
          const who = act.taskOwner ?? 'all';
          handleCompleteMemberQuest(who);
          nextTasks = nextTasks.map((tk) =>
            who === 'all' || tk.owner === who ? { ...tk, status: 'done' } : tk
          );
          labels.push(`Quest 100% locked (${who})`);
        } else if (act.type === 'update_task_details' && act.taskId) {
          nextTasks = nextTasks.map((tk) =>
            tk.id === act.taskId
              ? {
                  ...tk,
                  title: act.taskTitle ?? tk.title,
                  description: act.taskDescription ?? tk.description,
                  owner: act.taskOwner && act.taskOwner !== 'all' ? act.taskOwner : tk.owner,
                  phase: act.taskPhase ?? tk.phase,
                }
              : tk
          );
          updatedTaskIds.add(act.taskId);
          labels.push(`Task updated (${act.taskId})`);
        } else if (act.type === 'add_task' && act.taskTitle) {
          const newTask: ProjectTask = {
            id: `bot-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            title: act.taskTitle,
            description: act.taskDescription ?? 'Created by AI Bot',
            owner: act.taskOwner && act.taskOwner !== 'all' ? act.taskOwner : 'ethan',
            phase: act.taskPhase ?? 'extensions',
            status: act.taskStatus ?? 'todo',
            targetTab: act.targetTab ?? 'team',
            actionLabel: 'Open',
            isCustom: true,
          };
          nextTasks = [newTask, ...nextTasks];
          addedTasks.push({ task: newTask, orderIndex: -Date.now() });
          labels.push(`Added task: ${act.taskTitle}`);
        } else if (act.type === 'delete_task' && act.taskId) {
          nextTasks = nextTasks.filter((tk) => tk.id !== act.taskId);
          deletedTaskIds.push(act.taskId);
          labels.push(`Deleted task (${act.taskId})`);
        } else if (act.type === 'reorder_task' && act.taskId) {
          const idx = nextTasks.findIndex((tk) => tk.id === act.taskId);
          if (idx !== -1) {
            const [item] = nextTasks.splice(idx, 1);
            const dir = act.direction ?? 'top';
            if (dir === 'top') nextTasks.unshift(item);
            else if (dir === 'bottom') nextTasks.push(item);
            else if (dir === 'up') nextTasks.splice(Math.max(0, idx - 1), 0, item);
            else nextTasks.splice(Math.min(nextTasks.length, idx + 1), 0, item);
            batchTasksNeeded = true;
            labels.push(`Reordered (${dir})`);
          }
        } else if (act.type === 'resolve_alarm' && act.alarmId) {
          const shouldResolve = act.resolved ?? true;
          nextResolvedAlarms = shouldResolve
            ? nextResolvedAlarms.includes(act.alarmId)
              ? nextResolvedAlarms
              : [...nextResolvedAlarms, act.alarmId]
            : nextResolvedAlarms.filter((x) => x !== act.alarmId);
          setResolvedAlarmIds(nextResolvedAlarms);
          workspacePatch.resolvedAlarmIds = nextResolvedAlarms;
          labels.push(`Alarm ${act.alarmId} → ${shouldResolve ? 'resolved' : 'open'}`);
        } else if (act.type === 'set_alarm_note' && act.alarmId && act.note !== undefined) {
          nextAlarmNotes = { ...nextAlarmNotes, [act.alarmId]: act.note };
          setAlarmNotes(nextAlarmNotes);
          workspacePatch.alarmNotes = nextAlarmNotes;
          labels.push('Alarm note saved');
        } else if (act.type === 'update_decisions') {
          const patch: Partial<ProjectDecisions> = {};
          if (act.primaryOfdiSource) patch.primaryOfdiSource = act.primaryOfdiSource;
          if (act.scopeMode) patch.scopeMode = act.scopeMode;
          if (act.fxControlMode) patch.fxControlMode = act.fxControlMode;
          if (typeof act.standardizeFxToForeignPerUsd === 'boolean') {
            patch.standardizeFxToForeignPerUsd = act.standardizeFxToForeignPerUsd;
          }
          nextDecisions = { ...nextDecisions, ...patch };
          setDecisions(nextDecisions);
          workspacePatch.decisions = nextDecisions;
          labels.push('Econometric decisions updated');
        } else if (act.type === 'set_gold_price' && typeof act.year === 'number') {
          if (act.goldPrice === null || act.goldPrice === undefined) {
            const copy = { ...nextGold };
            delete copy[act.year];
            nextGold = copy;
          } else {
            nextGold = { ...nextGold, [act.year]: act.goldPrice };
          }
          setManualGoldOverrides(nextGold);
          workspacePatch.manualGoldOverrides = nextGold;
          labels.push(`Gold ${act.year} updated`);
        } else if (act.type === 'update_studio_config') {
          const patch: Partial<StudioConfig> = {};
          if (act.paperTitle) patch.paperTitle = act.paperTitle;
          if (act.subtitle) patch.subtitle = act.subtitle;
          if (act.universityName) patch.universityName = act.universityName;
          if (act.customOralNote !== undefined) patch.customOralNote = act.customOralNote;
          if (act.customPaperNote !== undefined) patch.customPaperNote = act.customPaperNote;
          if (act.preferredControl) patch.preferredControl = act.preferredControl;
          if (typeof act.excludePartial2023Ma === 'boolean') {
            patch.excludePartial2023Ma = act.excludePartial2023Ma;
          }
          nextStudio = { ...nextStudio, ...patch };
          setStudioConfig(nextStudio);
          workspacePatch.studioConfig = nextStudio;
          labels.push('Studio config updated');
        } else if (act.type === 'generate_export') {
          const snap = computeStudioSnapshot(
            workspaceData,
            nextDecisions,
            nextGold,
            nextTasks,
            nextStudio,
            nextMemberData,
            nextCoreVal
          );
          const kind = act.exportKind ?? 'pptx';
          if (kind === 'pptx' || kind === 'all_bundle') {
            const pptRes = await downloadPresentationPptx(
              workspaceData,
              nextDecisions,
              nextGold,
              nextStudio,
              snap,
              nextMemberData,
              nextLang,
              customUploadedData
            );
            labels.push(
              pptRes.usedCustomData
                ? `Le PPT a été généré avec vos données importées (${pptRes.rowCount} lignes)`
                : 'PowerPoint (.pptx) downloaded (default data)'
            );
          }
          if (kind === 'paper_doc' || kind === 'all_bundle') {
            downloadPaperAsWordDoc(
              workspaceData,
              nextDecisions,
              nextGold,
              nextStudio,
              snap,
              nextMemberData,
              nextLang
            );
            labels.push('Word Paper (.doc) downloaded');
          }
          if ((kind === 'master_csv' || kind === 'all_bundle') && workspaceData) {
            triggerDownloadMasterCsv(workspaceData, nextDecisions, nextGold, nextMemberData);
            labels.push('Master CSV downloaded');
          }
        }
      }

      setTasks(nextTasks);

      const { workspace } = syncContextRef.current;
      if (workspace) {
        if (Object.keys(workspacePatch).length > 0) {
          void syncWorkspaceFields(workspace.workspaceId, workspacePatch);
        }
        for (const { task } of addedTasks) {
          await syncCreateTask(workspace.workspaceId, task);
        }
        for (const delId of deletedTaskIds) {
          await syncDeleteTask(workspace.workspaceId, delId);
        }
        if (batchTasksNeeded) {
          await syncBatchTasks(workspace.workspaceId, nextTasks);
        } else {
          for (const updId of updatedTaskIds) {
            const tk = nextTasks.find((tItem) => tItem.id === updId);
            if (tk) {
              void syncUpdateTask(workspace.workspaceId, tk.id, {
                phase: tk.phase,
                title: tk.title,
                description: tk.description,
                owner: tk.owner,
                status: tk.status,
              });
            }
          }
        }
        for (const { target, ds } of addedDatasets) {
          void syncAddDataset(workspace.workspaceId, target, ds);
        }
        for (const { target, note } of addedNotes) {
          void syncAddNote(workspace.workspaceId, target, note);
        }
        for (const dv of datasetValidations) {
          void syncUpdateDatasetValidation(workspace.workspaceId, dv.id, dv.val, dv.at);
        }
      }

      return labels;
    },
    [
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
    ]
  );
}
