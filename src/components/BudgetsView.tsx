import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Budget,
  CurrencyCode,
  formatMoney,
  getTransactionCategoryAmounts,
  MonthFilter,
  MONTHS_2027,
  Transaction,
} from '../types';

interface BudgetsViewProps {
  budgets: Budget[];
  allTransactions: Transaction[];
  filteredTransactions: Transaction[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onAdd: () => void;
  onEdit: (budget: Budget) => void;
  onDelete: (id: string) => Promise<void>;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  budgets,
  allTransactions,
  filteredTransactions,
  currency,
  selectedMonth,
  onAdd,
  onEdit,
  onDelete,
}) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeMonthsCount = Math.max(
    1,
    new Set(
      allTransactions
        .filter((t) => t.date.startsWith('2027-'))
        .map((t) => t.date.slice(0, 7)),
    ).size,
  );

  const spendByCategory = new Map<string, number>();
  for (const tx of filteredTransactions) {
    if (tx.type === 'expense') {
      for (const part of getTransactionCategoryAmounts(tx)) {
        spendByCategory.set(part.category, (spendByCategory.get(part.category) ?? 0) + part.amount);
      }
    }
  }

  const totalMonthlyBudget = budgets.reduce((s, b) => s + b.monthlyLimit, 0);
  const effectiveCapTotal =
    selectedMonth === 'all' ? totalMonthlyBudget * activeMonthsCount : totalMonthlyBudget;

  const totalBudgetedSpend = budgets.reduce(
    (s, b) => s + (spendByCategory.get(b.category) ?? 0),
    0,
  );

  const scopeLabel =
    selectedMonth === 'all'
      ? `Scaled across ${activeMonthsCount} active 2027 month(s)`
      : `${MONTHS_2027.find((m) => m.key === selectedMonth)?.full ?? ''} 2027`;

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            2027 Category Spending Caps
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {scopeLabel} · Monthly Baseline: <span className="font-mono tabular-nums">{formatMoney(totalMonthlyBudget, currency)}/mo</span>
          </p>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-right font-mono tabular-nums">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-sans">
              Spent vs. Allocated
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatMoney(totalBudgetedSpend, currency)} / {formatMoney(effectiveCapTotal, currency)}
            </div>
          </div>

          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Budget Cap
          </button>
        </div>
      </div>

      {budgets.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-12 text-center">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No 2027 category caps yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Assign monthly spending ceilings to categories like Groceries, Housing, or Dining to monitor real-time variance.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create First Budget Cap
          </button>
        </div>
      ) : (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y divide-slate-200/80 dark:divide-[#1F2735]">
          {budgets.map((b) => {
            const actual = spendByCategory.get(b.category) ?? 0;
            const cap = selectedMonth === 'all' ? b.monthlyLimit * activeMonthsCount : b.monthlyLimit;
            const remaining = cap - actual;
            const ratio = cap > 0 ? (actual / cap) * 100 : 0;
            const isOver = ratio > 100;
            const isWarn = !isOver && ratio >= 80;

            const barColor = isOver
              ? 'bg-rose-600 dark:bg-rose-500'
              : isWarn
                ? 'bg-amber-600 dark:bg-amber-500'
                : 'bg-emerald-600 dark:bg-emerald-500';
            const statusText = isOver
              ? 'Over Budget'
              : isWarn
                ? 'Approaching Cap'
                : 'On Track';
            const statusColor = isOver
              ? 'text-rose-700 dark:text-rose-400'
              : isWarn
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400';

            return (
              <div key={b.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {b.category}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatMoney(b.monthlyLimit, currency)}/mo
                      </span>
                    </div>

                    <span className={`text-xs font-medium ${statusColor}`}>
                      {statusText} · <span className="font-mono tabular-nums">{ratio.toFixed(0)}%</span>
                    </span>
                  </div>

                  <div className="mt-2.5 h-2 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                      style={{ width: `${Math.min(100, ratio)}%` }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>
                      Actual: <strong className="text-slate-900 dark:text-slate-100">{formatMoney(actual, currency)}</strong> of {formatMoney(cap, currency)}
                    </span>
                    <span className={remaining < 0 ? 'text-rose-600 dark:text-rose-400 font-medium' : ''}>
                      {remaining >= 0
                        ? `${formatMoney(remaining, currency)} remaining`
                        : `${formatMoney(Math.abs(remaining), currency)} over limit`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => onEdit(b)}
                    aria-label={`Edit ${b.category} budget`}
                    className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === b.id}
                    onClick={() => void handleDelete(b.id)}
                    aria-label={`Delete ${b.category} budget`}
                    className="p-2 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-40"
                  >
                    <Trash2 className="w-4 h-4" />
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
