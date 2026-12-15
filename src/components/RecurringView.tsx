import React, { useState } from 'react';
import { Calendar, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  formatMoney,
  MonthFilter,
  MONTHS_2027,
  RecurringItem,
} from '../types';

interface RecurringViewProps {
  items: RecurringItem[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onAdd: () => void;
  onEdit: (item: RecurringItem) => void;
  onToggleActive: (id: string, active: boolean) => Promise<void>;
  onLogForMonth: (item: RecurringItem, monthKey: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const RecurringView: React.FC<RecurringViewProps> = ({
  items,
  currency,
  selectedMonth,
  onAdd,
  onEdit,
  onToggleActive,
  onLogForMonth,
  onDelete,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [targetMonth, setTargetMonth] = useState<Exclude<MonthFilter, 'all'>>(
    selectedMonth === 'all' ? '01' : selectedMonth,
  );

  const effectiveMonthKey = `2027-${selectedMonth === 'all' ? targetMonth : selectedMonth}`;
  const effectiveMonthName =
    MONTHS_2027.find((m) => `2027-${m.key}` === effectiveMonthKey)?.short ?? 'Jan';
  const effectiveMonthFull =
    MONTHS_2027.find((m) => `2027-${m.key}` === effectiveMonthKey)?.full ?? 'January';

  const activeIncome = items
    .filter((i) => i.active && i.type === 'income')
    .reduce((s, i) => s + i.amount, 0);
  const activeExpense = items
    .filter((i) => i.active && i.type === 'expense')
    .reduce((s, i) => s + i.amount, 0);

  const pendingBillsCount = items.filter(
    (i) => i.active && i.lastLoggedMonth !== effectiveMonthKey,
  ).length;
  const pendingBillsTotal = items
    .filter((i) => i.active && i.type === 'expense' && i.lastLoggedMonth !== effectiveMonthKey)
    .reduce((s, i) => s + i.amount, 0);

  const handleLog = async (item: RecurringItem) => {
    setBusyId(item.id);
    try {
      await onLogForMonth(item, effectiveMonthKey);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (item: RecurringItem) => {
    setBusyId(item.id);
    try {
      await onToggleActive(item.id, !item.active);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDelete(id);
    } finally {
      setBusyId(null);
    }
  };

  const sortedItems = items.slice().sort((a, b) => a.dayOfMonth - b.dayOfMonth);

  return (
    <div className="space-y-6">
      <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            2027 Recurring Bills, Paydays & Due-Date Timeline
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Scheduled Inflow: {formatMoney(activeIncome, currency)}/mo · Fixed Outflow: {formatMoney(activeExpense, currency)}/mo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedMonth === 'all' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>Schedule month:</span>
              <select
                value={targetMonth}
                onChange={(e) => setTargetMonth(e.target.value as Exclude<MonthFilter, 'all'>)}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
              >
                {MONTHS_2027.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.full} 2027
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Recurring Schedule
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {effectiveMonthFull} 2027 status:{' '}
              {pendingBillsCount === 0 ? (
                <strong className="text-emerald-700 dark:text-emerald-400">
                  All active schedules posted
                </strong>
              ) : (
                <>
                  <strong className="font-mono tabular-nums">{pendingBillsCount}</strong> pending schedule(s)
                  {pendingBillsTotal > 0 && (
                    <>
                      {' '}· <span className="font-mono tabular-nums">{formatMoney(pendingBillsTotal, currency)}</span> remaining bills
                    </>
                  )}
                </>
              )}
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            Ordered chronologically by day of month (1st – 31st)
          </span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-12 text-center">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No recurring bills or paychecks scheduled
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Add rent, utilities, subscriptions, or payroll deposits once, track their due dates, and post them into any 2027 month with a single click.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Recurring Item
          </button>
        </div>
      ) : (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y divide-slate-200/80 dark:divide-[#1F2735]">
          {sortedItems.map((item) => {
            const isLoggedThisMonth = item.lastLoggedMonth === effectiveMonthKey;
            const statusText = !item.active
              ? 'Paused'
              : isLoggedThisMonth
                ? `Paid / Posted (${effectiveMonthName})`
                : item.dayOfMonth <= 10
                  ? 'Due Early Month'
                  : 'Upcoming';
            const statusClass = !item.active
              ? 'text-slate-500 dark:text-slate-400'
              : isLoggedThisMonth
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400';

            return (
              <div
                key={item.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !item.active ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-[#161C26] border border-slate-200/80 dark:border-[#1F2735] flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-none">
                      {effectiveMonthName}
                    </span>
                    <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                      {String(item.dayOfMonth).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </h3>
                      <span className={`text-xs font-medium ${statusClass}`}>
                        {statusText}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono tabular-nums">Day {item.dayOfMonth}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.account}</span>
                      {item.lastLoggedMonth && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Last posted: {item.lastLoggedMonth}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div
                    className={`text-sm font-semibold font-mono tabular-nums mr-2 ${
                      item.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatMoney(item.type === 'income' ? item.amount : -item.amount, currency, true)}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === item.id || !item.active}
                    onClick={() => void handleLog(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                      isLoggedThisMonth
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isLoggedThisMonth && <Check className="w-3.5 h-3.5" />}
                    {isLoggedThisMonth ? `Posted ${effectiveMonthName}` : `Mark Paid / Post ${effectiveMonthName}`}
                  </button>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleToggle(item)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {item.active ? 'Pause' : 'Resume'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    aria-label={`Edit ${item.title}`}
                    className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
