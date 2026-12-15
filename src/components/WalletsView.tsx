import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  formatMoney,
  Transaction,
  WALLET_TYPE_LABELS,
  WalletAccount,
  WalletAccountType,
} from '../types';

interface WalletsViewProps {
  accounts: WalletAccount[];
  transactions: Transaction[];
  currency: CurrencyCode;
  onAdd: (options?: { prefillName?: string; defaultType?: WalletAccountType }) => void;
  onEdit: (account: WalletAccount) => void;
  onDelete: (id: string) => Promise<void>;
  onTransfer: () => void;
}

export const WalletsView: React.FC<WalletsViewProps> = ({
  accounts,
  transactions,
  currency,
  onAdd,
  onEdit,
  onDelete,
  onTransfer,
}) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const flowByAccount = useMemo(() => {
    const map = new Map<string, { inflow: number; outflow: number; count: number }>();
    for (const tx of transactions) {
      const entry = map.get(tx.account) ?? { inflow: 0, outflow: 0, count: 0 };
      if (tx.type === 'income') entry.inflow += tx.amount;
      else entry.outflow += tx.amount;
      entry.count += 1;
      map.set(tx.account, entry);
    }
    return map;
  }, [transactions]);

  const enriched = useMemo(() => {
    return accounts.map((acc) => {
      const flow = flowByAccount.get(acc.name) ?? { inflow: 0, outflow: 0, count: 0 };
      const currentBalance = acc.openingBalance + flow.inflow - flow.outflow;
      return {
        ...acc,
        inflow: flow.inflow,
        outflow: flow.outflow,
        txCount: flow.count,
        currentBalance,
      };
    });
  }, [accounts, flowByAccount]);

  const untrackedAccountNames = useMemo(() => {
    const tracked = new Set(accounts.map((a) => a.name));
    return Array.from(flowByAccount.keys()).filter((name) => !tracked.has(name));
  }, [accounts, flowByAccount]);

  const totalAssets = enriched
    .filter((a) => a.currentBalance >= 0)
    .reduce((s, a) => s + a.currentBalance, 0);

  const totalCreditOwed = enriched
    .filter((a) => a.currentBalance < 0)
    .reduce((s, a) => s + Math.abs(a.currentBalance), 0);

  const netLiquid = totalAssets - totalCreditOwed;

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
      {/* Wallet Net Worth Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-[#1F2735]">
        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Net Wallet Balance
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {formatMoney(netLiquid, currency, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {accounts.length} tracked wallet(s)
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Positive Cash & Reserves
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatMoney(totalAssets, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Bank, mobile money, savings & cash
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Credit Card Balances
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {formatMoney(totalCreditOwed, currency)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAdd({ defaultType: 'mobile_money' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Mobile Money
            </button>
            <button
              type="button"
              onClick={() => onAdd({ defaultType: 'bank' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171D28] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Bank
            </button>
            <button
              type="button"
              onClick={onTransfer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171D28] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Transfer
            </button>
            <button
              type="button"
              onClick={() => onAdd()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
            >
              Other
            </button>
          </div>
        </div>
      </section>

      {untrackedAccountNames.length > 0 && (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Transactions reference untracked account(s):{' '}
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {untrackedAccountNames.join(', ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onAdd({
                prefillName: untrackedAccountNames[0],
                defaultType: untrackedAccountNames[0].toLowerCase().includes('mobile')
                  ? 'mobile_money'
                  : 'bank',
              })
            }
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] whitespace-nowrap shrink-0"
          >
            Track {untrackedAccountNames[0]}
          </button>
        </div>
      )}

      {enriched.length === 0 ? (
        <div className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-12 text-center">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No wallets configured yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Add your Mobile Money wallets (M-Pesa, Tigo Pesa, Airtel Money, HaloPesa) and Bank accounts with starting balances—every transaction will update them automatically.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onAdd({ defaultType: 'mobile_money' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Mobile Money
            </button>
            <button
              type="button"
              onClick={() => onAdd({ defaultType: 'bank' })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-200 dark:border-[#263042] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171D28] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Bank Account
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {enriched.map((acc) => {
            const netDelta = acc.inflow - acc.outflow;
            return (
              <div
                key={acc.id}
                className="bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {acc.name}
                    </h3>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <span>{WALLET_TYPE_LABELS[acc.accountType]}</span>
                      {acc.institution && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{acc.institution}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{acc.txCount} entries</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEdit(acc)}
                      aria-label={`Edit ${acc.name}`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === acc.id}
                      onClick={() => void handleDelete(acc.id)}
                      aria-label={`Delete ${acc.name}`}
                      className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Current Balance</div>
                  <div
                    className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
                      acc.currentBalance < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-50'
                    }`}
                  >
                    {formatMoney(acc.currentBalance, currency)}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-[#1B2230] grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">Opening</div>
                    <div className="mt-0.5 text-slate-800 dark:text-slate-200 font-medium">
                      {formatMoney(acc.openingBalance, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">2027 Inflow</div>
                    <div className="mt-0.5 text-emerald-700 dark:text-emerald-400 font-medium">
                      {formatMoney(acc.inflow, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">2027 Net</div>
                    <div
                      className={`mt-0.5 font-medium ${
                        netDelta >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatMoney(netDelta, currency, true)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
