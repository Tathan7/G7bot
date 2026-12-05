import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bot,
  CheckCircle2,
  Circle,
  Clock,
  PauseCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  LanguageCode,
  ProjectTask,
  TaskPhase,
  TaskStatus,
  TeamMemberOwner,
  WorkspaceTab,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';

interface TaskBoardSectionProps {
  language: LanguageCode;
  tasks: ProjectTask[];
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onUpdateTaskOwner: (id: string, owner: TeamMemberOwner) => void;
  onAddTask: (task: Omit<ProjectTask, 'id'>) => void;
  onDeleteTask: (id: string) => void;
  onReorderTask: (id: string, direction: 'up' | 'down') => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onAskAiTask: (task: ProjectTask) => void;
}

export const TaskBoardSection: React.FC<TaskBoardSectionProps> = React.memo(
  ({
    language,
    tasks,
    onUpdateTaskStatus,
    onUpdateTaskOwner,
    onAddTask,
    onDeleteTask,
    onReorderTask,
    onNavigate,
    onAskAiTask,
  }) => {
    const t = TRANSLATIONS[language];

    const [phaseFilter, setPhaseFilter] = useState<TaskPhase | 'all'>('all');
    const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
    const [ownerFilter, setOwnerFilter] = useState<TeamMemberOwner | 'all'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [showNewForm, setShowNewForm] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newDesc, setNewDesc] = useState('');
    const [newPhase, setNewPhase] = useState<TaskPhase>('extensions');
    const [newOwner, setNewOwner] = useState<TeamMemberOwner>('ethan');

    const phaseLabels: Record<TaskPhase | 'all', string> = {
      all: t.alarms.all,
      cadrage: '1. Setup',
      collecte: '2. Excel / CSV',
      econometrie: '3. ARDL',
      extensions: '4. Sectors / M&A',
      redaction: '5. PPT & Paper',
    };

    const statusMeta: Record<
      TaskStatus,
      { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
    > = {
      todo: {
        label: language === 'fr' ? 'À faire' : language === 'zh' ? '待办' : 'To do',
        colorClass: 'text-stone-700',
        Icon: Circle,
      },
      in_progress: {
        label: language === 'fr' ? 'En cours' : language === 'zh' ? '进行中' : 'In progress',
        colorClass: 'text-orange-800',
        Icon: Clock,
      },
      done: {
        label: language === 'fr' ? 'Fait !' : language === 'zh' ? '已完成' : 'Done',
        colorClass: 'text-emerald-800',
        Icon: CheckCircle2,
      },
      blocked: {
        label: language === 'fr' ? 'Bloqué' : language === 'zh' ? '受阻' : 'Blocked',
        colorClass: 'text-red-800',
        Icon: PauseCircle,
      },
    };

    const filteredTasks = useMemo(
      () =>
        tasks.filter((tk) => {
          if (phaseFilter !== 'all' && tk.phase !== phaseFilter) return false;
          if (statusFilter !== 'all' && tk.status !== statusFilter) return false;
          if (ownerFilter !== 'all' && tk.owner !== ownerFilter) return false;
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            if (
              !tk.title.toLowerCase().includes(q) &&
              !tk.description.toLowerCase().includes(q)
            ) {
              return false;
            }
          }
          return true;
        }),
      [tasks, phaseFilter, statusFilter, ownerFilter, searchQuery]
    );

    const handleCreateTask = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTitle.trim()) return;
      onAddTask({
        phase: newPhase,
        title: newTitle.trim(),
        description: newDesc.trim() || t.roster[newOwner].part,
        owner: newOwner,
        status: 'todo',
        isCustom: true,
      });
      setNewTitle('');
      setNewDesc('');
      setShowNewForm(false);
    };

    return (
      <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b-2 border-stone-400 bg-stone-800 text-stone-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-orange-200">{t.home.tasksHeading}</h2>
            <p className="text-xs text-stone-300 mt-0.5">{t.home.tasksSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.home.searchPlaceholder}
              className="px-3 py-1.5 text-xs border-2 border-stone-600 rounded-lg bg-stone-700 text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-orange-500"
            />
            <button
              type="button"
              onClick={() => setShowNewForm((s) => !s)}
              className="px-3.5 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.home.addTaskBtn}</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-3 border-b border-stone-400 bg-[#ddcfc4] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(phaseLabels) as Array<TaskPhase | 'all'>).map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => setPhaseFilter(ph)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    phaseFilter === ph
                      ? 'bg-orange-600 text-white'
                      : 'bg-[#f2e4d8] border border-stone-400 text-stone-800 hover:bg-orange-200'
                  }`}
                >
                  {phaseLabels[ph]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'todo', 'in_progress', 'done', 'blocked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-stone-800 text-orange-200'
                      : 'bg-[#f2e4d8] border border-stone-400 text-stone-800 hover:bg-orange-200'
                  }`}
                >
                  {st === 'all' ? t.alarms.all : statusMeta[st].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-stone-400/60">
            {(['all', 'ethan', 'ono', 'luca', 'via', 'groupe'] as const).map((ow) => (
              <button
                key={ow}
                type="button"
                onClick={() => setOwnerFilter(ow)}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  ownerFilter === ow
                    ? 'bg-orange-600 text-white'
                    : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-200'
                }`}
              >
                {ow === 'all' ? t.alarms.all : t.roster[ow].name}
              </button>
            ))}
          </div>
        </div>

        {showNewForm && (
          <form
            onSubmit={handleCreateTask}
            className="px-6 py-4 border-b border-stone-400 bg-orange-200/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.home.addTaskBtn}
                className="w-full px-3 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              />
            </div>
            <div className="md:col-span-4">
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="..."
                className="w-full px-3 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              />
            </div>
            <div className="md:col-span-2">
              <select
                value={newPhase}
                onChange={(e) => setNewPhase(e.target.value as TaskPhase)}
                className="w-full px-2.5 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              >
                <option value="cadrage">1. Setup</option>
                <option value="collecte">2. Excel</option>
                <option value="econometrie">3. ARDL</option>
                <option value="extensions">4. Sectors / M&A</option>
                <option value="redaction">5. PPT / Paper</option>
              </select>
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <select
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value as TeamMemberOwner)}
                className="w-full px-2 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950"
              >
                {(['ethan', 'ono', 'luca', 'via', 'groupe'] as const).map((m) => (
                  <option key={m} value={m}>
                    {t.roster[m].name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700"
              >
                OK
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-stone-400">
          {filteredTasks.map((task) => {
            const meta = statusMeta[task.status];
            const StatusIcon = meta.Icon;
            const rowTint =
              task.status === 'done'
                ? 'bg-emerald-200/45'
                : task.status === 'in_progress'
                ? 'bg-orange-200/65'
                : task.status === 'blocked'
                ? 'bg-red-200/60'
                : 'bg-[#f2e4d8]';

            return (
              <div
                key={task.id}
                className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-orange-200/45 transition-colors ${rowTint}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-700">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                        task.owner === 'ethan'
                          ? 'bg-orange-600 text-white'
                          : 'bg-stone-800 text-orange-200'
                      }`}
                    >
                      {t.roster[task.owner].name}
                    </span>
                    <span className="font-bold text-orange-800">{phaseLabels[task.phase]}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-1 font-bold ${meta.colorClass}`}>
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{meta.label}</span>
                    </span>
                  </div>
                  <div
                    className={`text-sm font-bold mt-1 ${
                      task.status === 'done' ? 'text-stone-600 line-through' : 'text-stone-950'
                    }`}
                  >
                    {task.title}
                  </div>
                  <p className="text-xs text-stone-800 mt-1 max-w-3xl leading-relaxed">
                    {task.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onReorderTask(task.id, 'up')}
                    className="p-1.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-800 hover:bg-orange-200"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onReorderTask(task.id, 'down')}
                    className="p-1.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-800 hover:bg-orange-200"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <select
                    aria-label={`Owner for ${task.title}`}
                    value={task.owner}
                    onChange={(e) => onUpdateTaskOwner(task.id, e.target.value as TeamMemberOwner)}
                    className="px-2.5 py-1.5 text-xs font-medium border border-stone-500 rounded-lg bg-[#e6dad1] text-stone-900"
                  >
                    {(['ono', 'luca', 'ethan', 'via', 'groupe'] as const).map((m) => (
                      <option key={m} value={m}>
                        {t.roster[m].name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={`Status for ${task.title}`}
                    value={task.status}
                    onChange={(e) => onUpdateTaskStatus(task.id, e.target.value as TaskStatus)}
                    className="px-2.5 py-1.5 text-xs font-bold border border-stone-500 rounded-lg bg-[#e6dad1] text-stone-950"
                  >
                    <option value="todo">{statusMeta.todo.label}</option>
                    <option value="in_progress">{statusMeta.in_progress.label}</option>
                    <option value="done">{statusMeta.done.label}</option>
                    <option value="blocked">{statusMeta.blocked.label}</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => onAskAiTask(task)}
                    className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 transition-colors flex items-center gap-1.5"
                  >
                    <Bot className="w-3.5 h-3.5 text-orange-400" />
                    <span>Bot AI</span>
                  </button>

                  {task.targetTab && (
                    <button
                      type="button"
                      onClick={() => onNavigate(task.targetTab!)}
                      className="px-3.5 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
                    >
                      <span>{task.actionLabel || 'Open'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {task.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      className="p-1.5 text-stone-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }
);
