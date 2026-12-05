import type {
  CoreAnalysisValidationMap,
  MemberDataMap,
  ProjectDecisions,
  ProjectTask,
  TaskStatus,
  TeamMemberOwner,
  WorkspaceTab,
} from '../types/research';
import { INITIAL_TASKS } from '../data/projectBlueprint';

export const STORAGE_KEYS = {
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
};

export const DEFAULT_CORE_VALIDATED: CoreAnalysisValidationMap = {
  ono: false,
  luca: false,
  ethan: false,
  via: false,
  groupe: false,
};

export const DEFAULT_DECISIONS: ProjectDecisions = {
  primaryOfdiSource: 'worldbank',
  scopeMode: 'fast_track',
  fxControlMode: 'common_macro',
  standardizeFxToForeignPerUsd: true,
};

export function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage quota / third-party iframe restrictions
  }
}

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function loadJsonObject<T extends object>(key: string, fallback: T): T {
  try {
    const raw = safeGetStorage(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export function loadJsonArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = safeGetStorage(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function normalizeLegacyText(text: string): string {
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

export function normalizeOwner(owner: unknown): TeamMemberOwner {
  if (owner === 'moi') return 'ethan';
  if (owner === 'binome') return 'luca';
  if (typeof owner === 'string' && VALID_OWNERS.has(owner as TeamMemberOwner)) {
    return owner as TeamMemberOwner;
  }
  return 'groupe';
}

export function sanitizeTasks(rawTasks: unknown[]): ProjectTask[] {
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

export function sanitizeMemberData(raw: Partial<MemberDataMap>): MemberDataMap {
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

export function loadInitialTasks(): ProjectTask[] {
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
