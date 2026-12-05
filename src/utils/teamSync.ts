import type {
  CoreAnalysisValidationMap,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  TeamMemberOwner,
} from '../types/research';

export interface ActiveWorkspaceLink {
  workspaceId: string;
  title: string;
  role: 'owner' | 'member';
  memberSlot: TeamMemberOwner;
  memberId: string;
  displayName: string;
  inviteCode?: string;
}

export interface SyncedMemberInfo {
  memberId: string;
  displayName: string;
  memberSlot: TeamMemberOwner;
  role: 'owner' | 'member';
  online: boolean;
}

export interface SharedWorkspaceStatePayload {
  decisions: ProjectDecisions;
  studioConfig: StudioConfig;
  coreAnalysisValidated: CoreAnalysisValidationMap;
  orphanAssignments: OrphanAssignmentMap;
  resolvedAlarmIds: string[];
  alarmNotes: Record<string, string>;
  manualGoldOverrides: Record<number, number | null>;
  updatedByName?: string;
}

export interface PublicWorkspaceSnapshot {
  workspaceId: string;
  title: string;
  updatedAt: string;
  updatedByName: string;
  state: SharedWorkspaceStatePayload;
  tasks: ProjectTask[];
  memberData: MemberDataMap;
  members: SyncedMemberInfo[];
}

// Held strictly in JS memory (never written to localStorage/sessionStorage)
let activeAuthToken: string | null = null;

export function clearTeamSyncSession(): void {
  activeAuthToken = null;
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  requireAuth = true
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };
  if (requireAuth) {
    if (!activeAuthToken) {
      throw new Error('Session non authentifiée.');
    }
    headers.Authorization = `Bearer ${activeAuthToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(json.error || `Erreur serveur HTTP ${res.status}`);
  }
  return json;
}

export async function openSharedWorkspace(params: {
  workspaceId?: string;
  memberSlot: TeamMemberOwner;
  displayName?: string;
  title: string;
  initialState: SharedWorkspaceStatePayload;
  tasks: ProjectTask[];
  memberData: MemberDataMap;
}): Promise<{ link: ActiveWorkspaceLink; snapshot: PublicWorkspaceSnapshot }> {
  const res = await apiRequest<{
    token: string;
    workspaceId: string;
    title: string;
    memberId: string;
    memberSlot: TeamMemberOwner;
    displayName: string;
    role: 'owner' | 'member';
    snapshot: PublicWorkspaceSnapshot;
  }>(
    '/api/sync/open',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    false
  );

  activeAuthToken = res.token;
  return {
    link: {
      workspaceId: res.workspaceId,
      title: res.title,
      role: res.role,
      memberSlot: res.memberSlot,
      memberId: res.memberId,
      displayName: res.displayName,
    },
    snapshot: res.snapshot,
  };
}

export async function createSharedWorkspace(params: {
  memberSlot: TeamMemberOwner;
  displayName: string;
  teamCode: string;
  title: string;
  initialState: SharedWorkspaceStatePayload;
  tasks: ProjectTask[];
  memberData: MemberDataMap;
}): Promise<{ link: ActiveWorkspaceLink; snapshot: PublicWorkspaceSnapshot }> {
  const res = await apiRequest<{
    token: string;
    workspaceId: string;
    title: string;
    memberId: string;
    memberSlot: TeamMemberOwner;
    displayName: string;
    role: 'owner' | 'member';
    inviteCode: string;
    snapshot: PublicWorkspaceSnapshot;
  }>(
    '/api/sync/workspaces',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    false
  );

  activeAuthToken = res.token;
  return {
    link: {
      workspaceId: res.workspaceId,
      title: res.title,
      role: res.role,
      memberSlot: res.memberSlot,
      memberId: res.memberId,
      displayName: res.displayName,
      inviteCode: res.inviteCode,
    },
    snapshot: res.snapshot,
  };
}

export async function joinSharedWorkspace(params: {
  workspaceId: string;
  inviteCode?: string;
  teamCode?: string;
  memberSlot: TeamMemberOwner;
  displayName?: string;
}): Promise<{ link: ActiveWorkspaceLink; snapshot: PublicWorkspaceSnapshot }> {
  const res = await apiRequest<{
    token: string;
    workspaceId: string;
    title: string;
    memberId: string;
    memberSlot: TeamMemberOwner;
    displayName: string;
    role: 'owner' | 'member';
    snapshot: PublicWorkspaceSnapshot;
  }>(
    '/api/sync/join',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    false
  );

  activeAuthToken = res.token;
  return {
    link: {
      workspaceId: res.workspaceId,
      title: res.title,
      role: res.role,
      memberSlot: res.memberSlot,
      memberId: res.memberId,
      displayName: res.displayName,
      inviteCode: params.inviteCode,
    },
    snapshot: res.snapshot,
  };
}

export async function fetchWorkspaceSnapshot(
  workspaceId: string
): Promise<PublicWorkspaceSnapshot> {
  return apiRequest<PublicWorkspaceSnapshot>(`/api/sync/workspaces/${encodeURIComponent(workspaceId)}`);
}

export function subscribeToSharedWorkspace(params: {
  workspaceId: string;
  onSnapshot: (snapshot: PublicWorkspaceSnapshot) => void;
  onConnectionChange?: (connected: boolean) => void;
}): () => void {
  const { workspaceId, onSnapshot, onConnectionChange } = params;
  let closed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let backoffMs = 1000;

  const connect = () => {
    if (closed || !activeAuthToken) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/sync`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      if (closed || !ws || !activeAuthToken) return;
      backoffMs = 1000;
      ws.send(JSON.stringify({ type: 'auth', token: activeAuthToken }));
      onConnectionChange?.(true);
      void fetchWorkspaceSnapshot(workspaceId)
        .then((snap) => {
          if (!closed) onSnapshot(snap);
        })
        .catch(() => {
          // ignore transient reconnect fetch errors
        });
    };

    ws.onmessage = (event) => {
      if (closed) return;
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          snapshot?: PublicWorkspaceSnapshot;
        };
        if ((msg.type === 'init' || msg.type === 'workspace:sync') && msg.snapshot) {
          onSnapshot(msg.snapshot);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      onConnectionChange?.(false);
      if (closed) return;
      reconnectTimer = window.setTimeout(() => {
        backoffMs = Math.min(backoffMs * 1.6, 15000);
        connect();
      }, backoffMs);
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  connect();

  return () => {
    closed = true;
    onConnectionChange?.(false);
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  };
}

