import React, { useCallback, useEffect, useState } from 'react';
import {
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  ShoppingCart,
  X,
} from 'lucide-react';
import { formatINR, formatStock, paiseToRupees, rupeesToPaise } from '@shared/currency';
import type { Product } from '@shared/types';
import { api } from '../lib/api';

interface InventoryPageProps {
  refreshTrigger: number;
  onRecordPurchase: () => void;
  onChanged: () => void;
}

export function InventoryPage({
  refreshTrigger,
  onRecordPurchase,
  onChanged,
}: InventoryPageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Add Product modal
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [stock, setStock] = useState('0');
  const [costRupees, setCostRupees] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [threshold, setThreshold] = useState('5');
  const [saving, setSaving] = useState(false);

  // Adjust Stock modal
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [newStockVal, setNewStockVal] = useState('');
  const [adjustNote, setAdjustNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getProducts(search || undefined);
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createProduct({
        name,
        unit,
        currentStock: Number(stock) || 0,
        purchaseCostPaise: costRupees ? rupeesToPaise(Number(costRupees)) : null,
        sellingPricePaise: priceRupees ? rupeesToPaise(Number(priceRupees)) : null,
        lowStockThreshold: Number(threshold) || 5,
      });
      setShowAdd(false);
      setName('');
      setStock('0');
      setCostRupees('');
      setPriceRupees('');
      onChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add product');
    } finally {
      setSaving(false);
    }
  }

  async function handleAdjustStock(e: React.FormEvent) {
    e.preventDefault();
    if (!adjusting) return;
    const val = Number(newStockVal);
    if (!Number.isFinite(val) || val < 0) {
      setError('Stock cannot be negative.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.updateProduct(adjusting.id, {
        newStock: val,
        adjustmentNote: adjustNote.trim() || 'Physical stock count adjustment',
      });
      setAdjusting(null);
      onChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust stock');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#064E3B]">
            Inventory & Stock
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Stock updates automatically when confirmed sales or purchases specify a product & quantity
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRecordPurchase}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#064E3B] hover:bg-emerald-100"
          >
            <ShoppingCart className="h-4 w-4" />
            Record Purchase
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#064E3B] shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products (e.g. Rice, Sugar, Oil)..."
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
          Loading inventory...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
          No products in inventory yet. Add a product or record an inventory purchase.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((p) => {
            const statusBadge =
              p.stockStatus === 'out_of_stock'
                ? { label: 'Out of Stock', cls: 'bg-red-100 text-red-800' }
                : p.stockStatus === 'low_stock'
                  ? { label: 'Low Stock', cls: 'bg-amber-100 text-amber-800' }
                  : { label: 'In Stock', cls: 'bg-emerald-100 text-[#047857]' };

            return (
              <div
                key={p.id}
                className="rounded-2xl bg-white p-5 shadow-card border border-slate-100 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                        <Package className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900">{p.name}</h3>
                        <p className="text-[11px] text-slate-500">
                          Low alert at ≤ {formatStock(p.lowStockThreshold, p.unit)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <div className="text-[10px] text-slate-500">Stock</div>
                      <div className="text-sm font-bold text-[#064E3B]">
                        {formatStock(p.currentStock, p.unit)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Cost / {p.unit}</div>
                      <div className="text-sm font-semibold text-slate-800">
                        {p.purchaseCostPaise !== null
                          ? formatINR(p.purchaseCostPaise)
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Sell / {p.unit}</div>
                      <div className="text-sm font-semibold text-slate-800">
                        {p.sellingPricePaise !== null
                          ? formatINR(p.sellingPricePaise)
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400">
                    {p.purchaseCostPaise && p.sellingPricePaise
                      ? `Margin: ₹${paiseToRupees(p.sellingPricePaise - p.purchaseCostPaise)}/${p.unit}`
                      : 'Add cost for profit tracking'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjusting(p);
                      setNewStockVal(String(p.currentStock));
                      setAdjustNote('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Adjust Stock
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Product Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-[#064E3B]">Add Product</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddProduct} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Toor Dal"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Unit *
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
                  >
                    <option value="kg">kg</option>
                    <option value="L">L (Litre)</option>
                    <option value="packet">packet</option>
                    <option value="piece">piece</option>
                    <option value="bag">bag</option>
                    <option value="dozen">dozen</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Opening Stock
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Low-Stock Alert At
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Purchase Cost (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={costRupees}
                    onChange={(e) => setCostRupees(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#047857] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#047857] px-5 py-2 text-sm font-semibold text-white hover:bg-[#064E3B]"
                >
                  {saving ? 'Saving...' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjusting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-[#064E3B]">
                Adjust Stock — {adjusting.name}
              </h2>
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAdjustStock} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  New Stock Quantity ({adjusting.unit})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newStockVal}
                  onChange={(e) => setNewStockVal(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base font-semibold focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Reason / Note
                </label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g. Physical count correction"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjusting(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#047857] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064E3B]"
                >
                  Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
