import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Camera, Plus, Trash2, X } from 'lucide-react';
import {
  ACCOUNTS,
  Budget,
  ContributionGroupType,
  CURRENCIES,
  CurrencyCode,
  DebtItem,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  GOAL_CATEGORIES,
  GroupContribution,
  Habit,
  HABIT_CATEGORIES,
  HabitFrequency,
  INCOME_CATEGORIES,
  MonthFilter,
  RecurringItem,
  SavingsGoal,
  Transaction,
  TransactionSplit,
  TransactionType,
  UserProfile,
  WALLET_TYPE_LABELS,
  WalletAccount,
  WalletAccountType,
} from '../types';
import {
  BudgetInput,
  ContributionInput,
  DebtInput,
  GoalInput,
  HabitInput,
  RecurringInput,
  scanReceiptImage,
  TransactionInput,
  WalletAccountInput,
  WalletTransferInput,
} from '../services/financeService';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({ title, onClose, children }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#10141B] border border-slate-200 dark:border-[#1F2735] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1F2735] flex items-center justify-between gap-4 shrink-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Transaction Modal (with Receipt Scan + Split Categories)                   */
/* -------------------------------------------------------------------------- */
interface TransactionModalProps {
  initial?: Transaction | null;
  selectedMonth: MonthFilter;
  expenseCategories?: string[];
  incomeCategories?: string[];
  accountNames?: string[];
  onClose: () => void;
  onSave: (input: TransactionInput) => Promise<void>;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  initial,
  selectedMonth,
  expenseCategories,
  incomeCategories,
  accountNames,
  onClose,
  onSave,
}) => {
  const expCats = expenseCategories && expenseCategories.length > 0 ? expenseCategories : [...EXPENSE_CATEGORIES];
  const incCats = incomeCategories && incomeCategories.length > 0 ? incomeCategories : [...INCOME_CATEGORIES];
  const accList = accountNames && accountNames.length > 0 ? accountNames : [...ACCOUNTS];

  const defaultDate =
    initial?.date ??
    `2027-${selectedMonth === 'all' ? '01' : selectedMonth}-15`;

  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense');
  const [amount, setAmount] = useState<string>(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState<string>(
    initial?.category ?? (type === 'income' ? incCats[0] : expCats[0]),
  );
  const [description, setDescription] = useState<string>(initial?.description ?? '');
  const [date, setDate] = useState<string>(defaultDate);
  const [account, setAccount] = useState<string>(initial?.account ?? accList[0]);
  const [notes, setNotes] = useState<string>(initial?.notes ?? '');

  const [splitEnabled, setSplitEnabled] = useState<boolean>(
    Boolean(initial?.splits && initial.splits.length >= 2),
  );
  const [splits, setSplits] = useState<{ category: string; amount: string }[]>(
    initial?.splits && initial.splits.length >= 2
      ? initial.splits.map((s) => ({ category: s.category, amount: String(s.amount) }))
      : [
          { category: expCats[0], amount: '' },
          { category: expCats[1] ?? expCats[0], amount: '' },
        ],
  );

  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryChoices = type === 'income' ? incCats : expCats;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? incCats : expCats;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
    setSplits((prev) =>
      prev.map((row, idx) => ({
        ...row,
        category: nextList.includes(row.category) ? row.category : (nextList[idx] ?? nextList[0]),
      })),
    );
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setScanStatus(null);
    setError(null);
    try {
      const parsed = await scanReceiptImage(file, [...expCats, ...incCats]);
      setType(parsed.type);
      setDescription(parsed.description || 'Scanned Receipt');
      if (parsed.amount > 0) setAmount(String(parsed.amount));
      if (parsed.date) setDate(parsed.date);
      if (parsed.notes) setNotes(parsed.notes);

      const listForType = parsed.type === 'income' ? incCats : expCats;
      if (parsed.category && listForType.includes(parsed.category)) {
        setCategory(parsed.category);
      }

      if (parsed.splits && parsed.splits.length >= 2) {
        setSplitEnabled(true);
        setSplits(
          parsed.splits.map((s) => ({
            category: listForType.includes(s.category) ? s.category : listForType[0],
            amount: String(s.amount),
          })),
        );
      }
      setScanStatus('Receipt fields extracted. Review and save below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan receipt image.');
    } finally {
      setScanning(false);
      e.target.value = '';
    }
  };

  const splitSum = splits.reduce((sum, row) => {
    const n = parseFloat(row.amount);
    return sum + (Number.isFinite(n) && n > 0 ? n : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Please enter a description.');
      return;
    }
    if (!/^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(date)) {
      setError('Date must be in YYYY-MM-DD format within 2026–2029.');
      return;
    }

    let finalSplits: TransactionSplit[] | undefined;
    let numAmount = parseFloat(amount);

    if (splitEnabled) {
      const validSplits = splits
        .map((s) => ({
          category: s.category,
          amount: Math.round((parseFloat(s.amount) || 0) * 100) / 100,
        }))
        .filter((s) => s.category.trim().length > 0 && s.amount > 0);

      if (validSplits.length < 2) {
        setError('Split transactions require at least 2 category rows with amounts greater than 0.');
        return;
      }
      finalSplits = validSplits;
      numAmount = Math.round(validSplits.reduce((s, item) => s + item.amount, 0) * 100) / 100;
    } else if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter a valid amount greater than 0.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSave({
        type,
        amount: numAmount,
        category: finalSplits ? finalSplits[0].category : category,
        description: description.trim(),
        date,
        account,
        notes: notes.trim(),
        splits: finalSplits,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Transaction' : 'Log 2027 Transaction'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeChange(t)}
              className={`py-2 text-xs font-medium rounded-md capitalize transition-colors ${
                type === t
                  ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {splitEnabled ? 'Total (from splits)' : 'Amount'}
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required={!splitEnabled}
              readOnly={splitEnabled}
              value={splitEnabled ? splitSum.toFixed(2) : amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Date
            </label>
            <input
              type="date"
              min="2026-01-01"
              max="2029-12-31"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Description
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.DESCRIPTION_MAX}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g., Monthly Rent, Grocery Run, Payroll"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {!splitEnabled && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={categoryChoices.includes(category) ? category : categoryChoices[0]}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
              >
                {categoryChoices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={splitEnabled ? 'col-span-2' : ''}>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Wallet / Account
            </label>
            <select
              value={accList.includes(account) ? account : accList[0]}
              onChange={(e) => setAccount(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {accList.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Split Transaction Toggle & Editor */}
        <div className="pt-1">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={splitEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setSplitEnabled(next);
                  if (next && amount && !splits[0].amount) {
                    const total = parseFloat(amount) || 0;
                    const half = Math.round((total / 2) * 100) / 100;
                    setSplits([
                      { category, amount: half > 0 ? String(half) : '' },
                      {
                        category: categoryChoices.find((c) => c !== category) ?? categoryChoices[0],
                        amount: total - half > 0 ? String(Math.round((total - half) * 100) / 100) : '',
                      },
                    ]);
                  }
                }}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              Split across multiple categories
            </label>
            {splitEnabled && splits.length < FIELD_LIMITS.SPLITS_MAX && (
              <button
                type="button"
                onClick={() =>
                  setSplits((prev) => [...prev, { category: categoryChoices[0], amount: '' }])
                }
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Add Split
              </button>
            )}
          </div>

          {splitEnabled && (
            <div className="mt-2.5 space-y-2 p-3 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735]">
              {splits.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={categoryChoices.includes(row.category) ? row.category : categoryChoices[0]}
                    onChange={(e) =>
                      setSplits((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r)),
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-[#10141B] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {categoryChoices.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    placeholder="Amount"
                    value={row.amount}
                    onChange={(e) =>
                      setSplits((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)),
                      )
                    }
                    className="w-28 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-[#10141B] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  {splits.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setSplits((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove split row"
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Notes (optional)
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional memo or reference"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || scanning}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Add Transaction'}
          </button>
        </div>
        <details className="text-xs text-slate-600 dark:text-slate-300">
          <summary className="cursor-pointer py-2">Optional receipt scanning</summary>
        {/* Receipt Auto-Fill Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735]">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {scanning
              ? 'Scanning receipt...'
              : scanStatus ?? 'Upload a receipt photo to auto-fill amount, date & category.'}
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#161C26] border border-slate-200 dark:border-[#263042] text-slate-800 dark:text-slate-100 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-[#1D2533] transition-colors whitespace-nowrap shrink-0">
            <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {scanning ? 'Reading...' : 'Scan Receipt'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={scanning}
              onChange={(e) => void handleReceiptUpload(e)}
              className="sr-only"
            />
          </label>
        </div>

        </details>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Budget Modal                                                               */
/* -------------------------------------------------------------------------- */
interface BudgetModalProps {
  initial?: Budget | null;
  expenseCategories?: string[];
  onClose: () => void;
  onSave: (input: BudgetInput) => Promise<void>;
}

export const BudgetModal: React.FC<BudgetModalProps> = ({
  initial,
  expenseCategories,
  onClose,
  onSave,
}) => {
  const expCats = expenseCategories && expenseCategories.length > 0 ? expenseCategories : [...EXPENSE_CATEGORIES];
  const [category, setCategory] = useState<string>(initial?.category ?? expCats[0]);
  const [monthlyLimit, setMonthlyLimit] = useState<string>(
    initial ? String(initial.monthlyLimit) : '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = parseFloat(monthlyLimit);
    if (!Number.isFinite(limit) || limit <= 0 || limit > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter a valid monthly cap greater than 0.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave({ category, monthlyLimit: limit, year: 2027 });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Monthly Cap' : 'Add 2027 Budget Cap'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Expense Category
          </label>
          <select
            value={expCats.includes(category) ? category : expCats[0]}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          >
            {expCats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Monthly Cap (2027)
          </label>
          <input
            type="number"
            step="any"
            min="1"
            required
            value={monthlyLimit}
            onChange={(e) => setMonthlyLimit(e.target.value)}
            placeholder="500.00"
            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Budget Cap'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Recurring Modal                                                            */
/* -------------------------------------------------------------------------- */
interface RecurringModalProps {
  initial?: RecurringItem | null;
  expenseCategories?: string[];
  incomeCategories?: string[];
  accountNames?: string[];
  onClose: () => void;
  onSave: (input: RecurringInput) => Promise<void>;
}

export const RecurringModal: React.FC<RecurringModalProps> = ({
  initial,
  expenseCategories,
  incomeCategories,
  accountNames,
  onClose,
  onSave,
}) => {
  const expCats = expenseCategories && expenseCategories.length > 0 ? expenseCategories : [...EXPENSE_CATEGORIES];
  const incCats = incomeCategories && incomeCategories.length > 0 ? incomeCategories : [...INCOME_CATEGORIES];
  const accList = accountNames && accountNames.length > 0 ? accountNames : [...ACCOUNTS];

  const [title, setTitle] = useState(initial?.title ?? '');
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState(
    initial?.category ?? (type === 'income' ? incCats[0] : expCats[0]),
  );
  const [dayOfMonth, setDayOfMonth] = useState(initial ? String(initial.dayOfMonth) : '1');
  const [account, setAccount] = useState(initial?.account ?? accList[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryChoices = type === 'income' ? incCats : expCats;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? incCats : expCats;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    const dayNum = Math.round(parseFloat(dayOfMonth));
    if (!title.trim()) {
      setError('Enter a schedule title.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter a valid amount greater than 0.');
      return;
    }
    if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) {
      setError('Day of month must be between 1 and 31.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        type,
        amount: numAmount,
        category,
        dayOfMonth: dayNum,
        account,
        active: initial?.active ?? true,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Recurring Schedule' : 'Add Recurring Schedule'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeChange(t)}
              className={`py-2 text-xs font-medium rounded-md capitalize transition-colors ${
                type === t
                  ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Title
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.TITLE_MAX}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Apartment Lease, Monthly Payroll"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Amount
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Due Day of Month (1–31)
            </label>
            <input
              type="number"
              min="1"
              max="31"
              required
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <select
              value={categoryChoices.includes(category) ? category : categoryChoices[0]}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {categoryChoices.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Account
            </label>
            <select
              value={accList.includes(account) ? account : accList[0]}
              onChange={(e) => setAccount(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {accList.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Schedule'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Goal Modal                                                                 */
/* -------------------------------------------------------------------------- */
interface GoalModalProps {
  initial?: SavingsGoal | null;
  onClose: () => void;
  onSave: (input: GoalInput) => Promise<void>;
}

export const GoalModal: React.FC<GoalModalProps> = ({ initial, onClose, onSave }) => {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [targetAmount, setTargetAmount] = useState(initial ? String(initial.targetAmount) : '');
  const [currentAmount, setCurrentAmount] = useState(initial ? String(initial.currentAmount) : '0');
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '2027-12-31');
  const [category, setCategory] = useState(initial?.category ?? GOAL_CATEGORIES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    const current = parseFloat(currentAmount || '0');
    if (!title.trim()) {
      setError('Enter a goal title.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setError('Target amount must be greater than 0.');
      return;
    }
    if (!Number.isFinite(current) || current < 0) {
      setError('Current saved amount cannot be negative.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        targetAmount: target,
        currentAmount: current,
        targetDate,
        category,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save goal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Savings Goal' : 'Create 2027 Savings Goal'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Goal Title
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.TITLE_MAX}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., 2027 Emergency Fund"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Amount
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Currently Saved
            </label>
            <input
              type="number"
              step="any"
              min="0"
              required
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {GOAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Date
            </label>
            <input
              type="date"
              min="2026-01-01"
              max="2029-12-31"
              required
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Goal'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Wallet Account Modal                                                       */
/* -------------------------------------------------------------------------- */
interface WalletModalProps {
  initial?: WalletAccount | null;
  prefillName?: string;
  defaultAccountType?: WalletAccountType;
  onClose: () => void;
  onSave: (input: WalletAccountInput) => Promise<void>;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  initial,
  prefillName,
  defaultAccountType,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initial?.name ?? prefillName ?? '');
  const [accountType, setAccountType] = useState<WalletAccountType>(
    initial?.accountType ?? defaultAccountType ?? 'bank',
  );
  const [openingBalance, setOpeningBalance] = useState(
    initial ? String(initial.openingBalance) : '0',
  );
  const [institution, setInstitution] = useState(initial?.institution ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const namePlaceholder =
    accountType === 'mobile_money'
      ? 'e.g., M-Pesa Wallet, Tigo Pesa, Airtel Money'
      : accountType === 'bank' || accountType === 'checking'
        ? 'e.g., CRDB Bank Account, NMB Personal'
        : 'e.g., Cash Wallet, Reserve Savings';

  const providerPlaceholder =
    accountType === 'mobile_money'
      ? 'e.g., Vodacom M-Pesa, Mixx by Yas, Airtel, HaloPesa'
      : accountType === 'bank' || accountType === 'checking'
        ? 'e.g., CRDB, NMB, NBC, Stanbic, Equity'
        : 'e.g., Bank or provider name';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(openingBalance || '0');
    if (!name.trim()) {
      setError('Enter a wallet or account name.');
      return;
    }
    if (!Number.isFinite(bal) || Math.abs(bal) > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter a valid opening balance.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        accountType,
        openingBalance: bal,
        institution: institution.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save wallet.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Wallet / Account' : 'Add Wallet / Account'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Wallet Name
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.ACCOUNT_MAX}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={namePlaceholder}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Type
            </label>
            <select
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as WalletAccountType)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {(Object.keys(WALLET_TYPE_LABELS) as WalletAccountType[]).map((k) => (
                <option key={k} value={k}>
                  {WALLET_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              2027 Opening Balance
            </label>
            <input
              type="number"
              step="any"
              required
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Bank / Mobile Network (optional)
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.INSTITUTION_MAX}
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder={providerPlaceholder}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Wallet'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Monthly Contribution Modal (VICOBA & SACCOS)                               */
/* -------------------------------------------------------------------------- */
interface ContributionModalProps {
  initial?: GroupContribution | null;
  defaultGroupType?: ContributionGroupType;
  accountNames?: string[];
  onClose: () => void;
  onSave: (input: ContributionInput) => Promise<void>;
}

export const ContributionModal: React.FC<ContributionModalProps> = ({
  initial,
  defaultGroupType,
  accountNames,
  onClose,
  onSave,
}) => {
  const accList = accountNames && accountNames.length > 0 ? accountNames : [...ACCOUNTS];
  const initialType: ContributionGroupType =
    initial?.groupType ?? defaultGroupType ?? 'VICOBA';
  const defaultWallet =
    initial?.account ??
    (initialType === 'VICOBA'
      ? accList.find((a) => a.toLowerCase().includes('mobile')) ?? accList[0]
      : accList.find((a) => a.toLowerCase().includes('bank')) ?? accList[0]);

  const [groupType, setGroupType] = useState<ContributionGroupType>(initialType);
  const [groupName, setGroupName] = useState(initial?.groupName ?? '');
  const [monthlyAmount, setMonthlyAmount] = useState(
    initial ? String(initial.monthlyAmount) : '',
  );
  const [totalContributed, setTotalContributed] = useState(
    initial ? String(initial.totalContributed) : '0',
  );
  const [dueDay, setDueDay] = useState(initial ? String(initial.dueDay) : '5');
  const [account, setAccount] = useState(defaultWallet);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthly = parseFloat(monthlyAmount);
    const total = parseFloat(totalContributed || '0');
    const day = Math.round(parseFloat(dueDay || '5'));

    if (!groupName.trim()) {
      setError(`Enter your ${groupType} group name.`);
      return;
    }
    if (!Number.isFinite(monthly) || monthly <= 0 || monthly > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter a valid monthly contribution greater than 0.');
      return;
    }
    if (!Number.isFinite(total) || total < 0 || total > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Total contributed cannot be negative.');
      return;
    }
    if (!Number.isFinite(day) || day < 1 || day > 31) {
      setError('Due day must be between 1 and 31.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        groupName: groupName.trim(),
        groupType,
        monthlyAmount: monthly,
        totalContributed: total,
        dueDay: day,
        account,
        active: initial?.active ?? true,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contribution.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={initial ? 'Edit Monthly Contribution' : 'Add VICOBA / SACCOS Contribution'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
          {(['VICOBA', 'SACCOS'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setGroupType(t)}
              className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                groupType === t
                  ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {groupType} Group / Society Name
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.GROUP_NAME_MAX}
            required
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder={
              groupType === 'VICOBA'
                ? 'e.g., Upendo VICOBA, Amani Savings Group'
                : 'e.g., Mwananchi SACCOS, Teachers SACCOS'
            }
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Monthly Contribution
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={monthlyAmount}
              onChange={(e) => setMonthlyAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Due Day of Month (1–31)
            </label>
            <input
              type="number"
              min="1"
              max="31"
              required
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Paid Wallet
            </label>
            <select
              value={accList.includes(account) ? account : accList[0]}
              onChange={(e) => setAccount(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {accList.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Saved So Far (2027)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              required
              value={totalContributed}
              onChange={(e) => setTotalContributed(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Contribution'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Debt & Loan Modal                                                          */
/* -------------------------------------------------------------------------- */
interface DebtModalProps {
  initial?: DebtItem | null;
  onClose: () => void;
  onSave: (input: DebtInput) => Promise<void>;
}

export const DebtModal: React.FC<DebtModalProps> = ({ initial, onClose, onSave }) => {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [lender, setLender] = useState(initial?.lender ?? '');
  const [totalAmount, setTotalAmount] = useState(initial ? String(initial.totalAmount) : '');
  const [remainingBalance, setRemainingBalance] = useState(
    initial ? String(initial.remainingBalance) : '',
  );
  const [interestRate, setInterestRate] = useState(initial ? String(initial.interestRate) : '0');
  const [minimumPayment, setMinimumPayment] = useState(
    initial ? String(initial.minimumPayment) : '',
  );
  const [dueDay, setDueDay] = useState(initial ? String(initial.dueDay) : '15');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(totalAmount);
    const rem = parseFloat(remainingBalance || totalAmount);
    const apr = parseFloat(interestRate || '0');
    const minPay = parseFloat(minimumPayment || '0');
    const day = Math.round(parseFloat(dueDay || '15'));

    if (!title.trim()) {
      setError('Enter a loan or debt title.');
      return;
    }
    if (!Number.isFinite(total) || total <= 0) {
      setError('Original amount must be greater than 0.');
      return;
    }
    if (!Number.isFinite(rem) || rem < 0) {
      setError('Remaining balance cannot be negative.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        lender: lender.trim() || 'Lender',
        totalAmount: total,
        remainingBalance: rem,
        interestRate: Number.isFinite(apr) ? Math.min(100, Math.max(0, apr)) : 0,
        minimumPayment: Number.isFinite(minPay) ? Math.max(0, minPay) : 0,
        dueDay: Math.min(31, Math.max(1, day)),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save debt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Loan / Debt' : 'Add Loan or Debt'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Debt Title
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.TITLE_MAX}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Auto Loan, Student Loan"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Lender
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.LENDER_MAX}
              required
              value={lender}
              onChange={(e) => setLender(e.target.value)}
              placeholder="e.g., Bank or Credit Union"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Original Loan Amount
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Remaining Balance
            </label>
            <input
              type="number"
              step="any"
              min="0"
              required
              value={remainingBalance}
              onChange={(e) => setRemainingBalance(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              APR (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Min Monthly
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={minimumPayment}
              onChange={(e) => setMinimumPayment(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Due Day
            </label>
            <input
              type="number"
              min="1"
              max="31"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Debt'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Preferences Modal                                                          */
/* -------------------------------------------------------------------------- */
interface PreferencesModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    currency: CurrencyCode;
    monthlyIncomeTarget: number;
  }) => Promise<void>;
  onDownloadZip?: () => Promise<void>;
}

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  profile,
  onClose,
  onSave,
  onDownloadZip,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [incomeTarget, setIncomeTarget] = useState(String(profile.monthlyIncomeTarget ?? 0));
  const [submitting, setSubmitting] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSave({
        displayName: displayName.trim() || 'Account Owner',
        currency,
        monthlyIncomeTarget: Math.max(0, parseFloat(incomeTarget) || 0),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleZip = async () => {
    if (!onDownloadZip) return;
    setDownloadingZip(true);
    setZipError(null);
    try {
      await onDownloadZip();
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Unable to download ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <ModalShell title="Account Preferences" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Display Name
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Primary Currency
          </label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Monthly Net Income Target
          </label>
          <input
            type="number"
            min="0"
            step="50"
            value={incomeTarget}
            onChange={(e) => setIncomeTarget(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        {onDownloadZip && (
          <div className="pt-2 border-t border-slate-200 dark:border-[#1F2735] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Source Code Archive
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Export your private Ledger 2027 project files as a ZIP.
                </div>
              </div>
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleZip()}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {downloadingZip ? 'Packaging...' : 'Download .zip'}
              </button>
            </div>
            {zipError && <p className="text-xs text-rose-600 dark:text-rose-400">{zipError}</p>}
          </div>
        )}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Wallet Transfer Modal                                                      */
/* -------------------------------------------------------------------------- */
interface TransferModalProps {
  accountNames: string[];
  selectedMonth: MonthFilter;
  onClose: () => void;
  onSave: (input: WalletTransferInput) => Promise<void>;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  accountNames,
  selectedMonth,
  onClose,
  onSave,
}) => {
  const accList = accountNames.length >= 2 ? accountNames : [...ACCOUNTS];
  const [fromAccount, setFromAccount] = useState(accList[0]);
  const [toAccount, setToAccount] = useState(accList[1] ?? accList[0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(`2027-${selectedMonth === 'all' ? '01' : selectedMonth}-15`);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (fromAccount === toAccount) {
      setError('Select two different wallets to transfer between.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0 || num > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter a valid transfer amount greater than 0.');
      return;
    }
    if (!/^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(date)) {
      setError('Date must be in YYYY-MM-DD format within 2026–2029.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        fromAccount,
        toAccount,
        amount: num,
        date,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to transfer funds.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title="Transfer Between Wallets" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Move money between your Bank, Mobile Money, Cash, or Savings wallets without counting it as income or spending.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              From Wallet
            </label>
            <select
              value={fromAccount}
              onChange={(e) => setFromAccount(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {accList.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              To Wallet
            </label>
            <select
              value={toAccount}
              onChange={(e) => setToAccount(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {accList.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Amount
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Date
            </label>
            <input
              type="date"
              min="2026-01-01"
              max="2029-12-31"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Notes (optional)
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Bank to M-Pesa float top-up"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {submitting ? 'Transferring...' : 'Confirm Transfer'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Habit Modal                                                                */
/* -------------------------------------------------------------------------- */
interface HabitModalProps {
  initial?: Habit | null;
  onClose: () => void;
  onSave: (input: HabitInput) => Promise<void>;
}

export const HabitModal: React.FC<HabitModalProps> = ({ initial, onClose, onSave }) => {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState(initial?.category ?? HABIT_CATEGORIES[0]);
  const [frequency, setFrequency] = useState<HabitFrequency>(initial?.frequency ?? 'daily');
  const [targetPerWeek, setTargetPerWeek] = useState(
    initial ? String(initial.targetPerWeek) : '7',
  );
  const [active, setActive] = useState(initial?.active ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFrequencyChange = (next: HabitFrequency) => {
    setFrequency(next);
    if (!initial) {
      setTargetPerWeek(next === 'daily' ? '7' : '3');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Math.round(parseFloat(targetPerWeek || '1'));
    if (!title.trim()) {
      setError('Enter a habit name.');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum < 1 || targetNum > 7) {
      setError('Weekly target must be between 1 and 7 days.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        category,
        frequency,
        targetPerWeek: targetNum,
        active,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save habit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Habit' : 'Create New Habit'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
          {(['daily', 'weekly'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => handleFrequencyChange(f)}
              className={`py-2 text-xs font-medium rounded-md capitalize transition-colors ${
                frequency === f
                  ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Habit Name
          </label>
          <input
            type="text"
            maxLength={FIELD_LIMITS.TITLE_MAX}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., No-Spend Day, Log Daily Expenses, 30m Walk"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            >
              {HABIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Days / Week (1–7)
            </label>
            <input
              type="number"
              min="1"
              max="7"
              required
              value={targetPerWeek}
              onChange={(e) => setTargetPerWeek(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {initial && (
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 dark:border-[#263042] text-emerald-600 focus:ring-emerald-500"
            />
            <span>Habit is active</span>
          </label>
        )}

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {submitting ? 'Saving...' : 'Save Habit'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};
