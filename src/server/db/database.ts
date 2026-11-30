import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export function createDatabase(customPath?: string): Database.Database {
  const dbPath =
    customPath ??
    process.env.DB_PATH ??
    path.resolve(process.cwd(), 'data', 'vyapaarvoice.db');

  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  initializeSchema(db);
  return db;
}

export function initializeSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS business_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      merchant_name TEXT NOT NULL DEFAULT 'Sri Lakshmi General Store',
      language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'kn', 'ta', 'te')),
      voice_enabled INTEGER NOT NULL DEFAULT 1,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_normalized TEXT NOT NULL,
      phone TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_customers_name_norm ON customers(name_normalized);

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_normalized TEXT NOT NULL,
      aliases TEXT NOT NULL DEFAULT '[]',
      unit TEXT NOT NULL DEFAULT 'unit',
      current_stock REAL NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
      purchase_cost_paise INTEGER CHECK (purchase_cost_paise IS NULL OR purchase_cost_paise >= 0),
      selling_price_paise INTEGER CHECK (selling_price_paise IS NULL OR selling_price_paise >= 0),
      low_stock_threshold REAL NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_products_name_norm ON products(name_normalized);

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('cash_sale', 'upi_sale', 'credit_sale', 'expense', 'repayment', 'inventory_purchase')),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      customer_id INTEGER REFERENCES customers(id) ON DELETE RESTRICT,
      product_id INTEGER REFERENCES products(id) ON DELETE RESTRICT,
      quantity REAL CHECK (quantity IS NULL OR quantity > 0),
      unit TEXT,
      payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN ('cash', 'upi', 'credit', 'bank')),
      expense_category TEXT,
      description TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('voice', 'manual', 'demo')),
      idempotency_key TEXT UNIQUE,
      transaction_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
    CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
    CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_product ON transactions(product_id);

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'sale', 'adjustment', 'reversal')),
      quantity_delta REAL NOT NULL,
      stock_after REAL NOT NULL CHECK (stock_after >= 0),
      unit_cost_paise INTEGER,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inv_movements_product ON inventory_movements(product_id);

    CREATE TABLE IF NOT EXISTS transaction_audit_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('create', 'update', 'soft_delete', 'restore')),
      before_json TEXT,
      after_json TEXT,
      actor TEXT NOT NULL DEFAULT 'merchant',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_tx ON transaction_audit_history(transaction_id);
  `);
}
