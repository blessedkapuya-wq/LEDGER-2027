import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  ACCOUNTS,
  CurrencyCode,
  DebtItem,
  formatDateLabel,
  formatMoney,
  SavingsGoal,
} from '../types';

interface GoalsViewProps {
  goals: SavingsGoal[];
  debts: DebtItem[];
  accountNames: string[];
  currency: CurrencyCode;
  onAddGoal: () => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onContributeGoal: (goal: SavingsGoal, amount: number) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
  onAddDebt: () => void;
  onEditDebt: (debt: DebtItem) => void;
  onRecordDebtPayment: (
    debt: DebtItem,
    amount: number,
    options: { account: string; logAsExpense: boolean },
  ) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
  onSetupBusinessPlan?: () => Promise<void>;
}

function getMonthlyPaceRequired(targetDate: string, remaining: number): number | null {
  if (remaining <= 0) return 0;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetDate);
  if (!match) return null;
  const targetYear = Number(match[1]);
  const targetMonth = Number(match[2]);
  const baseYear = 2027;
  const baseMonth = 1;
  const monthsRemaining = Math.max(1, (targetYear - baseYear) * 12 + (targetMonth - baseMonth) + 1);
  return remaining / monthsRemaining;
}

function estimatePayoffMonths(balance: number, apr: number, monthlyPayment: number): number | null {
  if (balance <= 0) return 0;
  if (monthlyPayment <= 0) return null;
  const r = apr / 100 / 12;
  if (r === 0) return Math.ceil(balance / monthlyPayment);
  if (monthlyPayment <= balance * r) return null; // payment doesn't cover interest
  const months = -Math.log(1 - (balance * r) / monthlyPayment) / Math.log(1 + r);
  return Math.ceil(months);
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  debts,
  accountNames,
  currency,
  onAddGoal,
  onEditGoal,
  onContributeGoal,
  onDeleteGoal,
  onAddDebt,
  onEditDebt,
  onRecordDebtPayment,
  onDeleteDebt,
  onSetupBusinessPlan,
}) => {
  const [contribValues, setContribValues] = useState<Record<string, string>>({});
  const [debtPaymentValues, setDebtPaymentValues] = useState<Record<string, string>>({});
  const [debtLogExpense, setDebtLogExpense] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [settingUpPlan, setSettingUpPlan] = useState(false);

  const hasBusinessGoal = goals.some(
    (g) => g.title.toLowerCase().includes('business investment') && g.targetAmount === 5500000,
  );

  const defaultAccount = accountNames[0] ?? ACCOUNTS[0];

  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const totalSaved = goals.reduce((s, g) => s + g.currentAmount, 0);

  const totalDebtRemaining = debts.reduce((s, d) => s + d.remainingBalance, 0);
  const totalDebtOriginal = debts.reduce((s, d) => s + d.totalAmount, 0);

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

  const handleDebtPay = async (debt: DebtItem) => {
    const raw = parseFloat(debtPaymentValues[debt.id] ?? '');
    if (!Number.isFinite(raw) || raw <= 0) return;
    setBusyId(debt.id);
    try {
      await onRecordDebtPayment(debt, raw, {
        account: defaultAccount,
        logAsExpense: debtLogExpense[debt.id] ?? true,
      });
      setDebtPaymentValues((prev) => ({ ...prev, [debt.id]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteGoal(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDebt = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteDebt(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-10">
      {/* Savings Goals Section */}
      <section className="space-y-6">
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              2027 Savings & Reserve Milestones
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              Total Saved: {formatMoney(totalSaved, currency)} of {formatMoney(totalTarget, currency)}
            </p>
          </div>

          <button
            type="button"
            onClick={onAddGoal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Savings Goal
          </button>
        </div>

        {onSetupBusinessPlan && !hasBusinessGoal && (
          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2027 Business Investment Plan · TSh 5,500,000
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sets up your <span className="font-medium">2027 Business Investment</span> goal (TSh 5,500,000 target by Dec 31, 2027 · ~TSh 458,333/mo pace), creates a separate <span className="font-medium">Business Capital Vault</span> wallet, and switches currency to <span className="font-mono font-medium">TZS</span> in one tap.
              </p>
            </div>
            <button
              type="button"
              disabled={settingUpPlan}
              onClick={async () => {
                setSettingUpPlan(true);
                try {
                  await onSetupBusinessPlan();
                } finally {
                  setSettingUpPlan(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {settingUpPlan ? 'Adding Plan...' : 'Add Goal & Investment Wallet'}
            </button>
          </div>
        )}

        {goals.length === 0 ? (
          <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No 2027 savings goals defined
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Set targets for your emergency reserve, 2027 taxes, travel, or major purchases and log contributions as the year unfolds.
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {goals.map((g) => {
              const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
              const remaining = Math.max(0, g.targetAmount - g.currentAmount);
              const completed = g.currentAmount >= g.targetAmount;
              const monthlyPace = getMonthlyPaceRequired(g.targetDate, remaining);

              return (
                <div
                  key={g.id}
                  className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {g.title}
                        </h3>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>{g.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Target {formatDateLabel(g.targetDate)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditGoal(g)}
                          aria-label={`Edit ${g.title}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === g.id}
                          onClick={() => void handleDeleteGoal(g.id)}
                          aria-label={`Delete ${g.title}`}
                          className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(g.currentAmount, currency)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {completed ? 'Funded · 100%' : `${pct.toFixed(0)}% of ${formatMoney(g.targetAmount, currency)}`}
                      </span>
                    </div>

                    <div className="mt-2 h-2 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>
                        {completed ? 'Goal target reached' : `${formatMoney(remaining, currency)} left`}
                      </span>
                      {!completed && monthlyPace !== null && (
                        <span>Pace: {formatMoney(monthlyPace, currency)}/mo</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-[#1B2230] flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      step="any"
                      placeholder="Add amount..."
                      value={contribValues[g.id] ?? ''}
                      onChange={(e) =>
                        setContribValues((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                    <button
                      type="button"
                      disabled={busyId === g.id || !(parseFloat(contribValues[g.id] ?? '') > 0)}
                      onClick={() => void handleQuickContribute(g)}
                      className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors"
                    >
                      Contribute
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Debt & Loan Payoff Tracker */}
      <section className="space-y-6">
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Debt & Loan Payoff Tracker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              Remaining Balance: {formatMoney(totalDebtRemaining, currency)} of {formatMoney(totalDebtOriginal, currency)} original
            </p>
          </div>

          <button
            type="button"
            onClick={onAddDebt}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Loan / Debt
          </button>
        </div>

        {debts.length === 0 ? (
          <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-10 text-center">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No loans or debts tracked
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Track student loans, vehicle financing, mortgages, or personal loans with interest rates and payoff estimates.
            </p>
            <button
              type="button"
              onClick={onAddDebt}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Debt
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {debts.map((d) => {
              const paidOff = Math.max(0, d.totalAmount - d.remainingBalance);
              const paidPct = d.totalAmount > 0 ? Math.min(100, (paidOff / d.totalAmount) * 100) : 0;
              const estMonths = estimatePayoffMonths(
                d.remainingBalance,
                d.interestRate,
                d.minimumPayment,
              );
              const isPaidOff = d.remainingBalance <= 0;
              const logExpenseChecked = debtLogExpense[d.id] ?? true;

              return (
                <div
                  key={d.id}
                  className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {d.title}
                        </h3>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>{d.lender}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{d.interestRate}% APR</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Due Day {d.dueDay}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditDebt(d)}
                          aria-label={`Edit ${d.title}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === d.id}
                          onClick={() => void handleDeleteDebt(d.id)}
                          aria-label={`Delete ${d.title}`}
                          className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <span className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(d.remainingBalance, currency)} left
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {isPaidOff ? 'Paid Off · 100%' : `${paidPct.toFixed(0)}% repaid`}
                      </span>
                    </div>

                    <div className="mt-2 h-2 w-full bg-slate-100 dark:bg-[#18202C] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-200"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>Min: {formatMoney(d.minimumPayment, currency)}/mo</span>
                      <span>
                        {isPaidOff
                          ? 'Balance cleared'
                          : estMonths !== null
                            ? `Est. payoff: ~${estMonths} mo`
                            : 'Increase payment to cover interest'}
                      </span>
                    </div>
                  </div>

                  {!isPaidOff && (
                    <div className="pt-4 border-t border-slate-100 dark:border-[#1B2230] space-y-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          placeholder={`Payment (min ${d.minimumPayment})`}
                          value={debtPaymentValues[d.id] ?? ''}
                          onChange={(e) =>
                            setDebtPaymentValues((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                        />
                        <button
                          type="button"
                          disabled={busyId === d.id || !(parseFloat(debtPaymentValues[d.id] ?? '') > 0)}
                          onClick={() => void handleDebtPay(d)}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors"
                        >
                          Record Payment
                        </button>
                      </div>
                      <label className="inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={logExpenseChecked}
                          onChange={(e) =>
                            setDebtLogExpense((prev) => ({ ...prev, [d.id]: e.target.checked }))
                          }
                          className="rounded border-slate-300 dark:border-slate-700"
                        />
                        Also log as Debt Repayment expense from {defaultAccount}
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
