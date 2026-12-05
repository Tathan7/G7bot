import React from 'react';
import { Bot, Cloud, Coins, Folder, Globe, RefreshCw, Share2 } from 'lucide-react';
import type { LanguageCode, UiMode, WorkspaceTab } from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type { ActiveWorkspaceLink } from '../../utils/teamSync';

interface TopHeaderProps {
  language: LanguageCode;
  uiMode: UiMode;
  activeTab: WorkspaceTab;
  activeWorkspace: ActiveWorkspaceLink | null;
  syncedMembersCount: number;
  refreshing: boolean;
  onSelectOverview: () => void;
  onChangeUiMode: (mode: UiMode) => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onOpenSyncModal: () => void;
  onOpenAssistant: () => void;
  onRefreshWorkspace: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = React.memo(
  ({
    language,
    uiMode,
    activeTab,
    activeWorkspace,
    syncedMembersCount,
    refreshing,
    onSelectOverview,
    onChangeUiMode,
    onChangeLanguage,
    onOpenSyncModal,
    onOpenAssistant,
    onRefreshWorkspace,
  }) => {
    const t = TRANSLATIONS[language];
    const activeDossierMeta = t.folders[activeTab];

    return (
      <header className="bg-stone-800 border-b-2 border-orange-500 px-4 sm:px-8 py-3.5 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={onSelectOverview}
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
                  onClick={() => onChangeUiMode(modeCode)}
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
                  onClick={() => onChangeLanguage(code)}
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
              onClick={onOpenSyncModal}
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
                  ? `${language === 'fr' ? 'Sync' : 'Live'} (${syncedMembersCount || 1})`
                  : language === 'fr'
                  ? 'Partager / Sync'
                  : language === 'zh'
                  ? '团队同步'
                  : 'Team Sync'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenAssistant}
              className="px-3.5 py-2 text-xs font-bold bg-orange-200 text-stone-950 rounded-lg hover:bg-orange-300 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-orange-400"
            >
              <Bot className="w-4 h-4 text-orange-700" />
              <span>{t.botButton}</span>
            </button>

            <button
              type="button"
              disabled={refreshing}
              onClick={onRefreshWorkspace}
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
    );
  }
);
