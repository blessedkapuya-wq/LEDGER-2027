import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  ACCOUNTS,
  CurrencyCode,
  EXPENSE_CATEGORIES,
  formatDateLabel,
  formatMoney,
  INCOME_CATEGORIES,
  MonthFilter,
  MONTHS_2027,
  Transaction,
} from '../types';

interface TransactionsViewProps {
  transactions: Transaction[];
  expenseCategories: string[];
  incomeCategories: string[];
  accountNames: string[];
  currency: CurrencyCode;
  selectedMonth: MonthFilter;
  onAdd: () => void;
  onImportCsv: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  expenseCategories,
  incomeCategories,
  accountNames,
  currency,
  selectedMonth,
  onAdd,
  onImportCsv,
  onEdit,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const incomeCategoryOptions = useMemo(() => {
    const set = new Set<string>([
      ...INCOME_CATEGORIES,
      ...incomeCategories,
      ...transactions
        .filter((t) => t.type === 'income')
        .flatMap((t) =>
          t.splits && t.splits.length >= 2 ? t.splits.map((s) => s.category) : [t.category],
        ),
    ]);
    return Array.from(set).sort();
  }, [transactions, incomeCategories]);

  const expenseCategoryOptions = useMemo(() => {
    const set = new Set<string>([
      ...EXPENSE_CATEGORIES,
      ...expenseCategories,
      ...transactions
        .filter((t) => t.type === 'expense')
        .flatMap((t) =>
          t.splits && t.splits.length >= 2 ? t.splits.map((s) => s.category) : [t.category],
        ),
    ]);
    return Array.from(set).sort();
  }, [transactions, expenseCategories]);

  const allAccounts = useMemo(() => {
    const set = new Set<string>([
      ...ACCOUNTS,
      ...accountNames,
      ...transactions.map((t) => t.account),
    ]);
    return Array.from(set).sort();
  }, [transactions, accountNames]);

  const handleTypeFilterChange = (nextType: 'all' | 'income' | 'expense') => {
    setTypeFilter(nextType);
    if (categoryFilter !== 'all') {
      if (nextType === 'income' && !incomeCategoryOptions.includes(categoryFilter)) {
        setCategoryFilter('all');
      } else if (nextType === 'expense' && !expenseCategoryOptions.includes(categoryFilter)) {
        setCategoryFilter('all');
      }
    }
  };

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all') {
          const matchesCat =
            tx.category === categoryFilter ||
            (tx.splits?.some((s) => s.category === categoryFilter) ?? false);
          if (!matchesCat) return false;
        }
        if (accountFilter !== 'all' && tx.account !== accountFilter) return false;
        if (q) {
          const splitText = tx.splits?.map((s) => s.category).join(' ') ?? '';
          const haystack = `${tx.description} ${tx.category} ${splitText} ${tx.account} ${tx.notes ?? ''}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, typeFilter, categoryFilter, accountFilter, search]);

  const totalVisibleIn = visibleRows
    .filter((t) => t.type === 'income' && t.category !== 'Wallet Transfer')
    .reduce((s, t) => s + t.amount, 0);
  const totalVisibleOut = visibleRows
    .filter((t) => t.type === 'expense' && t.category !== 'Wallet Transfer')
    .reduce((s, t) => s + t.amount, 0);

  const handleExportCsv = () => {
    const headers = ['Date', 'Type', 'Description', 'Category', 'Account', 'Amount', 'Notes'];
    const escape = (val: string | number) => {
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };
    const rows = visibleRows.map((tx) => [
      tx.date,
      tx.type,
      tx.description,
      tx.splits && tx.splits.length >= 2
        ? tx.splits.map((s) => `${s.category} (${s.amount})`).join(' | ')
        : tx.category,
      tx.account,
      tx.type === 'income' ? tx.amount.toFixed(2) : (-tx.amount).toFixed(2),
      tx.notes ?? '',
    ]);
    const csvContent = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ledger-2027-${selectedMonth === 'all' ? 'full-year' : selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDeleteClick = async (id: string) => {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  const scopeLabel =
    selectedMonth === 'all'
      ? 'Full Year 2027'
      : `${MONTHS_2027.find((m) => m.key === selectedMonth)?.full ?? ''} 2027`;

  return (
    <div className="space-y-4">
      {/* Filter & Search Toolbar */}
      <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description, category, notes..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#161C26] rounded-lg">
            {(['all', 'income', 'expense'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeFilterChange(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                  typeFilter === t
                    ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            <option value="all">
              {typeFilter === 'income'
                ? 'All Income Categories'
                : typeFilter === 'expense'
                  ? 'All Expense Categories'
                  : 'All Categories'}
            </option>
            {typeFilter === 'income' &&
              incomeCategoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            {typeFilter === 'expense' &&
              expenseCategoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            {typeFilter === 'all' && (
              <>
                <optgroup label="Income Categories">
                  {incomeCategoryOptions.map((c) => (
                    <option key={`inc-${c}`} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Expense Categories">
                  {expenseCategoryOptions.map((c) => (
                    <option key={`exp-${c}`} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
              </>
            )}
          </select>

          <select
            aria-label="Filter by account"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            <option value="all">All Accounts</option>
            {allAccounts.map((acc) => (
              <option key={acc} value={acc}>
                {acc}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onImportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            disabled={visibleRows.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-2 text-xs text-slate-600 dark:text-slate-400">
        <span>
          Showing <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">{visibleRows.length}</span> entries · {scopeLabel}
        </span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">
            Inflow: {formatMoney(totalVisibleIn, currency)}
          </span>
          <span className="text-slate-700 dark:text-slate-300">
            Outflow: {formatMoney(totalVisibleOut, currency)}
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Net: {formatMoney(totalVisibleIn - totalVisibleOut, currency, true)}
          </span>
        </div>
      </div>

      {/* Ledger Data Grid */}
      <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl overflow-hidden">
        {visibleRows.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No matching transactions
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adjust your search filters, import a bank CSV, or log a new 2027 entry.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onImportCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Import CSV
              </button>
              <button
                type="button"
                onClick={onAdd}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Log Transaction
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-[#1F2735] bg-slate-50/70 dark:bg-[#0B0E14] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap">Account</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1A212E] text-sm">
                {visibleRows.map((tx) => {
                  const isSplit = tx.splits && tx.splits.length >= 2;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#151B24] transition-colors"
                    >
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                        {formatDateLabel(tx.date)}
                      </td>
                      <td className="py-2.5 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </div>
                        {tx.notes && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {tx.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {isSplit ? (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              Split · {tx.splits!.length} categories
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate max-w-[220px]">
                              {tx.splits!.map((s) => `${s.category}: ${formatMoney(s.amount, currency)}`).join(' · ')}
                            </div>
                          </div>
                        ) : (
                          <span className="whitespace-nowrap">{tx.category}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {tx.account}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, currency, true)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(tx)}
                            aria-label={`Edit ${tx.description}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === tx.id}
                            onClick={() => void handleDeleteClick(tx.id)}
                            aria-label={`Delete ${tx.description}`}
                            className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
