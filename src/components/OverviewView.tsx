import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  Budget,
  CurrencyCode,
  DebtItem,
  formatDateLabel,
  formatMoney,
  getTransactionCategoryAmounts,
  GroupContribution,
  Habit,
  MonthFilter,
  MONTHS_2027,
  RecurringItem,
  SavingsGoal,
  Transaction,
  ViewTab,
  WALLET_TYPE_LABELS,
  WalletAccount,
} from '../types';
import { TransactionInput } from '../services/financeService';
import { CashflowChart, MonthlyAggregate } from './CashflowChart';

interface OverviewViewProps {
  transactions: Transaction[];
  filteredTransactions: Transaction[];
  budgets: Budget[];
  accounts: WalletAccount[];
  recurring: RecurringItem[];
  contributions: GroupContribution[];
  goals: SavingsGoal[];
  debts: DebtItem[];
  habits: Habit[];
  goalsMetCount: number;
  goalsTotalCount: number;
  expenseCategories: string[];
  incomeCategories: string[];
  accountNames: string[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onSelectMonth: (m: MonthFilter) => void;
  onNavigate: (tab: ViewTab) => void;
  onQuickAddTransaction: (input: TransactionInput) => Promise<void>;
  onOpenReceiptModal: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => Promise<void>;
  onToggleHabitToday: (habit: Habit, dateStr: string) => Promise<void>;
  onAddHabit: () => void;
  onSeedStarterHabits: () => Promise<void>;
  onLogRecurring: (item: RecurringItem, monthKey: string) => Promise<void>;
  onPayContribution: (item: GroupContribution, monthKey: string) => Promise<void>;
  onOpenTransfer: () => void;
  onSeedSamplePlan: () => Promise<void>;
  onSetupBusinessPlan?: () => Promise<void>;
  seeding: boolean;
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, delta: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function getHabitStreak(completedDates: string[], todayStr: string, yesterdayStr: string): number {
  if (completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  const startStr = set.has(todayStr) ? todayStr : set.has(yesterdayStr) ? yesterdayStr : '';
  if (!startStr) return 0;
  let count = 0;
  let cursor = parseLocalDate(startStr);
  while (set.has(toLocalDateStr(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

function getCurrentWeekSet(today: Date): Set<string> {
  const day = today.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = addDays(today, diffToMon);
  return new Set(Array.from({ length: 7 }, (_, i) => toLocalDateStr(addDays(monday, i))));
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  transactions,
  filteredTransactions,
  budgets,
  accounts,
  recurring,
  contributions,
  goals,
  debts,
  habits,
  goalsMetCount,
  goalsTotalCount,
  currency,
  selectedMonth,
  onSelectMonth,
  onNavigate,
  onEditTransaction,
  onDeleteTransaction,
  onToggleHabitToday,
  onAddHabit,
  onSeedStarterHabits,
  onLogRecurring,
  onPayContribution,
  onOpenTransfer,
  onSeedSamplePlan,
  onSetupBusinessPlan,
  seeding,
}) => {
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);
  const [busyObligationId, setBusyObligationId] = useState<string | null>(null);
  const [seedingHabits, setSeedingHabits] = useState(false);
  const [settingUpBusinessPlan, setSettingUpBusinessPlan] = useState(false);

  const { todayStr, yesterdayStr, todayLabel, weekDatesSet } = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      todayStr: toLocalDateStr(today),
      yesterdayStr: toLocalDateStr(addDays(today, -1)),
      todayLabel: today.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      weekDatesSet: getCurrentWeekSet(today),
    };
  }, []);

  const monthlyData: MonthlyAggregate[] = MONTHS_2027.map((m) => {
    const prefix = `2027-${m.key}`;
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (tx.category === 'Wallet Transfer') continue;
      if (tx.date.startsWith(prefix)) {
        if (tx.type === 'income') income += tx.amount;
        else expense += tx.amount;
      }
    }
    return {
      monthKey: m.key,
      shortLabel: m.short,
      fullLabel: m.full,
      income,
      expense,
      net: income - expense,
    };
  });

  const externalFiltered = filteredTransactions.filter(
    (t) => t.category !== 'Wallet Transfer',
  );

  const totalIncome = externalFiltered
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalExpense = externalFiltered
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const netCashflow = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? (netCashflow / totalIncome) * 100 : 0;

  const activeMonthLabel =
    selectedMonth === 'all'
      ? 'Full Year 2027'
      : `${MONTHS_2027.find((m) => m.key === selectedMonth)?.full ?? ''} 2027`;

  const activeMonthsSet = new Set(
    transactions
      .filter((t) => t.date.startsWith('2027-') && t.category !== 'Wallet Transfer')
      .map((t) => t.date.slice(0, 7)),
  );
  const activeMonthsCount = Math.max(1, activeMonthsSet.size);

  const ytdIncome = monthlyData.reduce((s, m) => s + m.income, 0);
  const ytdExpense = monthlyData.reduce((s, m) => s + m.expense, 0);
  const avgMonthlyNet = (ytdIncome - ytdExpense) / activeMonthsCount;
  const projected2027Net = avgMonthlyNet * 12;

  const activeMonthIdx =
    selectedMonth === 'all'
      ? Math.max(
          0,
          monthlyData.reduce((last, m, idx) => (m.income > 0 || m.expense > 0 ? idx : last), 0),
        )
      : MONTHS_2027.findIndex((m) => m.key === selectedMonth);
  const focusMonth = monthlyData[activeMonthIdx];
  const prevMonth = activeMonthIdx > 0 ? monthlyData[activeMonthIdx - 1] : null;
  const momExpenseDiffPct =
    prevMonth && prevMonth.expense > 0
      ? ((focusMonth.expense - prevMonth.expense) / prevMonth.expense) * 100
      : null;

  const spendByCategory = new Map<string, number>();
  for (const tx of externalFiltered) {
    if (tx.type === 'expense') {
      for (const part of getTransactionCategoryAmounts(tx)) {
        spendByCategory.set(part.category, (spendByCategory.get(part.category) ?? 0) + part.amount);
      }
    }
  }

  const topCategories = Array.from(spendByCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const budgetRows = budgets
    .map((b) => {
      const actual = spendByCategory.get(b.category) ?? 0;
      const cap = selectedMonth === 'all' ? b.monthlyLimit * activeMonthsCount : b.monthlyLimit;
      const ratio = cap > 0 ? (actual / cap) * 100 : 0;
      return { ...b, actual, cap, ratio };
    })
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 5);

  const walletBalances = useMemo(() => {
    const flowByAcc = new Map<string, number>();
    for (const tx of transactions) {
      const prev = flowByAcc.get(tx.account) ?? 0;
      flowByAcc.set(tx.account, prev + (tx.type === 'income' ? tx.amount : -tx.amount));
    }
    return accounts.map((acc) => ({
      ...acc,
      liveBalance: acc.openingBalance + (flowByAcc.get(acc.name) ?? 0),
    }));
  }, [accounts, transactions]);

  const walletTotalBalance = useMemo(() => {
    if (walletBalances.length === 0) return null;
    return walletBalances.reduce((sum, acc) => sum + acc.liveBalance, 0);
  }, [walletBalances]);

  const activeHabits = useMemo(() => habits.filter((h) => h.active), [habits]);
  const habitsDoneToday = useMemo(
    () => activeHabits.filter((h) => h.completedDates.includes(todayStr)).length,
    [activeHabits, todayStr],
  );
  const bestActiveStreak = useMemo(
    () =>
      activeHabits.reduce(
        (max, h) => Math.max(max, getHabitStreak(h.completedDates, todayStr, yesterdayStr)),
        0,
      ),
    [activeHabits, todayStr, yesterdayStr],
  );

  const checkMonthKey = `2027-${selectedMonth === 'all' ? (focusMonth?.monthKey ?? '01') : selectedMonth}`;
  const unpostedRecurring = recurring
    .filter((r) => r.active && r.lastLoggedMonth !== checkMonthKey)
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth);
  const unpaidContributions = contributions
    .filter((c) => c.active && c.lastPaidMonth !== checkMonthKey)
    .sort((a, b) => a.dueDay - b.dueDay);

