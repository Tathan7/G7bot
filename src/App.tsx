import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bot,
  Cloud,
  Coins,
  FileSpreadsheet,
  Folder,
  Globe,
  Layers,
  Puzzle,
  RefreshCw,
  Share2,
  Users,
} from 'lucide-react';
import type {
  BotAction,
  CoreAnalysisValidationMap,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  TaskStatus,
  TeamMemberOwner,
  UiMode,
  WorkspaceApiResponse,
  WorkspaceTab,
} from './types/research';
import {
  buildDynamicAlarms,
  DEFAULT_STUDIO_CONFIG,
  EMPTY_MEMBER_DATA,
  INITIAL_TASKS,
} from './data/projectBlueprint';
import { TRANSLATIONS } from './i18n/translations';
import { ControlCenterView } from './components/ControlCenterView';
import { TeamMembersView, type MemberSubTab } from './components/TeamMembersView';
import { AlarmsView } from './components/AlarmsView';
import { DataLabView } from './components/DataLabView';
import { EconometricsView } from './components/EconometricsView';
import { ExtensionsView } from './components/ExtensionsView';
import { PaperDefenseView } from './components/PaperDefenseView';
import { AssistantDrawer } from './components/AssistantDrawer';
import { TeamSyncModal } from './components/TeamSyncModal';
import {
  computeStudioSnapshot,
  downloadPaperAsWordDoc,
  downloadPresentationPptx,
  triggerDownloadMasterCsv,
} from './utils/documentEngine';
import { buildOrphanAssignments, parseCustomCsvOrText } from './utils/robotEngine';
import {
  clearTeamSyncSession,
  createSharedWorkspace,
  joinSharedWorkspace,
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
} from './utils/teamSync';

const STORAGE_KEYS = {
  language: 'g7_gold_ofdi_lang_v1',
  uiMode: 'g7_gold_ofdi_ui_mode_v1',
  memberData: 'g7_gold_ofdi_member_data_v1',
  orphanAssignments: 'g7_gold_ofdi_orphans_v1',
  coreValidated: 'g7_gold_ofdi_core_val_v1',
  tasks: 'g7_gold_ofdi_tasks_v2',
  tasksV1: 'g7_gold_ofdi_tasks_v1',
  decisions: 'g7_gold_ofdi_decisions_v1',
  resolvedAlarms: 'g7_gold_ofdi_resolved_alarms_v1',
  alarmNotes: 'g7_gold_ofdi_alarm_notes_v1',
  goldOverrides: 'g7_gold_ofdi_gold_overrides_v1',
  studioConfig: 'g7_gold_ofdi_studio_v1',
  memberSlot: 'g7_gold_ofdi_member_slot_v1',
  displayName: 'g7_gold_ofdi_display_name_v1',
  lastWorkspaceId: 'g7_gold_ofdi_last_ws_v1',
};

