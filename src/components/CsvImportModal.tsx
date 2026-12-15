import React, { useEffect, useMemo, useState } from 'react';
import { Upload, X } from 'lucide-react';
import {
  ACCOUNTS,
  CurrencyCode,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  formatMoney,
  INCOME_CATEGORIES,
} from '../types';
import { TransactionInput } from '../services/financeService';

interface CsvImportModalProps {
  currency: CurrencyCode;
  accountNames: string[];
  expenseCategories: string[];
  incomeCategories: string[];
  onClose: () => void;
  onImport: (rows: TransactionInput[]) => Promise<number>;
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && next === '\n') i++;
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }
  return rows;
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(trimmed)) {
    return trimmed;
  }
  // Support MM/DD/YYYY or DD/MM/YYYY if YYYY is 2026-2029
  const slashMatch = /^(\d{1,2})[/\-](\d{1,2})[/\-](202[6-9])$/.exec(trimmed);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    const y = slashMatch[3];
    const month = a <= 12 ? a : b <= 12 ? b : 1;
    const day = a <= 12 ? b : a;
    if (day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    const y = dt.getUTCFullYear();
    if (y >= 2026 && y <= 2029) {
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  return null;
}

function parseNumeric(raw: string): number {
  const cleaned = raw.replace(/[^0-9.\-]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  currency,
  accountNames,
  expenseCategories,
  incomeCategories,
  onClose,
  onImport,
}) => {
  const accountsList = accountNames.length > 0 ? accountNames : [...ACCOUNTS];
  const [defaultAccount, setDefaultAccount] = useState(accountsList[0]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);

  const [dateCol, setDateCol] = useState(0);
  const [descCol, setDescCol] = useState(1);
  const [amountCol, setAmountCol] = useState(2);
  const [categoryCol, setCategoryCol] = useState(-1);
  const [typeCol, setTypeCol] = useState(-1);
  const [accountCol, setAccountCol] = useState(-1);

  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const loadCsvText = (text: string) => {
    const matrix = parseCsvMatrix(text);
    if (matrix.length < 2) {
      setError('CSV needs at least a header row and 1 transaction row.');
      return;
    }
    const hdrs = matrix[0];
    setHeaders(hdrs);
    setRawRows(matrix.slice(1));
    setError(null);

    const findIdx = (patterns: RegExp[]) =>
      hdrs.findIndex((h) => patterns.some((p) => p.test(h.toLowerCase())));

    const dIdx = findIdx([/date/, /posted/, /time/]);
    const descIdx = findIdx([/desc/, /memo/, /merchant/, /payee/, /detail/, /title/]);
    const amtIdx = findIdx([/amount/, /value/, /total/, /sum/]);
    const catIdx = findIdx([/category/, /group/]);
    const typIdx = findIdx([/type/, /direction/, /kind/]);
    const accIdx = findIdx([/account/, /wallet/, /card/]);

    setDateCol(dIdx >= 0 ? dIdx : 0);
    setDescCol(descIdx >= 0 ? descIdx : Math.min(1, hdrs.length - 1));
    setAmountCol(amtIdx >= 0 ? amtIdx : Math.min(2, hdrs.length - 1));
    setCategoryCol(catIdx);
    setTypeCol(typIdx);
    setAccountCol(accIdx);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => loadCsvText(String(reader.result ?? ''));
    reader.readAsText(file);
  };

  const parsedTransactions = useMemo<TransactionInput[]>(() => {
    if (rawRows.length === 0) return [];
    const results: TransactionInput[] = [];
    for (const row of rawRows) {
      const dateStr = normalizeDate(row[dateCol] ?? '') ?? '2027-01-15';
      const desc = (row[descCol] ?? '').trim().slice(0, FIELD_LIMITS.DESCRIPTION_MAX);
      const rawAmt = parseNumeric(row[amountCol] ?? '');
      if (!desc || !Number.isFinite(rawAmt) || rawAmt === 0) continue;

      let type: 'income' | 'expense' = rawAmt > 0 ? 'income' : 'expense';
      if (typeCol >= 0 && row[typeCol]) {
        const tVal = row[typeCol].toLowerCase();
        if (tVal.includes('exp') || tVal.includes('debit') || tVal.includes('out')) {
          type = 'expense';
        } else if (tVal.includes('inc') || tVal.includes('credit') || tVal.includes('dep')) {
          type = 'income';
        }
      }

      const validCats = type === 'income' ? incomeCategories : expenseCategories;
      const defaultCat =
        type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
      const rawCat = categoryCol >= 0 ? (row[categoryCol] ?? '').trim() : '';
      const matchedCat =
        validCats.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ||
        (rawCat ? rawCat.slice(0, FIELD_LIMITS.CATEGORY_MAX) : defaultCat);

      const rawAcc = accountCol >= 0 ? (row[accountCol] ?? '').trim() : '';
      const account = rawAcc ? rawAcc.slice(0, FIELD_LIMITS.ACCOUNT_MAX) : defaultAccount;

      results.push({
        date: dateStr,
        description: desc,
        amount: Math.min(FIELD_LIMITS.AMOUNT_MAX, Math.abs(Math.round(rawAmt * 100) / 100)),
        type,
        category: matchedCat,
        account,
      });
    }
    return results;
  }, [
    rawRows,
    dateCol,
    descCol,
    amountCol,
    categoryCol,
    typeCol,
    accountCol,
    defaultAccount,
    expenseCategories,
    incomeCategories,
  ]);

  const handleImport = async () => {
    if (parsedTransactions.length === 0) {
      setError('No valid rows found to import.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      await onImport(parsedTransactions);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import CSV rows.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#10141B] border border-slate-200 dark:border-[#1F2735] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1F2735] flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Import Bank Statement CSV
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import"
            className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-slate-300 dark:border-[#2A3548] rounded-xl p-4 bg-slate-50/70 dark:bg-[#0B0E14]">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Choose a CSV bank or ledger export
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Negative amounts import as expenses; positive amounts as income (or map a Type column).
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Select CSV File
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={handleFileChange} />
            </label>
          </div>

          {headers.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300 block">Date Column</span>
                  <select
                    value={dateCol}
                    onChange={(e) => setDateCol(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300 block">Description Column</span>
                  <select
                    value={descCol}
                    onChange={(e) => setDescCol(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300 block">Amount Column</span>
                  <select
                    value={amountCol}
                    onChange={(e) => setAmountCol(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300 block">Type Column (Optional)</span>
                  <select
                    value={typeCol}
                    onChange={(e) => setTypeCol(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value={-1}>Infer from +/- sign</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300 block">Category Column</span>
                  <select
                    value={categoryCol}
                    onChange={(e) => setCategoryCol(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value={-1}>Default Category</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300 block">Fallback Wallet</span>
                  <select
                    value={defaultAccount}
                    onChange={(e) => setDefaultAccount(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {accountsList.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="border border-slate-200 dark:border-[#1F2735] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0B0E14] border-b border-slate-200 dark:border-[#1F2735] text-xs font-medium text-slate-600 dark:text-slate-300 flex justify-between">
                  <span>Preview ({parsedTransactions.length} valid entries ready)</span>
                  <span>Showing first 5 rows</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-[#1A212E] text-xs">
                  {parsedTransactions.slice(0, 5).map((tx, idx) => (
                    <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {tx.date} · {tx.category} · {tx.account}
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-medium shrink-0 ${
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, currency, true)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-[#1F2735] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || parsedTransactions.length === 0}
            onClick={() => void handleImport()}
            className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            {importing ? 'Importing...' : `Import ${parsedTransactions.length} Entries`}
          </button>
        </div>
      </div>
    </div>
  );
};
