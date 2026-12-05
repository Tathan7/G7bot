import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  KeyRound,
  Link2,
  LogIn,
  LogOut,
  Users,
  X,
} from 'lucide-react';
import type { LanguageCode, TeamMemberOwner } from '../types/research';
import type { ActiveWorkspaceLink, SyncedMemberInfo } from '../utils/teamSync';

interface TeamSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: LanguageCode;
  activeWorkspace: ActiveWorkspaceLink | null;
  wsConnected: boolean;
  syncedMembers: SyncedMemberInfo[];
  pendingInvite: { workspaceId: string; code: string } | null;
  lastWorkspaceId: string;
  syncBusy: boolean;
  syncError: string | null;
  selectedMemberSlot: TeamMemberOwner;
  displayName: string;
  onChangeDisplayName: (name: string) => void;
  onChangeMemberSlot: (slot: TeamMemberOwner) => void;
  onCreateSharedWorkspace: (teamCode: string) => void;
  onJoinWithTeamCode: (workspaceId: string, teamCode: string) => void;
  onJoinPendingInvite: () => void;
  onDisconnect: () => void;
}

export const TeamSyncModal: React.FC<TeamSyncModalProps> = ({
  isOpen,
  onClose,
  language,
  activeWorkspace,
  wsConnected,
  syncedMembers,
  pendingInvite,
  lastWorkspaceId,
  syncBusy,
  syncError,
  selectedMemberSlot,
  displayName,
  onChangeDisplayName,
  onChangeMemberSlot,
  onCreateSharedWorkspace,
  onJoinWithTeamCode,
  onJoinPendingInvite,
  onDisconnect,
}) => {
  const defaultShareOrigin = window.location.origin.replace('://ais-dev-', '://ais-pre-');
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<'create' | 'join'>(lastWorkspaceId ? 'join' : 'create');
  const [createCode, setCreateCode] = useState('');
  const [joinWsId, setJoinWsId] = useState(lastWorkspaceId);
  const [joinCode, setJoinCode] = useState('');
  const [customShareOrigin, setCustomShareOrigin] = useState(defaultShareOrigin);

  if (!isOpen) return null;

  const cleanOrigin = (customShareOrigin.trim() || defaultShareOrigin).replace(/\/+$/, '');
  const inviteUrl =
    activeWorkspace && activeWorkspace.inviteCode
      ? `${cleanOrigin}/?team=${encodeURIComponent(activeWorkspace.workspaceId)}&code=${encodeURIComponent(activeWorkspace.inviteCode)}`
      : activeWorkspace
      ? `${cleanOrigin}/?team=${encodeURIComponent(activeWorkspace.workspaceId)}`
      : '';

  const isRunAppDomain = cleanOrigin.includes('.run.app');

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const slotOptions: Array<{ id: TeamMemberOwner; label: string }> = [
    { id: 'ono', label: 'OnO (Partie 1)' },
    { id: 'luca', label: 'Luca (Partie 2)' },
    { id: 'ethan', label: 'Ethan (Partie 3)' },
    { id: 'via', label: 'Mia (Partie 4)' },
  ];

  const tFr = language === 'fr';
  const tZh = language === 'zh';

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Synchronisation Équipe"
    >
      <div className="bg-[#f2e4d8] border-2 border-orange-600 rounded-2xl max-w-lg w-full overflow-hidden shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="bg-stone-800 text-orange-200 px-5 py-4 flex items-center justify-between border-b-2 border-orange-500">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-orange-400" />
            <h2 className="text-sm font-bold">
              {tFr
                ? 'Synchronisation Équipe Indépendante (Sans Google)'
                : tZh
                ? '团队独立实时同步（无需 Google / VPN）'
                : 'Independent Live Team Sync (No Google Required)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-stone-700 text-stone-300"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-stone-900">
          {syncError && (
            <div className="p-3 rounded-lg bg-red-200 border border-red-600 text-red-950 font-semibold">
              {syncError}
            </div>
          )}

          {/* Member identity selector */}
          <div className="space-y-2">
            <label className="block font-bold text-stone-950">
              {tFr
                ? 'Qui es-tu dans le groupe ?'
                : tZh
                ? '你在小组中的身份：'
                : 'Who are you in the team?'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {slotOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={syncBusy}
                  onClick={() => onChangeMemberSlot(opt.id)}
                  className={`px-3 py-2 rounded-lg border-2 text-left font-bold transition-colors ${
                    selectedMemberSlot === opt.id
                      ? 'bg-orange-600 text-white border-orange-700'
                      : 'bg-[#e6dad1] text-stone-900 border-stone-400 hover:bg-orange-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="pt-1">
              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                {tFr
                  ? 'Prénom / Pseudo affiché (optionnel)'
                  : tZh
                  ? '显示名称（可选）'
                  : 'Display Name (optional)'}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => onChangeDisplayName(e.target.value)}
                placeholder={
                  slotOptions.find((s) => s.id === selectedMemberSlot)?.label.split(' ')[0] ?? 'Ethan'
                }
                className="w-full px-3 py-1.5 rounded-lg bg-[#e6dad1] border border-stone-500 text-stone-950 text-xs font-medium"
              />
            </div>
          </div>

          {pendingInvite && (!activeWorkspace || activeWorkspace.workspaceId !== pendingInvite.workspaceId) && (
            <div className="p-4 rounded-xl bg-orange-200 border-2 border-orange-600 space-y-2.5">
              <div className="font-bold text-stone-950 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-orange-700" />
                <span>
                  {tFr
                    ? 'Invitation directe détectée (sans compte Google)'
                    : tZh
                    ? '检测到团队邀请链接（无需 Google 账号）'
                    : 'Direct Team Invite Ready (No Google Needed)'}
                </span>
              </div>
              <p className="text-[11px] text-stone-800 leading-relaxed">
                {tFr
                  ? 'Sélectionne ton rôle ci-dessus puis clique ci-dessous pour rejoindre immédiatement l’espace de travail temps réel.'
                  : tZh
                  ? '请在上方选择你的成员身份，然后点击下方按钮立即加入实时协作空间。'
                  : 'Pick your member role above, then click below to join the live workspace immediately.'}
              </p>
              <button
                type="button"
                disabled={syncBusy}
                onClick={onJoinPendingInvite}
                className="w-full px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {syncBusy
                    ? tFr
                      ? 'Connexion à l’espace...'
                      : tZh
                      ? '正在加入...'
                      : 'Joining...'
                    : tFr
                    ? 'Rejoindre l’espace partagé maintenant'
                    : tZh
                    ? '立即加入团队共享空间'
                    : 'Join Shared Workspace Now'}
                </span>
              </button>
            </div>
          )}

          {!activeWorkspace ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 bg-[#e6dad1] p-1 rounded-xl border border-stone-400">
                <button
                  type="button"
                  onClick={() => setMode('create')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors ${
                    mode === 'create'
                      ? 'bg-stone-800 text-orange-200'
                      : 'text-stone-800 hover:bg-orange-200/60'
                  }`}
                >
                  {tFr ? 'Créer un espace' : tZh ? '创建共享空间' : 'Create Workspace'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('join')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors ${
                    mode === 'join'
                      ? 'bg-stone-800 text-orange-200'
                      : 'text-stone-800 hover:bg-orange-200/60'
                  }`}
                >
                  {tFr ? 'Rejoindre avec un code' : tZh ? '使用团队密码加入' : 'Join with Team Code'}
                </button>
              </div>

              {mode === 'create' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onCreateSharedWorkspace(createCode);
                  }}
                  className="p-4 rounded-xl bg-orange-200/70 border-2 border-orange-500 space-y-3"
                >
                  <p className="leading-relaxed text-stone-900">
                    {tFr
                      ? 'Crée l’espace partagé directement sur notre serveur (accessible en Chine sans Google ni VPN). Choisis un code secret pour votre équipe :'
                      : tZh
                      ? '直接在应用服务器上创建共享空间（中国大陆可直接访问，无需 Google 或 VPN）。请设置一个团队密码：'
                      : 'Create a shared workspace directly on the app server (works without Google or VPN). Set a shared team passcode:'}
                  </p>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-900 mb-1">
                      {tFr
                        ? 'Code secret de l’équipe (min. 4 caractères)'
                        : tZh
                        ? '团队访问密码（至少 4 个字符）'
                        : 'Team Access Code (min 4 characters)'}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={64}
                      value={createCode}
                      onChange={(e) => setCreateCode(e.target.value)}
                      placeholder="ex: shandong2025"
                      className="w-full px-3 py-2 rounded-lg bg-[#f2e4d8] border border-stone-500 text-stone-950 font-mono text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={syncBusy || createCode.trim().length < 4}
                    className="w-full px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Cloud className="w-4 h-4" />
                    <span>
                      {syncBusy
                        ? tFr
                          ? 'Création en cours...'
                          : tZh
                          ? '创建中...'
                          : 'Creating...'
                        : tFr
                        ? 'Créer l’espace & générer le lien WeChat'
                        : tZh
                        ? '创建空间并生成微信分享链接'
                        : 'Create Workspace & Generate Link'}
                    </span>
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onJoinWithTeamCode(joinWsId, joinCode);
                  }}
                  className="p-4 rounded-xl bg-[#e6dad1] border-2 border-stone-400 space-y-3"
                >
                  <div>
                    <label className="block text-[11px] font-bold text-stone-900 mb-1">
                      {tFr ? 'ID de l’espace (g7team_...)' : tZh ? '空间 ID (g7team_...)' : 'Workspace ID (g7team_...)'}
                    </label>
                    <input
                      type="text"
                      required
                      value={joinWsId}
                      onChange={(e) => setJoinWsId(e.target.value)}
                      placeholder="g7team_xxxxxxxx"
                      className="w-full px-3 py-2 rounded-lg bg-[#f2e4d8] border border-stone-500 text-stone-950 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-900 mb-1">
                      {tFr ? 'Code secret de l’équipe' : tZh ? '团队访问密码' : 'Team Access Code'}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 rounded-lg bg-[#f2e4d8] border border-stone-500 text-stone-950 font-mono text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={syncBusy || !joinWsId.trim() || joinCode.trim().length < 4}
                    className="w-full px-4 py-2.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4 text-orange-400" />
                    <span>
                      {syncBusy
                        ? tFr
                          ? 'Connexion...'
                          : tZh
                          ? '连接中...'
                          : 'Connecting...'
                        : tFr
                        ? 'Se connecter à l’espace'
                        : tZh
                        ? '连接到团队空间'
                        : 'Connect to Workspace'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-emerald-200/70 border-2 border-emerald-600 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>
                      {wsConnected
                        ? tFr
                          ? 'WebSocket temps réel connecté'
                          : tZh
                          ? 'WebSocket 实时同步已连接'
                          : 'WebSocket Live Connected'
                        : tFr
                        ? 'Reconnexion temps réel...'
                        : tZh
                        ? '正在重新连接...'
                        : 'Reconnecting live sync...'}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-800 text-white">
                    {activeWorkspace.workspaceId}
                  </span>
                </div>

                {activeWorkspace.inviteCode ? (
                  <>
                    <div className="text-[11px] text-stone-800">
                      {tFr
                        ? 'Lien public de l’application (converti automatiquement en ais-pre ou remplaçable par votre propre domaine) :'
                        : tZh
                        ? '应用公网地址（已自动避开 ais-dev 私有地址，也可替换为独立部署域名）：'
                        : 'Public app origin (auto-converted from ais-dev, or replace with your own domain):'}
                    </div>
                    <input
                      type="url"
                      value={customShareOrigin}
                      onChange={(e) => setCustomShareOrigin(e.target.value)}
                      className="w-full px-2.5 py-1 text-[11px] font-mono bg-[#f2e4d8] border border-stone-400 rounded-lg text-stone-900"
                    />

                    <div className="text-[11px] text-stone-800 pt-1">
                      {tFr
                        ? 'Lien d’invitation à copier et ouvrir dans un navigateur (Safari / Chrome) :'
                        : tZh
                        ? '邀请链接（请复制到 Safari / Chrome 等浏览器打开）：'
                        : 'Invite link to copy and open in a browser (Safari / Chrome):'}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={inviteUrl}
                        onFocus={(e) => e.target.select()}
                        className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-[#f2e4d8] border border-stone-500 rounded-lg text-stone-900"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite()}
                        className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5 shrink-0"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copied ? (tFr ? 'Copié !' : tZh ? '已复制' : 'Copied!') : tFr ? 'Copier' : tZh ? '复制' : 'Copy'}</span>
                      </button>
                    </div>

                    {isRunAppDomain && (
                      <div className="p-2.5 rounded-lg bg-amber-100 border border-amber-500 text-[11px] text-amber-950 leading-relaxed">
                        {tFr
                          ? 'Note WeChat & Chine : le domaine *.run.app d’AI Studio est bloqué dans le navigateur intégré de WeChat (il faut copier le lien dans Safari/Chrome) et peut exiger un accès public AI Studio / VPN. Pour 0 blocage WeChat et 0 Google, déployez l’app sur votre propre domaine (ex. Zeabur, Railway, Tencent/Alibaba Cloud).'
                          : tZh
                          ? '微信与访问提示：AI Studio 的 *.run.app 域名会被微信内置浏览器拦截（需复制到 Safari/Chrome 打开），且在中国大陆可能仍受限制。若需彻底免翻墙且微信直接打开，请将本项目部署到独立域名（如 Zeabur / 阿里云 / 腾讯云）。'
                          : 'WeChat & China note: AI Studio’s *.run.app domain is blocked inside WeChat’s built-in browser (copy into Safari/Chrome) and may require AI Studio public sharing or a VPN. For zero WeChat/Google friction, host on your own domain (e.g., Zeabur, Railway, Alibaba/Tencent Cloud).'}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-[11px] text-stone-800">
                    {tFr
                      ? `Espace rejoint en tant que ${activeWorkspace.displayName}. Pour inviter d'autres collègues, partage l'ID (${activeWorkspace.workspaceId}) + votre code d'équipe.`
                      : tZh
                      ? `已以 ${activeWorkspace.displayName} 身份加入。可通过空间 ID (${activeWorkspace.workspaceId}) + 团队密码邀请其他成员。`
                      : `Joined as ${activeWorkspace.displayName}. Share Workspace ID (${activeWorkspace.workspaceId}) + your team passcode with others.`}
                  </div>
                )}
              </div>

              {/* Connected Teammates */}
              <div className="p-3.5 rounded-xl bg-[#e6dad1] border border-stone-400 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-stone-950 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-orange-700" />
                    <span>
                      {tFr
                        ? `Membres de l’espace (${syncedMembers.length})`
                        : tZh
                        ? `空间成员 (${syncedMembers.length})`
                        : `Workspace Members (${syncedMembers.length})`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="px-2.5 py-1 text-[11px] font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>{tFr ? 'Quitter' : tZh ? '断开' : 'Disconnect'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {syncedMembers.map((m) => (
                    <span
                      key={m.memberId}
                      className="px-2.5 py-1 rounded-md bg-[#f2e4d8] border border-stone-400 text-[11px] font-bold text-stone-900 inline-flex items-center gap-1.5"
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          m.online ? 'bg-emerald-600' : 'bg-stone-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {m.displayName} · {m.memberSlot.toUpperCase()}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
