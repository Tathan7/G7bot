import React from 'react';
import { AlertTriangle, ArrowRight, Bot, Cpu, Shuffle, Sparkles, Upload } from 'lucide-react';
import type {
  LanguageCode,
  RobotDiagnosticItem,
  TeamMemberOwner,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type { StudioSnapshot } from '../../utils/documentEngine';
import type { MemberSubTab } from '../TeamMembersView';

interface RobotVsNeedsPanelProps {
  language: LanguageCode;
  snapshot: StudioSnapshot;
  diagnostics: RobotDiagnosticItem[];
  onShuffleOrphans: () => void;
  onCompleteMemberQuest: (member: TeamMemberOwner | 'all') => void;
  onOpenMemberTab: (member: TeamMemberOwner, subTab?: MemberSubTab) => void;
  onOpenAssistant: (prompt?: string) => void;
}

export const RobotVsNeedsPanel: React.FC<RobotVsNeedsPanelProps> = React.memo(
  ({
    language,
    snapshot,
    diagnostics,
    onShuffleOrphans,
    onCompleteMemberQuest,
    onOpenMemberTab,
    onOpenAssistant,
  }) => {
    const t = TRANSLATIONS[language];

    return (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-stone-400 pb-3">
            <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-orange-700" />
              <span>{t.home.robotDidTitle}</span>
            </h2>
            <button
              type="button"
              onClick={() =>
                onOpenAssistant(
                  'Explain what the Robot already calculated and what we still need to verify.'
                )
              }
              className="px-2.5 py-1 text-[11px] font-bold bg-stone-800 text-orange-200 rounded-md hover:bg-stone-700 flex items-center gap-1"
            >
              <Bot className="w-3.5 h-3.5 text-orange-400" />
              <span>Bot AI</span>
            </button>
          </div>
          <ul className="space-y-2 text-xs text-stone-800">
            {diagnostics.map((d) => (
              <li key={d.id} className="p-2.5 rounded-lg bg-[#e6dad1] border border-stone-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-orange-900">{t.roster[d.owner].name}</span>
                  {d.isRandomlyAssigned && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-800 text-orange-200">
                      {t.home.randomlyAssignedBadge}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 leading-relaxed">
                  {language === 'fr' ? d.robotDidFr : language === 'zh' ? d.robotDidZh : d.robotDidEn}
                </div>
              </li>
            ))}
          </ul>
          {!snapshot.allQuestsComplete && (
            <button
              type="button"
              onClick={() => onCompleteMemberQuest('all')}
              className="w-full px-3.5 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.home.validateAllBtn}</span>
            </button>
          )}
        </div>

        <div className="lg:col-span-7 bg-[#f2e4d8] border-2 border-orange-500 rounded-xl p-5 space-y-3">
          <div className="border-b border-stone-400 pb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-orange-700" />
              <span>{t.home.robotNeedsTitle}</span>
            </h2>
            <button
              type="button"
              onClick={onShuffleOrphans}
              className="px-2.5 py-1 text-[11px] font-bold bg-[#e6dad1] border border-stone-500 text-stone-900 rounded-md hover:bg-orange-200 flex items-center gap-1"
            >
              <Shuffle className="w-3 h-3 text-orange-700" />
              <span>{t.home.shuffleOrphansBtn}</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {diagnostics.map((d) => (
              <div
                key={d.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs ${
                  d.resolved
                    ? 'bg-emerald-200/45 border-emerald-600'
                    : 'bg-orange-200/75 border-orange-500'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-stone-800 text-orange-200 font-bold text-[10px]">
                      {t.roster[d.owner].name}
                    </span>
                    {d.isRandomlyAssigned && (
                      <span className="px-2 py-0.5 rounded bg-orange-600 text-white font-bold text-[10px]">
                        {t.home.randomlyAssignedBadge}
                      </span>
                    )}
                    <span className="font-bold text-stone-950">
                      {language === 'fr' ? d.titleFr : language === 'zh' ? d.titleZh : d.titleEn}
                    </span>
                  </div>
                  <p className="text-stone-800 mt-1 leading-relaxed">
                    {language === 'fr' ? d.reasonFr : language === 'zh' ? d.reasonZh : d.reasonEn}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenMemberTab(d.owner, 'add_data')}
                    className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t.home.importCsvBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMemberTab(d.owner, 'robot_tasks')}
                    className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>{t.home.fixHereBtn}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
);
