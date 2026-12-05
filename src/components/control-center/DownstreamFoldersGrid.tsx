import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  FolderOpen,
  Layers,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type {
  LanguageCode,
  ProjectDecisions,
  WorkspaceTab,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type { StudioSnapshot } from '../../utils/documentEngine';

interface DownstreamFoldersGridProps {
  language: LanguageCode;
  isFuturistic: boolean;
  snapshot: StudioSnapshot;
  activeAlarmTotal: number;
  wbOk: boolean;
  goldOk: boolean;
  decisions: ProjectDecisions;
  onNavigate: (tab: WorkspaceTab) => void;
  onUpdateDecisions: (patch: Partial<ProjectDecisions>) => void;
}

export const DownstreamFoldersGrid: React.FC<DownstreamFoldersGridProps> = React.memo(
  ({
    language,
    isFuturistic,
    snapshot,
    activeAlarmTotal,
    wbOk,
    goldOk,
    decisions,
    onNavigate,
    onUpdateDecisions,
  }) => {
    const t = TRANSLATIONS[language];

    const folderCards: Array<{
      tab: WorkspaceTab;
      num: string;
      title: string;
      desc: string;
      stat: string;
      tabColor: string;
      bodyBg: string;
      border: string;
      Icon: React.ComponentType<{ className?: string }>;
    }> = [
      {
        tab: 'team',
        num: t.folders.team.num,
        title: t.folders.team.label,
        desc: t.team.headerTitle,
        stat: `${snapshot.overallPct}% · +${snapshot.customEnrichmentCount}`,
        tabColor: 'bg-orange-600 text-white',
        bodyBg: 'bg-orange-200/80 hover:bg-orange-200',
        border: 'border-orange-500',
        Icon: Users,
      },
      {
        tab: 'alarms',
        num: t.folders.alarms.num,
        title: t.folders.alarms.label,
        desc: t.alarms.sub,
        stat: `${activeAlarmTotal} ${t.alarms.active}`,
        tabColor: 'bg-stone-700 text-orange-200',
        bodyBg: 'bg-[#f2e4d8] hover:bg-orange-100',
        border: 'border-stone-500',
        Icon: ShieldAlert,
      },
      {
        tab: 'datalab',
        num: t.folders.datalab.num,
        title: t.folders.datalab.label,
        desc: t.datalab.sub,
        stat: wbOk && goldOk ? '19/19 yrs' : 'Partial',
        tabColor: 'bg-orange-600 text-white',
        bodyBg: 'bg-orange-100 hover:bg-orange-200/80',
        border: 'border-orange-500',
        Icon: FileSpreadsheet,
      },
      {
        tab: 'econometrics',
        num: t.folders.econometrics.num,
        title: t.folders.econometrics.label,
        desc: t.econometrics.sub,
        stat: `${snapshot.predictiveCountries.length}/7 Granger`,
        tabColor: 'bg-stone-700 text-orange-200',
        bodyBg: 'bg-[#f2e4d8] hover:bg-orange-100',
        border: 'border-stone-500',
        Icon: BarChart3,
      },
      {
        tab: 'extensions',
        num: t.folders.extensions.num,
        title: t.folders.extensions.label,
        desc: t.extensions.sub,
        stat: 'Luca + Ethan',
        tabColor: 'bg-orange-600 text-white',
        bodyBg: 'bg-orange-200/70 hover:bg-orange-200',
        border: 'border-orange-500',
        Icon: Layers,
      },
      {
        tab: 'defense',
        num: t.folders.defense.num,
        title: t.folders.defense.label,
        desc: t.defense.sub,
        stat: `10+${snapshot.customEnrichmentCount > 0 ? ' Bonus' : ''} Slides`,
        tabColor: 'bg-stone-700 text-orange-200',
        bodyBg: 'bg-[#f2e4d8] hover:bg-orange-100',
        border: 'border-stone-500',
        Icon: BookOpen,
      },
    ];

    return (
      <>
        <section>
          <div className="mb-4">
            <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-orange-700" />
              <span>{t.home.openFolderHeading}</span>
            </h2>
            <p className="text-xs text-stone-700 mt-0.5">{t.home.openFolderSub}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {folderCards.map((fc) => {
              const Icon = fc.Icon;
              return (
                <button
                  key={fc.tab}
                  type="button"
                  onClick={() => onNavigate(fc.tab)}
                  className={`text-left group focus:outline-none ${
                    isFuturistic ? 'futuristic-folder-tab' : ''
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg text-[11px] font-bold border-2 border-b-0 ${fc.border} ${fc.tabColor}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{fc.num}</span>
                  </div>
                  <div
                    className={`p-4 rounded-b-xl rounded-tr-xl border-2 ${fc.border} ${fc.bodyBg} transition-colors h-[138px] flex flex-col justify-between`}
                  >
                    <div>
                      <div className="text-sm font-bold text-stone-950 group-hover:text-orange-800 transition-colors">
                        {fc.title}
                      </div>
                      <p className="text-xs text-stone-700 mt-1.5 leading-relaxed line-clamp-2">
                        {fc.desc}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-stone-400/70 text-xs font-bold text-stone-900">
                      <span className="truncate font-mono tabular-nums text-[11px]">{fc.stat}</span>
                      <ArrowRight className="w-4 h-4 text-orange-700 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-6">
          <div className="pb-4 border-b border-stone-400 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-orange-700" />
            <div>
              <h2 className="text-base font-bold text-stone-950">{t.home.settingsHeading}</h2>
              <p className="text-xs text-stone-700">{t.home.settingsSub}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-5">
            <div>
              <div className="text-xs font-bold text-stone-900 mb-2">
                1. {t.roster.ono.name} · {t.roster.ono.part}
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateDecisions({ primaryOfdiSource: 'worldbank' })}
                  className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                    decisions.primaryOfdiSource === 'worldbank'
                      ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                      : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  <div>World Bank (2007–2025 · 19y)</div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateDecisions({ primaryOfdiSource: 'oecd' })}
                  className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                    decisions.primaryOfdiSource === 'oecd'
                      ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                      : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  <div>OECD CSV (2013–2025 · 13y)</div>
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-stone-900 mb-2">
                2. {t.roster.luca.name} & {t.roster.ethan.name}
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateDecisions({ scopeMode: 'fast_track' })}
                  className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                    decisions.scopeMode === 'fast_track'
                      ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                      : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  <div>G7 + Mining/Mfg + DE M&A (Recommended)</div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateDecisions({ scopeMode: 'g7_only' })}
                  className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                    decisions.scopeMode === 'g7_only'
                      ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                      : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  <div>G7 Core Only</div>
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-stone-900 mb-2">
                3. {t.roster.via.name} · Macro / FX
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateDecisions({ fxControlMode: 'common_macro' })}
                  className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                    decisions.fxControlMode === 'common_macro'
                      ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                      : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  <div>US Real Rate DFII10 (Recommended)</div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateDecisions({ fxControlMode: 'bilateral_fx' })}
                  className={`text-left px-3.5 py-2.5 rounded-lg border-2 text-xs transition-colors ${
                    decisions.fxControlMode === 'bilateral_fx'
                      ? 'border-orange-600 bg-orange-200 text-stone-950 font-bold'
                      : 'border-stone-400 bg-stone-300/60 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  <div>Bilateral FX (1/DEXUSEU, 1/DEXUSUK)</div>
                </button>
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }
);
