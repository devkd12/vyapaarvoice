import { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { formatINR, paiseToRupees } from '@shared/currency';
import type { ReportSummary } from '@shared/types';
import { api } from '../lib/api';

function dateKey(daysAgo = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const PIE_COLORS = ['#047857', '#0EA5E9', '#D97706'];

export function ReportsPage({ refreshTrigger }: { refreshTrigger: number }) {
  const [preset, setPreset] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>(
    'weekly'
  );
  const [startDate, setStartDate] = useState(() => dateKey(6));
  const [endDate, setEndDate] = useState(() => dateKey(0));
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (p: 'daily' | 'weekly' | 'monthly') => {
    setPreset(p);
    const today = dateKey(0);
    setEndDate(today);
    if (p === 'daily') {
      setStartDate(today);
    } else if (p === 'weekly') {
      setStartDate(dateKey(6));
    } else {
      setStartDate(dateKey(29));
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getReports(startDate, endDate);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const chartData =
    report?.dailyBreakdown.map((d) => ({
      label: d.label,
      Sales: paiseToRupees(d.salesPaise),
      Expenses: paiseToRupees(d.expensesPaise),
    })) ?? [];

  const paymentData =
    report?.paymentBreakdown.map((p) => ({
      name: p.method,
      value: paiseToRupees(p.amountPaise),
      count: p.count,
    })) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#064E3B]">
            Financial Reports
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Sales, expenses, cash flow, payment methods & gross profit summary
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => applyPreset(p)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition ${
                preset === p
                  ? 'bg-[#047857] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Date Range */}
      <div className="rounded-2xl bg-white p-4 shadow-card border border-slate-100 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-slate-500 uppercase">
          Date Range:
        </span>
        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setPreset('custom');
            setStartDate(e.target.value);
          }}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
        />
        <span className="text-slate-400">to</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setPreset('custom');
            setEndDate(e.target.value);
          }}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
          Calculating report...
        </div>
      ) : report ? (
        <>
          {/* Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryCard
              title="Total Sales"
              value={formatINR(report.totalSalesPaise)}
              sub={`Cash ${formatINR(report.cashSalesPaise)} • UPI ${formatINR(report.upiSalesPaise)}`}
              tone="emerald"
            />
            <SummaryCard
              title="Expenses & Purchases"
              value={formatINR(report.expensesPaise + report.purchasesPaise)}
              sub={`Expenses ${formatINR(report.expensesPaise)} • Stock ${formatINR(report.purchasesPaise)}`}
              tone="red"
            />
            <SummaryCard
              title="Net Cash Flow"
              value={formatINR(report.netCashFlowPaise, { includeSign: true })}
              sub={`Inflow ${formatINR(report.cashInflowPaise)} vs Outflow ${formatINR(report.cashOutflowPaise)}`}
              tone={report.netCashFlowPaise >= 0 ? 'emerald' : 'red'}
            />
            <SummaryCard
              title="Estimated Gross Profit"
              value={
                report.profitAvailable && report.estimatedGrossProfitPaise !== null
                  ? formatINR(report.estimatedGrossProfitPaise)
                  : 'Insufficient Data'
              }
              sub={report.profitNote}
              tone="amber"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Bar Chart */}
            <section className="lg:col-span-2 rounded-2xl bg-white p-5 shadow-card border border-slate-100">
              <h2 className="text-base font-bold text-slate-900 mb-3">
                Sales vs Expenses Trend
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip
                      formatter={(val: number) => [`₹${val.toLocaleString('en-IN')}`, '']}
                    />
                    <Bar dataKey="Sales" fill="#047857" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Expenses" fill="#DC2626" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Payment Method Breakdown */}
            <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
              <h2 className="text-base font-bold text-slate-900 mb-3">
                Payment Breakdown
              </h2>
              {paymentData.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No sales in selected date range.
                </p>
              ) : (
                <>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={40}
                          outerRadius={68}
                          paddingAngle={3}
                        >
                          {paymentData.map((_, idx) => (
                            <Cell
                              key={idx}
                              fill={PIE_COLORS[idx % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: number) => `₹${val.toLocaleString('en-IN')}`}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-1.5 mt-2 text-xs">
                    {report.paymentBreakdown.map((p, idx) => (
                      <li key={p.method} className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                            }}
                          />
                          {p.method} ({p.count})
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatINR(p.amountPaise)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {/* Cash Flow & Outstanding Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
              <h2 className="text-sm font-bold text-slate-900 mb-3">
                Cash Flow Breakdown
              </h2>
              <dl className="space-y-2 text-sm">
                <Row label="Cash + UPI Sales Received" value={formatINR(report.cashSalesPaise + report.upiSalesPaise)} />
                <Row label="Customer Repayments Collected" value={formatINR(report.repaymentsPaise)} />
                <Row label="Credit Sales (Not Cash Inflow)" value={formatINR(report.creditSalesPaise)} muted />
                <Row label="Operating Expenses Paid" value={`-${formatINR(report.expensesPaise)}`} />
                <Row label="Inventory Purchases Paid" value={`-${formatINR(report.purchasesPaise)}`} />
                <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-[#064E3B]">
                  <span>Net Cash Flow</span>
                  <span>{formatINR(report.netCashFlowPaise, { includeSign: true })}</span>
                </div>
              </dl>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
              <h2 className="text-sm font-bold text-slate-900 mb-3">
                Expenses by Category & Credit Snapshot
              </h2>
              {report.expenseByCategory.length === 0 ? (
                <p className="text-xs text-slate-500">No expenses in this period.</p>
              ) : (
                <ul className="space-y-2 text-sm mb-4">
                  {report.expenseByCategory.map((e) => (
                    <li key={e.category} className="flex justify-between">
                      <span className="text-slate-600">{e.category}</span>
                      <span className="font-semibold text-red-700">
                        {formatINR(e.amountPaise)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between text-sm">
                <span className="font-medium text-amber-900">
                  Total Customer Outstanding (All-Time)
                </span>
                <span className="font-bold text-amber-900">
                  {formatINR(report.totalOutstandingPaise)}
                </span>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  sub,
  tone,
}: {
  title: string;
  value: string;
  sub: string;
  tone: 'emerald' | 'red' | 'amber';
}) {
  const textTone =
    tone === 'red'
      ? 'text-red-700'
      : tone === 'amber'
        ? 'text-amber-800'
        : 'text-[#064E3B]';
  return (
    <div className="rounded-2xl bg-white p-4 shadow-card border border-slate-100">
      <div className="text-xs font-semibold text-slate-500">{title}</div>
      <div className={`mt-1.5 text-xl font-bold ${textTone}`}>{value}</div>
      <div className="mt-1 text-[11px] text-slate-500 leading-snug">{sub}</div>
    </div>
  );
}

function Row({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className={`flex justify-between ${muted ? 'text-slate-400' : 'text-slate-700'}`}>
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}
