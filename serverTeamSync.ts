import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CoreAnalysisValidationMap,
  CustomDataPoint,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  OrphanAssignmentMap,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  TaskPhase,
  TaskStatus,
  TeamMemberOwner,
  WorkspaceTab,
} from './src/types/research.ts';

const SYNC_DATA_DIR = path.resolve(process.cwd(), 'data', 'team-sync');
const SESSION_SECRET =
  process.env.TEAM_SYNC_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const VALID_OWNERS = new Set<TeamMemberOwner>(['ono', 'luca', 'ethan', 'via', 'groupe']);
const VALID_PHASES = new Set<TaskPhase>([
  'cadrage',
  'collecte',
  'econometrie',
  'extensions',
  'redaction',
]);
const VALID_STATUSES = new Set<TaskStatus>(['todo', 'in_progress', 'done', 'blocked']);
const VALID_TABS = new Set<WorkspaceTab>([
  'overview',
  'team',
  'alarms',
  'datalab',
  'econometrics',
  'extensions',
  'defense',
]);
const VALID_CONTROLS = new Set<StudioConfig['preferredControl']>([
  'none',
  'DFII10',
  'BAA10Y',
  'T10Y2Y',
  'DTWEXBGS',
  'FX_STD',
]);

interface SecretHash {
  salt: string;
  hash: string;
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

export interface SyncedMemberInfo {
  memberId: string;
  displayName: string;
  memberSlot: TeamMemberOwner;
  role: 'owner' | 'member';
  online: boolean;
}

interface StoredMemberRecord {
  memberId: string;
  displayName: string;
  memberSlot: TeamMemberOwner;
  role: 'owner' | 'member';
  lastSeenAt: string;
}

interface StoredDataset extends MemberCustomSeries {
  memberSlot: TeamMemberOwner;
  authorName: string;
}

interface StoredNote extends MemberWrittenNote {
  memberSlot: TeamMemberOwner;
  authorName: string;
}

const DEFAULT_SHARED_WORKSPACE_ID = 'g7team_shared';

interface PersistedWorkspace {
  workspaceId: string;
  title: string;
  isOpenAccess?: boolean;
  teamCodeHash: SecretHash;
  inviteCodeHash: SecretHash;
  createdAt: string;
  updatedAt: string;
  updatedByName: string;
  state: SharedWorkspaceStatePayload;
  tasks: ProjectTask[];
  contributions: {
    datasets: StoredDataset[];
    notes: StoredNote[];
  };
  members: Record<string, StoredMemberRecord>;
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

interface AuthSessionClaims {
  workspaceId: string;
  memberId: string;
  exp: number;
}

interface AuthedRequest extends Request {
  syncAuth?: AuthSessionClaims;
}

interface RoomClient {
  ws: WebSocket;
  workspaceId: string;
  memberId: string;
  isAlive: boolean;
}

const roomClients = new Map<string, Set<RoomClient>>();
const writeLocks = new Map<string, Promise<void>>();
const joinAttempts = new Map<string, number[]>();

function ensureDataDir(): void {
  fs.mkdirSync(SYNC_DATA_DIR, { recursive: true });
}

function isValidWorkspaceId(id: string): boolean {
  return /^g7team_[a-zA-Z0-9_-]{6,32}$/.test(id);
}

function resolveWorkspacePath(workspaceId: string): string {
  if (!isValidWorkspaceId(workspaceId)) {
    throw new Error('Identifiant d’espace invalide');
  }
  const resolved = path.resolve(SYNC_DATA_DIR, `${workspaceId}.json`);
  if (!resolved.startsWith(SYNC_DATA_DIR + path.sep)) {
    throw new Error('Chemin d’espace non autorisé');
  }
  return resolved;
}

function hashSecret(plain: string): SecretHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { salt, hash };
}

function verifySecret(plain: string, expected: SecretHash): boolean {
  if (!plain || !expected?.salt || !expected?.hash) return false;
  try {
    const derived = crypto.scryptSync(plain, expected.salt, 64);
    const expectedBuf = Buffer.from(expected.hash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function randomToken(prefix: string, bytes = 10): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString('base64url')}`;
}

function signSessionToken(claims: AuthSessionClaims): string {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): AuthSessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<AuthSessionClaims>;
    if (
      typeof parsed.workspaceId !== 'string' ||
      !isValidWorkspaceId(parsed.workspaceId) ||
      typeof parsed.memberId !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return {
      workspaceId: parsed.workspaceId,
      memberId: parsed.memberId,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function checkJoinRateLimit(ip: string, workspaceId: string): boolean {
  const key = `${ip}:${workspaceId}`;
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (joinAttempts.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 15) {
    joinAttempts.set(key, recent);
    return false;
  }
  recent.push(now);
  joinAttempts.set(key, recent);
  return true;
}

function readWorkspace(workspaceId: string): PersistedWorkspace | null {
  const filePath = resolveWorkspacePath(workspaceId);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as PersistedWorkspace;
}

function writeWorkspaceAtomic(ws: PersistedWorkspace): void {
  ensureDataDir();
  const filePath = resolveWorkspacePath(ws.workspaceId);
  const tmpPath = path.resolve(
    SYNC_DATA_DIR,
    `${ws.workspaceId}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  if (!tmpPath.startsWith(SYNC_DATA_DIR + path.sep)) {
    throw new Error('Chemin temporaire invalide');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(ws, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

async function withWorkspaceLock<T>(workspaceId: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = writeLocks.get(workspaceId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  writeLocks.set(workspaceId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function sanitizeId(raw: unknown, fallbackPrefix = 'id'): string {
  if (typeof raw !== 'string') return `${fallbackPrefix}_${Date.now()}`;
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function sanitizeOwner(raw: unknown, fallback: TeamMemberOwner = 'ethan'): TeamMemberOwner {
  return typeof raw === 'string' && VALID_OWNERS.has(raw as TeamMemberOwner)
    ? (raw as TeamMemberOwner)
    : fallback;
}

function slotLabel(slot: TeamMemberOwner): string {
  const labels: Record<TeamMemberOwner, string> = {
    ono: 'OnO',
    luca: 'Luca',
    ethan: 'Ethan',
    via: 'Mia',
    groupe: 'Groupe',
  };
  return labels[slot];
}

function sanitizeDisplayName(raw: unknown, slot: TeamMemberOwner): string {
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().slice(0, 80);
  }
  return slotLabel(slot);
}

function sanitizeDecisions(raw: unknown, current?: ProjectDecisions): ProjectDecisions {
  const base: ProjectDecisions = current ?? {
    primaryOfdiSource: 'worldbank',
    scopeMode: 'fast_track',
    fxControlMode: 'common_macro',
    standardizeFxToForeignPerUsd: true,
  };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    primaryOfdiSource:
      obj.primaryOfdiSource === 'oecd' || obj.primaryOfdiSource === 'worldbank'
        ? obj.primaryOfdiSource
        : base.primaryOfdiSource,
    scopeMode:
      obj.scopeMode === 'fast_track' || obj.scopeMode === 'g7_only' || obj.scopeMode === 'full'
        ? obj.scopeMode
        : base.scopeMode,
    fxControlMode:
      obj.fxControlMode === 'common_macro' || obj.fxControlMode === 'bilateral_fx'
        ? obj.fxControlMode
        : base.fxControlMode,
    standardizeFxToForeignPerUsd:
      typeof obj.standardizeFxToForeignPerUsd === 'boolean'
        ? obj.standardizeFxToForeignPerUsd
        : base.standardizeFxToForeignPerUsd,
  };
}

function sanitizeStudioConfig(raw: unknown, current?: StudioConfig): StudioConfig {
  const base: StudioConfig = current ?? {
    paperTitle: 'The Effects of Gold Price Fluctuations on Outward Foreign Direct Investment in G7 Countries',
    subtitle: 'Empirical Analysis Using Panel & ARDL Modeling (2007–2025)',
    universityName: 'Shandong University',
    customOralNote: '',
    customPaperNote: '',
    preferredControl: 'DFII10',
    excludePartial2023Ma: true,
    exportLanguage: 'en',
  };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    paperTitle:
      typeof obj.paperTitle === 'string' ? obj.paperTitle.slice(0, 300) : base.paperTitle,
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.slice(0, 300) : base.subtitle,
    universityName:
      typeof obj.universityName === 'string'
        ? obj.universityName.slice(0, 200)
        : base.universityName,
    customOralNote:
      typeof obj.customOralNote === 'string'
        ? obj.customOralNote.slice(0, 2000)
        : base.customOralNote,
    customPaperNote:
      typeof obj.customPaperNote === 'string'
        ? obj.customPaperNote.slice(0, 2000)
        : base.customPaperNote,
    preferredControl:
      typeof obj.preferredControl === 'string' &&
      VALID_CONTROLS.has(obj.preferredControl as StudioConfig['preferredControl'])
        ? (obj.preferredControl as StudioConfig['preferredControl'])
        : base.preferredControl,
    excludePartial2023Ma:
      typeof obj.excludePartial2023Ma === 'boolean'
        ? obj.excludePartial2023Ma
        : base.excludePartial2023Ma,
    exportLanguage:
      obj.exportLanguage === 'app' || obj.exportLanguage === 'en'
        ? obj.exportLanguage
        : base.exportLanguage,
  };
}

function sanitizeCoreValidation(
  raw: unknown,
  current?: CoreAnalysisValidationMap
): CoreAnalysisValidationMap {
  const base: CoreAnalysisValidationMap = current ?? {
    ono: false,
    luca: false,
    ethan: false,
    via: false,
    groupe: false,
  };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    ono: typeof obj.ono === 'boolean' ? obj.ono : base.ono,
    luca: typeof obj.luca === 'boolean' ? obj.luca : base.luca,
    ethan: typeof obj.ethan === 'boolean' ? obj.ethan : base.ethan,
    via: typeof obj.via === 'boolean' ? obj.via : base.via,
    groupe: typeof obj.groupe === 'boolean' ? obj.groupe : base.groupe,
  };
}

function sanitizeOrphans(raw: unknown): OrphanAssignmentMap {
  const out: OrphanAssignmentMap = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 20)) {
    if (typeof k === 'string') {
      out[k.slice(0, 64)] = sanitizeOwner(v, 'ethan');
    }
  }
  return out;
}

function sanitizeResolvedAlarms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === 'string')
    .slice(0, 40)
    .map((x) => x.slice(0, 80));
}

function sanitizeAlarmNotes(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 40)) {
    if (typeof k === 'string' && typeof v === 'string') {
      out[k.slice(0, 80)] = v.slice(0, 1000);
    }
  }
  return out;
}

