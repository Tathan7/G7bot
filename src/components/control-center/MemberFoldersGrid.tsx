import React from 'react';
import { ArrowDown, Bot, FolderOpen, Shuffle } from 'lucide-react';
import type {
  LanguageCode,
  MemberDataMap,
  RobotDiagnosticItem,
  TeamMemberOwner,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type { StudioSnapshot } from '../../utils/documentEngine';
import type { MemberSubTab } from '../TeamMembersView';

interface MemberFoldersGridProps {
  language: LanguageCode;
  isFuturistic: boolean;
  snapshot: StudioSnapshot;
  memberData: MemberDataMap;
  diagnostics: RobotDiagnosticItem[];
  onShuffleOrphans: () => void;
  onOpenAssistant: (prompt?: string) => void;
  onOpenMemberTab: (member: TeamMemberOwner, subTab?: MemberSubTab) => void;
  onCompleteMemberQuest: (member: TeamMemberOwner | 'all') => void;
}

export const MemberFoldersGrid: React.FC<MemberFoldersGridProps> = React.memo(
  ({
    language,
    isFuturistic,
    snapshot,
    memberData,
    diagnostics,
    onShuffleOrphans,
    onOpenAssistant,
    onOpenMemberTab,
    onCompleteMemberQuest,
  }) => {
    const t = TRANSLATIONS[language];

    return (
      <>
        <section className="bg-orange-200 border-2 border-orange-500 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-stone-800 text-orange-200 px-3 py-1 rounded-md">
                <FolderOpen className="w-4 h-4 text-orange-400" />
                <span>
                  {t.home.robotBadge} · {snapshot.overallPct}%
                </span>
              </div>
              <h1 className="text-xl font-bold text-stone-950">{t.home.memberFoldersTitle}</h1>
              <p className="text-xs text-stone-800 max-w-3xl leading-relaxed">
                {t.home.memberFoldersSub}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onShuffleOrphans}
                className="px-3 py-2 text-xs font-bold bg-[#f2e4d8] border-2 border-stone-500 text-stone-950 rounded-lg hover:bg-orange-100 flex items-center gap-1.5"
              >
                <Shuffle className="w-3.5 h-3.5 text-orange-700" />
                <span>{t.home.shuffleOrphansBtn}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenAssistant(
                    'Explique-moi simplement les quêtes et ce que chaque membre doit vérifier dans son dossier.'
                  )
                }
                className="px-3 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5 text-orange-400" />
                <span>Bot AI</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {snapshot.puzzlePieces.map((piece) => {
              const rosterInfo = t.roster[piece.owner];
              const isEthan = piece.owner === 'ethan';
              const customCount =
                (memberData[piece.owner]?.datasets.length ?? 0) +
                (memberData[piece.owner]?.notes.length ?? 0);
              const randomCount = diagnostics.filter(
                (d) => d.owner === piece.owner && d.isRandomlyAssigned && !d.resolved
              ).length;

              return (
                <div
                  key={piece.owner}
                  className={`flex flex-col ${isFuturistic ? 'futuristic-folder-tab' : ''}`}
                >
                  <div className="flex items-center justify-between pr-2">
                    <button
                      type="button"
                      onClick={() => onOpenMemberTab(piece.owner, 'robot_tasks')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg text-[11px] font-bold border-2 border-b-0 ${
                        piece.isComplete
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : isEthan
                          ? 'bg-orange-600 text-white border-orange-700'
                          : 'bg-stone-800 text-orange-200 border-stone-800'
                      }`}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{rosterInfo.name}</span>
                    </button>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono tabular-nums ${
                        piece.isComplete ? 'bg-emerald-700 text-white' : 'bg-stone-800 text-orange-200'
                      }`}
                    >
                      {piece.isComplete ? t.home.lockedBadge : `${piece.pct}%`}
                    </span>
                  </div>

                  <div
                    className={`flex-1 rounded-b-xl rounded-tr-xl p-3.5 border-2 flex flex-col justify-between transition-colors ${
                      piece.isComplete
                        ? 'bg-emerald-200/75 border-emerald-600'
                        : isEthan
                        ? 'bg-[#f2e4d8] border-orange-600'
                        : 'bg-[#f2e4d8] border-stone-500'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-orange-900">{rosterInfo.part}</div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-[#e6dad1] border border-stone-400 text-stone-900 font-mono tabular-nums">
                          {piece.doneTasks}/{piece.totalTasks} {t.team.quests}
                        </span>
                        {customCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-orange-200 border border-orange-500 text-orange-950 font-mono tabular-nums">
                            +{customCount} CSV
                          </span>
                        )}
                        {randomCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-stone-800 text-orange-200">
                            +{randomCount} {t.home.randomlyAssignedBadge}
                          </span>
                        )}
                      </div>

                      <div
                        className={`text-[11px] font-bold px-2 py-1 rounded-md border ${
                          piece.pendingAnalysesCount > 0
                            ? 'bg-orange-200/80 border-orange-500 text-orange-950'
                            : 'bg-emerald-200/70 border-emerald-600 text-emerald-950'
                        }`}
                      >
                        {piece.pendingAnalysesCount > 0
                          ? `${piece.pendingAnalysesCount} ${t.home.pendingAnalysesLabel}`
                          : t.home.allAnalysesValid}
                      </div>

                      <div className="w-full h-2 bg-[#ddcfc4] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            piece.isComplete ? 'bg-emerald-700' : 'bg-orange-600'
                          }`}
                          style={{ width: `${piece.pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 mt-3 pt-2.5 border-t border-stone-400/60">
                      <button
                        type="button"
                        onClick={() => onOpenMemberTab(piece.owner, 'robot_tasks')}
                        className="px-2 py-1 text-[11px] font-bold bg-stone-800 text-orange-200 rounded hover:bg-stone-700"
                      >
                        {t.home.openMemberFolder}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenMemberTab(piece.owner, 'add_data')}
                          className="px-2 py-1 text-[10px] font-bold bg-[#e6dad1] border border-stone-500 text-stone-950 rounded hover:bg-orange-100"
                        >
                          {t.home.addCsvShort}
                        </button>
                        {!piece.isComplete && (
                          <button
                            type="button"
                            onClick={() => onCompleteMemberQuest(piece.owner)}
                            className="px-2 py-1 text-[10px] font-bold bg-orange-600 text-white rounded hover:bg-orange-700"
                          >
                            {t.home.validateBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="bg-stone-800 text-stone-100 rounded-xl px-5 py-3.5 border-2 border-orange-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs">
            <ArrowDown className="w-4 h-4 text-orange-400 shrink-0" />
            <span className="font-bold text-orange-200">{t.home.downstreamTitle}</span>
          </div>
          <span className="text-[11px] text-stone-300">{t.home.downstreamArrow}</span>
        </div>
      </>
    );
  }
);
