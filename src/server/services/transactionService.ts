import type Database from 'better-sqlite3';
import type {
  PaymentMethod,
  Transaction,
  TransactionType,
} from '../../shared/types.js';
import { formatINR } from '../../shared/currency.js';
import { AppError } from './errors.js';
import {
  createCustomer,
  findCustomerByName,
  getCustomerById,
} from './customerService.js';

export interface CreateTransactionInput {
  type: TransactionType;
  amountPaise: number;
  customerId?: number | null;
  customerName?: string | null;
  productId?: number | null;
  productName?: string | null;
  quantity?: number | null;
  unit?: string | null;
  paymentMethod?: PaymentMethod | null;
  expenseCategory?: string | null;
  description?: string;
  source?: 'voice' | 'manual' | 'demo';
  idempotencyKey?: string | null;
  transactionDate?: string;
}

export interface TransactionFilters {
  search?: string;
  type?: TransactionType | 'all';
  startDate?: string;
  endDate?: string;
  customerId?: number;
  limit?: number;
}

function mapTransactionRow(r: Record<string, unknown>): Transaction {
  return {
    id: Number(r.id),
    type: r.type as TransactionType,
    amountPaise: Number(r.amount_paise),
    customerId: r.customer_id !== null ? Number(r.customer_id) : null,
    customerName: (r.customer_name as string) ?? null,
    productId: r.product_id !== null ? Number(r.product_id) : null,
    productName: (r.product_name as string) ?? null,
    quantity: r.quantity !== null ? Number(r.quantity) : null,
    unit: (r.unit as string) ?? null,
    paymentMethod: (r.payment_method as PaymentMethod) ?? null,
    expenseCategory: (r.expense_category as string) ?? null,
    description: String(r.description),
    source: r.source as Transaction['source'],
    idempotencyKey: (r.idempotency_key as string) ?? null,
    transactionDate: String(r.transaction_date),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    isDeleted: Boolean(r.is_deleted),
    deletedAt: (r.deleted_at as string) ?? null,
  };
}

export function getTransactionById(
  db: Database.Database,
  id: number
): Transaction {
  const row = db
    .prepare(
      `SELECT t.*, c.name AS customer_name, p.name AS product_name
       FROM transactions t
       LEFT JOIN customers c ON c.id = t.customer_id
       LEFT JOIN products p ON p.id = t.product_id
       WHERE t.id = ? AND t.is_deleted = 0`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!row) {
    throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
  }
  return mapTransactionRow(row);
}

