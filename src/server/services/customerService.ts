import type Database from 'better-sqlite3';
import type { CustomerWithBalance, Transaction } from '../../shared/types.js';
import { AppError } from './errors.js';

interface CustomerRow {
  id: number;
  name: string;
  name_normalized: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  is_deleted: number;
  credit_total_paise: number;
  repayment_total_paise: number;
  last_transaction_date: string | null;
  transaction_count: number;
}

function mapCustomerRow(row: CustomerRow): CustomerWithBalance {
  const credit = Number(row.credit_total_paise || 0);
  const repayment = Number(row.repayment_total_paise || 0);
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isDeleted: Boolean(row.is_deleted),
    creditTotalPaise: credit,
    repaymentTotalPaise: repayment,
    outstandingBalancePaise: Math.max(0, credit - repayment),
    lastTransactionDate: row.last_transaction_date,
    transactionCount: Number(row.transaction_count || 0),
  };
}

const CUSTOMER_BALANCE_SELECT = `
  SELECT
    c.*,
    COALESCE(SUM(CASE WHEN t.type = 'credit_sale' AND t.is_deleted = 0 THEN t.amount_paise ELSE 0 END), 0) AS credit_total_paise,
    COALESCE(SUM(CASE WHEN t.type = 'repayment' AND t.is_deleted = 0 THEN t.amount_paise ELSE 0 END), 0) AS repayment_total_paise,
    MAX(CASE WHEN t.is_deleted = 0 AND t.type IN ('credit_sale', 'repayment') THEN t.transaction_date ELSE NULL END) AS last_transaction_date,
    COUNT(CASE WHEN t.is_deleted = 0 AND t.type IN ('credit_sale', 'repayment') THEN 1 ELSE NULL END) AS transaction_count
  FROM customers c
  LEFT JOIN transactions t ON t.customer_id = c.id
  WHERE c.is_deleted = 0
`;

export function listCustomers(
  db: Database.Database,
  search?: string
): CustomerWithBalance[] {
  let sql = CUSTOMER_BALANCE_SELECT;
  const params: unknown[] = [];

  if (search && search.trim()) {
    sql += ` AND (c.name_normalized LIKE ? OR COALESCE(c.phone, '') LIKE ?)`;
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term);
  }

  sql += ` GROUP BY c.id ORDER BY (credit_total_paise - repayment_total_paise) DESC, c.name ASC`;

  const rows = db.prepare(sql).all(...params) as CustomerRow[];
  return rows.map(mapCustomerRow);
}

export function getCustomerById(
  db: Database.Database,
  id: number
): CustomerWithBalance {
  const row = db
    .prepare(`${CUSTOMER_BALANCE_SELECT} AND c.id = ? GROUP BY c.id`)
    .get(id) as CustomerRow | undefined;

  if (!row) {
    throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  }
  return mapCustomerRow(row);
}

export function findCustomerByName(
  db: Database.Database,
  name: string
): CustomerWithBalance | null {
  const norm = name.trim().toLowerCase();
  if (!norm) return null;

  const exact = db
    .prepare(
      `${CUSTOMER_BALANCE_SELECT} AND c.name_normalized = ? GROUP BY c.id`
    )
    .get(norm) as CustomerRow | undefined;

  if (exact) return mapCustomerRow(exact);

  const partial = db
    .prepare(
      `${CUSTOMER_BALANCE_SELECT} AND c.name_normalized LIKE ? GROUP BY c.id LIMIT 1`
    )
    .get(`%${norm}%`) as CustomerRow | undefined;

  return partial ? mapCustomerRow(partial) : null;
}

export function sanitizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length >= 10 && digits.length <= 13) return digits;
  throw new AppError(
    'Phone number must be a valid 10-digit Indian mobile number',
    400,
    'INVALID_PHONE'
  );
}

export function createCustomer(
  db: Database.Database,
  input: { name: string; phone?: string | null; notes?: string | null }
): CustomerWithBalance {
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    throw new AppError(
      'Customer name must be at least 2 characters',
      400,
      'INVALID_CUSTOMER_NAME'
    );
  }

  const normalized = trimmedName.toLowerCase();
  const existing = db
    .prepare(
      'SELECT id FROM customers WHERE name_normalized = ? AND is_deleted = 0'
    )
    .get(normalized) as { id: number } | undefined;

  if (existing) {
    throw new AppError(
      `Customer "${trimmedName}" already exists`,
      409,
      'DUPLICATE_CUSTOMER'
    );
  }

  const phone = sanitizePhone(input.phone);
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO customers (name, name_normalized, phone, notes, created_at, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    )
    .run(trimmedName, normalized, phone, input.notes?.trim() || null, now, now);

  return getCustomerById(db, Number(res.lastInsertRowid));
}

export function getCustomerLedger(
  db: Database.Database,
  customerId: number
): {
  customer: CustomerWithBalance;
  creditTransactions: Transaction[];
  repaymentTransactions: Transaction[];
  allTransactions: Transaction[];
} {
  const customer = getCustomerById(db, customerId);
  const rows = db
    .prepare(
      `SELECT t.*, c.name AS customer_name, p.name AS product_name
       FROM transactions t
       LEFT JOIN customers c ON c.id = t.customer_id
       LEFT JOIN products p ON p.id = t.product_id
       WHERE t.customer_id = ? AND t.is_deleted = 0
       ORDER BY t.transaction_date DESC, t.id DESC`
    )
    .all(customerId) as Array<Record<string, unknown>>;

  const mapped: Transaction[] = rows.map((r) => ({
    id: Number(r.id),
    type: r.type as Transaction['type'],
    amountPaise: Number(r.amount_paise),
    customerId: r.customer_id ? Number(r.customer_id) : null,
    customerName: (r.customer_name as string) ?? null,
    productId: r.product_id ? Number(r.product_id) : null,
    productName: (r.product_name as string) ?? null,
    quantity: r.quantity !== null ? Number(r.quantity) : null,
    unit: (r.unit as string) ?? null,
    paymentMethod: (r.payment_method as Transaction['paymentMethod']) ?? null,
    expenseCategory: (r.expense_category as string) ?? null,
    description: String(r.description),
    source: r.source as Transaction['source'],
    idempotencyKey: (r.idempotency_key as string) ?? null,
    transactionDate: String(r.transaction_date),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    isDeleted: Boolean(r.is_deleted),
    deletedAt: (r.deleted_at as string) ?? null,
  }));

  return {
    customer,
    creditTransactions: mapped.filter((t) => t.type === 'credit_sale'),
    repaymentTransactions: mapped.filter((t) => t.type === 'repayment'),
    allTransactions: mapped,
  };
}
