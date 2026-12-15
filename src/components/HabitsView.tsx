import React, { useMemo, useState } from 'react';
import { Check, Pause, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Habit } from '../types';

interface HabitsViewProps {
  habits: Habit[];
  onAddHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onToggleDate: (habit: Habit, dateStr: string) => Promise<void>;
  onToggleActive: (id: string, active: boolean) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
  onSeedStarters: () => Promise<void>;
}

type HabitFilter = 'all' | 'active' | 'daily' | 'weekly' | 'paused';

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, delta: number): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
  return copy;
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function getCurrentStreak(completedDates: string[], todayStr: string, yesterdayStr: string): number {
  if (completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  let cursorStr = set.has(todayStr) ? todayStr : set.has(yesterdayStr) ? yesterdayStr : '';
  if (!cursorStr) return 0;

  let streak = 0;
  let cursor = parseLocalDate(cursorStr);
  while (set.has(toLocalDateStr(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function getBestStreak(completedDates: string[]): number {
  if (completedDates.length === 0) return 0;
  const sorted = Array.from(new Set(completedDates)).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = parseLocalDate(sorted[i - 1]);
    const curr = parseLocalDate(sorted[i]);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

function getCurrentWeekDates(today: Date): string[] {
  const day = today.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = addDays(today, diffToMonday);
  return Array.from({ length: 7 }, (_, i) => toLocalDateStr(addDays(monday, i)));
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  habits,
  onAddHabit,
  onEditHabit,
  onToggleDate,
  onToggleActive,
  onDeleteHabit,
  onSeedStarters,
}) => {
  const [filter, setFilter] = useState<HabitFilter>('active');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const { todayStr, yesterdayStr, last7Days, last30Days, weekDatesSet } = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tStr = toLocalDateStr(today);
    const yStr = toLocalDateStr(addDays(today, -1));

    const days7 = Array.from({ length: 7 }, (_, idx) => {
      const dt = addDays(today, idx - 6);
      return {
        dateStr: toLocalDateStr(dt),
        weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: dt.getDate(),
        isToday: idx === 6,
      };
    });

    const days30 = Array.from({ length: 30 }, (_, idx) => {
      const dt = addDays(today, idx - 29);
      return {
        dateStr: toLocalDateStr(dt),
        label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      };
    });

    return {
      todayStr: tStr,
      yesterdayStr: yStr,
      last7Days: days7,
      last30Days: days30,
      weekDatesSet: new Set(getCurrentWeekDates(today)),
    };
  }, []);

  const activeHabits = useMemo(() => habits.filter((h) => h.active), [habits]);

  const summary = useMemo(() => {
    const doneTodayCount = activeHabits.filter((h) => h.completedDates.includes(todayStr)).length;
    const weeklyTargetsHit = activeHabits.filter((h) => {
      const countThisWeek = h.completedDates.filter((d) => weekDatesSet.has(d)).length;
      return countThisWeek >= h.targetPerWeek;
    }).length;
    const longestActiveStreak = activeHabits.reduce((max, h) => {
      const s = getCurrentStreak(h.completedDates, todayStr, yesterdayStr);
      return Math.max(max, s);
    }, 0);
    const totalCheckIns = habits.reduce((sum, h) => sum + h.completedDates.length, 0);
    const todayRate =
      activeHabits.length > 0 ? Math.round((doneTodayCount / activeHabits.length) * 100) : 0;

    return {
      doneTodayCount,
      weeklyTargetsHit,
      longestActiveStreak,
      totalCheckIns,
      todayRate,
    };
  }, [activeHabits, habits, todayStr, yesterdayStr, weekDatesSet]);

  const filteredHabits = useMemo(() => {
    switch (filter) {
      case 'active':
        return habits.filter((h) => h.active);
      case 'daily':
        return habits.filter((h) => h.frequency === 'daily');
      case 'weekly':
        return habits.filter((h) => h.frequency === 'weekly');
      case 'paused':
        return habits.filter((h) => !h.active);
      default:
        return habits;
    }
  }, [habits, filter]);

  const handleToggleCell = async (habit: Habit, dateStr: string) => {
    const key = `${habit.id}:${dateStr}`;
    setBusyKey(key);
    try {
      await onToggleDate(habit, dateStr);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleActive = async (habit: Habit) => {
    setBusyKey(`active:${habit.id}`);
    try {
      await onToggleActive(habit.id, !habit.active);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyKey(`del:${id}`);
    try {
      await onDeleteHabit(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedStarters();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* 3-Metric Summary Strip */}
      <section
        aria-label="Habit tracker summary"
        className="grid grid-cols-1 sm:grid-cols-3 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-[#1F2735]"
      >
        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Done Today
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.doneTodayCount} / {activeHabits.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.todayRate}% complete · {todayStr}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Weekly Targets Hit
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {summary.weeklyTargetsHit} / {activeHabits.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            This week (Mon – Sun) · {habits.length} total habits
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Best Active Streak
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {summary.longestActiveStreak}d
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summary.totalCheckIns} check-ins logged
          </div>
        </div>
      </section>

      {/* Filter & Action Toolbar */}
      <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Personal Habit Routine
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { key: 'active', label: `Active (${activeHabits.length})` },
                { key: 'all', label: `All (${habits.length})` },
                { key: 'daily', label: 'Daily' },
                { key: 'weekly', label: 'Weekly' },
                { key: 'paused', label: `Paused (${habits.length - activeHabits.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.key
                    ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onAddHabit}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New Habit
        </button>
      </div>

      {/* Empty State vs 7-Day Check-In Grid */}
      {habits.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-10 sm:p-12 text-center space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Build your daily &amp; weekly discipline
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Track habits like logging daily expenses, no-spend days, saving routines, exercise, or reading—and build consecutive streaks right alongside your finances.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onAddHabit}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Habit
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeed()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171D28] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {seeding ? 'Adding Starters...' : 'Load 4 Starter Habits'}
            </button>
          </div>
        </div>
      ) : filteredHabits.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-10 text-center text-xs text-slate-500 dark:text-slate-400">
          No habits match this filter. Switch to All or create a new habit.
        </div>
      ) : (
        <section className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-[#1F2735] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 pl-6 pr-4">Habit</th>
                  <th className="py-3.5 px-3 text-right">Streak</th>
                  <th className="py-3.5 px-3 text-right">This Week</th>
                  {last7Days.map((day) => (
                    <th key={day.dateStr} className="py-2.5 px-1.5 text-center w-12">
                      <div
                        className={`text-[10px] uppercase tracking-wide ${
                          day.isToday
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {day.isToday ? 'Today' : day.weekday}
                      </div>
                      <div
                        className={`font-mono tabular-nums text-[11px] ${
                          day.isToday
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {day.dayNum}
                      </div>
                    </th>
                  ))}
                  <th className="py-3.5 pl-3 pr-6 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-[#1A212E] text-sm">
                {filteredHabits.map((habit) => {
                  const streak = getCurrentStreak(habit.completedDates, todayStr, yesterdayStr);
                  const bestStreak = getBestStreak(habit.completedDates);
                  const weekCount = habit.completedDates.filter((d) => weekDatesSet.has(d)).length;
                  const weekMet = weekCount >= habit.targetPerWeek;
                  const doneToday = habit.completedDates.includes(todayStr);

                  return (
                    <tr
                      key={habit.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-[#141923]/60 transition-colors ${
                        !habit.active ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-6 pr-4 max-w-[260px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {habit.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>{habit.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{habit.frequency}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{habit.targetPerWeek}/wk</span>
                          {!habit.active && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400">Paused</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono tabular-nums text-xs font-semibold ${
                            streak > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {streak}d
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                          best {bestStreak}d
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono tabular-nums text-xs font-medium ${
                            weekMet
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {weekCount} / {habit.targetPerWeek}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          {weekMet ? 'Goal met' : 'this wk'}
                        </div>
                      </td>

                      {last7Days.map((day) => {
                        const checked = habit.completedDates.includes(day.dateStr);
                        const cellBusy = busyKey === `${habit.id}:${day.dateStr}`;
                        return (
                          <td key={day.dateStr} className="py-3 px-1.5 text-center">
                            <button
                              type="button"
                              disabled={cellBusy}
                              onClick={() => void handleToggleCell(habit, day.dateStr)}
                              aria-label={`Mark ${habit.title} on ${day.dateStr} as ${
                                checked ? 'incomplete' : 'complete'
                              }`}
                              aria-pressed={checked}
                              className={`w-8 h-8 mx-auto rounded-lg inline-flex items-center justify-center transition-colors disabled:opacity-50 ${
                                checked
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                  : day.isToday
                                    ? 'border border-emerald-500/60 dark:border-emerald-500/50 bg-emerald-50/40 dark:bg-emerald-950/20 text-transparent hover:bg-emerald-100/60 dark:hover:bg-emerald-900/30'
                                    : 'border border-slate-200 dark:border-[#242D3D] bg-slate-50 dark:bg-[#0B0E14] text-transparent hover:border-slate-300 dark:hover:border-slate-600'
                              }`}
                            >
                              <Check className="w-4 h-4 stroke-[2.5]" />
                            </button>
                          </td>
                        );
                      })}

                      <td className="py-3.5 pl-3 pr-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === `${habit.id}:${todayStr}`}
                            onClick={() => void handleToggleCell(habit, todayStr)}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                              doneToday
                                ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600/25'
                                : 'bg-slate-900 dark:bg-[#1C2432] text-white hover:bg-slate-800 dark:hover:bg-[#242E40]'
                            }`}
                          >
                            {doneToday ? 'Done Today' : 'Check Today'}
                          </button>

                          <button
                            type="button"
                            onClick={() => onEditHabit(habit)}
                            aria-label={`Edit ${habit.title}`}
                            title="Edit habit"
                            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-[#171D28]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={busyKey === `active:${habit.id}`}
                            onClick={() => void handleToggleActive(habit)}
                            aria-label={habit.active ? `Pause ${habit.title}` : `Resume ${habit.title}`}
                            title={habit.active ? 'Pause habit' : 'Resume habit'}
                            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-[#171D28]"
                          >
                            {habit.active ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {confirmDeleteId === habit.id ? (
                            <div className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                disabled={busyKey === `del:${habit.id}`}
                                onClick={() => void handleDelete(habit.id)}
                                className="px-2 py-1 text-[11px] font-medium bg-rose-600 text-white rounded-md hover:bg-rose-500 whitespace-nowrap shrink-0"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(habit.id)}
                              aria-label={`Delete ${habit.title}`}
                              title="Delete habit"
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-[#171D28]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 30-Day Consistency Strip */}
      {activeHabits.length > 0 && (
        <section className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                30-Day Consistency
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Daily completion density across your {activeHabits.length} active habit
                {activeHabits.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 font-mono">
              <span>Less</span>
              <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-[#161C26] border border-slate-200/80 dark:border-[#1F2735]" />
              <span className="w-3 h-3 rounded-sm bg-emerald-500/30" />
              <span className="w-3 h-3 rounded-sm bg-emerald-500/60" />
              <span className="w-3 h-3 rounded-sm bg-emerald-600 dark:bg-emerald-500" />
              <span>All Done</span>
            </div>
          </div>

          <div className="grid grid-cols-10 sm:grid-cols-[repeat(15,minmax(0,1fr))] lg:grid-cols-[repeat(30,minmax(0,1fr))] gap-1.5">
            {last30Days.map((day) => {
              const completed = activeHabits.filter((h) =>
                h.completedDates.includes(day.dateStr),
              ).length;
              const ratio = activeHabits.length > 0 ? completed / activeHabits.length : 0;
              const tone =
                completed === 0
                  ? 'bg-slate-100 dark:bg-[#161C26] border border-slate-200/70 dark:border-[#1F2735]'
                  : ratio < 0.5
                    ? 'bg-emerald-500/30'
                    : ratio < 1
                      ? 'bg-emerald-500/65'
                      : 'bg-emerald-600 dark:bg-emerald-500';

              return (
                <div
                  key={day.dateStr}
                  title={`${day.label} (${day.dateStr}): ${completed}/${activeHabits.length} completed`}
                  className={`h-7 rounded-md ${tone}`}
                />
              );
            })}
          </div>

          <div className="flex justify-between text-[11px] font-mono text-slate-400 dark:text-slate-500">
            <span>{last30Days[0]?.label}</span>
            <span>Today · {last30Days[last30Days.length - 1]?.label}</span>
          </div>
        </section>
      )}
    </div>
  );
};
