import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { AlarmSeverity, LanguageCode, ResearchAlarm, WorkspaceTab } from '../types/research';
import { TRANSLATIONS } from '../i18n/translations';

interface AlarmsViewProps {
  language: LanguageCode;
  alarms: ResearchAlarm[];
  alarmNotes: Record<string, string>;
  onToggleResolveAlarm: (id: string) => void;
  onUpdateAlarmNote: (id: string, note: string) => void;
  onNavigate: (tab: WorkspaceTab) => void;
}

const SEVERITY_META: Record<
  AlarmSeverity,
  {
    label: string;
    textClass: string;
    cardBorder: string;
    headerTint: string;
    bodyTint: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  critical: {
    label: 'Alerte Rouge (Important)',
    textClass: 'text-red-950',
    cardBorder: 'border-red-600',
    headerTint: 'bg-red-200',
    bodyTint: 'bg-[#f2e4d8]',
    Icon: AlertOctagon,
  },
  warning: {
    label: 'Alerte Orange (À faire attention)',
    textClass: 'text-orange-950',
    cardBorder: 'border-orange-500',
    headerTint: 'bg-orange-200',
    bodyTint: 'bg-[#f2e4d8]',
    Icon: AlertTriangle,
  },
  info: {
    label: 'Astuce utile',
    textClass: 'text-stone-950',
    cardBorder: 'border-stone-500',
    headerTint: 'bg-stone-300',
    bodyTint: 'bg-[#f2e4d8]',
    Icon: Info,
  },
};

export const AlarmsView: React.FC<AlarmsViewProps> = ({
  language,
  alarms,
  alarmNotes,
  onToggleResolveAlarm,
  onUpdateAlarmNote,
  onNavigate,
}) => {
  const t = TRANSLATIONS[language];
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved' | AlarmSeverity>('active');

  const filtered = alarms.filter((a) => {
    if (filter === 'active') return !a.isResolved;
    if (filter === 'resolved') return a.isResolved;
    if (filter === 'critical' || filter === 'warning' || filter === 'info') {
      return a.severity === filter;
    }
    return true;
  });

  const activeCritical = alarms.filter((a) => !a.isResolved && a.severity === 'critical').length;
  const activeWarning = alarms.filter((a) => !a.isResolved && a.severity === 'warning').length;
  const resolvedCount = alarms.filter((a) => a.isResolved).length;

  return (
    <div className="space-y-6">
      <div className="bg-orange-200 border-2 border-orange-500 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-stone-950 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-orange-700" />
              <span>{t.alarms.title}</span>
            </h1>
            <p className="text-xs text-stone-800 mt-1 max-w-3xl">{t.alarms.sub}</p>
          </div>
          <div className="flex items-center gap-5 text-xs tabular-nums shrink-0 bg-[#f2e4d8] px-4 py-2.5 rounded-lg border-2 border-stone-400">
            <div className="flex items-center gap-1">
              <AlertOctagon className="w-3.5 h-3.5 text-red-700" />
              <span className="text-stone-700">{t.alarms.critical}:</span>
              <span className="font-bold text-red-800 font-mono">{activeCritical}</span>
            </div>
            <div className="flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-700" />
              <span className="text-stone-700">{t.alarms.warning}:</span>
              <span className="font-bold text-orange-800 font-mono">{activeWarning}</span>
            </div>
            <div className="flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-stone-700">{t.alarms.resolved}:</span>
              <span className="font-bold text-emerald-800 font-mono">{resolvedCount}</span>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-orange-400 flex flex-wrap items-center gap-1.5">
          {(
            [
              ['active', t.alarms.active],
              ['all', t.alarms.all],
              ['critical', t.alarms.critical],
              ['warning', t.alarms.warning],
              ['info', 'Info'],
              ['resolved', t.alarms.resolved],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-stone-800 text-orange-200'
                  : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-10 text-center text-sm font-medium text-stone-800">
            Bravo ! Aucune alerte ouverte dans cette liste.
          </div>
        ) : (
          filtered.map((alarm) => {
            const meta = SEVERITY_META[alarm.severity];
            const Icon = alarm.isResolved ? CheckCircle2 : meta.Icon;
            return (
              <article
                key={alarm.id}
                className={`border-2 rounded-xl overflow-hidden transition-colors ${
                  alarm.isResolved
                    ? 'bg-emerald-200/50 border-emerald-600 opacity-90'
                    : `${meta.bodyTint} ${meta.cardBorder}`
                }`}
              >
                <div
                  className={`px-5 py-3 border-b border-stone-400 flex flex-wrap items-center justify-between gap-3 ${
                    alarm.isResolved ? 'bg-emerald-200' : meta.headerTint
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-bold ${
                        alarm.isResolved ? 'text-emerald-950' : meta.textClass
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{alarm.isResolved ? 'Vérifié !' : meta.label}</span>
                    </span>
                    <span className="text-stone-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-stone-900 font-semibold">{alarm.category}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleResolveAlarm(alarm.id)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                        alarm.isResolved
                          ? 'bg-[#f2e4d8] border-stone-500 text-stone-900 hover:bg-stone-300'
                          : 'bg-emerald-700 border-emerald-800 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {alarm.isResolved ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t.alarms.reopenBtn}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.alarms.verifyBtn}</span>
                        </>
                      )}
                    </button>

                    {alarm.targetTab && (
                      <button
                        type="button"
                        onClick={() => onNavigate(alarm.targetTab!)}
                        className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                      >
                        <span>{alarm.actionLabel || 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <h2 className="text-sm font-bold text-stone-950">{alarm.title}</h2>
                  <p className="text-xs text-stone-800 leading-relaxed">{alarm.detail}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-stone-400 bg-stone-300/70">
                      <div className="font-bold text-stone-950">Impact</div>
                      <div className="text-stone-800 mt-1 leading-relaxed">{alarm.impact}</div>
                    </div>
                    <div className="p-3 rounded-lg border border-orange-400 bg-orange-200/75">
                      <div className="font-bold text-stone-950">Action</div>
                      <div className="text-stone-900 mt-1 leading-relaxed">
                        {alarm.recommendedAction}
                      </div>
                    </div>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={alarmNotes[alarm.id] ?? ''}
                      onChange={(e) => onUpdateAlarmNote(alarm.id, e.target.value)}
                      placeholder={t.alarms.notePlaceholder}
                      className="w-full px-3 py-1.5 text-xs border border-stone-500 rounded-lg bg-[#e6dad1] text-stone-950 placeholder:text-stone-600 focus:outline-none focus:border-orange-600"
                    />
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
