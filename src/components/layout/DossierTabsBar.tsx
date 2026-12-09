import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckSquare,
  FileSpreadsheet,
  Layers,
  Puzzle,
  Upload,
  Users,
} from 'lucide-react';
import type { LanguageCode, UiMode, WorkspaceTab } from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';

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
  {
    id: 'quality',
    tabBgActive: 'bg-stone-800 text-orange-200 border-stone-900',
    tabTintIdle: 'bg-orange-200 text-stone-900 border-orange-400 hover:bg-orange-300',
    Icon: CheckSquare,
  },
  {
    id: 'my_data',
    tabBgActive: 'bg-orange-600 text-white border-orange-700',
    tabTintIdle: 'bg-stone-300 text-stone-900 border-stone-400 hover:bg-orange-200',
    Icon: Upload,
  },
];

interface DossierTabsBarProps {
  language: LanguageCode;
  uiMode: UiMode;
  activeTab: WorkspaceTab;
  todoTasksCount: number;
  activeAlarmsCount: number;
  onSelectTab: (tab: WorkspaceTab) => void;
}

export const DossierTabsBar: React.FC<DossierTabsBarProps> = React.memo(
  ({ language, uiMode, activeTab, todoTasksCount, activeAlarmsCount, onSelectTab }) => {
    const t = TRANSLATIONS[language];

    return (
      <div className="bg-[#d7c6b9] border-b-2 border-orange-600 px-4 sm:px-8 pt-4">
        <div className="max-w-[1360px] mx-auto">
          <div
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-1.5"
            role="tablist"
            aria-label="Workspace folders"
          >
            {DOSSIER_STYLES.map((dossier) => {
              const fMeta = t.folders[dossier.id];
              const isActive = activeTab === dossier.id;
              const Icon = dossier.Icon;
              const todoLeft = dossier.id === 'overview' ? todoTasksCount : null;
              const isDarkActive =
                isActive &&
                (dossier.id === 'team' ||
                  dossier.id === 'datalab' ||
                  dossier.id === 'extensions' ||
                  dossier.id === 'quality');

              return (
                <button
                  key={dossier.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(dossier.id)}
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
    );
  }
);
