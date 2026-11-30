import type Database from 'better-sqlite3';

function daysAgoIso(daysAgo: number, hour = 11, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function ensureInitialData(db: Database.Database): void {
  const row = db
    .prepare('SELECT id FROM business_settings WHERE id = 1')
    .get() as { id: number } | undefined;

  if (!row) {
    seedDemoBusiness(db, { preserveOnboarding: false });
  }
}

export function seedDemoBusiness(
  db: Database.Database,
  options?: { preserveOnboarding?: boolean; merchantName?: string; language?: string }
): void {
  const existingSettings = db
    .prepare('SELECT * FROM business_settings WHERE id = 1')
    .get() as
    | {
        merchant_name: string;
        language: string;
        voice_enabled: number;
        onboarding_completed: number;
      }
    | undefined;

  const now = new Date().toISOString();

  const run = db.transaction(() => {
    db.prepare('DELETE FROM transaction_audit_history').run();
    db.prepare('DELETE FROM inventory_movements').run();
    db.prepare('DELETE FROM transactions').run();
    db.prepare('DELETE FROM products').run();
    db.prepare('DELETE FROM customers').run();

    const merchantName =
      options?.merchantName ?? 'Sri Lakshmi General Store';
    const language = options?.language ?? existingSettings?.language ?? 'en';
    const voiceEnabled = existingSettings?.voice_enabled ?? 1;
    const onboardingCompleted = options?.preserveOnboarding
      ? (existingSettings?.onboarding_completed ?? 1)
      : 0;

    db.prepare(
      `INSERT INTO business_settings (id, merchant_name, language, voice_enabled, onboarding_completed, currency, updated_at)
       VALUES (1, ?, ?, ?, ?, 'INR', ?)
       ON CONFLICT(id) DO UPDATE SET
         merchant_name = excluded.merchant_name,
         language = excluded.language,
         voice_enabled = excluded.voice_enabled,
         onboarding_completed = excluded.onboarding_completed,
         updated_at = excluded.updated_at`
    ).run(merchantName, language, voiceEnabled, onboardingCompleted, now);

    // Seed Customers
    const insertCustomer = db.prepare(
      `INSERT INTO customers (name, name_normalized, phone, notes, created_at, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    );

    const rameshId = Number(
      insertCustomer.run('Ramesh', 'ramesh', '9845011223', 'Regular neighbourhood customer', daysAgoIso(15), now).lastInsertRowid
    );
    const sureshId = Number(
      insertCustomer.run('Suresh', 'suresh', '9845022334', 'Monthly kirana account', daysAgoIso(14), now).lastInsertRowid
    );
    const lakshmiId = Number(
      insertCustomer.run('Lakshmi', 'lakshmi', '9845033445', 'Usually pays via UPI', daysAgoIso(12), now).lastInsertRowid
    );
    const priyaId = Number(
      insertCustomer.run('Priya', 'priya', '9845044556', 'Weekly groceries account', daysAgoIso(10), now).lastInsertRowid
    );
    const manjunathId = Number(
      insertCustomer.run('Manjunath', 'manjunath', null, 'Local tea stall owner', daysAgoIso(9), now).lastInsertRowid
    );

    // Seed Products (with purchase cost & selling price in paise)
    const insertProduct = db.prepare(
      `INSERT INTO products (name, name_normalized, aliases, unit, current_stock, purchase_cost_paise, selling_price_paise, low_stock_threshold, created_at, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    );

    const riceId = Number(
      insertProduct.run('Rice', 'rice', JSON.stringify(['chawal', 'akki', 'sona masoori']), 'kg', 48, 5200, 6500, 15, daysAgoIso(14), now).lastInsertRowid
    );
    const sugarId = Number(
      insertProduct.run('Sugar', 'sugar', JSON.stringify(['cheeni', 'sakkare']), 'kg', 4, 3800, 4600, 8, daysAgoIso(14), now).lastInsertRowid
    ); // Low stock!
    const milkId = Number(
      insertProduct.run('Milk', 'milk', JSON.stringify(['doodh', 'haalu']), 'L', 22, 4800, 5600, 10, daysAgoIso(14), now).lastInsertRowid
    );
    const oilId = Number(
      insertProduct.run('Cooking Oil', 'cooking oil', JSON.stringify(['oil', 'tel', 'enne']), 'L', 16, 12500, 15000, 6, daysAgoIso(14), now).lastInsertRowid
    );
    const flourId = Number(
      insertProduct.run('Wheat Flour', 'wheat flour', JSON.stringify(['atta', 'godhi hittu']), 'kg', 25, 3600, 4500, 10, daysAgoIso(14), now).lastInsertRowid
    );
    const teaId = Number(
      insertProduct.run('Tea Powder', 'tea powder', JSON.stringify(['tea', 'chai patti', 'chaha pudi']), 'packet', 3, 9500, 12000, 5, daysAgoIso(14), now).lastInsertRowid
    ); // Low stock!

    const insertTx = db.prepare(
      `INSERT INTO transactions (
        type, amount_paise, customer_id, product_id, quantity, unit,
        payment_method, expense_category, description, source, idempotency_key,
        transaction_date, created_at, updated_at, is_deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', NULL, ?, ?, ?, 0)`
    );

    const insertAudit = db.prepare(
      `INSERT INTO transaction_audit_history (transaction_id, action, before_json, after_json, actor, created_at)
       VALUES (?, 'create', NULL, ?, 'system', ?)`
    );

    const insertMovement = db.prepare(
      `INSERT INTO inventory_movements (product_id, transaction_id, movement_type, quantity_delta, stock_after, unit_cost_paise, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const addDemoTx = (params: {
      type: string;
      amountPaise: number;
      customerId?: number | null;
      productId?: number | null;
      quantity?: number | null;
      unit?: string | null;
      paymentMethod?: string | null;
      expenseCategory?: string | null;
      description: string;
      date: string;
    }): number => {
      const res = insertTx.run(
        params.type,
        params.amountPaise,
        params.customerId ?? null,
        params.productId ?? null,
        params.quantity ?? null,
        params.unit ?? null,
        params.paymentMethod ?? null,
        params.expenseCategory ?? null,
        params.description,
        params.date,
        params.date,
        params.date
      );
      const txId = Number(res.lastInsertRowid);
      insertAudit.run(txId, JSON.stringify({ id: txId, ...params }), params.date);
      return txId;
    };

    // Initial stock purchase movement records
    insertMovement.run(riceId, null, 'adjustment', 48, 48, 5200, 'Opening demo stock', daysAgoIso(7, 8, 0));
    insertMovement.run(sugarId, null, 'adjustment', 4, 4, 3800, 'Opening demo stock', daysAgoIso(7, 8, 0));
    insertMovement.run(milkId, null, 'adjustment', 22, 22, 4800, 'Opening demo stock', daysAgoIso(7, 8, 0));
    insertMovement.run(oilId, null, 'adjustment', 16, 16, 12500, 'Opening demo stock', daysAgoIso(7, 8, 0));
    insertMovement.run(flourId, null, 'adjustment', 25, 25, 3600, 'Opening demo stock', daysAgoIso(7, 8, 0));
    insertMovement.run(teaId, null, 'adjustment', 3, 3, 9500, 'Opening demo stock', daysAgoIso(7, 8, 0));

    // 6 days ago
    addDemoTx({
      type: 'cash_sale',
      amountPaise: 65000,
      productId: riceId,
      quantity: 10,
      unit: 'kg',
      paymentMethod: 'cash',
      description: 'Sold 10 kg Rice (Cash)',
      date: daysAgoIso(6, 10, 15),
    });
    addDemoTx({
      type: 'credit_sale',
      amountPaise: 85000,
      customerId: rameshId,
      paymentMethod: 'credit',
      description: 'Ramesh monthly groceries (Credit)',
      date: daysAgoIso(6, 17, 20),
    });
    addDemoTx({
      type: 'expense',
      amountPaise: 45000,
      paymentMethod: 'cash',
      expenseCategory: 'Transport',
      description: 'Wholesale market auto delivery',
      date: daysAgoIso(6, 19, 0),
    });

    // 5 days ago
    addDemoTx({
      type: 'upi_sale',
      amountPaise: 90000,
      productId: oilId,
      quantity: 6,
      unit: 'L',
      paymentMethod: 'upi',
      description: 'Sold 6 L Cooking Oil (UPI)',
      date: daysAgoIso(5, 11, 30),
    });
    addDemoTx({
      type: 'credit_sale',
      amountPaise: 62000,
      customerId: sureshId,
      paymentMethod: 'credit',
      description: 'Suresh provisions on udhaar',
      date: daysAgoIso(5, 16, 10),
    });
    addDemoTx({
      type: 'repayment',
      amountPaise: 50000,
      customerId: rameshId,
      paymentMethod: 'cash',
      description: 'Ramesh partial udhaar repayment',
      date: daysAgoIso(5, 18, 45),
    });

    // 4 days ago
    addDemoTx({
      type: 'inventory_purchase',
      amountPaise: 156000,
      productId: riceId,
      quantity: 30,
      unit: 'kg',
      paymentMethod: 'cash',
      description: 'Purchased 30 kg Rice wholesale',
      date: daysAgoIso(4, 9, 30),
    });
    addDemoTx({
      type: 'cash_sale',
      amountPaise: 56000,
      productId: milkId,
      quantity: 10,
      unit: 'L',
      paymentMethod: 'cash',
      description: 'Morning milk counter sales (10 L)',
      date: daysAgoIso(4, 10, 0),
    });
    addDemoTx({
      type: 'credit_sale',
      amountPaise: 48000,
      customerId: priyaId,
      paymentMethod: 'credit',
      description: 'Priya household items (Credit)',
      date: daysAgoIso(4, 15, 25),
    });

    // 3 days ago
    addDemoTx({
      type: 'upi_sale',
      amountPaise: 72000,
      productId: flourId,
      quantity: 16,
      unit: 'kg',
      paymentMethod: 'upi',
      description: 'Sold 16 kg Wheat Flour via UPI',
      date: daysAgoIso(3, 12, 10),
    });
    addDemoTx({
      type: 'credit_sale',
      amountPaise: 35000,
      customerId: rameshId,
      paymentMethod: 'credit',
      description: 'Ramesh evening groceries (Credit)',
      date: daysAgoIso(3, 18, 5),
    }); // Ramesh now: 850 - 500 + 350 = ₹700 outstanding
    addDemoTx({
      type: 'expense',
      amountPaise: 120000,
      paymentMethod: 'upi',
      expenseCategory: 'Electricity',
      description: 'BESCOM shop electricity bill',
      date: daysAgoIso(3, 19, 15),
    });

    // 2 days ago
    addDemoTx({
      type: 'cash_sale',
      amountPaise: 46000,
      productId: sugarId,
      quantity: 10,
      unit: 'kg',
      paymentMethod: 'cash',
      description: 'Sold 10 kg Sugar (Cash)',
      date: daysAgoIso(2, 11, 0),
    });
    addDemoTx({
      type: 'credit_sale',
      amountPaise: 54000,
      customerId: manjunathId,
      paymentMethod: 'credit',
      description: 'Manjunath tea stall milk & tea supplies',
      date: daysAgoIso(2, 14, 30),
    });
    addDemoTx({
      type: 'credit_sale',
      amountPaise: 30000,
      customerId: lakshmiId,
      paymentMethod: 'credit',
      description: 'Lakshmi groceries on credit',
      date: daysAgoIso(2, 16, 40),
    });
    addDemoTx({
      type: 'repayment',
      amountPaise: 30000,
      customerId: lakshmiId,
      paymentMethod: 'upi',
      description: 'Lakshmi settled udhaar via UPI',
      date: daysAgoIso(2, 20, 0),
    }); // Lakshmi settled = ₹0

    // Yesterday
    addDemoTx({
      type: 'upi_sale',
      amountPaise: 60000,
      productId: teaId,
      quantity: 5,
      unit: 'packet',
      paymentMethod: 'upi',
      description: 'Sold 5 packets Tea Powder (UPI)',
      date: daysAgoIso(1, 10, 45),
    });
    addDemoTx({
      type: 'cash_sale',
      amountPaise: 84000,
      productId: milkId,
      quantity: 15,
      unit: 'L',
      paymentMethod: 'cash',
      description: 'Sold 15 L Milk (Cash)',
      date: daysAgoIso(1, 13, 15),
    });
    addDemoTx({
      type: 'repayment',
      amountPaise: 20000,
      customerId: sureshId,
      paymentMethod: 'cash',
      description: 'Suresh paid ₹200 towards udhaar',
      date: daysAgoIso(1, 17, 50),
    }); // Suresh: 620 - 200 = ₹420
    addDemoTx({
      type: 'expense',
      amountPaise: 25000,
      paymentMethod: 'cash',
      expenseCategory: 'Supplies',
      description: 'Carry bags and packing rolls',
      date: daysAgoIso(1, 19, 30),
    });

    // Today
    addDemoTx({
      type: 'cash_sale',
      amountPaise: 32500,
      productId: riceId,
      quantity: 5,
      unit: 'kg',
      paymentMethod: 'cash',
      description: 'Sold 5 kg Rice (Cash)',
      date: daysAgoIso(0, 9, 20),
    });
    addDemoTx({
      type: 'upi_sale',
      amountPaise: 45000,
      productId: oilId,
      quantity: 3,
      unit: 'L',
      paymentMethod: 'upi',
      description: 'Sold 3 L Cooking Oil via UPI',
      date: daysAgoIso(0, 11, 10),
    });
    addDemoTx({
      type: 'expense',
      amountPaise: 15000,
      paymentMethod: 'cash',
      expenseCategory: 'Maintenance',
      description: 'Shop cleaning & sanitizer',
      date: daysAgoIso(0, 12, 30),
    });
  });

  run();
}

export function clearBusinessData(
  db: Database.Database,
  options?: { merchantName?: string; language?: string }
): void {
  const now = new Date().toISOString();
  const run = db.transaction(() => {
    db.prepare('DELETE FROM transaction_audit_history').run();
    db.prepare('DELETE FROM inventory_movements').run();
    db.prepare('DELETE FROM transactions').run();
    db.prepare('DELETE FROM products').run();
    db.prepare('DELETE FROM customers').run();

    db.prepare(
      `UPDATE business_settings
       SET merchant_name = COALESCE(?, merchant_name),
           language = COALESCE(?, language),
           onboarding_completed = 1,
           updated_at = ?
       WHERE id = 1`
    ).run(options?.merchantName ?? null, options?.language ?? null, now);
  });

  run();
}
