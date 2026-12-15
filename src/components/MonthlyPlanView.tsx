import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Budget,
  ContributionGroupType,
  CurrencyCode,
  CustomCategory,
  FIELD_LIMITS,
  GroupContribution,
  MonthFilter,
  RecurringItem,
  Transaction,
  TransactionType,
} from '../types';
import { BudgetsView } from './BudgetsView';
import { ContributionsView } from './ContributionsView';
import { RecurringView } from './RecurringView';

interface MonthlyPlanViewProps {
  budgets: Budget[];
  contributions: GroupContribution[];
  recurring: RecurringItem[];
  customCategories: CustomCategory[];
  allTransactions: Transaction[];
  filteredTransactions: Transaction[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onAddBudget: () => void;
  onEditBudget: (b: Budget) => void;
  onDeleteBudget: (id: string) => Promise<void>;
  onAddContribution: (defaultType?: ContributionGroupType) => void;
  onEditContribution: (item: GroupContribution) => void;
  onToggleContributionActive: (id: string, active: boolean) => Promise<void>;
  onPayContributionForMonth: (item: GroupContribution, monthKey: string) => Promise<void>;
  onDeleteContribution: (id: string) => Promise<void>;
  onAddRecurring: () => void;
  onEditRecurring: (item: RecurringItem) => void;
  onToggleRecurringActive: (id: string, active: boolean) => Promise<void>;
  onLogRecurringForMonth: (item: RecurringItem, monthKey: string) => Promise<void>;
  onDeleteRecurring: (id: string) => Promise<void>;
  onCreateCategory: (name: string, type: TransactionType) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
}

export const MonthlyPlanView: React.FC<MonthlyPlanViewProps> = ({
  budgets,
  contributions,
  recurring,
  customCategories,
  allTransactions,
  filteredTransactions,
  currency,
  selectedMonth,
  onAddBudget,
  onEditBudget,
  onDeleteBudget,
  onAddContribution,
  onEditContribution,
  onToggleContributionActive,
  onPayContributionForMonth,
  onDeleteContribution,
  onAddRecurring,
  onEditRecurring,
  onToggleRecurringActive,
  onLogRecurringForMonth,
  onDeleteRecurring,
  onCreateCategory,
  onDeleteCategory,
}) => {
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<TransactionType>('expense');
  const [savingCat, setSavingCat] = useState(false);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCat(true);
    try {
      await onCreateCategory(catName.trim(), catType);
      setCatName('');
    } finally {
      setSavingCat(false);
    }
  };

  return (
    <div className="space-y-10">
      <BudgetsView
        budgets={budgets}
        allTransactions={allTransactions}
        filteredTransactions={filteredTransactions}
        currency={currency}
        selectedMonth={selectedMonth}
        onAdd={onAddBudget}
        onEdit={onEditBudget}
        onDelete={onDeleteBudget}
      />

      <ContributionsView
        items={contributions}
        currency={currency}
        selectedMonth={selectedMonth}
        onAdd={onAddContribution}
        onEdit={onEditContribution}
        onToggleActive={onToggleContributionActive}
        onPayForMonth={onPayContributionForMonth}
        onDelete={onDeleteContribution}
      />

      <RecurringView
        items={recurring}
        currency={currency}
        selectedMonth={selectedMonth}
        onAdd={onAddRecurring}
        onEdit={onEditRecurring}
        onToggleActive={onToggleRecurringActive}
        onLogForMonth={onLogRecurringForMonth}
        onDelete={onDeleteRecurring}
      />

      {/* Custom Categories Manager */}
      <section className="space-y-4">
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Custom Categories
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add your own income or expense categories to use across quick logs, splits, and budgets.
            </p>
          </div>

          <form onSubmit={handleAddCategory} className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCatType(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    catType === t
                      ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <input
              type="text"
              maxLength={FIELD_LIMITS.CATEGORY_MAX}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g., Family Support, Side Hustle"
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />

            <button
              type="submit"
              disabled={savingCat || !catName.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </button>
          </form>
        </div>

        {customCategories.length > 0 && (
          <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y divide-slate-200/80 dark:divide-[#1F2735]">
            {customCategories.map((cat) => (
              <div key={cat.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>{cat.name}</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400 capitalize">
                    · {cat.type}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteCategory(cat.id)}
                  aria-label={`Delete ${cat.name}`}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
