import {
  Mic,
  TrendingUp,
  TrendingDown,
  Wallet,
  IndianRupee,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  Users,
  Package,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { formatINR, formatStock, paiseToRupees } from '@shared/currency';
import { TRANSACTION_TYPE_LABELS, TRANSLATIONS } from '@shared/i18n';
import type { DashboardSummary, LanguageCode, TransactionType } from '@shared/types';
import type { NavTab } from '../components/Layout';

interface DashboardPageProps {
  data: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  language: LanguageCode;
  onNavigate: (tab: NavTab) => void;
  onQuickAdd: (type: TransactionType) => void;
  onRefresh: () => void;
}

export function DashboardPage({
  data,
  loading,
  error,
  language,
  onNavigate,
  onQuickAdd,
  onRefresh,
}: DashboardPageProps) {
  const t = TRANSLATIONS[language] ?? TRANSLATIONS.en;

  if (loading && !data) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-28 rounded-2xl bg-white border border-slate-100" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-slate-100" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white border border-slate-100" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center border border-red-200">
        <p className="text-red-600 font-medium">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 rounded-xl bg-[#047857] px-4 py-2 text-sm font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const chartData = data.sevenDayChart.map((d) => ({
    label: d.label,
    Sales: paiseToRupees(d.salesPaise),
    Expenses: paiseToRupees(d.expensesPaise),
  }));

  return (
    <div className="space-y-6">
      {/* Greeting & Prominent Voice Hero */}
      <section className="rounded-3xl bg-[#064E3B] text-white p-5 sm:p-7 shadow-elevated flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-emerald-200 text-xs font-semibold uppercase tracking-wider">
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight">
            {t.greeting}, {data.merchantName}
          </h1>
          <p className="mt-1 text-sm text-emerald-100/90">
            {t.tagline}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('voice')}
          className="flex items-center justify-center gap-3 rounded-2xl bg-white text-[#064E3B] px-5 py-3.5 text-sm font-bold shadow-md hover:bg-emerald-50 transition shrink-0"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#047857] text-white">
            <Mic className="h-4.5 w-4.5" />
          </span>
          <div className="text-left">
            <div className="leading-tight">{t.speakToVyapaarVoice}</div>
            <div className="text-[11px] font-medium text-emerald-700">
              {t.tapToSpeak}
            </div>
          </div>
        </button>
      </section>

      {/* Primary Financial KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        <KpiCard
          title={t.todaySales}
          value={formatINR(data.todaySalesPaise)}
          subtitle={`Cash ${formatINR(data.todayCashSalesPaise)} • UPI ${formatINR(data.todayUpiSalesPaise)}`}
          icon={TrendingUp}
          tone="emerald"
        />
        <KpiCard
          title={t.todayExpenses}
          value={formatINR(data.todayExpensesPaise)}
          subtitle={
            data.todayPurchasesPaise > 0
              ? `Stock bought: ${formatINR(data.todayPurchasesPaise)}`
              : 'Operating expenses today'
          }
          icon={TrendingDown}
          tone="red"
        />
        <KpiCard
          title={t.outstandingCredit}
          value={formatINR(data.totalOutstandingPaise)}
          subtitle={`${data.customersWithOutstanding.length} customers pending`}
          icon={Users}
          tone="amber"
          onClick={() => onNavigate('customers')}
        />
        <KpiCard
          title={t.netCashFlow}
          value={formatINR(data.todayNetCashFlowPaise, { includeSign: true })}
          subtitle={`Cash+UPI+Repayments minus outflows`}
          icon={Wallet}
          tone={data.todayNetCashFlowPaise >= 0 ? 'emerald' : 'red'}
        />
        <div className="col-span-2 lg:col-span-1 rounded-2xl bg-white p-4 shadow-card border border-slate-100 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {t.estimatedProfit}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2">
            {data.profitAvailable && data.estimatedProfitPaise !== null ? (
              <>
                <div className="text-xl font-bold text-[#064E3B]">
                  {formatINR(data.estimatedProfitPaise)}
                </div>
                <p className="mt-1 text-[11px] text-emerald-700 leading-snug">
                  {data.profitCoveragePercent}% costed sales today
                </p>
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                  Unavailable
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 leading-snug">
                  {data.profitNote}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="rounded-2xl bg-white p-4 shadow-card border border-slate-100">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[#047857]" />
            {t.quickActions}
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onQuickAdd('cash_sale')}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/70 px-3 py-2.5 text-xs sm:text-sm font-semibold text-[#064E3B] hover:bg-emerald-100/70 transition"
          >
            <Plus className="h-4 w-4 text-[#047857]" />
            {t.addSale}
          </button>
          <button
            type="button"
            onClick={() => onQuickAdd('expense')}
            className="flex items-center justify-center gap-2 rounded-xl bg-red-50/80 border border-red-200/70 px-3 py-2.5 text-xs sm:text-sm font-semibold text-red-800 hover:bg-red-100/70 transition"
          >
            <Plus className="h-4 w-4 text-red-600" />
            {t.addExpense}
          </button>
          <button
            type="button"
            onClick={() => onQuickAdd('repayment')}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-50/80 border border-amber-200/70 px-3 py-2.5 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100/70 transition"
          >
            <Plus className="h-4 w-4 text-amber-600" />
            {t.recordRepayment}
          </button>
          <button
            type="button"
            onClick={() => onQuickAdd('inventory_purchase')}
            className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
          >
            <Plus className="h-4 w-4 text-slate-600" />
            {t.addStock}
          </button>
        </div>
      </section>

      {/* Chart + Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 7-Day Chart */}
        <section className="lg:col-span-2 rounded-2xl bg-white p-5 shadow-card border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                7-Day Sales vs Expenses
              </h2>
              <p className="text-xs text-slate-500">
                Calculated from stored daily records (values in ₹)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#047857] hover:underline flex items-center gap-1"
            >
              Full Reports
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  formatter={(value: number) => [`₹${value.toLocaleString('en-IN')}`, '']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Sales" fill="#047857" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Expenses" fill="#DC2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Low Stock & Customers Owing */}
        <div className="space-y-5">
          <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                {t.lowStockAlerts}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-semibold text-[#047857] hover:underline"
              >
                Inventory
              </button>
            </div>
            {data.lowStockProducts.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                All tracked items are well stocked.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.lowStockProducts.slice(0, 4).map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-red-50/60 border border-red-100 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 font-medium text-slate-800">
                      <Package className="h-3.5 w-3.5 text-red-600" />
                      {p.name}
                    </div>
                    <span className="font-bold text-red-700">
                      {formatStock(p.currentStock, p.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                {t.pendingPayments}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="text-xs font-semibold text-[#047857] hover:underline"
              >
                View Ledger
              </button>
            </div>
            {data.customersWithOutstanding.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No outstanding udhaar balances.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.customersWithOutstanding.slice(0, 4).map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-800">{c.name}</span>
                    <span className="font-bold text-amber-800">
                      {formatINR(c.outstandingBalancePaise)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Recent Transactions */}
      <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900">
            {t.recentTransactions}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-[#047857] hover:underline flex items-center gap-1"
          >
            All Transactions
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {data.recentTransactions.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-500">
            No transactions yet. Tap the microphone or Quick Actions to record your first entry.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.recentTransactions.map((tx) => {
              const isOutflow =
                tx.type === 'expense' || tx.type === 'inventory_purchase';
              const isCredit = tx.type === 'credit_sale';
              return (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {tx.description}
                      </span>
                      {tx.source === 'voice' && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                          Voice
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {TRANSACTION_TYPE_LABELS[tx.type]} •{' '}
                      {new Date(tx.transactionDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold shrink-0 ${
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
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
  onClick,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'emerald' | 'red' | 'amber';
  onClick?: () => void;
}) {
  const palette = {
    emerald: {
      badge: 'bg-emerald-50 text-[#047857]',
      value: 'text-[#064E3B]',
    },
    red: {
      badge: 'bg-red-50 text-red-600',
      value: 'text-red-700',
    },
    amber: {
      badge: 'bg-amber-50 text-amber-700',
      value: 'text-amber-800',
    },
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl bg-white p-4 shadow-card border border-slate-100 flex flex-col justify-between ${
        onClick ? 'cursor-pointer hover:border-amber-300 transition' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">{title}</span>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${palette.badge}`}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-2">
        <div className={`text-xl font-bold tracking-tight ${palette.value}`}>
          {value}
        </div>
        <p className="mt-1 text-[11px] text-slate-500 truncate">{subtitle}</p>
      </div>
    </div>
  );
}
