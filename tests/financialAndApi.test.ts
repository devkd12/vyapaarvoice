import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type Database from 'better-sqlite3';
import { createDatabase } from '../src/server/db/database.js';
import { ensureInitialData } from '../src/server/db/seed.js';
import { createApp } from '../src/server/app.js';

describe('VyapaarVoice Financial Integrity & API Acceptance Workflows', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = createDatabase(':memory:');
    ensureInitialData(db);
    app = createApp(db);
  });

  it('boots cleanly without .env/API keys and returns health + demo dashboard', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.body.database).toBe('connected');

    const dash = await request(app).get('/api/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.merchantName).toBe('Sri Lakshmi General Store');
    expect(dash.body.sevenDayChart).toHaveLength(7);
    expect(dash.body.lowStockProducts.length).toBeGreaterThanOrEqual(2);
    expect(dash.body.customersWithOutstanding.length).toBeGreaterThanOrEqual(3);
  });

  it('executes full acceptance accounting flow (sales, credit, repayment, expense, purchase)', async () => {
    // Initial dashboard & Ramesh balance
    const initialDash = (await request(app).get('/api/dashboard')).body;
    const customersRes = (await request(app).get('/api/customers')).body;
    const rameshBefore = customersRes.customers.find(
      (c: { name: string }) => c.name === 'Ramesh'
    );
    expect(rameshBefore).toBeDefined();
    const initialRameshBalance = rameshBefore.outstandingBalancePaise; // 70000 (₹700)

    const riceBefore = (await request(app).get('/api/products')).body.products.find(
      (p: { name: string }) => p.name === 'Rice'
    );
    const initialRiceStock = riceBefore.currentStock; // 48 kg

    // 1. Cash sale of ₹500 (amount-only, should NOT alter stock)
    const cashSale = await request(app).post('/api/transactions').send({
      type: 'cash_sale',
      amountPaise: 50000,
      description: 'Groceries cash sale',
      source: 'voice',
      idempotencyKey: 'test-cash-500',
    });
    expect(cashSale.status).toBe(201);

    // Duplicate submission check
    const cashSaleDup = await request(app).post('/api/transactions').send({
      type: 'cash_sale',
      amountPaise: 50000,
      description: 'Groceries cash sale',
      source: 'voice',
      idempotencyKey: 'test-cash-500',
    });
    expect(cashSaleDup.status).toBe(200);
    expect(cashSaleDup.body.duplicate).toBe(true);

    // 2. Credit sale of ₹450 for Ramesh (NOT counted as cash received)
    const creditSale = await request(app).post('/api/transactions').send({
      type: 'credit_sale',
      amountPaise: 45000,
      customerId: rameshBefore.id,
      description: 'Ramesh took groceries on credit',
      source: 'voice',
    });
    expect(creditSale.status).toBe(201);

    // 3. Repayment of ₹200 from Ramesh (NOT counted as new sale)
    const repayment = await request(app).post('/api/transactions').send({
      type: 'repayment',
      amountPaise: 20000,
      customerId: rameshBefore.id,
      description: 'Ramesh paid back 200 rupees',
      source: 'voice',
    });
    expect(repayment.status).toBe(201);

    // Verify Ramesh's net balance increased by +25000 paise (₹250)
    const rameshAfter = (await request(app).get(`/api/customers/${rameshBefore.id}/ledger`)).body.customer;
    expect(rameshAfter.outstandingBalancePaise).toBe(initialRameshBalance + 25000);

    // 4. Expense of ₹300
    const expense = await request(app).post('/api/transactions').send({
      type: 'expense',
      amountPaise: 30000,
      expenseCategory: 'Electricity',
      description: 'Electricity bill',
    });
    expect(expense.status).toBe(201);

    // 5. Inventory purchase of 20 kg of Rice for ₹1200
    const purchase = await request(app).post('/api/transactions').send({
      type: 'inventory_purchase',
      amountPaise: 120000,
      productId: riceBefore.id,
      quantity: 20,
      unit: 'kg',
      description: 'Bought 20 kg Rice',
    });
    expect(purchase.status).toBe(201);

    const riceAfter = (await request(app).get('/api/products')).body.products.find(
      (p: { id: number }) => p.id === riceBefore.id
    );
    expect(riceAfter.currentStock).toBe(initialRiceStock + 20);

    // Verify Dashboard math:
    // Today sales += 50000 (cash) + 45000 (credit), repayment 20000 NOT counted as sale!
    // Today cash flow += 50000 (cash) + 20000 (repayment) - 30000 (expense) - 120000 (purchase) = -80000 delta
    const afterDash = (await request(app).get('/api/dashboard')).body;
    expect(afterDash.todaySalesPaise).toBe(initialDash.todaySalesPaise + 95000);
    expect(afterDash.todayExpensesPaise).toBe(initialDash.todayExpensesPaise + 30000);
    expect(afterDash.todayNetCashFlowPaise).toBe(
      initialDash.todayNetCashFlowPaise + 50000 + 20000 - 30000 - 120000
    );
  });

  it('prevents invalid negative amounts, excessive repayments, and negative stock', async () => {
    const negRes = await request(app).post('/api/transactions').send({
      type: 'cash_sale',
      amountPaise: -100,
    });
    expect(negRes.status).toBe(400);

    const ramesh = (await request(app).get('/api/customers')).body.customers.find(
      (c: { name: string }) => c.name === 'Ramesh'
    );
    const excessive = await request(app).post('/api/transactions').send({
      type: 'repayment',
      amountPaise: ramesh.outstandingBalancePaise + 50000,
      customerId: ramesh.id,
    });
    expect(excessive.status).toBe(400);
    expect(excessive.body.code).toBe('EXCESSIVE_REPAYMENT');

    const tea = (await request(app).get('/api/products')).body.products.find(
      (p: { name: string }) => p.name === 'Tea Powder'
    );
    const badSale = await request(app).post('/api/transactions').send({
      type: 'cash_sale',
      amountPaise: 50000,
      productId: tea.id,
      quantity: tea.currentStock + 50,
    });
    expect(badSale.status).toBe(400);
    expect(badSale.body.code).toBe('INSUFFICIENT_STOCK');
  });

  it('supports conversational confirmation, clarification, cancellation, and queries without saving prematurely', async () => {
    const beforeCount = (await request(app).get('/api/transactions')).body.transactions.length;

    // Missing customer -> clarification_required
    const clarify = await request(app).post('/api/voice/interpret').send({
      transcript: 'Credit sale of 450 rupees',
      language: 'en',
    });
    expect(clarify.status).toBe(200);
    expect(clarify.body.status).toBe('clarification_required');
    expect(clarify.body.pendingDraft.missingFields).toContain('customerName');

    // Supply customer -> awaiting_confirmation
    const resolved = await request(app).post('/api/voice/interpret').send({
      transcript: 'Ramesh',
      language: 'en',
      pendingDraft: clarify.body.pendingDraft,
    });
    expect(resolved.body.status).toBe('awaiting_confirmation');
    expect(resolved.body.pendingDraft.customerName).toBe('Ramesh');
    expect(resolved.body.pendingDraft.amountPaise).toBe(45000);

    // Cancel -> nothing saved
    const cancelled = await request(app).post('/api/voice/interpret').send({
      transcript: 'No cancel',
      language: 'en',
      pendingDraft: resolved.body.pendingDraft,
    });
    expect(cancelled.body.status).toBe('cancel_action');
    expect(cancelled.body.pendingDraft).toBeNull();

    const afterCount = (await request(app).get('/api/transactions')).body.transactions.length;
    expect(afterCount).toBe(beforeCount);

    // Query customer balance directly
    const q = await request(app).post('/api/voice/interpret').send({
      transcript: 'How much does Ramesh owe me?',
      language: 'en',
    });
    expect(q.body.status).toBe('query_answered');
    expect(q.body.queryData.outstandingBalancePaise).toBe(70000);
  });

  it('only calculates estimated profit when cost data exists', async () => {
    // Reset to empty business
    await request(app).post('/api/demo/reset').send({ mode: 'empty' });
    await request(app).post('/api/transactions').send({
      type: 'cash_sale',
      amountPaise: 50000,
      description: 'Amount-only sale with no product cost',
    });

    const dash = (await request(app).get('/api/dashboard')).body;
    expect(dash.todaySalesPaise).toBe(50000);
    expect(dash.profitAvailable).toBe(false);
    expect(dash.estimatedProfitPaise).toBeNull();
  });

  it('soft-deletes transactions and reverses stock accurately', async () => {
    const riceBefore = (await request(app).get('/api/products')).body.products.find(
      (p: { name: string }) => p.name === 'Rice'
    );
    const created = await request(app).post('/api/transactions').send({
      type: 'cash_sale',
      amountPaise: 32500,
      productId: riceBefore.id,
      quantity: 5,
      unit: 'kg',
    });
    const txId = created.body.transaction.id;

    const riceMid = (await request(app).get('/api/products')).body.products.find(
      (p: { id: number }) => p.id === riceBefore.id
    );
    expect(riceMid.currentStock).toBe(riceBefore.currentStock - 5);

    const del = await request(app).delete(`/api/transactions/${txId}`);
    expect(del.status).toBe(200);

    const riceAfter = (await request(app).get('/api/products')).body.products.find(
      (p: { id: number }) => p.id === riceBefore.id
    );
    expect(riceAfter.currentStock).toBe(riceBefore.currentStock);
  });
});
