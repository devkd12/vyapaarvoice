import type Database from 'better-sqlite3';
import type {
  DailyChartPoint,
  DashboardSummary,
  LanguageCode,
  ReportSummary,
} from '../../shared/types.js';
import { listCustomers } from './customerService.js';
import { listProducts } from './productService.js';
import { listTransactions } from './transactionService.js';
import { getSettings } from './settingsService.js';

export function toLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDayStartEndIso(dateKey: string): { startIso: string; endIso: string } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d, 23, 59, 59, 999);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

interface RawTxForAnalytics {
  id: number;
  type: string;
  amount_paise: number;
  product_id: number | null;
  quantity: number | null;
  payment_method: string | null;
  expense_category: string | null;
  transaction_date: string;
  purchase_cost_paise: number | null;
}

function queryTransactionsWithCost(
  db: Database.Database,
  startIso: string,
  endIso: string
): RawTxForAnalytics[] {
  return db
    .prepare(
      `SELECT t.id, t.type, t.amount_paise, t.product_id, t.quantity,
              t.payment_method, t.expense_category, t.transaction_date,
              p.purchase_cost_paise
       FROM transactions t
       LEFT JOIN products p ON p.id = t.product_id
       WHERE t.is_deleted = 0
         AND t.transaction_date >= ?
         AND t.transaction_date <= ?
       ORDER BY t.transaction_date ASC`
    )
    .all(startIso, endIso) as RawTxForAnalytics[];
}

function computePeriodAggregates(rows: RawTxForAnalytics[]) {
  let cashSalesPaise = 0;
  let upiSalesPaise = 0;
  let creditSalesPaise = 0;
  let repaymentsPaise = 0;
  let expensesPaise = 0;
  let purchasesPaise = 0;
  let costedSalesPaise = 0;
  let cogsPaise = 0;

  for (const r of rows) {
    const amt = Number(r.amount_paise);
    switch (r.type) {
      case 'cash_sale':
        cashSalesPaise += amt;
        break;
      case 'upi_sale':
        upiSalesPaise += amt;
        break;
      case 'credit_sale':
        creditSalesPaise += amt;
        break;
      case 'repayment':
        repaymentsPaise += amt;
        break;
      case 'expense':
        expensesPaise += amt;
        break;
      case 'inventory_purchase':
        purchasesPaise += amt;
        break;
    }

    if (
      (r.type === 'cash_sale' || r.type === 'upi_sale' || r.type === 'credit_sale') &&
      r.product_id !== null &&
      r.quantity !== null &&
      r.quantity > 0 &&
      r.purchase_cost_paise !== null
    ) {
      costedSalesPaise += amt;
      cogsPaise += Math.round(Number(r.quantity) * Number(r.purchase_cost_paise));
    }
  }

  const totalSalesPaise = cashSalesPaise + upiSalesPaise + creditSalesPaise;
  // Repayments are NOT new sales; unpaid credit sales are NOT cash received
  const cashInflowPaise = cashSalesPaise + upiSalesPaise + repaymentsPaise;
  const cashOutflowPaise = expensesPaise + purchasesPaise;
  const netCashFlowPaise = cashInflowPaise - cashOutflowPaise;

  const profitCoveragePercent =
    totalSalesPaise > 0
      ? Math.round((costedSalesPaise / totalSalesPaise) * 100)
      : 0;

  const profitAvailable = totalSalesPaise > 0 && costedSalesPaise > 0 && profitCoveragePercent >= 30;
  const estimatedGrossProfitPaise = profitAvailable
    ? costedSalesPaise - cogsPaise
    : null;

  let profitNote = 'Calculated from sales linked to products with known purchase cost.';
  if (totalSalesPaise === 0) {
    profitNote = 'No sales recorded in this period yet.';
  } else if (!profitAvailable) {
    profitNote =
      profitCoveragePercent === 0
        ? 'Insufficient cost data — link products with purchase costs to estimate gross profit.'
        : `Only ${profitCoveragePercent}% of sales have product cost data (minimum 30% needed to estimate profit).`;
  } else if (profitCoveragePercent < 100) {
    profitNote = `Estimated across ${profitCoveragePercent}% of sales that include product purchase cost.`;
  }

  return {
    totalSalesPaise,
    cashSalesPaise,
    upiSalesPaise,
    creditSalesPaise,
    repaymentsPaise,
    expensesPaise,
    purchasesPaise,
    cashInflowPaise,
    cashOutflowPaise,
    netCashFlowPaise,
    costedSalesPaise,
    cogsPaise,
    estimatedGrossProfitPaise,
    profitAvailable,
    profitCoveragePercent,
    profitNote,
  };
}

function buildDailySeries(
  rows: RawTxForAnalytics[],
  startKey: string,
  endKey: string
): DailyChartPoint[] {
  const buckets = new Map<
    string,
    { salesPaise: number; expensesPaise: number; cashInflowPaise: number }
  >();

  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const endDate = new Date(ey, em - 1, ed);

  while (cursor <= endDate) {
    const key = toLocalDateKey(cursor);
    buckets.set(key, { salesPaise: 0, expensesPaise: 0, cashInflowPaise: 0 });
    cursor.setDate(cursor.getDate() + 1);
  }

  for (const r of rows) {
    const key = toLocalDateKey(r.transaction_date);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    const amt = Number(r.amount_paise);

    if (r.type === 'cash_sale' || r.type === 'upi_sale' || r.type === 'credit_sale') {
      bucket.salesPaise += amt;
    }
    if (r.type === 'cash_sale' || r.type === 'upi_sale' || r.type === 'repayment') {
      bucket.cashInflowPaise += amt;
    }
    if (r.type === 'expense') {
      bucket.expensesPaise += amt;
    }
  }

  const points: DailyChartPoint[] = [];
  for (const [dateKey, val] of buckets.entries()) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const label = dt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
    points.push({
      date: dateKey,
      label,
      salesPaise: val.salesPaise,
      expensesPaise: val.expensesPaise,
      cashInflowPaise: val.cashInflowPaise,
    });
  }

  return points;
}

