import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  CustomerWithBalance,
  Product,
  Transaction,
  TransactionType,
} from '@shared/types';
import { paiseToRupees, rupeesToPaise } from '@shared/currency';
import { TRANSACTION_TYPE_LABELS } from '@shared/i18n';
import { api } from '../lib/api';

interface TransactionModalProps {
  open: boolean;
  initialType?: TransactionType;
  editingTransaction?: Transaction | null;
  defaultCustomerId?: number | null;
  customers: CustomerWithBalance[];
  products: Product[];
  onClose: () => void;
  onSaved: () => void;
}

const EXPENSE_CATEGORIES = [
  'Electricity',
  'Rent',
  'Transport',
  'Salary',
  'Supplies',
  'Maintenance',
  'Phone & Internet',
  'General',
];

export function TransactionModal({
  open,
  initialType = 'cash_sale',
  editingTransaction = null,
  defaultCustomerId = null,
  customers,
  products,
  onClose,
  onSaved,
}: TransactionModalProps) {
  const isEditing = Boolean(editingTransaction);

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountRupees, setAmountRupees] = useState('');
  const [customerId, setCustomerId] = useState<string>('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [productId, setProductId] = useState<string>('');
  const [quantity, setQuantity] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('Electricity');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountRupees(String(paiseToRupees(editingTransaction.amountPaise)));
      setCustomerId(
        editingTransaction.customerId ? String(editingTransaction.customerId) : ''
      );
      setProductId(
        editingTransaction.productId ? String(editingTransaction.productId) : ''
      );
      setQuantity(
        editingTransaction.quantity !== null ? String(editingTransaction.quantity) : ''
      );
      setExpenseCategory(editingTransaction.expenseCategory || 'General');
      setDescription(editingTransaction.description);
      setDateStr(editingTransaction.transactionDate.slice(0, 10));
    } else {
      setType(initialType);
      setAmountRupees('');
      setCustomerId(defaultCustomerId ? String(defaultCustomerId) : '');
      setNewCustomerName('');
      setProductId('');
      setQuantity('');
      setExpenseCategory('Electricity');
      setDescription('');
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      setDateStr(`${yyyy}-${mm}-${dd}`);
    }
  }, [open, editingTransaction, initialType, defaultCustomerId]);

  if (!open) return null;

  const needsCustomer = type === 'credit_sale' || type === 'repayment';
  const supportsProduct =
    type === 'cash_sale' ||
    type === 'upi_sale' ||
    type === 'credit_sale' ||
    type === 'inventory_purchase';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const amt = parseFloat(amountRupees);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Please enter a valid positive amount in ₹.');
      return;
    }

    const amountPaise = rupeesToPaise(amt);

    setSaving(true);
    try {
      if (isEditing && editingTransaction) {
        await api.updateTransaction(editingTransaction.id, {
          amountPaise,
          description: description.trim() || undefined,
          expenseCategory: type === 'expense' ? expenseCategory : undefined,
          transactionDate: dateStr ? new Date(`${dateStr}T12:00:00`).toISOString() : undefined,
        });
      } else {
        const parsedQty = quantity.trim() ? parseFloat(quantity) : null;
        if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
          setError('Quantity must be greater than 0.');
          setSaving(false);
          return;
        }
        const selectedProd = products.find((p) => String(p.id) === productId);

        await api.createTransaction({
          type,
          amountPaise,
          customerId: customerId ? Number(customerId) : null,
          customerName: !customerId && newCustomerName.trim() ? newCustomerName.trim() : null,
          productId: selectedProd ? selectedProd.id : null,
          quantity: selectedProd && parsedQty ? parsedQty : null,
          unit: selectedProd ? selectedProd.unit : null,
          paymentMethod:
            type === 'upi_sale'
              ? 'upi'
              : type === 'credit_sale'
                ? 'credit'
                : 'cash',
          expenseCategory: type === 'expense' ? expenseCategory : null,
          description: description.trim() || undefined,
          source: 'manual',
          transactionDate: dateStr ? new Date(`${dateStr}T12:00:00`).toISOString() : undefined,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-elevated max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-lg font-bold text-[#064E3B]">
            {isEditing ? 'Edit Transaction' : 'New Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {!isEditing && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Transaction Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TransactionType)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#047857] focus:outline-none"
              >
                {(Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]).map(
                  (k) => (
                    <option key={k} value={k}>
                      {TRANSACTION_TYPE_LABELS[k]}
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="e.g. 500"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-[#047857] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#047857] focus:outline-none"
              />
            </div>
          </div>

          {!isEditing && needsCustomer && (
            <div className="space-y-3 rounded-xl bg-amber-50/70 border border-amber-200/70 p-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-amber-900 mb-1.5">
                  Select Customer *
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#047857] focus:outline-none"
                >
                  <option value="">-- Choose customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Due: ₹{paiseToRupees(c.outstandingBalancePaise)})
                    </option>
                  ))}
                </select>
              </div>
              {type === 'credit_sale' && !customerId && (
                <div>
                  <label className="block text-xs font-medium text-amber-900 mb-1">
                    Or enter new customer name
                  </label>
                  <input
                    type="text"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="e.g. Kiran"
                    className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#047857] focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {!isEditing && supportsProduct && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Product (Optional)
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#047857] focus:outline-none"
                >
                  <option value="">Amount only (no stock update)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.currentStock} {p.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Quantity {productId ? '*' : '(Optional)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required={Boolean(productId)}
                  disabled={!productId}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus:border-[#047857] focus:outline-none"
                />
              </div>
            </div>
          )}

          {type === 'expense' && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Expense Category
              </label>
              <select
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#047857] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Description / Notes
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Auto-filled if left blank"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#047857] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#047857] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#064E3B] transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Update' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
