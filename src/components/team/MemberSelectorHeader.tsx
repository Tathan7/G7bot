import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Cpu,
  FilePlus2,
  FolderOpen,
  Presentation,
  Puzzle,
  Shuffle,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  LanguageCode,
  MemberDataMap,
  TeamMemberOwner,
  WorkspaceTab,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type { StudioSnapshot } from '../../utils/documentEngine';
import type { MemberSubTab } from '../TeamMembersView';

const MEMBER_TABS: TeamMemberOwner[] = ['ethan', 'ono', 'luca', 'via', 'groupe'];

interface MemberSelectorHeaderProps {
  language: LanguageCode;
  isFuturistic: boolean;
  snapshot: StudioSnapshot;
  memberData: MemberDataMap;
  activeMember: TeamMemberOwner;
  activeSubTab: MemberSubTab;
  memberTasksCount: number;
  onChangeMember: (member: TeamMemberOwner) => void;
  onChangeSubTab: (sub: MemberSubTab) => void;
  onShuffleOrphans: () => void;
  onCompleteMemberQuest: (member: TeamMemberOwner) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenAssistant: (prompt?: string) => void;
}

export const MemberSelectorHeader: React.FC<MemberSelectorHeaderProps> = React.memo(
  ({
    language,
    isFuturistic,
    snapshot,
    memberData,
    activeMember,
    activeSubTab,
    memberTasksCount,
    onChangeMember,
    onChangeSubTab,
    onShuffleOrphans,
    onCompleteMemberQuest,
    onNavigate,
    onOpenAssistant,
  }) => {
    const t = TRANSLATIONS[language];
    const memberInfo = t.roster[activeMember];
    const memberPiece = snapshot.puzzlePieces.find((p) => p.owner === activeMember)!;

    return (
      <>
        <section className="bg-[#d7c6b9] border-2 border-stone-500 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-orange-800" />
              <h1 className="text-base font-bold text-stone-950">{t.team.headerTitle}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onShuffleOrphans}
                className="px-3 py-1.5 text-xs font-bold bg-[#f2e4d8] border border-stone-500 text-stone-950 rounded-lg hover:bg-orange-100 flex items-center gap-1.5"
              >
                <Shuffle className="w-3.5 h-3.5 text-orange-700" />
                <span>{t.home.shuffleOrphansBtn}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenAssistant(
                    `Audit ${memberInfo.name} (${memberInfo.part}): what data or verification is missing, and how can I enrich it?`
                  )
                }
                className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
              >
                <Bot className="w-4 h-4 text-orange-400" />
                <span>
                  {t.team.askBotMember} {memberInfo.name}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {MEMBER_TABS.map((key) => {
              const info = t.roster[key];
              const piece = snapshot.puzzlePieces.find((p) => p.owner === key)!;
              const customCount =
                (memberData[key]?.datasets.length ?? 0) + (memberData[key]?.notes.length ?? 0);
              const isActive = activeMember === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeMember(key)}
                  className={`text-left p-3 rounded-xl border-2 transition-all ${
                    isFuturistic ? 'futuristic-folder-tab' : ''
                  } ${
                    isActive
                      ? 'bg-orange-600 text-white border-stone-900 shadow-sm'
                      : 'bg-[#f2e4d8] text-stone-900 border-stone-400 hover:bg-orange-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold truncate flex items-center gap-1">
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>{info.name}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {customCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-200 text-stone-950">
                          +{customCount}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums ${
                          piece.isComplete
                            ? 'bg-emerald-700 text-white'
                            : isActive
                            ? 'bg-stone-900 text-orange-200'
                            : 'bg-orange-200 text-orange-950'
                        }`}
                      >
                        {piece.doneTasks}/{piece.totalTasks}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`text-[11px] mt-1 truncate ${
                      isActive ? 'text-orange-100' : 'text-stone-700'
                    }`}
                  >
                    {info.part}
                  </div>
                  {piece.pendingAnalysesCount > 0 && (
                    <div
                      className={`text-[10px] font-bold mt-1 ${
                        isActive ? 'text-orange-100' : 'text-orange-800'
                      }`}
                    >
                      {piece.pendingAnalysesCount} {t.home.pendingAnalysesLabel}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="bg-orange-200 border-2 border-orange-500 rounded-xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-950 bg-[#f2e4d8] px-2.5 py-1 rounded-md border border-orange-500">
                <Puzzle className="w-3.5 h-3.5 text-orange-700" />
                <span>
                  {t.team.puzzlePiece}: {memberPiece.pct}% ({memberPiece.doneTasks}/
                  {memberPiece.totalTasks} {t.team.quests})
                </span>
              </div>
              <h2 className="text-xl font-bold text-stone-950">
                {memberInfo.name} — {memberInfo.part}
              </h2>
              <p className="text-xs text-stone-800 max-w-3xl leading-relaxed">{memberInfo.scope}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!memberPiece.isComplete && memberTasksCount > 0 && (
                <button
                  type="button"
                  onClick={() => onCompleteMemberQuest(activeMember)}
                  className="px-4 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {t.team.validateMemberBtn} {memberInfo.name}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    activeMember === 'ono' || activeMember === 'via'
                      ? 'datalab'
                      : activeMember === 'groupe'
                      ? 'econometrics'
                      : 'extensions'
                  )
                }
                className="px-4 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
              >
                <span>{memberInfo.action}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-orange-400">
            {(
              [
                { id: 'robot_tasks', label: t.team.subTabs.robot_tasks, Icon: Cpu },
                { id: 'add_data', label: t.team.subTabs.add_data, Icon: FilePlus2 },
                { id: 'curves_analysis', label: t.team.subTabs.curves_analysis, Icon: BarChart3 },
                { id: 'my_slides', label: t.team.subTabs.my_slides, Icon: Presentation },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeSubTab(id)}
                  className={`px-3 py-2.5 rounded-xl border-2 text-xs font-bold flex items-center gap-2 transition-colors ${
                    isFuturistic ? 'futuristic-folder-tab' : ''
                  } ${
                    active
                      ? 'bg-stone-800 text-orange-200 border-stone-950'
                      : 'bg-[#f2e4d8] text-stone-900 border-stone-400 hover:bg-orange-100'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-orange-400' : 'text-orange-700'}`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </>
    );
  }
);