function sanitizeGoldOverrides(raw: unknown): Record<number, number | null> {
  const out: Record<number, number | null> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 30)) {
    const yr = Number(k);
    if (!Number.isInteger(yr) || yr < 1990 || yr > 2050) continue;
    if (v === null) {
      out[yr] = null;
    } else if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[yr] = v;
    }
  }
  return out;
}

function sanitizeTask(raw: unknown): ProjectTask | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;
  const task: ProjectTask = {
    id: sanitizeId(obj.id, 'task'),
    phase:
      typeof obj.phase === 'string' && VALID_PHASES.has(obj.phase as TaskPhase)
        ? (obj.phase as TaskPhase)
        : 'cadrage',
    title: obj.title.trim().slice(0, 240),
    description: typeof obj.description === 'string' ? obj.description.slice(0, 1500) : '',
    owner: sanitizeOwner(obj.owner, 'groupe'),
    status:
      typeof obj.status === 'string' && VALID_STATUSES.has(obj.status as TaskStatus)
        ? (obj.status as TaskStatus)
        : 'todo',
    isCustom: Boolean(obj.isCustom),
  };
  if (typeof obj.targetTab === 'string' && VALID_TABS.has(obj.targetTab as WorkspaceTab)) {
    task.targetTab = obj.targetTab as WorkspaceTab;
  }
  if (typeof obj.actionLabel === 'string' && obj.actionLabel.trim()) {
    task.actionLabel = obj.actionLabel.trim().slice(0, 80);
  }
  return task;
}

