import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, Users } from 'lucide-react';
import {
  ContributionGroupType,
  CurrencyCode,
  formatMoney,
  GroupContribution,
  MonthFilter,
  MONTHS_2027,
} from '../types';

interface ContributionsViewProps {
  items: GroupContribution[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onAdd: (defaultType?: ContributionGroupType) => void;
  onEdit: (item: GroupContribution) => void;
  onToggleActive: (id: string, active: boolean) => Promise<void>;
  onPayForMonth: (item: GroupContribution, monthKey: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const ContributionsView: React.FC<ContributionsViewProps> = ({
  items,
  currency,
  selectedMonth,
  onAdd,
  onEdit,
  onToggleActive,
  onPayForMonth,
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

  const activeMonthlyTotal = items
    .filter((i) => i.active)
    .reduce((s, i) => s + i.monthlyAmount, 0);
  const totalSaved = items.reduce((s, i) => s + i.totalContributed, 0);

  const vicobaTotal = items
    .filter((i) => i.groupType === 'VICOBA')
    .reduce((s, i) => s + i.totalContributed, 0);
  const saccosTotal = items
    .filter((i) => i.groupType === 'SACCOS')
    .reduce((s, i) => s + i.totalContributed, 0);

  const pendingCount = items.filter(
    (i) => i.active && i.lastPaidMonth !== effectiveMonthKey,
  ).length;

  const handlePay = async (item: GroupContribution) => {
    setBusyId(item.id);
    try {
      await onPayForMonth(item, effectiveMonthKey);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (item: GroupContribution) => {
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

  const sortedItems = items.slice().sort((a, b) => a.dueDay - b.dueDay);

  return (
    <section className="space-y-4">
      <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Monthly Contributions (VICOBA & SACCOS)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Total Contributed: {formatMoney(totalSaved, currency)} · Scheduled Monthly:{' '}
            {formatMoney(activeMonthlyTotal, currency)}/mo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedMonth === 'all' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>Month:</span>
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
            onClick={() => onAdd('VICOBA')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Add VICOBA
          </button>

          <button
            type="button"
            onClick={() => onAdd('SACCOS')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add SACCOS
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {effectiveMonthFull} 2027:{' '}
              {pendingCount === 0 ? (
                <strong className="text-emerald-700 dark:text-emerald-400">
                  All active contributions paid
                </strong>
              ) : (
                <>
                  <strong className="font-mono tabular-nums">{pendingCount}</strong> group
                  contribution(s) pending
                </>
              )}
            </span>
          </div>
          <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            VICOBA: {formatMoney(vicobaTotal, currency)} · SACCOS:{' '}
            {formatMoney(saccosTotal, currency)}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-10 text-center">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No VICOBA or SACCOS contributions added yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Track your monthly VICOBA or SACCOS shares and pay directly from your Mobile Money or Bank wallet with one click.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onAdd('VICOBA')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add VICOBA Group
            </button>
            <button
              type="button"
              onClick={() => onAdd('SACCOS')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171D28] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add SACCOS Account
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y divide-slate-200/80 dark:divide-[#1F2735]">
          {sortedItems.map((item) => {
            const isPaidThisMonth = item.lastPaidMonth === effectiveMonthKey;
            const statusText = !item.active
              ? 'Paused'
              : isPaidThisMonth
                ? `Paid (${effectiveMonthName})`
                : `Due Day ${item.dueDay}`;
            const statusClass = !item.active
              ? 'text-slate-500 dark:text-slate-400'
              : isPaidThisMonth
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
                  <div className="w-14 h-12 rounded-lg bg-slate-100 dark:bg-[#161C26] border border-slate-200/80 dark:border-[#1F2735] flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] font-semibold tracking-wide text-emerald-700 dark:text-emerald-400 leading-none">
                      {item.groupType}
                    </span>
                    <span className="text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                      Day {String(item.dueDay).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.groupName}
                      </h3>
                      <span className={`text-xs font-medium ${statusClass}`}>{statusText}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span>{item.groupType}</span>
                      <span aria-hidden="true">·</span>
                      <span>Wallet: {item.account}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Saved: {formatMoney(item.totalContributed, currency)}
                      </span>
                      {item.lastPaidMonth && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Last paid: {item.lastPaidMonth}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mr-2">
                    {formatMoney(item.monthlyAmount, currency)}/mo
                  </div>

                  <button
                    type="button"
                    disabled={busyId === item.id || !item.active}
                    onClick={() => void handlePay(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                      isPaidThisMonth
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isPaidThisMonth && <Check className="w-3.5 h-3.5" />}
                    {isPaidThisMonth
                      ? `Paid ${effectiveMonthName}`
                      : `Pay ${effectiveMonthName}`}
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
                    aria-label={`Edit ${item.groupName}`}
                    className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.groupName}`}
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
    </section>
  );
};
