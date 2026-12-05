/**
 * Security Rules Specification Verification (Dirty Dozen Test Matrix)
 * Matches security_spec.md and firestore.rules for /workspaces, /users, /members, /invites, /tasks, /contributions.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  { id: 1, name: 'Unauthenticated Workspace Read', operation: 'get', path: '/workspaces/ws_team_1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Create', operation: 'create', path: '/workspaces/ws_team_1', payload: { ownerId: 'u1', title: 'Test' }, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Blanket Workspace List Scraping', operation: 'list', path: '/workspaces', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Invite Code Enumeration', operation: 'list', path: '/workspaces/ws_team_1/invites', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Non-Member Task Injection', operation: 'create', path: '/workspaces/ws_team_1/tasks/t_evil', payload: { id: 't_evil', title: 'Evil' }, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Bogus Invite Join', operation: 'create', path: '/workspaces/ws_team_1/members/u_attacker', payload: { uid: 'u_attacker', inviteCode: 'invalid999', role: 'member' }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Self-Assigned Owner Escalation', operation: 'create', path: '/workspaces/ws_team_1/members/u_attacker', payload: { uid: 'u_attacker', inviteCode: 'valid123', role: 'owner' }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Shadow Ghost Field Injection', operation: 'create', path: '/workspaces/ws_team_1/tasks/t1', payload: { id: 't1', ghostField: true }, expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable OwnerId Tampering', operation: 'update', path: '/workspaces/ws_team_1', payload: { ownerId: 'u_attacker' }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client Timestamp Spoofing', operation: 'create', path: '/workspaces/ws_team_1/contributions/c1', payload: { id: 'c1', createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'ID Poisoning (>128 chars or invalid chars)', operation: 'create', path: `/workspaces/ws_team_1/tasks/${'x'.repeat(150)}`, payload: { id: 'x'.repeat(150) }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Cross-User Workspace Index Read', operation: 'list', path: '/users/victim_uid/workspaces', expected: 'PERMISSION_DENIED' },
];