export function getDashboardSummary(db: Database.Database): DashboardSummary {
  const settings = getSettings(db);
  const todayKey = toLocalDateKey(new Date());
  const { startIso: todayStart, endIso: todayEnd } = getDayStartEndIso(todayKey);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const sevenDayStartKey = toLocalDateKey(sevenDaysAgo);
  const { startIso: chartStart } = getDayStartEndIso(sevenDayStartKey);

  const todayRows = queryTransactionsWithCost(db, todayStart, todayEnd);
  const todayAgg = computePeriodAggregates(todayRows);

  const sevenDayRows = queryTransactionsWithCost(db, chartStart, todayEnd);
  const sevenDayChart = buildDailySeries(sevenDayRows, sevenDayStartKey, todayKey);

  const customers = listCustomers(db);
  const customersWithOutstanding = customers.filter(
    (c) => c.outstandingBalancePaise > 0
  );
  const totalOutstandingPaise = customersWithOutstanding.reduce(
    (sum, c) => sum + c.outstandingBalancePaise,
    0
  );

  const products = listProducts(db);
  const lowStockProducts = products.filter(
    (p) => p.stockStatus === 'low_stock' || p.stockStatus === 'out_of_stock'
  );

  const recentTransactions = listTransactions(db, { limit: 8 });

  return {
    merchantName: settings.merchantName,
    language: settings.language as LanguageCode,
    todaySalesPaise: todayAgg.totalSalesPaise,
    todayCashSalesPaise: todayAgg.cashSalesPaise,
    todayUpiSalesPaise: todayAgg.upiSalesPaise,
    todayCreditSalesPaise: todayAgg.creditSalesPaise,
    todayExpensesPaise: todayAgg.expensesPaise,
    todayPurchasesPaise: todayAgg.purchasesPaise,
    todayRepaymentsPaise: todayAgg.repaymentsPaise,
    todayNetCashFlowPaise: todayAgg.netCashFlowPaise,
    totalOutstandingPaise,
    estimatedProfitPaise: todayAgg.estimatedGrossProfitPaise,
    profitAvailable: todayAgg.profitAvailable,
    profitCoveragePercent: todayAgg.profitCoveragePercent,
    profitNote: todayAgg.profitNote,
    sevenDayChart,
    recentTransactions,
    lowStockProducts,
    customersWithOutstanding,
  };
}

export function getReportSummary(
  db: Database.Database,
  startDateKey?: string,
  endDateKey?: string
): ReportSummary {
  const todayKey = toLocalDateKey(new Date());
  const defaultStart = new Date();
  defaultStart.setDate(defaultStart.getDate() - 6);

  const startKey = startDateKey || toLocalDateKey(defaultStart);
  const endKey = endDateKey || todayKey;

  const { startIso } = getDayStartEndIso(startKey);
  const { endIso } = getDayStartEndIso(endKey);

  const rows = queryTransactionsWithCost(db, startIso, endIso);
  const agg = computePeriodAggregates(rows);
  const dailyBreakdown = buildDailySeries(rows, startKey, endKey);

  const customers = listCustomers(db);
  const totalOutstandingPaise = customers.reduce(
    (sum, c) => sum + c.outstandingBalancePaise,
    0
  );

  const catMap = new Map<string, number>();
  const payMap = new Map<string, { amountPaise: number; count: number }>();

  for (const r of rows) {
    const amt = Number(r.amount_paise);
    if (r.type === 'expense') {
      const cat = r.expense_category || 'General';
      catMap.set(cat, (catMap.get(cat) || 0) + amt);
    }
    if (r.type === 'cash_sale' || r.type === 'upi_sale' || r.type === 'credit_sale') {
      const method =
        r.type === 'cash_sale'
          ? 'Cash'
          : r.type === 'upi_sale'
            ? 'UPI'
            : 'Credit (Udhaar)';
      const cur = payMap.get(method) || { amountPaise: 0, count: 0 };
      cur.amountPaise += amt;
      cur.count += 1;
      payMap.set(method, cur);
    }
  }

  const expenseByCategory = Array.from(catMap.entries())
    .map(([category, amountPaise]) => ({ category, amountPaise }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const paymentBreakdown = Array.from(payMap.entries()).map(
    ([method, stats]) => ({
      method,
      amountPaise: stats.amountPaise,
      count: stats.count,
    })
  );

  return {
    startDate: startKey,
    endDate: endKey,
    totalSalesPaise: agg.totalSalesPaise,
    cashSalesPaise: agg.cashSalesPaise,
    upiSalesPaise: agg.upiSalesPaise,
    creditSalesPaise: agg.creditSalesPaise,
    repaymentsPaise: agg.repaymentsPaise,
    expensesPaise: agg.expensesPaise,
    purchasesPaise: agg.purchasesPaise,
    cashInflowPaise: agg.cashInflowPaise,
    cashOutflowPaise: agg.cashOutflowPaise,
    netCashFlowPaise: agg.netCashFlowPaise,
    totalOutstandingPaise,
    estimatedGrossProfitPaise: agg.estimatedGrossProfitPaise,
    costedSalesPaise: agg.costedSalesPaise,
    cogsPaise: agg.cogsPaise,
    profitAvailable: agg.profitAvailable,
    profitCoveragePercent: agg.profitCoveragePercent,
    profitNote: agg.profitNote,
    dailyBreakdown,
    expenseByCategory,
    paymentBreakdown,
  };
}