export async function syncMemberSlot(params: {
  workspaceId: string;
  memberSlot: TeamMemberOwner;
  displayName?: string;
}): Promise<void> {
  await apiRequest(`/api/sync/workspaces/${encodeURIComponent(params.workspaceId)}/slot`, {
    method: 'POST',
    body: JSON.stringify({
      memberSlot: params.memberSlot,
      displayName: params.displayName,
    }),
  });
}

export async function syncWorkspaceFields(
  workspaceId: string,
  patch: Partial<{
    decisions: ProjectDecisions;
    studioConfig: StudioConfig;
    coreAnalysisValidated: CoreAnalysisValidationMap;
    orphanAssignments: OrphanAssignmentMap;
    resolvedAlarmIds: string[];
    alarmNotes: Record<string, string>;
    manualGoldOverrides: Record<number, number | null>;
  }>
): Promise<void> {
  await apiRequest(`/api/sync/workspaces/${encodeURIComponent(workspaceId)}/fields`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function syncCreateTask(workspaceId: string, task: ProjectTask): Promise<void> {
  await apiRequest(`/api/sync/workspaces/${encodeURIComponent(workspaceId)}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ task }),
  });
}

export async function syncUpdateTask(
  workspaceId: string,
  taskId: string,
  patch: Partial<Pick<ProjectTask, 'phase' | 'title' | 'description' | 'owner' | 'status'>>
): Promise<void> {
  await apiRequest(
    `/api/sync/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export async function syncBatchTasks(workspaceId: string, tasks: ProjectTask[]): Promise<void> {
  await apiRequest(`/api/sync/workspaces/${encodeURIComponent(workspaceId)}/tasks/batch`, {
    method: 'POST',
    body: JSON.stringify({ tasks }),
  });
}

export async function syncDeleteTask(workspaceId: string, taskId: string): Promise<void> {
  await apiRequest(
    `/api/sync/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function syncAddDataset(
  workspaceId: string,
  targetSlot: TeamMemberOwner,
  ds: MemberCustomSeries
): Promise<void> {
  await apiRequest(
    `/api/sync/workspaces/${encodeURIComponent(workspaceId)}/contributions/dataset`,
    {
      method: 'POST',
      body: JSON.stringify({ targetSlot, dataset: ds }),
    }
  );
}

export async function syncAddNote(
  workspaceId: string,
  targetSlot: TeamMemberOwner,
  note: MemberWrittenNote
): Promise<void> {
  await apiRequest(
    `/api/sync/workspaces/${encodeURIComponent(workspaceId)}/contributions/note`,
    {
      method: 'POST',
      body: JSON.stringify({ targetSlot, note }),
    }
  );
}

export async function syncUpdateDatasetValidation(
  workspaceId: string,
  datasetId: string,
  analysisValidated: boolean,
  analysisValidatedAt?: string
): Promise<void> {
  await apiRequest(
    `/api/sync/workspaces/${encodeURIComponent(workspaceId)}/contributions/${encodeURIComponent(datasetId)}/validate`,
    {
      method: 'PATCH',
      body: JSON.stringify({ analysisValidated, analysisValidatedAt }),
    }
  );
}

export async function syncDeleteContribution(
  workspaceId: string,
  contribId: string
): Promise<void> {
  await apiRequest(
    `/api/sync/workspaces/${encodeURIComponent(workspaceId)}/contributions/${encodeURIComponent(contribId)}`,
    {
      method: 'DELETE',
    }
  );
}