export function listTransactions(
  db: Database.Database,
  filters: TransactionFilters = {}
): Transaction[] {
  let sql = `
    SELECT t.*, c.name AS customer_name, p.name AS product_name
    FROM transactions t
    LEFT JOIN customers c ON c.id = t.customer_id
    LEFT JOIN products p ON p.id = t.product_id
    WHERE t.is_deleted = 0
  `;
  const params: unknown[] = [];

  if (filters.type && filters.type !== 'all') {
    sql += ` AND t.type = ?`;
    params.push(filters.type);
  }

  if (filters.customerId) {
    sql += ` AND t.customer_id = ?`;
    params.push(filters.customerId);
  }

  if (filters.startDate) {
    sql += ` AND t.transaction_date >= ?`;
    params.push(filters.startDate);
  }

  if (filters.endDate) {
    sql += ` AND t.transaction_date <= ?`;
    params.push(filters.endDate);
  }

  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim().toLowerCase()}%`;
    sql += ` AND (
      LOWER(t.description) LIKE ?
      OR LOWER(COALESCE(c.name, '')) LIKE ?
      OR LOWER(COALESCE(p.name, '')) LIKE ?
      OR LOWER(COALESCE(t.expense_category, '')) LIKE ?
    )`;
    params.push(term, term, term, term);
  }

  sql += ` ORDER BY t.transaction_date DESC, t.id DESC`;

  if (filters.limit && filters.limit > 0) {
    sql += ` LIMIT ?`;
    params.push(filters.limit);
  }

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(mapTransactionRow);
}

function defaultPaymentMethod(type: TransactionType, provided?: PaymentMethod | null): PaymentMethod | null {
  if (type === 'credit_sale') return 'credit';
  if (type === 'upi_sale') return 'upi';
  if (type === 'cash_sale') return 'cash';
  return provided ?? 'cash';
}

function defaultDescription(input: CreateTransactionInput, customerName: string | null, productName: string | null): string {
  if (input.description && input.description.trim()) {
    return input.description.trim();
  }
  const qtyText = input.quantity && input.unit ? `${input.quantity} ${input.unit} ` : '';
  switch (input.type) {
    case 'cash_sale':
      return productName ? `Sold ${qtyText}${productName} (Cash)` : 'Cash sale';
    case 'upi_sale':
      return productName ? `Sold ${qtyText}${productName} (UPI)` : 'UPI sale';
    case 'credit_sale':
      return `${customerName || 'Customer'} credit sale${productName ? ` (${qtyText}${productName})` : ''}`;
    case 'repayment':
      return `${customerName || 'Customer'} repayment`;
    case 'expense':
      return input.expenseCategory ? `${input.expenseCategory} expense` : 'Business expense';
    case 'inventory_purchase':
      return productName ? `Purchased ${qtyText}${productName}` : 'Inventory purchase';
  }
}

export function createTransaction(
  db: Database.Database,
  input: CreateTransactionInput
): { transaction: Transaction; duplicate: boolean } {
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new AppError(
      'Amount must be a positive value greater than ₹0',
      400,
      'INVALID_AMOUNT'
    );
  }

  if (input.quantity !== undefined && input.quantity !== null) {
    if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
      throw new AppError(
        'Quantity must be greater than zero',
        400,
        'INVALID_QUANTITY'
      );
    }
  }

  if (input.idempotencyKey) {
    const existing = db
      .prepare(
        `SELECT id FROM transactions WHERE idempotency_key = ? AND is_deleted = 0`
      )
      .get(input.idempotencyKey) as { id: number } | undefined;
    if (existing) {
      return {
        transaction: getTransactionById(db, existing.id),
        duplicate: true,
      };
    }
  }

  const now = new Date().toISOString();
  const txDate = input.transactionDate
    ? new Date(input.transactionDate).toISOString()
    : now;

  const resultId = db.transaction(() => {
    let resolvedCustomerId: number | null = input.customerId ?? null;
    let resolvedCustomerName: string | null = input.customerName?.trim() || null;

    if (input.type === 'credit_sale' || input.type === 'repayment') {
      if (resolvedCustomerId) {
        const c = getCustomerById(db, resolvedCustomerId);
        resolvedCustomerName = c.name;
      } else if (resolvedCustomerName) {
        const matched = findCustomerByName(db, resolvedCustomerName);
        if (matched) {
          resolvedCustomerId = matched.id;
          resolvedCustomerName = matched.name;
        } else if (input.type === 'credit_sale') {
          const created = createCustomer(db, { name: resolvedCustomerName });
          resolvedCustomerId = created.id;
          resolvedCustomerName = created.name;
        } else {
          throw new AppError(
            `Customer "${resolvedCustomerName}" was not found for repayment`,
            404,
            'CUSTOMER_NOT_FOUND'
          );
        }
      } else {
        throw new AppError(
          `Customer is required for ${input.type === 'credit_sale' ? 'credit sales' : 'repayments'}`,
          400,
          'CUSTOMER_REQUIRED'
        );
      }

      if (input.type === 'repayment' && resolvedCustomerId) {
        const cust = getCustomerById(db, resolvedCustomerId);
        if (cust.outstandingBalancePaise <= 0) {
          throw new AppError(
            `${cust.name} has no outstanding balance to repay`,
            400,
            'NO_OUTSTANDING_BALANCE'
          );
        }
        if (input.amountPaise > cust.outstandingBalancePaise) {
          throw new AppError(
            `Repayment of ${formatINR(input.amountPaise)} exceeds ${cust.name}'s outstanding balance of ${formatINR(cust.outstandingBalancePaise)}`,
            400,
            'EXCESSIVE_REPAYMENT'
          );
        }
      }
    } else if (resolvedCustomerId) {
      const c = getCustomerById(db, resolvedCustomerId);
      resolvedCustomerName = c.name;
    }

    // Resolve product if provided
    let resolvedProductId: number | null = input.productId ?? null;
    let resolvedProductName: string | null = input.productName?.trim() || null;
    let resolvedUnit: string | null = input.unit?.trim() || null;

    if (resolvedProductId) {
      const pRow = db
        .prepare('SELECT id, name, unit FROM products WHERE id = ? AND is_deleted = 0')
        .get(resolvedProductId) as { id: number; name: string; unit: string } | undefined;
      if (!pRow) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }
      resolvedProductName = pRow.name;
      resolvedUnit = resolvedUnit || pRow.unit;
    } else if (resolvedProductName) {
      const pRow = db
        .prepare('SELECT id, name, unit FROM products WHERE name_normalized = ? AND is_deleted = 0')
        .get(resolvedProductName.toLowerCase()) as
        | { id: number; name: string; unit: string }
        | undefined;
      if (pRow) {
        resolvedProductId = pRow.id;
        resolvedProductName = pRow.name;
        resolvedUnit = resolvedUnit || pRow.unit;
      } else if (input.type === 'inventory_purchase' && input.quantity && input.quantity > 0) {
        const unitCost = Math.round(input.amountPaise / input.quantity);
        const createdProd = db
          .prepare(
            `INSERT INTO products (name, name_normalized, aliases, unit, current_stock, purchase_cost_paise, selling_price_paise, low_stock_threshold, created_at, updated_at, is_deleted)
             VALUES (?, ?, '[]', ?, 0, ?, NULL, 5, ?, ?, 0)`
          )
          .run(
            resolvedProductName,
            resolvedProductName.toLowerCase(),
            resolvedUnit || 'unit',
            unitCost,
            now,
            now
          );
        resolvedProductId = Number(createdProd.lastInsertRowid);
        resolvedUnit = resolvedUnit || 'unit';
      }
    }

    const paymentMethod = defaultPaymentMethod(input.type, input.paymentMethod);
    const description = defaultDescription(
      input,
      resolvedCustomerName,
      resolvedProductName
    );
    const quantity = input.quantity ?? null;

    const insertRes = db
      .prepare(
        `INSERT INTO transactions (
          type, amount_paise, customer_id, product_id, quantity, unit,
          payment_method, expense_category, description, source, idempotency_key,
          transaction_date, created_at, updated_at, is_deleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        input.type,
        input.amountPaise,
        resolvedCustomerId,
        resolvedProductId,
        quantity,
        resolvedUnit,
        paymentMethod,
        input.expenseCategory?.trim() || null,
        description,
        input.source ?? 'manual',
        input.idempotencyKey ?? null,
        txDate,
        now,
        now
      );

    const txId = Number(insertRes.lastInsertRowid);

    // Update inventory ONLY if recognized product AND explicit quantity are provided
    if (resolvedProductId && quantity !== null && quantity > 0) {
      const prodRow = db
        .prepare('SELECT id, name, unit, current_stock FROM products WHERE id = ?')
        .get(resolvedProductId) as { id: number; name: string; unit: string; current_stock: number };

      if (input.type === 'inventory_purchase') {
        const newStock = Number((prodRow.current_stock + quantity).toFixed(4));
        const unitCost = Math.round(input.amountPaise / quantity);
        db.prepare(
          `UPDATE products SET current_stock = ?, purchase_cost_paise = ?, updated_at = ? WHERE id = ?`
        ).run(newStock, unitCost, now, resolvedProductId);

        db.prepare(
          `INSERT INTO inventory_movements (product_id, transaction_id, movement_type, quantity_delta, stock_after, unit_cost_paise, notes, created_at)
           VALUES (?, ?, 'purchase', ?, ?, ?, ?, ?)`
        ).run(resolvedProductId, txId, quantity, newStock, unitCost, description, now);
      } else if (
        input.type === 'cash_sale' ||
        input.type === 'upi_sale' ||
        input.type === 'credit_sale'
      ) {
        if (prodRow.current_stock < quantity) {
          throw new AppError(
            `Insufficient stock for ${prodRow.name}: available ${prodRow.current_stock} ${prodRow.unit}, requested ${quantity} ${resolvedUnit || prodRow.unit}`,
            400,
            'INSUFFICIENT_STOCK'
          );
        }
        const newStock = Number((prodRow.current_stock - quantity).toFixed(4));
        db.prepare(
          `UPDATE products SET current_stock = ?, updated_at = ? WHERE id = ?`
        ).run(newStock, now, resolvedProductId);

        db.prepare(
          `INSERT INTO inventory_movements (product_id, transaction_id, movement_type, quantity_delta, stock_after, unit_cost_paise, notes, created_at)
           VALUES (?, ?, 'sale', ?, ?, NULL, ?, ?)`
        ).run(resolvedProductId, txId, -quantity, newStock, description, now);
      }
    }

    const afterState = {
      id: txId,
      type: input.type,
      amountPaise: input.amountPaise,
      customerId: resolvedCustomerId,
      productId: resolvedProductId,
      quantity,
      description,
    };

    db.prepare(
      `INSERT INTO transaction_audit_history (transaction_id, action, before_json, after_json, actor, created_at)
       VALUES (?, 'create', NULL, ?, ?, ?)`
    ).run(txId, JSON.stringify(afterState), input.source === 'voice' ? 'voice' : 'merchant', now);

    return txId;
  })();

  return {
    transaction: getTransactionById(db, resultId),
    duplicate: false,
  };
}

export function updateTransaction(
  db: Database.Database,
  id: number,
  patch: {
    amountPaise?: number;
    description?: string;
    paymentMethod?: PaymentMethod | null;
    expenseCategory?: string | null;
    transactionDate?: string;
  }
): Transaction {
  const existing = getTransactionById(db, id);
  const now = new Date().toISOString();

  if (patch.amountPaise !== undefined) {
    if (!Number.isInteger(patch.amountPaise) || patch.amountPaise <= 0) {
      throw new AppError(
        'Amount must be a positive value greater than ₹0',
        400,
        'INVALID_AMOUNT'
      );
    }
  }

  db.transaction(() => {
    const nextAmount = patch.amountPaise ?? existing.amountPaise;

    // Enforce customer credit/repayment integrity on amount change
    if (existing.customerId && nextAmount !== existing.amountPaise) {
      const cust = getCustomerById(db, existing.customerId);
      if (existing.type === 'credit_sale') {
        const newCreditTotal = cust.creditTotalPaise - existing.amountPaise + nextAmount;
        if (newCreditTotal < cust.repaymentTotalPaise) {
          throw new AppError(
            `Cannot reduce credit sale below repayments already recorded (${formatINR(cust.repaymentTotalPaise)})`,
            400,
            'INVALID_BALANCE_UPDATE'
          );
        }
      } else if (existing.type === 'repayment') {
        const newRepaymentTotal = cust.repaymentTotalPaise - existing.amountPaise + nextAmount;
        if (newRepaymentTotal > cust.creditTotalPaise) {
          throw new AppError(
            `Updated repayment would exceed ${cust.name}'s total credit of ${formatINR(cust.creditTotalPaise)}`,
            400,
            'EXCESSIVE_REPAYMENT'
          );
        }
      }
    }

    const nextDescription = patch.description?.trim() || existing.description;
    const nextPaymentMethod =
      patch.paymentMethod !== undefined ? patch.paymentMethod : existing.paymentMethod;
    const nextCategory =
      patch.expenseCategory !== undefined ? patch.expenseCategory : existing.expenseCategory;
    const nextDate = patch.transactionDate
      ? new Date(patch.transactionDate).toISOString()
      : existing.transactionDate;

    db.prepare(
      `UPDATE transactions
       SET amount_paise = ?, description = ?, payment_method = ?, expense_category = ?, transaction_date = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextAmount,
      nextDescription,
      nextPaymentMethod,
      nextCategory,
      nextDate,
      now,
      id
    );

    db.prepare(
      `INSERT INTO transaction_audit_history (transaction_id, action, before_json, after_json, actor, created_at)
       VALUES (?, 'update', ?, ?, 'merchant', ?)`
    ).run(
      id,
      JSON.stringify(existing),
      JSON.stringify({
        ...existing,
        amountPaise: nextAmount,
        description: nextDescription,
        paymentMethod: nextPaymentMethod,
        expenseCategory: nextCategory,
        transactionDate: nextDate,
      }),
      now
    );
  })();

  return getTransactionById(db, id);
}

export function softDeleteTransaction(
  db: Database.Database,
  id: number
): { deletedId: number } {
  const existing = getTransactionById(db, id);
  const now = new Date().toISOString();

  db.transaction(() => {
    if (existing.type === 'credit_sale' && existing.customerId) {
      const cust = getCustomerById(db, existing.customerId);
      const remainingCredit = cust.creditTotalPaise - existing.amountPaise;
      if (remainingCredit < cust.repaymentTotalPaise) {
        throw new AppError(
          `Cannot delete this credit sale because ${cust.name} has already repaid ${formatINR(cust.repaymentTotalPaise)}`,
          400,
          'DELETE_WOULD_CAUSE_NEGATIVE_BALANCE'
        );
      }
    }

    // Reverse any inventory movement linked to this transaction
    if (existing.productId && existing.quantity && existing.quantity > 0) {
      const prod = db
        .prepare('SELECT id, name, unit, current_stock FROM products WHERE id = ?')
        .get(existing.productId) as
        | { id: number; name: string; unit: string; current_stock: number }
        | undefined;

      if (prod) {
        let reversalDelta = 0;
        if (existing.type === 'inventory_purchase') {
          reversalDelta = -existing.quantity;
        } else if (
          existing.type === 'cash_sale' ||
          existing.type === 'upi_sale' ||
          existing.type === 'credit_sale'
        ) {
          reversalDelta = existing.quantity;
        }

        if (reversalDelta !== 0) {
          const nextStock = Number((prod.current_stock + reversalDelta).toFixed(4));
          if (nextStock < 0) {
            throw new AppError(
              `Cannot delete purchase because ${prod.name} stock would become negative`,
              400,
              'INSUFFICIENT_STOCK_FOR_REVERSAL'
            );
          }
          db.prepare('UPDATE products SET current_stock = ?, updated_at = ? WHERE id = ?').run(
            nextStock,
            now,
            prod.id
          );
          db.prepare(
            `INSERT INTO inventory_movements (product_id, transaction_id, movement_type, quantity_delta, stock_after, unit_cost_paise, notes, created_at)
             VALUES (?, ?, 'reversal', ?, ?, NULL, ?, ?)`
          ).run(
            prod.id,
            existing.id,
            reversalDelta,
            nextStock,
            `Reversed deleted transaction #${existing.id}`,
            now
          );
        }
      }
    }

    db.prepare(
      `UPDATE transactions SET is_deleted = 1, deleted_at = ?, updated_at = ? WHERE id = ?`
    ).run(now, now, id);

    db.prepare(
      `INSERT INTO transaction_audit_history (transaction_id, action, before_json, after_json, actor, created_at)
       VALUES (?, 'soft_delete', ?, NULL, 'merchant', ?)`
    ).run(id, JSON.stringify(existing), now);
  })();

  return { deletedId: id };
}