function sanitizePoints(raw: unknown): CustomDataPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomDataPoint[] = [];
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const year = Number(p.year);
    const value = Number(p.value);
    if (!Number.isFinite(year) || !Number.isFinite(value)) continue;
    const clean: CustomDataPoint = { year, value };
    if (p.secondaryValue !== undefined && p.secondaryValue !== null) {
      const sv = Number(p.secondaryValue);
      if (Number.isFinite(sv)) clean.secondaryValue = sv;
    }
    if (typeof p.label === 'string' && p.label.trim()) {
      clean.label = p.label.trim().slice(0, 40);
    }
    out.push(clean);
  }
  return out;
}

function sanitizeDataset(
  raw: unknown,
  targetSlot: TeamMemberOwner,
  authorName: string
): StoredDataset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const points = sanitizePoints(obj.points);
  if (points.length === 0) return null;
  const applyMode: MemberCustomSeries['applyMode'] =
    obj.applyMode === 'gold_override' || obj.applyMode === 'ma_deals'
      ? obj.applyMode
      : 'supplemental_chart';
  return {
    id: sanitizeId(obj.id, 'ds'),
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 200) : 'Dataset',
    unit: typeof obj.unit === 'string' ? obj.unit.slice(0, 40) : '',
    applyMode,
    points,
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt.slice(0, 40)
        : new Date().toISOString(),
    analysisValidated: Boolean(obj.analysisValidated),
    analysisValidatedAt:
      typeof obj.analysisValidatedAt === 'string' && obj.analysisValidatedAt.trim()
        ? obj.analysisValidatedAt.slice(0, 40)
        : undefined,
    memberSlot: targetSlot,
    authorName,
  };
}

function sanitizeNote(
  raw: unknown,
  targetSlot: TeamMemberOwner,
  authorName: string
): StoredNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.content !== 'string' || !obj.content.trim()) return null;
  return {
    id: sanitizeId(obj.id, 'note'),
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 200) : 'Note',
    content: obj.content.slice(0, 5000),
    includeInPaper: obj.includeInPaper !== false,
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt.slice(0, 40)
        : new Date().toISOString(),
    memberSlot: targetSlot,
    authorName,
  };
}

function getOnlineMemberIds(workspaceId: string): Set<string> {
  const online = new Set<string>();
  const clients = roomClients.get(workspaceId);
  if (!clients) return online;
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      online.add(c.memberId);
    }
  }
  return online;
}