const DEFAULT_CORE_VALIDATED: CoreAnalysisValidationMap = {
  ono: false,
  luca: false,
  ethan: false,
  via: false,
  groupe: false,
};

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage quota / third-party iframe restrictions
  }
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function loadJsonObject<T extends object>(key: string, fallback: T): T {
  try {
    const raw = safeGetStorage(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function loadJsonArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = safeGetStorage(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeLegacyText(text: string): string {
  return text.replace(/Ethan \(Moi\)/g, 'Ethan').replace(/\bVia\b/g, 'Mia');
}

const VALID_OWNERS = new Set<TeamMemberOwner>(['ono', 'luca', 'ethan', 'via', 'groupe']);
const VALID_STATUSES = new Set<TaskStatus>(['todo', 'in_progress', 'done', 'blocked']);
const VALID_PHASES = new Set<ProjectTask['phase']>([
  'cadrage',
  'collecte',
  'econometrie',
  'extensions',
  'redaction',
]);

function normalizeOwner(owner: unknown): TeamMemberOwner {
  if (owner === 'moi') return 'ethan';
  if (owner === 'binome') return 'luca';
  if (typeof owner === 'string' && VALID_OWNERS.has(owner as TeamMemberOwner)) {
    return owner as TeamMemberOwner;
  }
  return 'groupe';
}

function sanitizeTasks(rawTasks: unknown[]): ProjectTask[] {
  const cleaned: ProjectTask[] = [];
  for (const item of rawTasks) {
    if (!isPlainObject(item) || typeof item.id !== 'string' || typeof item.title !== 'string') {
      continue;
    }
    cleaned.push({
      id: item.id,
      title: normalizeLegacyText(item.title),
      description: normalizeLegacyText(
        typeof item.description === 'string' ? item.description : ''
      ),
      owner: normalizeOwner(item.owner),
      phase:
        typeof item.phase === 'string' && VALID_PHASES.has(item.phase as ProjectTask['phase'])
          ? (item.phase as ProjectTask['phase'])
          : 'cadrage',
      status:
        typeof item.status === 'string' && VALID_STATUSES.has(item.status as TaskStatus)
          ? (item.status as TaskStatus)
          : 'todo',
      targetTab:
        typeof item.targetTab === 'string' ? (item.targetTab as WorkspaceTab) : undefined,
      actionLabel: typeof item.actionLabel === 'string' ? item.actionLabel : undefined,
      isCustom: Boolean(item.isCustom),
    });
  }
  return cleaned.length > 0 ? cleaned : INITIAL_TASKS;
}

function sanitizeMemberData(raw: Partial<MemberDataMap>): MemberDataMap {
  const result: MemberDataMap = {
    ono: { datasets: [], notes: [] },
    luca: { datasets: [], notes: [] },
    ethan: { datasets: [], notes: [] },
    via: { datasets: [], notes: [] },
    groupe: { datasets: [], notes: [] },
  };
  for (const ow of ['ono', 'luca', 'ethan', 'via', 'groupe'] as const) {
    const entry = raw[ow];
    if (isPlainObject(entry)) {
      result[ow] = {
        datasets: Array.isArray(entry.datasets)
          ? entry.datasets.filter((d) => isPlainObject(d) && Array.isArray(d.points))
          : [],
        notes: Array.isArray(entry.notes)
          ? entry.notes.filter((n) => isPlainObject(n) && typeof n.content === 'string')
          : [],
      };
    }
  }
  return result;
}

function loadInitialTasks(): ProjectTask[] {
  try {
    const rawV2 = safeGetStorage(STORAGE_KEYS.tasks);
    if (rawV2) {
      const parsed: unknown = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        return sanitizeTasks(parsed);
      }
    }
    const rawV1 = safeGetStorage(STORAGE_KEYS.tasksV1);
    if (rawV1) {
      const oldTasks: unknown = JSON.parse(rawV1);
      if (Array.isArray(oldTasks)) {
        const customMigrated = sanitizeTasks(
          oldTasks.filter((t) => isPlainObject(t) && Boolean(t.isCustom))
        );
        return [...customMigrated, ...INITIAL_TASKS];
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_TASKS;
}

const DEFAULT_DECISIONS: ProjectDecisions = {
  primaryOfdiSource: 'worldbank',
  scopeMode: 'fast_track',
  fxControlMode: 'common_macro',
  standardizeFxToForeignPerUsd: true,
};

interface DossierStyleMeta {
  id: WorkspaceTab;
  tabBgActive: string;
  tabTintIdle: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const DOSSIER_STYLES: DossierStyleMeta[] = [
  {
    id: 'overview',
    tabBgActive: 'bg-orange-600 text-white border-orange-700',
    tabTintIdle: 'bg-stone-300 text-stone-900 border-stone-400 hover:bg-orange-200',
    Icon: Puzzle,
  },
  {
    id: 'team',
    tabBgActive: 'bg-stone-800 text-orange-200 border-stone-900',
    tabTintIdle: 'bg-orange-200 text-stone-900 border-orange-400 hover:bg-orange-300',
    Icon: Users,
  },
  {
    id: 'alarms',
    tabBgActive: 'bg-orange-600 text-white border-orange-700',
    tabTintIdle: 'bg-stone-300 text-stone-900 border-stone-400 hover:bg-orange-200',
    Icon: AlertTriangle,
  },
  {
    id: 'datalab',
    tabBgActive: 'bg-stone-800 text-orange-200 border-stone-900',
    tabTintIdle: 'bg-orange-200 text-stone-900 border-orange-400 hover:bg-orange-300',
    Icon: FileSpreadsheet,
  },
  {
    id: 'econometrics',
    tabBgActive: 'bg-orange-600 text-white border-orange-700',
    tabTintIdle: 'bg-stone-300 text-stone-900 border-stone-400 hover:bg-orange-200',
    Icon: BarChart3,
  },
  {
    id: 'extensions',
    tabBgActive: 'bg-stone-800 text-orange-200 border-stone-900',
    tabTintIdle: 'bg-orange-200 text-stone-900 border-orange-400 hover:bg-orange-300',
    Icon: Layers,
  },
  {
    id: 'defense',
    tabBgActive: 'bg-orange-600 text-white border-orange-700',
    tabTintIdle: 'bg-stone-300 text-stone-900 border-stone-400 hover:bg-orange-200',
    Icon: BookOpen,
  },
];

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

  const [workspaceData, setWorkspaceData] = useState<WorkspaceApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<{
    text: string;
    taskTitle?: string;
    nonce: number;
  } | null>(null);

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

  // --- Independent Real-Time Team Sync (Server REST + WebSocket, Zero Google) ---
  const [selectedMemberSlot, setSelectedMemberSlot] = useState<TeamMemberOwner>(() =>
    normalizeOwner(safeGetStorage(STORAGE_KEYS.memberSlot) || 'ethan')
  );
  const [displayName, setDisplayName] = useState<string>(
    () => safeGetStorage(STORAGE_KEYS.displayName) || ''
  );
  const [lastWorkspaceId, setLastWorkspaceId] = useState<string>(
    () => safeGetStorage(STORAGE_KEYS.lastWorkspaceId) || ''
  );
  const [activeWorkspace, setActiveWorkspace] = useState<ActiveWorkspaceLink | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [syncedMembers, setSyncedMembers] = useState<SyncedMemberInfo[]>([]);
  const [pendingInvite, setPendingInvite] = useState<{ workspaceId: string; code: string } | null>(
    () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const team = params.get('team')?.trim();
        const code = params.get('code')?.trim();
        if (team && code) return { workspaceId: team, code };
      } catch {
        // ignore URL parse issues
      }
      return null;
    }
  );
  const [syncModalOpen, setSyncModalOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return Boolean(params.get('team')?.trim() && params.get('code')?.trim());
    } catch {
      return false;
    }
  });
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

  // Live WebSocket subscription when connected to a shared workspace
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

  const handleCreateSharedWorkspace = async (teamCode: string) => {
    setSyncBusy(true);
    setSyncError(null);
    try {
      const { link, snapshot } = await createSharedWorkspace({
        memberSlot: selectedMemberSlot,
        displayName,
        teamCode,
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
      setLastWorkspaceId(link.workspaceId);
      safeSetStorage(STORAGE_KEYS.lastWorkspaceId, link.workspaceId);
      applyRemoteSnapshot(snapshot);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Erreur création espace partagé');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleJoinWithTeamCode = async (workspaceId: string, teamCode: string) => {
    setSyncBusy(true);
    setSyncError(null);
    try {
      const { link, snapshot } = await joinSharedWorkspace({
        workspaceId: workspaceId.trim(),
        teamCode: teamCode.trim(),
        memberSlot: selectedMemberSlot,
        displayName,
      });
      setActiveWorkspace(link);
      setLastWorkspaceId(link.workspaceId);
      safeSetStorage(STORAGE_KEYS.lastWorkspaceId, link.workspaceId);
      applyRemoteSnapshot(snapshot);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Impossible de rejoindre cet espace');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleJoinPendingInvite = async () => {
    if (!pendingInvite) return;
    setSyncBusy(true);
    setSyncError(null);
    try {
      const { link, snapshot } = await joinSharedWorkspace({
        workspaceId: pendingInvite.workspaceId,
        inviteCode: pendingInvite.code,
        memberSlot: selectedMemberSlot,
        displayName,
      });
      setActiveWorkspace(link);
      setLastWorkspaceId(link.workspaceId);
      safeSetStorage(STORAGE_KEYS.lastWorkspaceId, link.workspaceId);
      setPendingInvite(null);
      applyRemoteSnapshot(snapshot);
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // ignore
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Impossible de rejoindre l’invitation');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleDisconnectSync = () => {
    clearTeamSyncSession();
    setActiveWorkspace(null);
    setSyncedMembers([]);
    setWsConnected(false);
  };

  const handleChangeMemberSlot = (slot: TeamMemberOwner) => {
    setSelectedMemberSlot(slot);
    if (activeWorkspace) {
      void syncMemberSlot({
        workspaceId: activeWorkspace.workspaceId,
        memberSlot: slot,
        displayName,
      });
    }
  };

  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.language, language);
  }, [language]);

  useEffect(() => {
    safeSetStorage(STORAGE_KEYS.uiMode, uiMode);
  }, [uiMode]);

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

  const fetchWorkspace = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setFetchError(null);

    try {
      const res = await fetch(
        forceRefresh ? '/api/research/workspace?refresh=1' : '/api/research/workspace'
      );
      if (!res.ok) {
        throw new Error(`Server HTTP ${res.status}`);
      }
      const json = (await res.json()) as WorkspaceApiResponse;
      setWorkspaceData(json);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Workspace loading failed');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchWorkspace(false);
  }, [fetchWorkspace]);

  const alarms = useMemo(
    () => buildDynamicAlarms(workspaceData, decisions, manualGoldOverrides, resolvedAlarmIds),
    [workspaceData, decisions, manualGoldOverrides, resolvedAlarmIds]
  );

  const activeAlarmsCount = alarms.filter(
    (a) => !a.isResolved && (a.severity === 'critical' || a.severity === 'warning')
  ).length;

  const handleUpdateTaskStatus = (id: string, status: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncUpdateTask(workspace.workspaceId, id, { status });
  };

  const handleUpdateTaskOwner = (id: string, owner: TeamMemberOwner) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, owner } : t)));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncUpdateTask(workspace.workspaceId, id, { owner });
  };

  const handleAddTask = (task: Omit<ProjectTask, 'id'>) => {
    const newTask: ProjectTask = {
      ...task,
      id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    setTasks((prev) => [newTask, ...prev]);
    const { workspace } = syncContextRef.current;
    if (workspace) void syncCreateTask(workspace.workspaceId, newTask);
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncDeleteTask(workspace.workspaceId, id);
  };

  const handleReorderTask = (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const copy = [...tasks];
    const [item] = copy.splice(idx, 1);
    if (direction === 'top') copy.unshift(item);
    else if (direction === 'bottom') copy.push(item);
    else if (direction === 'up') copy.splice(Math.max(0, idx - 1), 0, item);
    else copy.splice(Math.min(copy.length, idx + 1), 0, item);
    setTasks(copy);
    const { workspace } = syncContextRef.current;
    if (workspace) void syncBatchTasks(workspace.workspaceId, copy);
  };

  const handleCompleteMemberQuest = (member: TeamMemberOwner | 'all') => {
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
  };

  const handleToggleValidateCoreAnalysis = (member: TeamMemberOwner) => {
    const nextCoreVal = { ...coreAnalysisValidated, [member]: !coreAnalysisValidated[member] };
    setCoreAnalysisValidated(nextCoreVal);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      void syncWorkspaceFields(workspace.workspaceId, {
        coreAnalysisValidated: nextCoreVal,
      });
    }
  };

  const handleToggleValidateDataset = (member: TeamMemberOwner, datasetId: string) => {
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
  };

  const handleShuffleOrphans = () => {
    const nextOrphans = buildOrphanAssignments(orphanAssignments, true);
    setOrphanAssignments(nextOrphans);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      void syncWorkspaceFields(workspace.workspaceId, {
        orphanAssignments: nextOrphans,
      });
    }
  };

  const handleUpdateDecisions = (patch: Partial<ProjectDecisions>) => {
    const nextDec = { ...decisions, ...patch };
    setDecisions(nextDec);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      void syncWorkspaceFields(workspace.workspaceId, { decisions: nextDec });
    }
  };

  const handleUpdateStudioConfig = (patch: Partial<StudioConfig>) => {
    const nextCfg = { ...studioConfig, ...patch };
    setStudioConfig(nextCfg);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      if (studioDebounceRef.current) window.clearTimeout(studioDebounceRef.current);
      studioDebounceRef.current = window.setTimeout(() => {
        void syncWorkspaceFields(workspace.workspaceId, { studioConfig: nextCfg });
      }, 1100);
    }
  };

  const handleToggleResolveAlarm = (id: string) => {
    const nextAlarms = resolvedAlarmIds.includes(id)
      ? resolvedAlarmIds.filter((x) => x !== id)
      : [...resolvedAlarmIds, id];
    setResolvedAlarmIds(nextAlarms);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      void syncWorkspaceFields(workspace.workspaceId, { resolvedAlarmIds: nextAlarms });
    }
  };

  const handleUpdateAlarmNote = (id: string, note: string) => {
    const nextNotes = { ...alarmNotes, [id]: note };
    setAlarmNotes(nextNotes);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      if (alarmNotesDebounceRef.current) window.clearTimeout(alarmNotesDebounceRef.current);
      alarmNotesDebounceRef.current = window.setTimeout(() => {
        void syncWorkspaceFields(workspace.workspaceId, { alarmNotes: nextNotes });
      }, 1100);
    }
  };

  const handleSaveGoldWithInvalidation = (next: Record<number, number | null>) => {
    setManualGoldOverrides(next);
    // Gold changed => force re-verification of Mia & Team Robot analyses
    const nextCoreVal = { ...coreAnalysisValidated, via: false, groupe: false };
    setCoreAnalysisValidated(nextCoreVal);
    const { workspace } = syncContextRef.current;
    if (workspace) {
      void syncWorkspaceFields(workspace.workspaceId, {
        manualGoldOverrides: next,
        coreAnalysisValidated: nextCoreVal,
      });
    }
  };

  const handleAddMemberDataset = (
    member: TeamMemberOwner,
    dataset: Omit<MemberCustomSeries, 'id' | 'createdAt'>
  ) => {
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
  };

  const handleDeleteMemberDataset = (member: TeamMemberOwner, datasetId: string) => {
    setMemberData((prev) => ({
      ...prev,
      [member]: {
        datasets: (prev[member]?.datasets ?? []).filter((d) => d.id !== datasetId),
        notes: prev[member]?.notes ?? [],
      },
    }));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncDeleteContribution(workspace.workspaceId, datasetId);
  };

  const handleAddMemberNote = (
    member: TeamMemberOwner,
    note: Omit<MemberWrittenNote, 'id' | 'createdAt'>
  ) => {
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
  };

  const handleDeleteMemberNote = (member: TeamMemberOwner, noteId: string) => {
    setMemberData((prev) => ({
      ...prev,
      [member]: {
        datasets: prev[member]?.datasets ?? [],
        notes: (prev[member]?.notes ?? []).filter((n) => n.id !== noteId),
      },
    }));
    const { workspace } = syncContextRef.current;
    if (workspace) void syncDeleteContribution(workspace.workspaceId, noteId);
  };

  const handleOpenMemberTab = (member: TeamMemberOwner, subTab: MemberSubTab = 'robot_tasks') => {
    setActiveMember(member);
    setActiveMemberSubTab(subTab);
    setActiveTab('team');
  };

  const handleOpenAssistantPrompt = (promptText?: string) => {
    setAssistantOpen(true);
    if (promptText && promptText.trim()) {
      setPendingAiPrompt({
        text: promptText.trim(),
        nonce: Date.now(),
      });
    }
  };

  const handleAskAiTask = (task: ProjectTask) => {
    setAssistantOpen(true);
    setPendingAiPrompt({
      taskTitle: task.title,
      text: `Help me with this quest: "${task.title}" (${task.description})`,
      nonce: Date.now(),
    });
  };

  // Omnipotent Bot Action Dispatcher
  const handleExecuteBotActions = async (actions: BotAction[]): Promise<string[]> => {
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

    let workspacePatch: Partial<{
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
        labels.push(`Alarm note saved`);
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
          await downloadPresentationPptx(
            workspaceData,
            nextDecisions,
            nextGold,
            nextStudio,
            snap,
            nextMemberData,
            nextLang
          );
          labels.push('PowerPoint (.pptx) downloaded');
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
  };

  const t = TRANSLATIONS[language];
  const activeDossierMeta = t.folders[activeTab];

  return (
    <div className="min-h-screen bg-[#e6dad1] text-stone-900 flex flex-col">
      {/* Top Bar */}
      <header className="bg-stone-800 border-b-2 border-orange-500 px-4 sm:px-8 py-3.5 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-base font-bold tracking-tight text-orange-300 whitespace-nowrap shrink-0 flex items-center gap-2 hover:text-orange-200 transition-colors"
          >
            <Coins className="w-5 h-5 text-orange-400" />
            <span>{t.appName}</span>
          </button>

          <div className="hidden xl:flex items-center gap-2.5 text-xs text-stone-300 truncate">
            <Folder className="w-4 h-4 text-orange-400 shrink-0" />
            <span className="font-bold text-orange-300">{activeDossierMeta.num}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-stone-100">{activeDossierMeta.label}</span>
            <span aria-hidden="true">·</span>
            <span className="text-stone-400">{activeDossierMeta.hint}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {/* UI Style Toggle: Base (Default) vs Futuristic */}
            <div
              className="inline-flex items-center bg-stone-700 border border-stone-500 rounded-lg p-0.5 text-[11px] font-bold"
              role="group"
              aria-label="Interface visual mode"
            >
              {(
                [
                  ['base', t.uiMode.base],
                  ['futuristic', t.uiMode.futuristic],
                ] as const
              ).map(([modeCode, modeLabel]) => (
                <button
                  key={modeCode}
                  type="button"
                  onClick={() => setUiMode(modeCode)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    uiMode === modeCode
                      ? 'bg-orange-600 text-white'
                      : 'text-stone-200 hover:bg-stone-600'
                  }`}
                >
                  {modeLabel}
                </button>
              ))}
            </div>

            {/* Trilingual Switcher: FR | EN | 中文 */}
            <div
              className="inline-flex items-center bg-stone-700 border border-stone-500 rounded-lg p-0.5 text-[11px] font-bold"
              role="group"
              aria-label="Language switcher"
            >
              <Globe className="w-3.5 h-3.5 text-orange-300 mx-1.5" />
              {(
                [
                  ['fr', 'FR'],
                  ['en', 'EN'],
                  ['zh', '中文'],
                ] as const
              ).map(([code, lbl]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    language === code
                      ? 'bg-orange-600 text-white'
                      : 'text-stone-200 hover:bg-stone-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border ${
                activeWorkspace
                  ? 'bg-emerald-700 text-white border-emerald-500 hover:bg-emerald-600'
                  : 'bg-stone-700 text-orange-200 border-stone-500 hover:bg-stone-600'
              }`}
            >
              {activeWorkspace ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-200" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-orange-300" />
              )}
              <span>
                {activeWorkspace
                  ? `${language === 'fr' ? 'Sync' : 'Live'} (${syncedMembers.length || 1})`
                  : language === 'fr'
                  ? 'Partager / Sync'
                  : language === 'zh'
                  ? '团队同步'
                  : 'Team Sync'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="px-3.5 py-2 text-xs font-bold bg-orange-200 text-stone-950 rounded-lg hover:bg-orange-300 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-orange-400"
            >
              <Bot className="w-4 h-4 text-orange-700" />
              <span>{t.botButton}</span>
            </button>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchWorkspace(true)}
              className="px-3.5 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {refreshing ? t.refreshing : t.refreshButton}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 7 Folder Tabs Bar */}
      <div className="bg-[#d7c6b9] border-b-2 border-orange-600 px-4 sm:px-8 pt-4">
        <div className="max-w-[1360px] mx-auto">
          <div
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2"
            role="tablist"
            aria-label="Workspace folders"
          >
            {DOSSIER_STYLES.map((dossier) => {
              const fMeta = t.folders[dossier.id];
              const isActive = activeTab === dossier.id;
              const Icon = dossier.Icon;
              const todoLeft =
                dossier.id === 'overview'
                  ? tasks.filter((tk) => tk.status !== 'done').length
                  : null;
              const isDarkActive =
                isActive &&
                (dossier.id === 'team' ||
                  dossier.id === 'datalab' ||
                  dossier.id === 'extensions');

              return (
                <button
                  key={dossier.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(dossier.id)}
                  className={`text-left px-3 py-2.5 rounded-t-xl border-2 border-b-0 transition-all relative ${
                    uiMode === 'futuristic' ? 'futuristic-folder-tab' : ''
                  } ${
                    isActive
                      ? `${dossier.tabBgActive} -mb-[2px] pb-3`
                      : `${dossier.tabTintIdle}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`text-[11px] font-bold ${
                        isActive
                          ? isDarkActive
                            ? 'text-orange-300'
                            : 'text-orange-100'
                          : 'text-orange-800'
                      }`}
                    >
                      {fMeta.num}
                    </span>
                    {dossier.id === 'alarms' && activeAlarmsCount > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[10px] font-bold ${
                          isActive ? 'text-white' : 'text-red-800'
                        }`}
                      >
                        {activeAlarmsCount}
                      </span>
                    )}
                    {todoLeft !== null && (
                      <span
                        className={`font-mono tabular-nums text-[10px] font-bold ${
                          isActive ? 'text-white' : 'text-stone-800'
                        }`}
                      >
                        {todoLeft}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-xs font-bold truncate">{fMeta.label}</span>
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 truncate ${
                      isActive
                        ? isDarkActive
                          ? 'text-stone-300'
                          : 'text-orange-100'
                        : 'text-stone-700'
                    }`}
                  >
                    {fMeta.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Dossier Workspace */}
      <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1360px] w-full mx-auto">
        {pendingInvite && (
          <div className="mb-5 p-4 bg-orange-200 border-2 border-orange-600 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-stone-950">
              <span className="font-bold">
                {language === 'fr'
                  ? 'Invitation d’équipe détectée :'
                  : language === 'zh'
                  ? '检测到团队邀请链接：'
                  : 'Team invite detected:'}
              </span>{' '}
              {language === 'fr'
                ? 'Choisis ton profil et rejoins en 1 clic (aucun compte Google requis).'
                : language === 'zh'
                ? '选择你的身份并点击加入（无需 Google 账号）。'
                : 'Pick your role and join in 1 click (no Google account required).'}
            </div>
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="px-3.5 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 shrink-0"
            >
              {language === 'fr'
                ? 'Rejoindre l’équipe'
                : language === 'zh'
                ? '立即加入团队'
                : 'Join Team'}
            </button>
          </div>
        )}
        {fetchError && (
          <div className="mb-6 p-4 bg-red-200 border-2 border-red-600 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-red-950">
              <span className="font-bold">Connection error:</span> {fetchError}
            </div>
            <button
              type="button"
              onClick={() => void fetchWorkspace(true)}
              className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !workspaceData ? (
          <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-8 space-y-4">
            <div className="h-5 w-64 bg-orange-200 rounded" />
            <div className="h-4 w-96 bg-stone-300 rounded" />
          </div>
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
              />
            )}

            {activeTab === 'team' && (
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
              />
            )}

            {activeTab === 'alarms' && (
              <AlarmsView
                language={language}
                alarms={alarms}
                alarmNotes={alarmNotes}
                onToggleResolveAlarm={handleToggleResolveAlarm}
                onUpdateAlarmNote={handleUpdateAlarmNote}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'datalab' && (
              <DataLabView
                language={language}
                data={workspaceData}
                decisions={decisions}
                manualGoldOverrides={manualGoldOverrides}
                onSaveGoldOverrides={handleSaveGoldWithInvalidation}
              />
            )}

            {activeTab === 'econometrics' && (
              <EconometricsView
                language={language}
                data={workspaceData}
                decisions={decisions}
                manualGoldOverrides={manualGoldOverrides}
              />
            )}

            {activeTab === 'extensions' && (
              <ExtensionsView
                language={language}
                data={workspaceData}
                manualGoldOverrides={manualGoldOverrides}
              />
            )}

            {activeTab === 'defense' && (
              <PaperDefenseView
                language={language}
                data={workspaceData}
                decisions={decisions}
                manualGoldOverrides={manualGoldOverrides}
                tasks={tasks}
                studioConfig={studioConfig}
                memberData={memberData}
                onUpdateStudioConfig={handleUpdateStudioConfig}
                onOpenAssistant={handleOpenAssistantPrompt}
              />
            )}
          </div>
        )}
      </main>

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

      <TeamSyncModal
        isOpen={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        language={language}
        activeWorkspace={activeWorkspace}
        wsConnected={wsConnected}
        syncedMembers={syncedMembers}
        pendingInvite={pendingInvite}
        lastWorkspaceId={lastWorkspaceId}
        syncBusy={syncBusy}
        syncError={syncError}
        selectedMemberSlot={selectedMemberSlot}
        displayName={displayName}
        onChangeDisplayName={setDisplayName}
        onChangeMemberSlot={handleChangeMemberSlot}
        onCreateSharedWorkspace={(teamCode) => void handleCreateSharedWorkspace(teamCode)}
        onJoinWithTeamCode={(wsId, teamCode) => void handleJoinWithTeamCode(wsId, teamCode)}
        onJoinPendingInvite={() => void handleJoinPendingInvite()}
        onDisconnect={handleDisconnectSync}
      />
    </div>
  );
}
