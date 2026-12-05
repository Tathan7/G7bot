import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  RefreshCw,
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
  syncBusy: boolean;
  syncError: string | null;
  selectedMemberSlot: TeamMemberOwner;
  displayName: string;
  onChangeDisplayName: (name: string) => void;
  onChangeMemberSlot: (slot: TeamMemberOwner) => void;
  onReconnectOpenWorkspace: () => void;
}

export const TeamSyncModal: React.FC<TeamSyncModalProps> = ({
  isOpen,
  onClose,
  language,
  activeWorkspace,
  wsConnected,
  syncedMembers,
  syncBusy,
  syncError,
  selectedMemberSlot,
  displayName,
  onChangeDisplayName,
  onChangeMemberSlot,
  onReconnectOpenWorkspace,
}) => {
  const defaultShareOrigin = window.location.origin.replace('://ais-dev-', '://ais-pre-');
  const [copied, setCopied] = useState(false);
  const [customShareOrigin, setCustomShareOrigin] = useState(defaultShareOrigin);

  if (!isOpen) return null;

  const cleanOrigin = (customShareOrigin.trim() || defaultShareOrigin).replace(/\/+$/, '');
  const shareUrl = cleanOrigin;
  const isRunAppDomain = cleanOrigin.includes('.run.app');

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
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
                ? 'Équipe & Synchronisation Directe (Sans Mot de Passe)'
                : tZh
                ? '团队免密实时同步（无需密码 / Google）'
                : 'Open Live Team Sync (No Password Needed)'}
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

          <div className="p-4 rounded-xl bg-emerald-200/70 border-2 border-emerald-600 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>
                  {activeWorkspace && wsConnected
                    ? tFr
                      ? 'Synchronisation temps réel active'
                      : tZh
                      ? '实时同步已自动开启'
                      : 'Live Sync Active'
                    : syncBusy
                    ? tFr
                      ? 'Connexion à l’espace partagé...'
                      : tZh
                      ? '正在连接共享空间...'
                      : 'Connecting to shared workspace...'
                    : tFr
                    ? 'Prêt à synchroniser'
                    : tZh
                    ? '准备同步'
                    : 'Ready to sync'}
                </span>
              </span>
              {activeWorkspace && (
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-800 text-white">
                  {activeWorkspace.workspaceId}
                </span>
              )}
            </div>

            <div className="text-[11px] text-stone-800">
              {tFr
                ? 'Partage simplement ce lien : n’importe quel collègue qui l’ouvre accède directement au travail partagé sans mot de passe ni compte Google.'
                : tZh
                ? '只需分享此链接，队友打开即可直接进入实时协作空间，无需密码或 Google 账号：'
                : 'Just share this link — anyone who opens it enters the shared workspace directly with no password or Google login:'}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="url"
                value={customShareOrigin}
                onChange={(e) => setCustomShareOrigin(e.target.value)}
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

            {!activeWorkspace && (
              <button
                type="button"
                disabled={syncBusy}
                onClick={onReconnectOpenWorkspace}
                className="w-full px-3 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                <span>{tFr ? 'Reconnecter maintenant' : tZh ? '立即重新连接' : 'Reconnect Now'}</span>
              </button>
            )}

            {isRunAppDomain && (
              <div className="p-2.5 rounded-lg bg-amber-100 border border-amber-500 text-[11px] text-amber-950 leading-relaxed">
                {tFr
                  ? 'Note : utilisez votre URL Railway (*.up.railway.app) pour que tout le monde y accède sans compte Google ni blocage WeChat.'
                  : tZh
                  ? '提示：请使用您的 Railway 公网链接 (*.up.railway.app)，无需 Google 账号即可访问。'
                  : 'Tip: use your Railway URL (*.up.railway.app) for direct access without Google.'}
              </div>
            )}
          </div>

          {/* Connected Teammates */}
          <div className="p-3.5 rounded-xl bg-[#e6dad1] border border-stone-400 space-y-2">
            <div className="font-bold text-stone-950 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-orange-700" />
              <span>
                {tFr
                  ? `Membres connectés (${syncedMembers.length})`
                  : tZh
                  ? `空间成员 (${syncedMembers.length})`
                  : `Workspace Members (${syncedMembers.length})`}
              </span>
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
      </div>
    </div>
  );
};
