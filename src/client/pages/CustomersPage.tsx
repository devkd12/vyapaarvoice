import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  Phone,
  IndianRupee,
  MessageCircle,
  ExternalLink,
  X,
  ArrowLeft,
} from 'lucide-react';
import { formatINR } from '@shared/currency';
import { TRANSACTION_TYPE_LABELS } from '@shared/i18n';
import type { CustomerWithBalance, Transaction } from '@shared/types';
import { api } from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface CustomersPageProps {
  merchantName: string;
  refreshTrigger: number;
  onRecordRepayment: (customerId: number) => void;
  onChanged: () => void;
}

export function CustomersPage({
  merchantName,
  refreshTrigger,
  onRecordRepayment,
  onChanged,
}: CustomersPageProps) {
  const [customers, setCustomers] = useState<CustomerWithBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Add customer modal
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // Selected customer ledger
  const [ledgerData, setLedgerData] = useState<{
    customer: CustomerWithBalance;
    creditTransactions: Transaction[];
    repaymentTransactions: Transaction[];
    allTransactions: Transaction[];
  } | null>(null);

  // WhatsApp reminder confirmation dialog
  const [reminderTarget, setReminderTarget] = useState<{
    customer: CustomerWithBalance;
    message: string;
    waUrl: string | null;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCustomers(search || undefined);
      setCustomers(res.customers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  async function openLedger(id: number) {
    try {
      const data = await api.getCustomerLedger(id);
      setLedgerData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open ledger');
    }
  }

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    try {
      await api.createCustomer({
        name: newName,
        phone: newPhone.trim() || null,
        notes: newNotes.trim() || null,
      });
      setNewName('');
      setNewPhone('');
      setNewNotes('');
      setShowAdd(false);
      onChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add customer');
    } finally {
      setAdding(false);
    }
  }

  function prepareReminder(c: CustomerWithBalance) {
    const message = `Namaste ${c.name}, gentle reminder from ${merchantName}: your pending balance is ${formatINR(c.outstandingBalancePaise)}. Kindly clear it at your convenience. Thank you!`;
    const waUrl = c.phone
      ? `https://wa.me/91${c.phone}?text=${encodeURIComponent(message)}`
      : null;
    setReminderTarget({ customer: c, message, waUrl });
  }

  const totalOutstanding = customers.reduce(
    (sum, c) => sum + c.outstandingBalancePaise,
    0
  );

  if (ledgerData) {
    const { customer, creditTransactions, repaymentTransactions } = ledgerData;
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setLedgerData(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#047857] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Customers
        </button>

        <div className="rounded-2xl bg-white p-6 shadow-card border border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#064E3B]">{customer.name}</h1>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" />
                {customer.phone ? `+91 ${customer.phone}` : 'No phone saved'}
              </span>
              {customer.lastTransactionDate && (
                <span>
                  Last activity:{' '}
                  {new Date(customer.lastTransactionDate).toLocaleDateString('en-IN')}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-right">
              <div className="text-[11px] font-semibold text-amber-800 uppercase">
                Outstanding Balance
              </div>
              <div className="text-xl font-bold text-amber-900">
                {formatINR(customer.outstandingBalancePaise)}
              </div>
            </div>
            {customer.outstandingBalancePaise > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => onRecordRepayment(customer.id)}
                  className="rounded-xl bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064E3B]"
                >
                  Record Repayment
                </button>
                <button
                  type="button"
                  onClick={() => prepareReminder(customer)}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-[#064E3B] hover:bg-emerald-100"
                >
                  <MessageCircle className="h-4 w-4" />
                  Prepare Reminder
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
            <h2 className="text-sm font-bold text-amber-900 mb-3">
              Credit Sales History ({formatINR(customer.creditTotalPaise)})
            </h2>
            {creditTransactions.length === 0 ? (
              <p className="text-xs text-slate-500">No credit sales recorded.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {creditTransactions.map((t) => (
                  <li key={t.id} className="py-2.5 flex justify-between text-sm">
                    <div>
                      <div className="font-medium text-slate-800">{t.description}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(t.transactionDate).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <span className="font-bold text-amber-700">
                      +{formatINR(t.amountPaise)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
            <h2 className="text-sm font-bold text-[#064E3B] mb-3">
              Repayment History ({formatINR(customer.repaymentTotalPaise)})
            </h2>
            {repaymentTransactions.length === 0 ? (
              <p className="text-xs text-slate-500">No repayments recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {repaymentTransactions.map((t) => (
                  <li key={t.id} className="py-2.5 flex justify-between text-sm">
                    <div>
                      <div className="font-medium text-slate-800">{t.description}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(t.transactionDate).toLocaleDateString('en-IN')} •{' '}
                        {TRANSACTION_TYPE_LABELS[t.type]}
                      </div>
                    </div>
                    <span className="font-bold text-[#047857]">
                      -{formatINR(t.amountPaise)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <ReminderDialog
          target={reminderTarget}
          onClose={() => setReminderTarget(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#064E3B]">
            Customer Udhaar Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Total outstanding receivable:{' '}
            <span className="font-bold text-amber-800">
              {formatINR(totalOutstanding)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064E3B] shadow-sm"
        >
          <UserPlus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer by name or phone..."
          className="w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-[#047857] focus:outline-none shadow-card"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
          Loading customer ledger...
        </div>
      ) : customers.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
          No customers found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {customers.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl bg-white p-5 shadow-card border border-slate-100 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => void openLedger(c.id)}
                    className="text-base font-bold text-[#064E3B] hover:underline text-left"
                  >
                    {c.name}
                  </button>
                  <div className="mt-1 text-xs text-slate-500 flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5" />
                    {c.phone ? `+91 ${c.phone}` : 'No phone number'}
                  </div>
                  {c.lastTransactionDate && (
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Last tx:{' '}
                      {new Date(c.lastTransactionDate).toLocaleDateString('en-IN')}
                    </div>
                  )}
                </div>

                <div
                  className={`rounded-xl px-3 py-1.5 text-right ${
                    c.outstandingBalancePaise > 0
                      ? 'bg-amber-50 border border-amber-200'
                      : 'bg-emerald-50 border border-emerald-200'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    {c.outstandingBalancePaise > 0 ? 'Balance Due' : 'Settled'}
                  </div>
                  <div
                    className={`text-base font-bold ${
                      c.outstandingBalancePaise > 0
                        ? 'text-amber-800'
                        : 'text-[#047857]'
                    }`}
                  >
                    {formatINR(c.outstandingBalancePaise)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => void openLedger(c.id)}
                  className="font-semibold text-[#047857] hover:underline"
                >
                  View History ({c.transactionCount})
                </button>
                <div className="flex items-center gap-2">
                  {c.outstandingBalancePaise > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onRecordRepayment(c.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#047857] px-3 py-1.5 font-semibold text-white hover:bg-[#064E3B]"
                      >
                        <IndianRupee className="h-3.5 w-3.5" />
                        Repay
                      </button>
                      <button
                        type="button"
                        onClick={() => prepareReminder(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-[#064E3B] hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Remind
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Customer Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-[#064E3B]">Add Customer</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Mahesh"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                  Phone Number (Optional, for WhatsApp reminders)
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="10-digit mobile e.g. 9845012345"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional note"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="rounded-xl bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#064E3B]"
                >
                  {adding ? 'Adding...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReminderDialog
        target={reminderTarget}
        onClose={() => setReminderTarget(null)}
      />
    </div>
  );
}

function ReminderDialog({
  target,
  onClose,
}: {
  target: {
    customer: CustomerWithBalance;
    message: string;
    waUrl: string | null;
  } | null;
  onClose: () => void;
}) {
  if (!target) return null;

  return (
    <ConfirmDialog
      open={Boolean(target)}
      title={`WhatsApp Payment Reminder — ${target.customer.name}`}
      description={
        target.waUrl
          ? 'Review the message below. VyapaarVoice never sends WhatsApp messages automatically — clicking confirm will open WhatsApp in a new tab.'
          : 'No valid phone number is saved for this customer. You can copy the message below manually.'
      }
      confirmLabel={target.waUrl ? 'Open WhatsApp' : 'Copy & Close'}
      cancelLabel="Cancel"
      onConfirm={() => {
        if (target.waUrl) {
          window.open(target.waUrl, '_blank', 'noopener,noreferrer');
        } else if (navigator.clipboard) {
          void navigator.clipboard.writeText(target.message);
        }
        onClose();
      }}
      onCancel={onClose}
    >
      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs sm:text-sm text-slate-800">
        {target.message}
      </div>
      {target.waUrl && (
        <p className="mt-2 text-[11px] text-slate-500 flex items-center gap-1">
          <ExternalLink className="h-3 w-3" />
          Opens wa.me/91{target.customer.phone}
        </p>
      )}
    </ConfirmDialog>
  );
}
