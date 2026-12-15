import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Pencil, Plus, Printer } from 'lucide-react';
import {
  Budget,
  CurrencyCode,
  DebtItem,
  formatDateLabel,
  formatMoney,
  getTransactionCategoryAmounts,
  GroupContribution,
  Habit,
  MONTHS_2027,
  SavingsGoal,
  Transaction,
  ViewTab,
} from '../types';

interface AchievementsViewProps {
  goals: SavingsGoal[];
  debts: DebtItem[];
  budgets: Budget[];
  contributions: GroupContribution[];
  transactions: Transaction[];
  habits?: Habit[];
  currency: CurrencyCode;
  onAddGoal: () => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onContributeGoal: (goal: SavingsGoal, amount: number) => Promise<void>;
  onNavigate: (tab: ViewTab) => void;
}

type GoalStatusFilter = 'all' | 'met' | 'not_met';

export const AchievementsView: React.FC<AchievementsViewProps> = ({
  goals,
  debts,
  budgets,
  contributions,
  transactions,
  habits = [],
  currency,
  onAddGoal,
  onEditGoal,
  onContributeGoal,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<GoalStatusFilter>('all');
  const [contribValues, setContribValues] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const { goalsMet, goalsNotMet, totalSaved, totalTarget } = useMemo(() => {
    const met: SavingsGoal[] = [];
    const notMet: SavingsGoal[] = [];
    let saved = 0;
    let target = 0;

    for (const g of goals) {
      saved += g.currentAmount;
      target += g.targetAmount;
      if (g.currentAmount >= g.targetAmount && g.targetAmount > 0) {
        met.push(g);
      } else {
        notMet.push(g);
      }
    }

    met.sort((a, b) => a.targetDate.localeCompare(b.targetDate));
    notMet.sort((a, b) => {
      const pctA = a.targetAmount > 0 ? a.currentAmount / a.targetAmount : 0;
      const pctB = b.targetAmount > 0 ? b.currentAmount / b.targetAmount : 0;
      return pctB - pctA;
    });

    return {
      goalsMet: met,
      goalsNotMet: notMet,
      totalSaved: saved,
      totalTarget: target,
    };
  }, [goals]);

  const debtsPaidOff = useMemo(
    () => debts.filter((d) => d.remainingBalance <= 0),
    [debts],
  );
  const debtsRemaining = useMemo(
    () => debts.filter((d) => d.remainingBalance > 0),
    [debts],
  );
  const totalDebtCleared = useMemo(
    () => debts.reduce((s, d) => s + Math.max(0, d.totalAmount - d.remainingBalance), 0),
    [debts],
  );

  const ytd2027Stats = useMemo(() => {
    let income = 0;
    let expense = 0;
    const monthTotals = new Map<string, { income: number; expense: number }>();
    const spendByCategory = new Map<string, number>();

    for (const tx of transactions) {
      if (!tx.date.startsWith('2027-') || tx.category === 'Wallet Transfer') continue;
      const monthKey = tx.date.slice(5, 7);
      const entry = monthTotals.get(monthKey) ?? { income: 0, expense: 0 };
      if (tx.type === 'income') {
        income += tx.amount;
        entry.income += tx.amount;
      } else {
        expense += tx.amount;
        entry.expense += tx.amount;
        for (const part of getTransactionCategoryAmounts(tx)) {
          spendByCategory.set(
            part.category,
            (spendByCategory.get(part.category) ?? 0) + part.amount,
          );
        }
      }
      monthTotals.set(monthKey, entry);
    }

    const activeMonths = Math.max(1, monthTotals.size);
    const surplusMonths = Array.from(monthTotals.values()).filter(
      (m) => m.income >= m.expense && (m.income > 0 || m.expense > 0),
    ).length;

    const budgetResults = budgets.map((b) => {
      const annualCap = b.monthlyLimit * activeMonths;
      const actual = spendByCategory.get(b.category) ?? 0;
      return {
        id: b.id,
        category: b.category,
        actual,
        cap: annualCap,
        withinCap: actual <= annualCap,
      };
    });

    return {
      income,
      expense,
      net: income - expense,
      activeMonthCount: monthTotals.size,
      surplusMonths,
      budgetResults,
    };
  }, [transactions, budgets]);

  const totalContribSaved = useMemo(
    () => contributions.reduce((s, c) => s + c.totalContributed, 0),
    [contributions],
  );

  const habitStats = useMemo(() => {
    const active = habits.filter((h) => h.active);
    const totalCheckIns = habits.reduce((s, h) => s + h.completedDates.length, 0);
    return {
      activeCount: active.length,
      totalCheckIns,
    };
  }, [habits]);

  const goalRatePct =
    goals.length > 0 ? Math.round((goalsMet.length / goals.length) * 100) : 0;

  const handleQuickContribute = async (goal: SavingsGoal) => {
    const raw = parseFloat(contribValues[goal.id] ?? '');
    if (!Number.isFinite(raw) || raw <= 0) return;
    setBusyId(goal.id);
    try {
      await onContributeGoal(goal, raw);
      setContribValues((prev) => ({ ...prev, [goal.id]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  const showMet = filter === 'all' || filter === 'met';
  const showNotMet = filter === 'all' || filter === 'not_met';

  return (
    <div className="space-y-8">
      {/* 2027 Achievement Summary Strip */}
      <section
        aria-label="2027 achievements summary"
        className="grid grid-cols-1 sm:grid-cols-3 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-[#1F2735]"
      >
        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            2027 Goals Met
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {goalsMet.length} / {goals.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {goalRatePct}% achieved · {goalsNotMet.length} not met yet
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Goal Savings Achieved
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {formatMoney(totalSaved, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            of {formatMoney(totalTarget, currency)} target ·{' '}
            {formatMoney(Math.max(0, totalTarget - totalSaved), currency)} left
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            2027 Net & Group Savings
          </div>
          <div
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              ytd2027Stats.net >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(ytd2027Stats.net, currency, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            VICOBA/SACCOS: {formatMoney(totalContribSaved, currency)} · Debt paid:{' '}
            {formatMoney(totalDebtCleared, currency)}
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            2027 Goals Checklist
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
            {(
              [
                { key: 'all', label: `All (${goals.length})` },
                { key: 'met', label: `Met (${goalsMet.length})` },
                { key: 'not_met', label: `Not Met (${goalsNotMet.length})` },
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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onAddGoal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Goal
          </button>
        </div>
      </div>

      {/* Goals Met vs Not Met */}
      {goals.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-12 text-center">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No 2027 goals tracked yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Create your first 2027 savings goal so you can see which targets you have met and which ones still need contributions.
          </p>
          <button
            type="button"
            onClick={onAddGoal}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create First Goal
          </button>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-6 ${
            showMet && showNotMet ? 'lg:grid-cols-2' : ''
          }`}
        >
          {/* Goals Met */}
          {showMet && (
            <section className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Goals Met ({goalsMet.length})
                  </h3>
                </div>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                  100% funded
                </span>
              </div>

              {goalsMet.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No goals have reached 100% yet. Add contributions to a goal to mark it met.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
                  {goalsMet.map((g) => (
                    <div key={g.id} className="p-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {g.title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span>{g.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Target {formatDateLabel(g.targetDate)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Met
                          </span>
                          <button
                            type="button"
                            onClick={() => onEditGoal(g)}
                            aria-label={`Edit ${g.title}`}
                            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28] print:hidden"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="h-1.5 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                        <div className="h-full w-full rounded-full bg-emerald-600 dark:bg-emerald-500" />
                      </div>

                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <span>{formatMoney(g.currentAmount, currency)} saved</span>
                        <span>Goal: {formatMoney(g.targetAmount, currency)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Goals Not Met */}
          {showNotMet && (
            <section className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Goals Not Met Yet ({goalsNotMet.length})
                  </h3>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  In progress
                </span>
              </div>

              {goalsNotMet.length === 0 ? (
                <div className="p-8 text-center text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  Every 2027 savings goal has been met.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
                  {goalsNotMet.map((g) => {
                    const pct =
                      g.targetAmount > 0
                        ? Math.min(100, (g.currentAmount / g.targetAmount) * 100)
                        : 0;
                    const remaining = Math.max(0, g.targetAmount - g.currentAmount);

                    return (
                      <div key={g.id} className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {g.title}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span>{g.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Due {formatDateLabel(g.targetDate)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 font-mono tabular-nums whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5" />
                              Not Met · {pct.toFixed(0)}%
                            </span>
                            <button
                              type="button"
                              onClick={() => onEditGoal(g)}
                              aria-label={`Edit ${g.title}`}
                              className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28] print:hidden"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="h-1.5 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>
                            {formatMoney(g.currentAmount, currency)} /{' '}
                            {formatMoney(g.targetAmount, currency)}
                          </span>
                          <span>{formatMoney(remaining, currency)} left</span>
                        </div>

                        <div className="flex items-center gap-2 pt-1 print:hidden">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            placeholder="Add contribution..."
                            value={contribValues[g.id] ?? ''}
                            onChange={(e) =>
                              setContribValues((prev) => ({
                                ...prev,
                                [g.id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                          <button
                            type="button"
                            disabled={
                              busyId === g.id || !(parseFloat(contribValues[g.id] ?? '') > 0)
                            }
                            onClick={() => void handleQuickContribute(g)}
                            className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Other 2027 Achievements (Budgets, Debt, VICOBA/SACCOS, Surplus Months) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Budget Discipline */}
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              2027 Budget Discipline
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap shrink-0"
            >
              View Plan
            </button>
          </div>
          {ytd2027Stats.budgetResults.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
              No 2027 category budgets set yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
              {ytd2027Stats.budgetResults.map((b) => (
                <div
                  key={b.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="text-slate-800 dark:text-slate-200 truncate">
                      {b.category}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatMoney(b.actual, currency)} / {formatMoney(b.cap, currency)}
                    </div>
                  </div>
                  <span
                    className={`font-medium font-mono tabular-nums whitespace-nowrap shrink-0 ${
                      b.withinCap
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {b.withinCap ? 'Met · Within Cap' : 'Over Cap'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Debt Milestones */}
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Debt Payoff Status
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap shrink-0 print:hidden"
            >
              Manage Debt
            </button>
          </div>
          {debts.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
              No loans or debts tracked for 2027.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
              {debtsPaidOff.map((d) => (
                <div
                  key={d.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-slate-800 dark:text-slate-200 truncate">
                    {d.title}
                  </span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                    Cleared · 100%
                  </span>
                </div>
              ))}
              {debtsRemaining.map((d) => {
                const repaidPct =
                  d.totalAmount > 0
                    ? Math.max(0, Math.min(100, ((d.totalAmount - d.remainingBalance) / d.totalAmount) * 100))
                    : 0;
                return (
                  <div
                    key={d.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-800 dark:text-slate-200 truncate">
                        {d.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {repaidPct.toFixed(0)}% repaid
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                      {formatMoney(d.remainingBalance, currency)} left
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Monthly Cashflow & VICOBA/SACCOS Wins */}
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              2027 Consistency & Groups
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {ytd2027Stats.surplusMonths} / {MONTHS_2027.length} mo
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#1A212E] text-xs">
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">Surplus Months</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                {ytd2027Stats.surplusMonths} of {ytd2027Stats.activeMonthCount} active
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">2027 Income Earned</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatMoney(ytd2027Stats.income, currency)}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">VICOBA &amp; SACCOS Total</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                {formatMoney(totalContribSaved, currency)}
              </span>
            </div>
            {habits.length > 0 && (
              <div className="px-5 py-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="text-slate-600 dark:text-slate-300 hover:underline text-left"
                >
                  Habit Check-ins ({habitStats.activeCount} active)
                </button>
                <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                  {habitStats.totalCheckIns} logged
                </span>
              </div>
            )}
            {contributions.map((c) => (
              <div key={c.id} className="px-5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400 truncate">
                  {c.groupType} · {c.groupName}
                </span>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0">
                  {formatMoney(c.totalContributed, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
