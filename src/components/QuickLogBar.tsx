import React, { useEffect, useState } from 'react';
import { Camera, Check, Plus } from 'lucide-react';
import {
  ACCOUNTS,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  INCOME_CATEGORIES,
  MonthFilter,
  TransactionType,
} from '../types';
import { TransactionInput } from '../services/financeService';

interface QuickLogBarProps {
  selectedMonth: MonthFilter;
  expenseCategories?: string[];
  incomeCategories?: string[];
  accountNames?: string[];
  onAddTransaction: (input: TransactionInput) => Promise<void>;
  onOpenReceiptModal?: () => void;
}

export const QuickLogBar: React.FC<QuickLogBarProps> = ({
  selectedMonth,
  expenseCategories,
  incomeCategories,
  accountNames,
  onAddTransaction,
  onOpenReceiptModal,
}) => {
  const expCats = expenseCategories && expenseCategories.length > 0 ? expenseCategories : [...EXPENSE_CATEGORIES];
  const incCats = incomeCategories && incomeCategories.length > 0 ? incomeCategories : [...INCOME_CATEGORIES];
  const accList = accountNames && accountNames.length > 0 ? accountNames : [...ACCOUNTS];

  const defaultDate = `2027-${selectedMonth === 'all' ? '01' : selectedMonth}-15`;

  const [type, setType] = useState<TransactionType>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(expCats[1] ?? expCats[0]);
  const [account, setAccount] = useState<string>(accList[0]);
  const [date, setDate] = useState(defaultDate);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync account selection once custom wallets load from Firestore
  useEffect(() => {
    if (!accList.includes(account)) {
      setAccount(accList[0]);
    }
  }, [accList, account]);

  // Keep date aligned when user clicks a specific month tab and hasn't typed yet
  useEffect(() => {
    if (!description && !amount) {
      setDate(`2027-${selectedMonth === 'all' ? '01' : selectedMonth}-15`);
    }
  }, [selectedMonth, description, amount]);

  const categories = type === 'income' ? incCats : expCats;

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? incCats : expCats;
    setCategory(nextType === 'income' ? nextList[0] : (nextList[1] ?? nextList[0]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!description.trim()) {
      setError('Enter a short description.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0 || num > FIELD_LIMITS.AMOUNT_MAX) {
      setError('Enter an amount greater than 0.');
      return;
    }
    if (!/^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(date)) {
      setError('Use a valid date in 2026–2029.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onAddTransaction({
        type,
        description: description.trim(),
        amount: num,
        category,
        date,
        account: accList.includes(account) ? account : accList[0],
      });
      setDescription('');
      setAmount('');
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-3 mb-3 xl:hidden">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Log Transaction
        </span>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg shrink-0">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeSwitch(t)}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                type === t
                  ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:flex xl:flex-row xl:items-center xl:gap-2.5">
        <div className="hidden xl:flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg shrink-0">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeSwitch(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                type === t
                  ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <input
          type="text"
          maxLength={FIELD_LIMITS.DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={type === 'income' ? 'Paycheck, client payment...' : 'Groceries, rent, fuel...'}
          aria-label="Transaction description"
          className="col-span-2 xl:flex-1 xl:min-w-[150px] px-3.5 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        />

        <input
          type="number"
          step="any"
          min="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount"
          aria-label="Transaction amount"
          className="col-span-1 xl:w-32 px-3.5 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        />

        <input
          type="date"
          min="2026-01-01"
          max="2029-12-31"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Transaction date"
          className="col-span-1 xl:order-5 xl:w-36 px-3 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        />

        <select
          aria-label="Transaction category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="col-span-1 xl:order-3 xl:w-40 px-3 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-xs font-medium bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Wallet account"
          value={accList.includes(account) ? account : accList[0]}
          onChange={(e) => setAccount(e.target.value)}
          className="col-span-1 xl:order-4 xl:w-36 px-3 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-xs font-medium bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          {accList.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <div className="col-span-2 xl:order-6 flex items-center gap-2.5 shrink-0">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 xl:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {saved ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Saved
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Log Entry'}
              </>
            )}
          </button>

          {onOpenReceiptModal && (
            <button
              type="button"
              onClick={onOpenReceiptModal}
              title="Scan receipt or split categories"
              className="inline-flex items-center justify-center gap-1.5 px-4 xl:px-3 py-2.5 xl:py-2 min-h-[44px] xl:min-h-0 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              Scan
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-2.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}
    </form>
  );
};