  const activeGoalsQueue = useMemo(
    () =>
      [...goals]
        .filter((g) => g.targetAmount > 0 && g.currentAmount < g.targetAmount)
        .sort((a, b) => b.currentAmount / b.targetAmount - a.currentAmount / a.targetAmount)
        .slice(0, 3),
    [goals],
  );

  const totalDebtRemaining = useMemo(
    () => debts.reduce((s, d) => s + Math.max(0, d.remainingBalance), 0),
    [debts],
  );

  const hasBusinessGoal = useMemo(
    () =>
      goals.some(
        (g) => g.title.toLowerCase().includes('business investment') && g.targetAmount === 5500000,
      ),
    [goals],
  );

  const recentEntries = [...filteredTransactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const isEmpty =
    transactions.length === 0 &&
    budgets.length === 0 &&
    accounts.length === 0 &&
    habits.length === 0;

  const handleToggleHabit = async (habit: Habit) => {
    setBusyHabitId(habit.id);
    try {
      await onToggleHabitToday(habit, todayStr);
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleLogDueRecurring = async (item: RecurringItem) => {
    setBusyObligationId(`rec:${item.id}`);
    try {
      await onLogRecurring(item, checkMonthKey);
    } finally {
      setBusyObligationId(null);
    }
  };

  const handlePayDueContribution = async (item: GroupContribution) => {
    setBusyObligationId(`con:${item.id}`);
    try {
      await onPayContribution(item, checkMonthKey);
    } finally {
      setBusyObligationId(null);
    }
  };

  const handleSeedHabits = async () => {
    setSeedingHabits(true);
    try {
      await onSeedStarterHabits();
    } finally {
      setSeedingHabits(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 3-Card Money Summary: Money In, Money Out, Money Left */}
      <section
        aria-label="Money summary"
        className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4"
      >
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 sm:p-5 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Money In · {activeMonthLabel}
          </div>
          <div className="mt-1.5 text-lg sm:text-2xl font-semibold font-mono tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 truncate">
            {formatMoney(totalIncome, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {externalFiltered.filter((t) => t.type === 'income').length} entries
          </div>
        </div>

        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 sm:p-5 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Money Out · {activeMonthLabel}
          </div>
          <div className="mt-1.5 text-lg sm:text-2xl font-semibold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-50 truncate">
            {formatMoney(totalExpense, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {externalFiltered.filter((t) => t.type === 'expense').length} entries
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 sm:p-5 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Money Left · {activeMonthLabel}
          </div>
          <div
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums tracking-tight truncate ${
              netCashflow >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(netCashflow, currency, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {totalIncome > 0
              ? netCashflow >= 0
                ? `Remaining · ${savingsRate.toFixed(0)}% kept`
                : `Deficit · ${Math.abs(savingsRate).toFixed(0)}% over income`
              : totalExpense > 0
                ? 'Deficit · No income logged'
                : 'Income minus expenses'}
          </div>
        </div>
      </section>

      {/* Starter Prompt when workspace is empty */}
      {isEmpty && (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-slate-600 dark:text-slate-300">
            Use Add Transaction to log your first income or expense.
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedSamplePlan()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {seeding ? 'Loading Sample Plan...' : 'Load Sample 2027 Plan'}
          </button>
        </div>
      )}

      {/* Operating Command Split: Today's Habits + Monthly Action Queue & Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Today's Habit Check-In Panel */}
        <section className="lg:col-span-6 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Habits
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {todayLabel} · {habitsDoneToday}/{activeHabits.length} done · {bestActiveStreak}d streak
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onAddHabit}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                7-Day Grid
              </button>
            </div>
          </div>

          {activeHabits.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No active daily or weekly habits yet. Add your own or load 4 daily essentials.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onAddHabit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Habit
                </button>
                <button
                  type="button"
                  disabled={seedingHabits}
                  onClick={() => void handleSeedHabits()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171D28] rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {seedingHabits ? 'Adding...' : 'Load 4 Starters'}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
              {activeHabits.map((habit) => {
                const done = habit.completedDates.includes(todayStr);
                const streak = getHabitStreak(habit.completedDates, todayStr, yesterdayStr);
                const weekDone = habit.completedDates.filter((d) => weekDatesSet.has(d)).length;
                const busy = busyHabitId === habit.id;

                return (
                  <div
                    key={habit.id}
                    className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-[#151B24] transition-colors"
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'text-slate-500 dark:text-slate-400 line-through'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {habit.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 font-mono tabular-nums flex-wrap">
                        <span className="font-sans">{habit.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{streak}d streak</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {weekDone}/{habit.targetPerWeek} wk
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleHabit(habit)}
                      aria-pressed={done}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        done
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#171D28]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {done ? 'Done' : 'Check'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Due Obligations & Active 2027 Goals */}
        <section className="lg:col-span-6 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Action Queue &amp; Goals
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {focusMonth?.shortLabel ?? 'Jan'} bills &amp; VICOBA/SACCOS · {goalsMetCount}/
                {goalsTotalCount} goals met
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('plan')}
                className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Monthly Plan
              </button>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Goals
              </button>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Badges
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
            {/* Unpaid VICOBA / SACCOS & Recurring Bills for focus month */}
            {unpaidContributions.slice(0, 2).map((con) => {
              const busy = busyObligationId === `con:${con.id}`;
              return (
                <div
                  key={con.id}
                  className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-[#151B24]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {con.groupName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {con.groupType} · Day {con.dueDay} · {formatMoney(con.monthlyAmount, currency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePayDueContribution(con)}
                    className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {busy ? 'Paying...' : `Pay ${focusMonth?.shortLabel ?? ''}`}
                  </button>
                </div>
              );
            })}

            {unpostedRecurring.slice(0, 3).map((rec) => {
              const busy = busyObligationId === `rec:${rec.id}`;
              return (
                <div
                  key={rec.id}
                  className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-[#151B24]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {rec.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Bill · Day {rec.dayOfMonth} · {formatMoney(rec.amount, currency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLogDueRecurring(rec)}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {busy ? 'Posting...' : `Post ${focusMonth?.shortLabel ?? ''}`}
                  </button>
                </div>
              );
            })}

            {unpaidContributions.length === 0 && unpostedRecurring.length === 0 && (
              <div className="px-6 py-3 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                All active {focusMonth?.shortLabel ?? 'Jan'} recurring bills &amp; group contributions are up to date.
              </div>
            )}

            {onSetupBusinessPlan && !hasBusinessGoal && (
              <div className="px-6 py-4 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    2027 Business Investment · TSh 5,500,000
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Adds your goal (~TSh 458,333/mo), Business Capital Vault wallet &amp; TZS currency.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={settingUpBusinessPlan}
                  onClick={async () => {
                    setSettingUpBusinessPlan(true);
                    try {
                      await onSetupBusinessPlan();
                    } finally {
                      setSettingUpBusinessPlan(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {settingUpBusinessPlan ? 'Adding...' : 'Add Goal & Investment Wallet'}
                </button>
              </div>
            )}

            {/* Top In-Progress Goals & Debt Snapshot */}
            {activeGoalsQueue.length > 0 && (
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    2027 Goal Progress
                  </span>
                  {totalDebtRemaining > 0 && (
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      Debt left: {formatMoney(totalDebtRemaining, currency)}
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {activeGoalsQueue.map((g) => {
                    const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
                    return (
                      <div key={g.id}>
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {g.title}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                            {formatMoney(g.currentAmount, currency)} / {formatMoney(g.targetAmount, currency)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Standalone Wallets Strip */}
      <section
        aria-label="Live wallet balances"
        className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-200/80 dark:border-[#1F2735] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Wallets &amp; Accounts
            </h2>
            {walletTotalBalance !== null && (
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Total {formatMoney(walletTotalBalance, currency)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {walletBalances.length >= 2 && (
              <button
                type="button"
                onClick={onOpenTransfer}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Transfer
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('wallets')}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {walletBalances.length > 0 ? 'Manage Wallets' : 'Set Up Wallets'}
            </button>
          </div>
        </div>

        {walletBalances.length === 0 ? (
          <div className="px-5 sm:px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
            Add your bank, mobile money, or cash wallets to track live balances separately from monthly cashflow.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-[#1A212E]">
            {walletBalances.slice(0, 4).map((w) => (
              <div key={w.id} className="px-5 sm:px-6 py-4">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                  {w.name}
                </div>
                <div
                  className={`mt-1 text-lg font-semibold font-mono tabular-nums ${
                    w.liveBalance >= 0
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatMoney(w.liveBalance, currency)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {WALLET_TYPE_LABELS[w.accountType]}
                  {w.institution ? ` · ${w.institution}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 12-Month 2027 Trajectory Chart */}
      <CashflowChart
        data={monthlyData}
        currency={currency}
        selectedMonth={selectedMonth}
        onSelectMonth={onSelectMonth}
      />

      {/* 2027 Year-End Forecast & Monthly Summary Strip */}
      {transactions.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-[#1F2735]">
          <div className="lg:col-span-4 p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Projected 2027 Year-End Savings
            </div>
            <div
              className={`mt-1.5 text-xl font-semibold font-mono tabular-nums ${
                projected2027Net >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatMoney(projected2027Net, currency, true)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Pace: {formatMoney(avgMonthlyNet, currency, true)}/mo across {activeMonthsCount} active month(s)
            </div>
          </div>

          <div className="lg:col-span-4 p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Month-over-Month Spending ({focusMonth?.shortLabel ?? 'Jan'})
            </div>
            <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {momExpenseDiffPct !== null
                ? `${momExpenseDiffPct > 0 ? '+' : ''}${momExpenseDiffPct.toFixed(1)}% vs ${prevMonth?.shortLabel}`
                : formatMoney(focusMonth?.expense ?? 0, currency)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {unpostedRecurring.length > 0
                ? `${unpostedRecurring.length} recurring bill(s) waiting in ${focusMonth?.shortLabel}`
                : `All active ${focusMonth?.shortLabel} recurring items posted`}
            </div>
          </div>

          <div className="lg:col-span-4 p-5 sm:p-6">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Top Spending Categories · {activeMonthLabel}
            </div>
            {topCategories.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">No expenses logged yet.</div>
            ) : (
              <div className="space-y-1.5 text-xs">
                {topCategories.map(([cat, amt]) => {
                  const share = totalExpense > 0 ? (amt / totalExpense) * 100 : 0;
                  return (
                    <div key={cat} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300 truncate">{cat}</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                        {formatMoney(amt, currency)} · {share.toFixed(0)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Recent Activity & Budget Watch */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Transactions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeMonthLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              See All
            </button>
          </div>

          {recentEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No transactions logged for {activeMonthLabel} yet. Use the quick bar above to add one.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1A212E]">
              {recentEntries.map((tx) => {
                const isSplit = tx.splits && tx.splits.length >= 2;
                return (
                  <div
                    key={tx.id}
                    className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-[#151B24] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.description}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>
                          {isSplit
                            ? `Split (${tx.splits!.length} categories)`
                            : tx.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tx.account}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDateLabel(tx.date)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-sm font-semibold font-mono tabular-nums whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, currency, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        aria-label={`Edit ${tx.description}`}
                        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteTransaction(tx.id)}
                        aria-label={`Delete ${tx.description}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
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

        <section className="lg:col-span-5 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Budget Watch
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedMonth === 'all'
                  ? `Across ${activeMonthsCount} active month(s)`
                  : `Limits for ${activeMonthLabel}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Edit Limits
            </button>
          </div>

          {budgetRows.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No spending limits set yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('plan')}
                className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Set Monthly Budgets
              </button>
            </div>
          ) : (
            <div className="p-6 space-y-5">
              {budgetRows.map((b) => {
                const isOver = b.ratio > 100;
                const isWarn = !isOver && b.ratio >= 80;
                const barColor = isOver
                  ? 'bg-rose-600 dark:bg-rose-500'
                  : isWarn
                    ? 'bg-amber-600 dark:bg-amber-500'
                    : 'bg-emerald-600 dark:bg-emerald-500';
                const statusLabel = isOver
                  ? 'Over'
                  : isWarn
                    ? 'Near Limit'
                    : 'On Track';
                const statusTextColor = isOver
                  ? 'text-rose-700 dark:text-rose-400'
                  : isWarn
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400';

                return (
                  <div key={b.id}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {b.category}
                      </span>
                      <span className={`font-medium whitespace-nowrap shrink-0 ${statusTextColor}`}>
                        {statusLabel} · <span className="font-mono tabular-nums">{b.ratio.toFixed(0)}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(100, b.ratio)}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{formatMoney(b.actual, currency)} spent</span>
                      <span>{formatMoney(b.cap, currency)} cap</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
