import type Database from 'better-sqlite3';
import type { InventoryMovement, Product } from '../../shared/types.js';
import { AppError } from './errors.js';

interface ProductRow {
  id: number;
  name: string;
  name_normalized: string;
  aliases: string;
  unit: string;
  current_stock: number;
  purchase_cost_paise: number | null;
  selling_price_paise: number | null;
  low_stock_threshold: number;
  created_at: string;
  updated_at: string;
  is_deleted: number;
}

function computeStockStatus(
  stock: number,
  threshold: number
): Product['stockStatus'] {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= threshold) return 'low_stock';
  return 'in_stock';
}

function mapProductRow(row: ProductRow): Product {
  let aliases: string[] = [];
  try {
    aliases = JSON.parse(row.aliases || '[]');
  } catch {
    aliases = [];
  }

  const currentStock = Number(row.current_stock);
  const threshold = Number(row.low_stock_threshold);

  return {
    id: row.id,
    name: row.name,
    aliases,
    unit: row.unit,
    currentStock,
    purchaseCostPaise:
      row.purchase_cost_paise !== null ? Number(row.purchase_cost_paise) : null,
    sellingPricePaise:
      row.selling_price_paise !== null ? Number(row.selling_price_paise) : null,
    lowStockThreshold: threshold,
    stockStatus: computeStockStatus(currentStock, threshold),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isDeleted: Boolean(row.is_deleted),
  };
}

export function listProducts(db: Database.Database, search?: string): Product[] {
  let sql = `SELECT * FROM products WHERE is_deleted = 0`;
  const params: unknown[] = [];

  if (search && search.trim()) {
    sql += ` AND (name_normalized LIKE ? OR LOWER(aliases) LIKE ?)`;
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term);
  }

  sql += ` ORDER BY CASE WHEN current_stock <= low_stock_threshold THEN 0 ELSE 1 END, name ASC`;
  const rows = db.prepare(sql).all(...params) as ProductRow[];
  return rows.map(mapProductRow);
}

export function getProductById(db: Database.Database, id: number): Product {
  const row = db
    .prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0')
    .get(id) as ProductRow | undefined;

  if (!row) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  return mapProductRow(row);
}

export function createProduct(
  db: Database.Database,
  input: {
    name: string;
    unit?: string;
    currentStock?: number;
    purchaseCostPaise?: number | null;
    sellingPricePaise?: number | null;
    lowStockThreshold?: number;
    aliases?: string[];
  }
): Product {
  const name = input.name.trim();
  if (name.length < 2) {
    throw new AppError(
      'Product name must be at least 2 characters',
      400,
      'INVALID_PRODUCT_NAME'
    );
  }

  const normalized = name.toLowerCase();
  const existing = db
    .prepare(
      'SELECT id FROM products WHERE name_normalized = ? AND is_deleted = 0'
    )
    .get(normalized) as { id: number } | undefined;

  if (existing) {
    throw new AppError(
      `Product "${name}" already exists`,
      409,
      'DUPLICATE_PRODUCT'
    );
  }

  const stock = Number(input.currentStock ?? 0);
  const threshold = Number(input.lowStockThreshold ?? 5);
  if (!Number.isFinite(stock) || stock < 0) {
    throw new AppError(
      'Initial stock cannot be negative',
      400,
      'INVALID_STOCK'
    );
  }
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new AppError(
      'Low stock threshold cannot be negative',
      400,
      'INVALID_THRESHOLD'
    );
  }

  if (
    input.purchaseCostPaise !== undefined &&
    input.purchaseCostPaise !== null &&
    (!Number.isInteger(input.purchaseCostPaise) || input.purchaseCostPaise < 0)
  ) {
    throw new AppError('Purchase cost must be non-negative', 400, 'INVALID_COST');
  }
  if (
    input.sellingPricePaise !== undefined &&
    input.sellingPricePaise !== null &&
    (!Number.isInteger(input.sellingPricePaise) || input.sellingPricePaise < 0)
  ) {
    throw new AppError('Selling price must be non-negative', 400, 'INVALID_PRICE');
  }

  const now = new Date().toISOString();
  const unit = (input.unit || 'unit').trim();
  const aliases = JSON.stringify(
    (input.aliases || []).map((a) => a.trim().toLowerCase()).filter(Boolean)
  );

  const tx = db.transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO products (name, name_normalized, aliases, unit, current_stock, purchase_cost_paise, selling_price_paise, low_stock_threshold, created_at, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        name,
        normalized,
        aliases,
        unit,
        stock,
        input.purchaseCostPaise ?? null,
        input.sellingPricePaise ?? null,
        threshold,
        now,
        now
      );
    const productId = Number(res.lastInsertRowid);

    if (stock > 0) {
      db.prepare(
        `INSERT INTO inventory_movements (product_id, transaction_id, movement_type, quantity_delta, stock_after, unit_cost_paise, notes, created_at)
         VALUES (?, NULL, 'adjustment', ?, ?, ?, 'Opening stock', ?)`
      ).run(productId, stock, stock, input.purchaseCostPaise ?? null, now);
    }

    return productId;
  });

  return getProductById(db, tx());
}

