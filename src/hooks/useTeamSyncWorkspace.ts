import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CoreAnalysisValidationMap,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  TaskStatus,
  TeamMemberOwner,
} from '../types/research';
import { DEFAULT_STUDIO_CONFIG } from '../data/projectBlueprint';
import { buildOrphanAssignments } from '../utils/robotEngine';
import {
  openSharedWorkspace,
  subscribeToSharedWorkspace,
  syncAddDataset,
  syncAddNote,
  syncBatchTasks,
  syncCreateTask,
  syncDeleteContribution,
  syncDeleteTask,
  syncMemberSlot,
  syncUpdateDatasetValidation,
  syncUpdateTask,
  syncWorkspaceFields,
  type ActiveWorkspaceLink,
  type PublicWorkspaceSnapshot,
  type SyncedMemberInfo,
} from '../utils/teamSync';
import {
  DEFAULT_CORE_VALIDATED,
  DEFAULT_DECISIONS,
  loadInitialTasks,
  loadJsonArray,
  loadJsonObject,
  normalizeLegacyText,
  normalizeOwner,
  safeGetStorage,
  safeSetStorage,
  sanitizeMemberData,
  STORAGE_KEYS,
} from '../utils/workspaceStorage';

export function useTeamSyncWorkspace() {
  const [tasks, setTasks] = useState<ProjectTask[]>(() => loadInitialTasks());
  const [decisions, setDecisions] = useState<ProjectDecisions>(() => ({
    ...DEFAULT_DECISIONS,
    ...loadJsonObject(STORAGE_KEYS.decisions, DEFAULT_DECISIONS),
  }));
  const [resolvedAlarmIds, setResolvedAlarmIds] = useState<string[]>(() =>
    loadJsonArray<string>(STORAGE_KEYS.resolvedAlarms, []).filter((x) => typeof x === 'string')
  );
  const [alarmNotes, setAlarmNotes] = useState<Record<string, string>>(() =>
    loadJsonObject(STORAGE_KEYS.alarmNotes, {})
  );
  const [manualGoldOverrides, setManualGoldOverrides] = useState<Record<number, number | null>>(
    () => loadJsonObject(STORAGE_KEYS.goldOverrides, {})
  );
  const [studioConfig, setStudioConfig] = useState<StudioConfig>(() => {
    const saved = loadJsonObject<Partial<StudioConfig>>(STORAGE_KEYS.studioConfig, {});
    return {
      ...DEFAULT_STUDIO_CONFIG,
      ...saved,
      universityName:
        typeof saved.universityName === 'string' && saved.universityName
          ? normalizeLegacyText(saved.universityName)
          : DEFAULT_STUDIO_CONFIG.universityName,
    };
  });
  const [memberData, setMemberData] = useState<MemberDataMap>(() =>
    sanitizeMemberData(loadJsonObject<Partial<MemberDataMap>>(STORAGE_KEYS.memberData, {}))
  );
  const [orphanAssignments, setOrphanAssignments] = useState<OrphanAssignmentMap>(() =>
    buildOrphanAssignments(
      loadJsonObject<OrphanAssignmentMap>(STORAGE_KEYS.orphanAssignments, {}),
      false
    )
  );
  const [coreAnalysisValidated, setCoreAnalysisValidated] = useState<CoreAnalysisValidationMap>(() => ({
    ...DEFAULT_CORE_VALIDATED,
    ...loadJsonObject<Partial<CoreAnalysisValidationMap>>(STORAGE_KEYS.coreValidated, {}),
  }));

  const [selectedMemberSlot, setSelectedMemberSlot] = useState<TeamMemberOwner>(() =>
    normalizeOwner(safeGetStorage(STORAGE_KEYS.memberSlot) || 'ethan')
  );
  const [displayName, setDisplayName] = useState<string>(
    () => safeGetStorage(STORAGE_KEYS.displayName) || ''
  );
  const [activeWorkspace, setActiveWorkspace] = useState<ActiveWorkspaceLink | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [syncedMembers, setSyncedMembers] = useState<SyncedMemberInfo[]>([]);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const syncContextRef = useRef<{
    workspace: ActiveWorkspaceLink | null;
    slot: TeamMemberOwner;
  }>({ workspace: null, slot: selectedMemberSlot });

  useEffect(() => {
    syncContextRef.current = {
      workspace: activeWorkspace,
      slot: selectedMemberSlot,
    };
  }, [activeWorkspace, selectedMemberSlot]);

  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.memberSlot, selectedMemberSlot);
  }, [selectedMemberSlot]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.displayName, displayName);
  }, [displayName]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.memberData, JSON.stringify(memberData));
  }, [memberData]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.orphanAssignments, JSON.stringify(orphanAssignments));
  }, [orphanAssignments]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.coreValidated, JSON.stringify(coreAnalysisValidated));
  }, [coreAnalysisValidated]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.tasks, JSON.stringify(tasks));
  }, [tasks]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.decisions, JSON.stringify(decisions));
  }, [decisions]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.resolvedAlarms, JSON.stringify(resolvedAlarmIds));
  }, [resolvedAlarmIds]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.alarmNotes, JSON.stringify(alarmNotes));
  }, [alarmNotes]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.goldOverrides, JSON.stringify(manualGoldOverrides));
  }, [manualGoldOverrides]);
  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.studioConfig, JSON.stringify(studioConfig));
  }, [studioConfig]);

  const applyRemoteSnapshot = useCallback((snapshot: PublicWorkspaceSnapshot) => {
    const remote = snapshot.state;
    if (remote.decisions) setDecisions((prev) => ({ ...prev, ...remote.decisions }));
    if (remote.studioConfig) setStudioConfig((prev) => ({ ...prev, ...remote.studioConfig }));
    if (remote.coreAnalysisValidated) {
      setCoreAnalysisValidated((prev) => ({ ...prev, ...remote.coreAnalysisValidated }));
    }
    if (remote.orphanAssignments) setOrphanAssignments(remote.orphanAssignments);
    if (Array.isArray(remote.resolvedAlarmIds)) setResolvedAlarmIds(remote.resolvedAlarmIds);
    if (remote.alarmNotes) setAlarmNotes(remote.alarmNotes);
    if (remote.manualGoldOverrides) setManualGoldOverrides(remote.manualGoldOverrides);
    if (Array.isArray(snapshot.tasks) && snapshot.tasks.length > 0) setTasks(snapshot.tasks);
    if (snapshot.memberData) setMemberData(snapshot.memberData);
    if (Array.isArray(snapshot.members)) setSyncedMembers(snapshot.members);
  }, []);

  const connectOpenWorkspace = useCallback(async () => {
    setSyncBusy(true);
    setSyncError(null);
    try {
      let requestedTeam: string | undefined;
      try {
        const params = new URLSearchParams(window.location.search);
        const tParam = params.get('team')?.trim();
        if (tParam) requestedTeam = tParam;
        if (params.has('team') || params.has('code')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      } catch {
        // ignore URL errors
      }

      const { link, snapshot } = await openSharedWorkspace({
        workspaceId: requestedTeam,
        memberSlot: syncContextRef.current.slot,
        displayName,
        title: studioConfig.paperTitle || 'G7 Gold-OFDI Research Team',
        initialState: {
          decisions,
          studioConfig,
          coreAnalysisValidated,
          orphanAssignments,
          resolvedAlarmIds,
          alarmNotes,
          manualGoldOverrides,
        },
        tasks,
        memberData,
      });
      setActiveWorkspace(link);
      applyRemoteSnapshot(snapshot);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Erreur de connexion temps réel');
    } finally {
      setSyncBusy(false);
    }
  }, [
    alarmNotes,
    applyRemoteSnapshot,
    coreAnalysisValidated,
    decisions,
    displayName,
    manualGoldOverrides,
    memberData,
    orphanAssignments,
    resolvedAlarmIds,
    studioConfig,
    tasks,
  ]);

  const initialAutoConnectRef = useRef(false);
  useEffect(() => {
    if (initialAutoConnectRef.current) return;
    initialAutoConnectRef.current = true;
    void connectOpenWorkspace();
  }, [connectOpenWorkspace]);

  useEffect(() => {
    if (!activeWorkspace?.workspaceId) return;
    const unsub = subscribeToSharedWorkspace({
      workspaceId: activeWorkspace.workspaceId,
      onSnapshot: applyRemoteSnapshot,
      onConnectionChange: setWsConnected,
    });
    return unsub;
  }, [activeWorkspace?.workspaceId, applyRemoteSnapshot]);

  const alarmNotesDebounceRef = useRef<number | null>(null);
  const studioDebounceRef = useRef<number | null>(null);

  const handleChangeMemberSlot = useCallback(
    (slot: TeamMemberOwner) => {
      setSelectedMemberSlot(slot);
      if (activeWorkspace) {
        void syncMemberSlot({
          workspaceId: activeWorkspace.workspaceId,
          memberSlot: slot,
          displayName,
        });
      }
    },
    [activeWorkspace, displayName]
  );

  const handleUpdateTaskStatus = useCallback((id: string, status: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncUpdateTask(workspace.workspaceId, id, { status });
  }, []);

  const handleUpdateTaskOwner = useCallback((id: string, owner: TeamMemberOwner) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, owner } : t)));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncUpdateTask(workspace.workspaceId, id, { owner });
  }, []);

  const handleAddTask = useCallback((task: Omit<ProjectTask, 'id'>) => {
    const newTask: ProjectTask = {
      ...task,
      id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    setTasks((prev) => [newTask, ...prev]);
    const { workspace } = syncContextRef.current;
    if (workspace) void syncCreateTask(workspace.workspaceId, newTask);
  }, []);

  const handleDeleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncDeleteTask(workspace.workspaceId, id);
  }, []);

  const handleReorderTask = useCallback(
    (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
      setTasks((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        if (idx === -1) return prev;
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        if (direction === 'top') copy.unshift(item);
        else if (direction === 'bottom') copy.push(item);
        else if (direction === 'up') copy.splice(Math.max(0, idx - 1), 0, item);
        else copy.splice(Math.min(copy.length, idx + 1), 0, item);
        const { workspace } = syncContextRef.current;
        if (workspace) void syncBatchTasks(workspace.workspaceId, copy);
        return copy;
      });
    },
    []
  );

  const handleCompleteMemberQuest = useCallback(
    (member: TeamMemberOwner | 'all') => {
      const nextTasks = tasks.map((t) =>
        member === 'all' || t.owner === member ? { ...t, status: 'done' as TaskStatus } : t
      );
      setTasks(nextTasks);

      const nowIso = new Date().toISOString();
      const nextCoreVal: CoreAnalysisValidationMap =
        member === 'all'
          ? { ono: true, luca: true, ethan: true, via: true, groupe: true }
          : { ...coreAnalysisValidated, [member]: true };
      setCoreAnalysisValidated(nextCoreVal);

      const owners: TeamMemberOwner[] =
        member === 'all' ? ['ono', 'luca', 'ethan', 'via', 'groupe'] : [member];
      const datasetsToSync: Array<{ id: string; at: string }> = [];
      const nextMemberData = { ...memberData };
      for (const ow of owners) {
        const cur = nextMemberData[ow] ?? { datasets: [], notes: [] };
        nextMemberData[ow] = {
          ...cur,
          datasets: cur.datasets.map((ds) => {
            const at = ds.analysisValidatedAt ?? nowIso;
            if (!ds.analysisValidated) datasetsToSync.push({ id: ds.id, at });
            return {
              ...ds,
              analysisValidated: true,
              analysisValidatedAt: at,
            };
          }),
        };
      }
      setMemberData(nextMemberData);

      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncBatchTasks(workspace.workspaceId, nextTasks);
        void syncWorkspaceFields(workspace.workspaceId, {
          coreAnalysisValidated: nextCoreVal,
        });
        for (const ds of datasetsToSync) {
          void syncUpdateDatasetValidation(workspace.workspaceId, ds.id, true, ds.at);
        }
      }
    },
    [tasks, coreAnalysisValidated, memberData]
  );

  const handleToggleValidateCoreAnalysis = useCallback(
    (member: TeamMemberOwner) => {
      const nextCoreVal = { ...coreAnalysisValidated, [member]: !coreAnalysisValidated[member] };
      setCoreAnalysisValidated(nextCoreVal);
      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncWorkspaceFields(workspace.workspaceId, {
          coreAnalysisValidated: nextCoreVal,
        });
      }
    },
    [coreAnalysisValidated]
  );

  const handleToggleValidateDataset = useCallback(
    (member: TeamMemberOwner, datasetId: string) => {
      const cur = memberData[member] ?? { datasets: [], notes: [] };
      const target = cur.datasets.find((ds) => ds.id === datasetId);
      if (!target) return;
      const nextVal = !target.analysisValidated;
      const nextAt = nextVal ? new Date().toISOString() : '';

      setMemberData((prev) => {
        const entry = prev[member] ?? { datasets: [], notes: [] };
        return {
          ...prev,
          [member]: {
            ...entry,
            datasets: entry.datasets.map((ds) =>
              ds.id !== datasetId
                ? ds
                : {
                    ...ds,
                    analysisValidated: nextVal,
                    analysisValidatedAt: nextVal ? nextAt : undefined,
                  }
            ),
          },
        };
      });
      const { workspace } = syncContextRef.current;
      if (workspace) void syncUpdateDatasetValidation(workspace.workspaceId, datasetId, nextVal, nextAt);
    },
    [memberData]
  );

  const handleShuffleOrphans = useCallback(() => {
    const nextOrphans = buildOrphanAssignments(orphanAssignments, true);
    setOrphanAssignments(nextOrphans);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      void syncWorkspaceFields(workspace.workspaceId, {
        orphanAssignments: nextOrphans,
      });
    }
  }, [orphanAssignments]);

  const handleUpdateDecisions = useCallback(
    (patch: Partial<ProjectDecisions>) => {
      const nextDec = { ...decisions, ...patch };
      setDecisions(nextDec);
      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncWorkspaceFields(workspace.workspaceId, { decisions: nextDec });
      }
    },
    [decisions]
  );

  const handleUpdateStudioConfig = useCallback(
    (patch: Partial<StudioConfig>) => {
      const nextCfg = { ...studioConfig, ...patch };
      setStudioConfig(nextCfg);
      const { workspace } = syncContextRef.current;
      if (workspace) {
        if (studioDebounceRef.current) window.clearTimeout(studioDebounceRef.current);
        studioDebounceRef.current = window.setTimeout(() => {
          void syncWorkspaceFields(workspace.workspaceId, { studioConfig: nextCfg });
        }, 1100);
      }
    },
    [studioConfig]
  );

  const handleToggleResolveAlarm = useCallback(
    (id: string) => {
      const nextAlarms = resolvedAlarmIds.includes(id)
        ? resolvedAlarmIds.filter((x) => x !== id)
        : [...resolvedAlarmIds, id];
      setResolvedAlarmIds(nextAlarms);
      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncWorkspaceFields(workspace.workspaceId, { resolvedAlarmIds: nextAlarms });
      }
    },
    [resolvedAlarmIds]
  );

  const handleUpdateAlarmNote = useCallback(
    (id: string, note: string) => {
      const nextNotes = { ...alarmNotes, [id]: note };
      setAlarmNotes(nextNotes);
      const { workspace } = syncContextRef.current;
      if (workspace) {
        if (alarmNotesDebounceRef.current) window.clearTimeout(alarmNotesDebounceRef.current);
        alarmNotesDebounceRef.current = window.setTimeout(() => {
          void syncWorkspaceFields(workspace.workspaceId, { alarmNotes: nextNotes });
        }, 1100);
      }
    },
    [alarmNotes]
  );

  const handleSaveGoldWithInvalidation = useCallback(
    (next: Record<number, number | null>) => {
      setManualGoldOverrides(next);
      const nextCoreVal = { ...coreAnalysisValidated, via: false, groupe: false };
      setCoreAnalysisValidated(nextCoreVal);
      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncWorkspaceFields(workspace.workspaceId, {
          manualGoldOverrides: next,
          coreAnalysisValidated: nextCoreVal,
        });
      }
    },
    [coreAnalysisValidated]
  );

  const handleAddMemberDataset = useCallback(
    (member: TeamMemberOwner, dataset: Omit<MemberCustomSeries, 'id' | 'createdAt'>) => {
      const newItem: MemberCustomSeries = {
        ...dataset,
        id: `ds-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        createdAt: new Date().toISOString(),
        analysisValidated: false,
      };
      setMemberData((prev) => ({
        ...prev,
        [member]: {
          datasets: [newItem, ...(prev[member]?.datasets ?? [])],
          notes: prev[member]?.notes ?? [],
        },
      }));

      const nextCoreVal = {
        ...coreAnalysisValidated,
        [member]: false,
        groupe: false,
      };
      setCoreAnalysisValidated(nextCoreVal);

      let nextGold = manualGoldOverrides;
      if (dataset.applyMode === 'gold_override') {
        nextGold = { ...manualGoldOverrides };
        for (const pt of dataset.points) {
          if (pt.year >= 2007 && pt.year <= 2025 && pt.value > 0) {
            nextGold[pt.year] = pt.value;
          }
        }
        setManualGoldOverrides(nextGold);
      }

      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncAddDataset(workspace.workspaceId, member, newItem);
        void syncWorkspaceFields(workspace.workspaceId, {
          coreAnalysisValidated: nextCoreVal,
          ...(dataset.applyMode === 'gold_override' ? { manualGoldOverrides: nextGold } : {}),
        });
      }
    },
    [coreAnalysisValidated, manualGoldOverrides]
  );

  const handleDeleteMemberDataset = useCallback((member: TeamMemberOwner, datasetId: string) => {
    setMemberData((prev) => ({
      ...prev,
      [member]: {
        datasets: (prev[member]?.datasets ?? []).filter((d) => d.id !== datasetId),
        notes: prev[member]?.notes ?? [],
      },
    }));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncDeleteContribution(workspace.workspaceId, datasetId);
  }, []);

  const handleAddMemberNote = useCallback(
    (member: TeamMemberOwner, note: Omit<MemberWrittenNote, 'id' | 'createdAt'>) => {
      const newNote: MemberWrittenNote = {
        ...note,
        id: `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        createdAt: new Date().toISOString(),
      };
      setMemberData((prev) => ({
        ...prev,
        [member]: {
          datasets: prev[member]?.datasets ?? [],
          notes: [newNote, ...(prev[member]?.notes ?? [])],
        },
      }));
      const { workspace } = syncContextRef.current;
      if (workspace) {
        void syncAddNote(workspace.workspaceId, member, newNote);
      }
    },
    []
  );

  const handleDeleteMemberNote = useCallback((member: TeamMemberOwner, noteId: string) => {
    setMemberData((prev) => ({
      ...prev,
      [member]: {
        datasets: prev[member]?.datasets ?? [],
        notes: (prev[member]?.notes ?? []).filter((n) => n.id !== noteId),
      },
    }));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncDeleteContribution(workspace.workspaceId, noteId);
  }, []);

  return {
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
  };
}