function toPublicSnapshot(ws: PersistedWorkspace): PublicWorkspaceSnapshot {
  const grouped: MemberDataMap = {
    ono: { datasets: [], notes: [] },
    luca: { datasets: [], notes: [] },
    ethan: { datasets: [], notes: [] },
    via: { datasets: [], notes: [] },
    groupe: { datasets: [], notes: [] },
  };
  for (const ds of ws.contributions.datasets) {
    const slot = sanitizeOwner(ds.memberSlot, 'groupe');
    const { memberSlot: _s, authorName: _a, ...cleanDs } = ds;
    grouped[slot].datasets.push(cleanDs);
  }
  for (const note of ws.contributions.notes) {
    const slot = sanitizeOwner(note.memberSlot, 'groupe');
    const { memberSlot: _s, authorName: _a, ...cleanNote } = note;
    grouped[slot].notes.push(cleanNote);
  }

  const onlineSet = getOnlineMemberIds(ws.workspaceId);
  const members: SyncedMemberInfo[] = Object.values(ws.members).map((m) => ({
    memberId: m.memberId,
    displayName: m.displayName,
    memberSlot: m.memberSlot,
    role: m.role,
    online: onlineSet.has(m.memberId),
  }));

  return {
    workspaceId: ws.workspaceId,
    title: ws.title,
    updatedAt: ws.updatedAt,
    updatedByName: ws.updatedByName,
    state: ws.state,
    tasks: ws.tasks,
    memberData: grouped,
    members,
  };
}

function broadcastWorkspaceSnapshot(ws: PersistedWorkspace): void {
  const clients = roomClients.get(ws.workspaceId);
  if (!clients || clients.size === 0) return;
  const payload = JSON.stringify({
    type: 'workspace:sync',
    snapshot: toPublicSnapshot(ws),
  });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function broadcastPresence(workspaceId: string): void {
  const ws = readWorkspace(workspaceId);
  if (!ws) return;
  broadcastWorkspaceSnapshot(ws);
}

function requireSyncAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification d’équipe requise.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Session expirée ou invalide. Reconnectez-vous avec le code équipe.' });
    return;
  }
  const paramWsId = req.params.workspaceId;
  if (paramWsId && paramWsId !== claims.workspaceId) {
    res.status(403).json({ error: 'Accès refusé à cet espace de travail.' });
    return;
  }
  req.syncAuth = claims;
  next();
}