export function updateProduct(
  db: Database.Database,
  id: number,
  input: {
    name?: string;
    unit?: string;
    purchaseCostPaise?: number | null;
    sellingPricePaise?: number | null;
    lowStockThreshold?: number;
    stockDelta?: number;
    newStock?: number;
    adjustmentNote?: string;
  }
): Product {
  const existing = getProductById(db, id);
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    let nextStock = existing.currentStock;
    let delta = 0;

    if (input.newStock !== undefined) {
      if (!Number.isFinite(input.newStock) || input.newStock < 0) {
        throw new AppError('Stock cannot be negative', 400, 'INVALID_STOCK');
      }
      delta = Number((input.newStock - existing.currentStock).toFixed(4));
      nextStock = Number(input.newStock.toFixed(4));
    } else if (input.stockDelta !== undefined) {
      if (!Number.isFinite(input.stockDelta)) {
        throw new AppError('Invalid stock adjustment', 400, 'INVALID_STOCK');
      }
      delta = Number(input.stockDelta.toFixed(4));
      nextStock = Number((existing.currentStock + delta).toFixed(4));
      if (nextStock < 0) {
        throw new AppError(
          `Insufficient stock for ${existing.name}. Current stock is ${existing.currentStock} ${existing.unit}.`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }
    }

    const nextName = input.name?.trim() || existing.name;
    const nextUnit = input.unit?.trim() || existing.unit;
    const nextThreshold =
      input.lowStockThreshold !== undefined
        ? input.lowStockThreshold
        : existing.lowStockThreshold;
    const nextPurchaseCost =
      input.purchaseCostPaise !== undefined
        ? input.purchaseCostPaise
        : existing.purchaseCostPaise;
    const nextSellingPrice =
      input.sellingPricePaise !== undefined
        ? input.sellingPricePaise
        : existing.sellingPricePaise;

    if (nextThreshold < 0) {
      throw new AppError(
        'Low stock threshold cannot be negative',
        400,
        'INVALID_THRESHOLD'
      );
    }

    db.prepare(
      `UPDATE products
       SET name = ?, name_normalized = ?, unit = ?, current_stock = ?,
           purchase_cost_paise = ?, selling_price_paise = ?, low_stock_threshold = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextName.toLowerCase(),
      nextUnit,
      nextStock,
      nextPurchaseCost,
      nextSellingPrice,
      nextThreshold,
      now,
      id
    );

    if (delta !== 0) {
      db.prepare(
        `INSERT INTO inventory_movements (product_id, transaction_id, movement_type, quantity_delta, stock_after, unit_cost_paise, notes, created_at)
         VALUES (?, NULL, 'adjustment', ?, ?, ?, ?, ?)`
      ).run(
        id,
        delta,
        nextStock,
        nextPurchaseCost,
        input.adjustmentNote?.trim() || 'Manual stock adjustment',
        now
      );
    }
  });

  tx();
  return getProductById(db, id);
}

export function listInventoryMovements(
  db: Database.Database,
  productId?: number
): InventoryMovement[] {
  let sql = `
    SELECT m.*, p.name AS product_name
    FROM inventory_movements m
    JOIN products p ON p.id = m.product_id
  `;
  const params: unknown[] = [];
  if (productId) {
    sql += ` WHERE m.product_id = ?`;
    params.push(productId);
  }
  sql += ` ORDER BY m.created_at DESC, m.id DESC LIMIT 100`;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    productId: Number(r.product_id),
    productName: String(r.product_name),
    transactionId: r.transaction_id ? Number(r.transaction_id) : null,
    movementType: r.movement_type as InventoryMovement['movementType'],
    quantityDelta: Number(r.quantity_delta),
    stockAfter: Number(r.stock_after),
    unitCostPaise:
      r.unit_cost_paise !== null ? Number(r.unit_cost_paise) : null,
    notes: (r.notes as string) ?? null,
    createdAt: String(r.created_at),
  }));
}
