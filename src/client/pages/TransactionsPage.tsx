import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  Pencil,
  Trash2,
  Eye,
  X,
} from 'lucide-react';
import { formatINR, paiseToRupees } from '@shared/currency';
import { TRANSACTION_TYPE_LABELS } from '@shared/i18n';
import type { Transaction, TransactionType } from '@shared/types';
import { api } from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface TransactionsPageProps {
  refreshTrigger: number;
  onAddTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onChanged: () => void;
}

export function TransactionsPage({
  refreshTrigger,
  onAddTransaction,
  onEditTransaction,
  onChanged,
}: TransactionsPageProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const startIso = startDate
        ? new Date(`${startDate}T00:00:00`).toISOString()
        : undefined;
      const endIso = endDate
        ? new Date(`${endDate}T23:59:59.999`).toISOString()
        : undefined;
      const res = await api.getTransactions({
        search: search || undefined,
        type: typeFilter,
        startDate: startIso,
        endDate: endIso,
      });
      setTransactions(res.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, startDate, endDate]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  async function handleConfirmDelete() {
    if (!deletingTx) return;
    setDeleting(true);
    try {
      await api.deleteTransaction(deletingTx.id);
      setDeletingTx(null);
      onChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setDeletingTx(null);
    } finally {
      setDeleting(false);
    }
  }

  function exportCsv() {
    const headers = [
      'ID',
      'Date',
      'Type',
      'Description',
      'Amount (INR)',
      'Customer',
      'Product',
      'Quantity',
      'Unit',
      'Payment Method',
      'Category',
      'Source',
    ];
    const escape = (v: unknown) => {
      const s = String(v ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = transactions.map((t) => [
      t.id,
      t.transactionDate,
      TRANSACTION_TYPE_LABELS[t.type],
      t.description,
      paiseToRupees(t.amountPaise).toFixed(2),
      t.customerName ?? '',
      t.productName ?? '',
      t.quantity ?? '',
      t.unit ?? '',
      t.paymentMethod ?? '',
      t.expenseCategory ?? '',
      t.source,
    ]);
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyapaarvoice-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#064E3B]">
            Transactions
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Search, filter, audit, edit or export all store transactions
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={exportCsv}
            disabled={transactions.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAddTransaction}
            className="flex items-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#064E3B] shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 shadow-card border border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, item, note..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by transaction type"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#047857] focus:outline-none"
        >
          <option value="all">All Transaction Types</option>
          {(Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]).map((k) => (
            <option key={k} value={k}>
              {TRANSACTION_TYPE_LABELS[k]}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Start date"
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-[#047857] focus:outline-none"
        />

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-[#047857] focus:outline-none"
          />
          {(search || typeFilter !== 'all' || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTypeFilter('all');
                setStartDate('');
                setEndDate('');
              }}
              className="text-xs font-semibold text-[#047857] hover:underline shrink-0"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* List */}
      <div className="rounded-2xl bg-white shadow-card border border-slate-100 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading transactions...
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching transactions found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.map((tx) => {
              const isOutflow =
                tx.type === 'expense' || tx.type === 'inventory_purchase';
              const isCredit = tx.type === 'credit_sale';
              return (
                <div
                  key={tx.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70 transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {tx.description}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isOutflow
                            ? 'bg-red-50 text-red-700'
                            : isCredit
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-[#047857]'
                        }`}
                      >
                        {TRANSACTION_TYPE_LABELS[tx.type]}
                      </span>
                      {tx.source === 'voice' && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          Voice
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        {new Date(tx.transactionDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {tx.customerName && <span>Customer: {tx.customerName}</span>}
                      {tx.productName && (
                        <span>
                          Item: {tx.quantity ?? ''} {tx.unit ?? ''} {tx.productName}
                        </span>
                      )}
                      {tx.expenseCategory && <span>Category: {tx.expenseCategory}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div
                      className={`text-base font-bold ${
                        isOutflow
                          ? 'text-red-600'
                          : isCredit
                            ? 'text-amber-700'
                            : 'text-[#047857]'
                      }`}
                    >
                      {isOutflow ? '-' : '+'}
                      {formatINR(tx.amountPaise)}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        aria-label="View details"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        aria-label="Edit transaction"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#047857]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTx(tx)}
                        aria-label="Delete transaction"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Transaction Details Drawer/Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-[#064E3B]">
                Transaction #{selectedTx.id}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <DetailRow label="Type" value={TRANSACTION_TYPE_LABELS[selectedTx.type]} />
              <DetailRow label="Amount" value={formatINR(selectedTx.amountPaise)} />
              <DetailRow label="Description" value={selectedTx.description} />
              <DetailRow
                label="Date"
                value={new Date(selectedTx.transactionDate).toLocaleString('en-IN')}
              />
              <DetailRow label="Customer" value={selectedTx.customerName || '—'} />
              <DetailRow
                label="Product"
                value={
                  selectedTx.productName
                    ? `${selectedTx.quantity ?? ''} ${selectedTx.unit ?? ''} ${selectedTx.productName}`.trim()
                    : '—'
                }
              />
              <DetailRow label="Payment Method" value={selectedTx.paymentMethod || '—'} />
              <DetailRow label="Category" value={selectedTx.expenseCategory || '—'} />
              <DetailRow label="Entry Source" value={selectedTx.source} />
            </dl>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingTx)}
        variant="danger"
        title="Delete Transaction?"
        description={
          deletingTx
            ? `This will soft-delete "${deletingTx.description}" (${formatINR(deletingTx.amountPaise)}) and reverse any linked stock or ledger impact. Audit history is preserved.`
            : ''
        }
        confirmLabel="Delete Transaction"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingTx(null)}
      />
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-50 pb-1.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-semibold text-slate-900 text-right">{value}</dd>
    </div>
  );
}