export function registerTeamSyncRoutes(app: Express, server: http.Server): void {
  ensureDataDir();

  // Instant passwordless access to the shared team workspace (no Google, no password required)
  app.post('/api/sync/open', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawWsId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
      const targetWsId = isValidWorkspaceId(rawWsId) ? rawWsId : DEFAULT_SHARED_WORKSPACE_ID;

      const memberSlot = sanitizeOwner(body.memberSlot, 'ethan');
      const displayName = sanitizeDisplayName(body.displayName, memberSlot);
      const requestedMemberId =
        typeof body.memberId === 'string' && /^mem_[a-zA-Z0-9_-]{6,32}$/.test(body.memberId)
          ? body.memberId
          : null;

      const result = await withWorkspaceLock(targetWsId, () => {
        const nowIso = new Date().toISOString();
        let ws = readWorkspace(targetWsId);

        if (!ws) {
          const rawInit =
            body.initialState && typeof body.initialState === 'object'
              ? (body.initialState as Record<string, unknown>)
              : {};
          const initialTasks = Array.isArray(body.tasks)
            ? body.tasks.map((t) => sanitizeTask(t)).filter((t): t is ProjectTask => t !== null).slice(0, 80)
            : [];
          const initialDatasets: StoredDataset[] = [];
          const initialNotes: StoredNote[] = [];
          if (body.memberData && typeof body.memberData === 'object') {
            const md = body.memberData as Record<string, unknown>;
            for (const slot of ['ono', 'luca', 'ethan', 'via', 'groupe'] as const) {
              const entry = md[slot];
              if (!entry || typeof entry !== 'object') continue;
              const eObj = entry as Record<string, unknown>;
              if (Array.isArray(eObj.datasets)) {
                for (const dsRaw of eObj.datasets.slice(0, 20)) {
                  const ds = sanitizeDataset(dsRaw, slot, displayName);
                  if (ds) initialDatasets.push(ds);
                }
              }
              if (Array.isArray(eObj.notes)) {
                for (const noteRaw of eObj.notes.slice(0, 20)) {
                  const note = sanitizeNote(noteRaw, slot, displayName);
                  if (note) initialNotes.push(note);
                }
              }
            }
          }

          ws = {
            workspaceId: targetWsId,
            title:
              typeof body.title === 'string' && body.title.trim()
                ? body.title.trim().slice(0, 150)
                : 'G7 Gold-OFDI Research Team',
            isOpenAccess: true,
            teamCodeHash: hashSecret(crypto.randomBytes(16).toString('hex')),
            inviteCodeHash: hashSecret(crypto.randomBytes(16).toString('hex')),
            createdAt: nowIso,
            updatedAt: nowIso,
            updatedByName: displayName,
            state: {
              decisions: sanitizeDecisions(rawInit.decisions),
              studioConfig: sanitizeStudioConfig(rawInit.studioConfig),
              coreAnalysisValidated: sanitizeCoreValidation(rawInit.coreAnalysisValidated),
              orphanAssignments: sanitizeOrphans(rawInit.orphanAssignments),
              resolvedAlarmIds: sanitizeResolvedAlarms(rawInit.resolvedAlarmIds),
              alarmNotes: sanitizeAlarmNotes(rawInit.alarmNotes),
              manualGoldOverrides: sanitizeGoldOverrides(rawInit.manualGoldOverrides),
              updatedByName: displayName,
            },
            tasks: initialTasks,
            contributions: {
              datasets: initialDatasets,
              notes: initialNotes,
            },
            members: {},
          };
        }

        const onlineSet = getOnlineMemberIds(targetWsId);
        for (const [id, m] of Object.entries(ws.members)) {
          if (!onlineSet.has(id) && m.memberSlot === memberSlot && m.displayName === displayName) {
            delete ws.members[id];
          }
        }

        const memberId =
          requestedMemberId && ws.members[requestedMemberId]
            ? requestedMemberId
            : randomToken('mem', 8);
        const existingRole =
          Object.keys(ws.members).length === 0 || ws.members[memberId]?.role === 'owner'
            ? 'owner'
            : 'member';

        ws.members[memberId] = {
          memberId,
          displayName,
          memberSlot,
          role: existingRole,
          lastSeenAt: nowIso,
        };
        ws.updatedAt = nowIso;
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);

        const token = signSessionToken({
          workspaceId: targetWsId,
          memberId,
          exp: Date.now() + TOKEN_TTL_MS,
        });

        return {
          token,
          workspaceId: targetWsId,
          title: ws.title,
          memberId,
          memberSlot,
          displayName,
          role: existingRole,
          snapshot: toPublicSnapshot(ws),
        };
      });

      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur ouverture espace partagé',
      });
    }
  });

  // Create a brand-new shared workspace (no Google required)
  app.post('/api/sync/workspaces', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const teamCode = typeof body.teamCode === 'string' ? body.teamCode.trim() : '';
      if (teamCode.length < 4 || teamCode.length > 64) {
        res.status(400).json({
          error: 'Choisis un code d’équipe entre 4 et 64 caractères pour sécuriser votre espace.',
        });
        return;
      }

      const memberSlot = sanitizeOwner(body.memberSlot, 'ethan');
      const displayName = sanitizeDisplayName(body.displayName, memberSlot);
      const workspaceId = randomToken('g7team', 8);
      const inviteCode = randomToken('inv', 12);
      const memberId = randomToken('mem', 8);
      const nowIso = new Date().toISOString();

      const rawInit =
        body.initialState && typeof body.initialState === 'object'
          ? (body.initialState as Record<string, unknown>)
          : {};

      const initialTasks = Array.isArray(body.tasks)
        ? body.tasks.map((t) => sanitizeTask(t)).filter((t): t is ProjectTask => t !== null).slice(0, 80)
        : [];

      const initialDatasets: StoredDataset[] = [];
      const initialNotes: StoredNote[] = [];
      if (body.memberData && typeof body.memberData === 'object') {
        const md = body.memberData as Record<string, unknown>;
        for (const slot of ['ono', 'luca', 'ethan', 'via', 'groupe'] as const) {
          const entry = md[slot];
          if (!entry || typeof entry !== 'object') continue;
          const eObj = entry as Record<string, unknown>;
          if (Array.isArray(eObj.datasets)) {
            for (const dsRaw of eObj.datasets.slice(0, 20)) {
              const ds = sanitizeDataset(dsRaw, slot, displayName);
              if (ds) initialDatasets.push(ds);
            }
          }
          if (Array.isArray(eObj.notes)) {
            for (const noteRaw of eObj.notes.slice(0, 20)) {
              const note = sanitizeNote(noteRaw, slot, displayName);
              if (note) initialNotes.push(note);
            }
          }
        }
      }

      const ws: PersistedWorkspace = {
        workspaceId,
        title:
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 150)
            : 'G7 Gold-OFDI Research Team',
        teamCodeHash: hashSecret(teamCode),
        inviteCodeHash: hashSecret(inviteCode),
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedByName: displayName,
        state: {
          decisions: sanitizeDecisions(rawInit.decisions),
          studioConfig: sanitizeStudioConfig(rawInit.studioConfig),
          coreAnalysisValidated: sanitizeCoreValidation(rawInit.coreAnalysisValidated),
          orphanAssignments: sanitizeOrphans(rawInit.orphanAssignments),
          resolvedAlarmIds: sanitizeResolvedAlarms(rawInit.resolvedAlarmIds),
          alarmNotes: sanitizeAlarmNotes(rawInit.alarmNotes),
          manualGoldOverrides: sanitizeGoldOverrides(rawInit.manualGoldOverrides),
          updatedByName: displayName,
        },
        tasks: initialTasks,
        contributions: {
          datasets: initialDatasets,
          notes: initialNotes,
        },
        members: {
          [memberId]: {
            memberId,
            displayName,
            memberSlot,
            role: 'owner',
            lastSeenAt: nowIso,
          },
        },
      };

      await withWorkspaceLock(workspaceId, () => {
        writeWorkspaceAtomic(ws);
      });

      const token = signSessionToken({
        workspaceId,
        memberId,
        exp: Date.now() + TOKEN_TTL_MS,
      });

      res.json({
        token,
        workspaceId,
        title: ws.title,
        memberId,
        memberSlot,
        displayName,
        role: 'owner',
        inviteCode,
        snapshot: toPublicSnapshot(ws),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur création espace partagé',
      });
    }
  });

  // Join existing workspace via invite link code OR team secret code (no Google required)
  app.post('/api/sync/join', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawWsId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
      if (!isValidWorkspaceId(rawWsId)) {
        res.status(400).json({ error: 'Identifiant d’espace invalide (ex: g7team_...).' });
        return;
      }

      const clientIp = req.ip || 'unknown';
      if (!checkJoinRateLimit(clientIp, rawWsId)) {
        res.status(429).json({
          error: 'Trop de tentatives. Patientez quelques minutes avant de réessayer.',
        });
        return;
      }

      const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
      const teamCode = typeof body.teamCode === 'string' ? body.teamCode.trim() : '';
      if (!inviteCode && !teamCode) {
        res.status(400).json({ error: 'Veuillez entrer le code d’équipe ou ouvrir un lien valide.' });
        return;
      }

      const memberSlot = sanitizeOwner(body.memberSlot, 'ethan');
      const displayName = sanitizeDisplayName(body.displayName, memberSlot);
      const requestedMemberId =
        typeof body.memberId === 'string' && /^mem_[a-zA-Z0-9_-]{6,32}$/.test(body.memberId)
          ? body.memberId
          : null;

      const result = await withWorkspaceLock(rawWsId, () => {
        const ws = readWorkspace(rawWsId);
        if (!ws) {
          return { status: 404 as const, error: 'Espace d’équipe introuvable.' };
        }

        const validInvite = inviteCode ? verifySecret(inviteCode, ws.inviteCodeHash) : false;
        const validTeamCode = teamCode ? verifySecret(teamCode, ws.teamCodeHash) : false;
        if (!validInvite && !validTeamCode) {
          return {
            status: 401 as const,
            error: 'Code d’équipe ou lien d’invitation incorrect.',
          };
        }

        const nowIso = new Date().toISOString();
        const memberId =
          requestedMemberId && ws.members[requestedMemberId]
            ? requestedMemberId
            : randomToken('mem', 8);
        const existingRole = ws.members[memberId]?.role === 'owner' ? 'owner' : 'member';

        ws.members[memberId] = {
          memberId,
          displayName,
          memberSlot,
          role: existingRole,
          lastSeenAt: nowIso,
        };
        ws.updatedAt = nowIso;
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);

        const token = signSessionToken({
          workspaceId: rawWsId,
          memberId,
          exp: Date.now() + TOKEN_TTL_MS,
        });

        return {
          status: 200 as const,
          data: {
            token,
            workspaceId: rawWsId,
            title: ws.title,
            memberId,
            memberSlot,
            displayName,
            role: existingRole,
            snapshot: toPublicSnapshot(ws),
          },
        };
      });

      if (result.status !== 200) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur de connexion à l’espace',
      });
    }
  });

  // Fetch full snapshot
  app.get('/api/sync/workspaces/:workspaceId', requireSyncAuth, (req: AuthedRequest, res: Response) => {
    try {
      const ws = readWorkspace(req.params.workspaceId);
      if (!ws) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json(toPublicSnapshot(ws));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur lecture espace' });
    }
  });

  // Update member identity slot / display name
  app.post('/api/sync/workspaces/:workspaceId/slot', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const memberSlot = sanitizeOwner(body.memberSlot, 'ethan');
      const displayName = sanitizeDisplayName(body.displayName, memberSlot);

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        const existing = ws.members[memberId];
        ws.members[memberId] = {
          memberId,
          displayName,
          memberSlot,
          role: existing?.role === 'owner' ? 'owner' : 'member',
          lastSeenAt: new Date().toISOString(),
        };
        ws.updatedAt = new Date().toISOString();
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur mise à jour profil' });
    }
  });

  // Patch workspace shared fields
  app.patch('/api/sync/workspaces/:workspaceId/fields', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        const actor = ws.members[memberId]?.displayName ?? 'Team';

        if (body.decisions !== undefined) {
          ws.state.decisions = sanitizeDecisions(body.decisions, ws.state.decisions);
        }
        if (body.studioConfig !== undefined) {
          ws.state.studioConfig = sanitizeStudioConfig(body.studioConfig, ws.state.studioConfig);
        }
        if (body.coreAnalysisValidated !== undefined) {
          ws.state.coreAnalysisValidated = sanitizeCoreValidation(
            body.coreAnalysisValidated,
            ws.state.coreAnalysisValidated
          );
        }
        if (body.orphanAssignments !== undefined) {
          ws.state.orphanAssignments = sanitizeOrphans(body.orphanAssignments);
        }
        if (body.resolvedAlarmIds !== undefined) {
          ws.state.resolvedAlarmIds = sanitizeResolvedAlarms(body.resolvedAlarmIds);
        }
        if (body.alarmNotes !== undefined) {
          ws.state.alarmNotes = sanitizeAlarmNotes(body.alarmNotes);
        }
        if (body.manualGoldOverrides !== undefined) {
          ws.state.manualGoldOverrides = sanitizeGoldOverrides(body.manualGoldOverrides);
        }

        ws.state.updatedByName = actor;
        ws.updatedByName = actor;
        ws.updatedAt = new Date().toISOString();
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur mise à jour état' });
    }
  });

  // Create task (idempotent by task ID)
  app.post('/api/sync/workspaces/:workspaceId/tasks', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cleanTask = sanitizeTask(body.task);
      if (!cleanTask) {
        res.status(400).json({ error: 'Tâche invalide.' });
        return;
      }

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        if (!ws.tasks.some((t) => t.id === cleanTask.id)) {
          ws.tasks = [cleanTask, ...ws.tasks].slice(0, 100);
          ws.updatedAt = new Date().toISOString();
          ws.updatedByName = ws.members[memberId]?.displayName ?? 'Team';
          writeWorkspaceAtomic(ws);
          broadcastWorkspaceSnapshot(ws);
        }
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur ajout tâche' });
    }
  });

  // Update single task
  app.patch('/api/sync/workspaces/:workspaceId/tasks/:taskId', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const taskId = sanitizeId(req.params.taskId);
      const body = (req.body ?? {}) as Record<string, unknown>;

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        ws.tasks = ws.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            phase:
              typeof body.phase === 'string' && VALID_PHASES.has(body.phase as TaskPhase)
                ? (body.phase as TaskPhase)
                : t.phase,
            title:
              typeof body.title === 'string' && body.title.trim()
                ? body.title.trim().slice(0, 240)
                : t.title,
            description:
              typeof body.description === 'string'
                ? body.description.slice(0, 1500)
                : t.description,
            owner: body.owner !== undefined ? sanitizeOwner(body.owner, t.owner) : t.owner,
            status:
              typeof body.status === 'string' && VALID_STATUSES.has(body.status as TaskStatus)
                ? (body.status as TaskStatus)
                : t.status,
          };
        });
        ws.updatedAt = new Date().toISOString();
        ws.updatedByName = ws.members[memberId]?.displayName ?? 'Team';
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur mise à jour tâche' });
    }
  });

  // Batch update / reorder tasks
  app.post('/api/sync/workspaces/:workspaceId/tasks/batch', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (!Array.isArray(body.tasks)) {
        res.status(400).json({ error: 'Liste de tâches invalide.' });
        return;
      }

      const incoming = body.tasks
        .map((t) => sanitizeTask(t))
        .filter((t): t is ProjectTask => t !== null)
        .slice(0, 100);

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        ws.tasks = incoming;
        ws.updatedAt = new Date().toISOString();
        ws.updatedByName = ws.members[memberId]?.displayName ?? 'Team';
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur synchronisation tâches' });
    }
  });

  // Delete task (idempotent)
  app.delete('/api/sync/workspaces/:workspaceId/tasks/:taskId', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const taskId = sanitizeId(req.params.taskId);

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        ws.tasks = ws.tasks.filter((t) => t.id !== taskId);
        ws.updatedAt = new Date().toISOString();
        ws.updatedByName = ws.members[memberId]?.displayName ?? 'Team';
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur suppression tâche' });
    }
  });

  // Add dataset contribution (idempotent)
  app.post('/api/sync/workspaces/:workspaceId/contributions/dataset', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetSlot = sanitizeOwner(body.targetSlot, 'ethan');

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        const authorName = ws.members[memberId]?.displayName ?? slotLabel(targetSlot);
        const ds = sanitizeDataset(body.dataset, targetSlot, authorName);
        if (!ds) return 'invalid' as const;

        if (!ws.contributions.datasets.some((d) => d.id === ds.id)) {
          ws.contributions.datasets = [ds, ...ws.contributions.datasets].slice(0, 100);
          ws.updatedAt = new Date().toISOString();
          ws.updatedByName = authorName;
          writeWorkspaceAtomic(ws);
          broadcastWorkspaceSnapshot(ws);
        }
        return toPublicSnapshot(ws);
      });

      if (snapshot === 'invalid') {
        res.status(400).json({ error: 'Série de données invalide ou vide.' });
        return;
      }
      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur ajout CSV' });
    }
  });

  // Add written note contribution (idempotent)
  app.post('/api/sync/workspaces/:workspaceId/contributions/note', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetSlot = sanitizeOwner(body.targetSlot, 'ethan');

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        const authorName = ws.members[memberId]?.displayName ?? slotLabel(targetSlot);
        const note = sanitizeNote(body.note, targetSlot, authorName);
        if (!note) return 'invalid' as const;

        if (!ws.contributions.notes.some((n) => n.id === note.id)) {
          ws.contributions.notes = [note, ...ws.contributions.notes].slice(0, 100);
          ws.updatedAt = new Date().toISOString();
          ws.updatedByName = authorName;
          writeWorkspaceAtomic(ws);
          broadcastWorkspaceSnapshot(ws);
        }
        return toPublicSnapshot(ws);
      });

      if (snapshot === 'invalid') {
        res.status(400).json({ error: 'Note vide ou invalide.' });
        return;
      }
      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur ajout note' });
    }
  });

  // Toggle dataset validation
  app.patch('/api/sync/workspaces/:workspaceId/contributions/:contribId/validate', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const contribId = sanitizeId(req.params.contribId);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const analysisValidated = Boolean(body.analysisValidated);
      const analysisValidatedAt =
        typeof body.analysisValidatedAt === 'string' && body.analysisValidatedAt.trim()
          ? body.analysisValidatedAt.slice(0, 40)
          : undefined;

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        ws.contributions.datasets = ws.contributions.datasets.map((ds) =>
          ds.id === contribId
            ? {
                ...ds,
                analysisValidated,
                analysisValidatedAt: analysisValidated ? analysisValidatedAt : undefined,
              }
            : ds
        );
        ws.updatedAt = new Date().toISOString();
        ws.updatedByName = ws.members[memberId]?.displayName ?? 'Team';
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur validation série' });
    }
  });

  // Delete contribution (dataset or note, idempotent)
  app.delete('/api/sync/workspaces/:workspaceId/contributions/:contribId', requireSyncAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { workspaceId, memberId } = req.syncAuth!;
      const contribId = sanitizeId(req.params.contribId);

      const snapshot = await withWorkspaceLock(workspaceId, () => {
        const ws = readWorkspace(workspaceId);
        if (!ws) return null;
        ws.contributions.datasets = ws.contributions.datasets.filter((d) => d.id !== contribId);
        ws.contributions.notes = ws.contributions.notes.filter((n) => n.id !== contribId);
        ws.updatedAt = new Date().toISOString();
        ws.updatedByName = ws.members[memberId]?.displayName ?? 'Team';
        writeWorkspaceAtomic(ws);
        broadcastWorkspaceSnapshot(ws);
        return toPublicSnapshot(ws);
      });

      if (!snapshot) {
        res.status(404).json({ error: 'Espace introuvable' });
        return;
      }
      res.json({ ok: true, snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erreur suppression contribution' });
    }
  });

  // WebSocket Server attached to HTTP server on port 3000 (/ws/sync)
  const wss = new WebSocketServer({ server, path: '/ws/sync' });

  wss.on('connection', (ws) => {
    let registeredClient: RoomClient | null = null;

    const authTimeout = setTimeout(() => {
      if (!registeredClient && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('pong', () => {
      if (registeredClient) registeredClient.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: unknown; token?: unknown };
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const claims = verifySessionToken(msg.token);
          if (!claims) {
            ws.close(4003, 'Invalid token');
            return;
          }
          const workspace = readWorkspace(claims.workspaceId);
          if (!workspace) {
            ws.close(4004, 'Workspace not found');
            return;
          }
          clearTimeout(authTimeout);
          registeredClient = {
            ws,
            workspaceId: claims.workspaceId,
            memberId: claims.memberId,
            isAlive: true,
          };
          let set = roomClients.get(claims.workspaceId);
          if (!set) {
            set = new Set();
            roomClients.set(claims.workspaceId, set);
          }
          set.add(registeredClient);
          ws.send(
            JSON.stringify({
              type: 'init',
              snapshot: toPublicSnapshot(workspace),
            })
          );
          broadcastPresence(claims.workspaceId);
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (registeredClient) {
        const set = roomClients.get(registeredClient.workspaceId);
        if (set) {
          set.delete(registeredClient);
          if (set.size === 0) roomClients.delete(registeredClient.workspaceId);
        }
        broadcastPresence(registeredClient.workspaceId);
      }
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const set of roomClients.values()) {
      for (const client of set) {
        if (!client.isAlive) {
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });
}
