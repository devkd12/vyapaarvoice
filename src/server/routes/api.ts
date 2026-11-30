import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { AppError } from '../services/errors.js';
import {
  createTransaction,
  listTransactions,
  softDeleteTransaction,
  updateTransaction,
} from '../services/transactionService.js';
import {
  createCustomer,
  getCustomerLedger,
  listCustomers,
} from '../services/customerService.js';
import {
  createProduct,
  listInventoryMovements,
  listProducts,
  updateProduct,
} from '../services/productService.js';
import {
  getDashboardSummary,
  getReportSummary,
} from '../services/analyticsService.js';
import { getSettings, updateSettings } from '../services/settingsService.js';
import { interpretVoiceCommand } from '../services/voiceService.js';
import { clearBusinessData, seedDemoBusiness } from '../db/seed.js';

const languageSchema = z.enum(['en', 'hi', 'kn', 'ta', 'te']);
const txTypeSchema = z.enum([
  'cash_sale',
  'upi_sale',
  'credit_sale',
  'expense',
  'repayment',
  'inventory_purchase',
]);
const paymentMethodSchema = z.enum(['cash', 'upi', 'credit', 'bank']);

const createTxSchema = z.object({
  type: txTypeSchema,
  amountPaise: z.number().int().positive(),
  customerId: z.number().int().positive().nullable().optional(),
  customerName: z.string().max(120).nullable().optional(),
  productId: z.number().int().positive().nullable().optional(),
  productName: z.string().max(120).nullable().optional(),
  quantity: z.number().positive().nullable().optional(),
  unit: z.string().max(30).nullable().optional(),
  paymentMethod: paymentMethodSchema.nullable().optional(),
  expenseCategory: z.string().max(80).nullable().optional(),
  description: z.string().max(300).optional(),
  source: z.enum(['voice', 'manual', 'demo']).optional(),
  idempotencyKey: z.string().max(120).nullable().optional(),
  transactionDate: z.string().optional(),
});

const patchTxSchema = z.object({
  amountPaise: z.number().int().positive().optional(),
  description: z.string().min(1).max(300).optional(),
  paymentMethod: paymentMethodSchema.nullable().optional(),
  expenseCategory: z.string().max(80).nullable().optional(),
  transactionDate: z.string().optional(),
});

const createCustomerSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().max(20).nullable().optional(),
  notes: z.string().max(300).nullable().optional(),
});

const createProductSchema = z.object({
  name: z.string().min(2).max(100),
  unit: z.string().min(1).max(30).optional(),
  currentStock: z.number().min(0).optional(),
  purchaseCostPaise: z.number().int().min(0).nullable().optional(),
  sellingPricePaise: z.number().int().min(0).nullable().optional(),
  lowStockThreshold: z.number().min(0).optional(),
  aliases: z.array(z.string().max(60)).optional(),
});

const patchProductSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  unit: z.string().min(1).max(30).optional(),
  purchaseCostPaise: z.number().int().min(0).nullable().optional(),
  sellingPricePaise: z.number().int().min(0).nullable().optional(),
  lowStockThreshold: z.number().min(0).optional(),
  stockDelta: z.number().optional(),
  newStock: z.number().min(0).optional(),
  adjustmentNote: z.string().max(200).optional(),
});

const patchSettingsSchema = z.object({
  merchantName: z.string().min(2).max(120).optional(),
  language: languageSchema.optional(),
  voiceEnabled: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
});

const voiceInterpretSchema = z.object({
  transcript: z.string().max(500),
  language: languageSchema.optional(),
  pendingDraft: z.any().nullable().optional(),
});

function parseId(raw: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError('Invalid numeric ID', 400, 'INVALID_ID');
  }
  return num;
}

export function createApiRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const dbCheck = db.prepare('SELECT 1 AS ok').get() as { ok: number };
    res.json({
      status: 'ok',
      service: 'VyapaarVoice API',
      database: dbCheck?.ok === 1 ? 'connected' : 'error',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/dashboard', (_req, res) => {
    res.json(getDashboardSummary(db));
  });

  router.get('/transactions', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const type =
      typeof req.query.type === 'string'
        ? (req.query.type as z.infer<typeof txTypeSchema> | 'all')
        : undefined;
    const startDate =
      typeof req.query.startDate === 'string' && req.query.startDate
        ? req.query.startDate
        : undefined;
    const endDate =
      typeof req.query.endDate === 'string' && req.query.endDate
        ? req.query.endDate
        : undefined;
    const customerId =
      typeof req.query.customerId === 'string' && req.query.customerId
        ? parseId(req.query.customerId)
        : undefined;
    const limit =
      typeof req.query.limit === 'string' && req.query.limit
        ? Number(req.query.limit)
        : undefined;

    const data = listTransactions(db, {
      search,
      type,
      startDate,
      endDate,
      customerId,
      limit,
    });
    res.json({ transactions: data });
  });

  router.post('/transactions', (req, res) => {
    const body = createTxSchema.parse(req.body);
    const result = createTransaction(db, body);
    res.status(result.duplicate ? 200 : 201).json(result);
  });

  router.patch('/transactions/:id', (req, res) => {
    const id = parseId(req.params.id);
    const body = patchTxSchema.parse(req.body);
    const updated = updateTransaction(db, id, body);
    res.json({ transaction: updated });
  });

  router.delete('/transactions/:id', (req, res) => {
    const id = parseId(req.params.id);
    const result = softDeleteTransaction(db, id);
    res.json(result);
  });

  router.get('/customers', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json({ customers: listCustomers(db, search) });
  });

  router.post('/customers', (req, res) => {
    const body = createCustomerSchema.parse(req.body);
    const customer = createCustomer(db, body);
    res.status(201).json({ customer });
  });

  router.get('/customers/:id/ledger', (req, res) => {
    const id = parseId(req.params.id);
    res.json(getCustomerLedger(db, id));
  });

  router.get('/products', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json({ products: listProducts(db, search) });
  });

  router.post('/products', (req, res) => {
    const body = createProductSchema.parse(req.body);
    const product = createProduct(db, body);
    res.status(201).json({ product });
  });

  router.patch('/products/:id', (req, res) => {
    const id = parseId(req.params.id);
    const body = patchProductSchema.parse(req.body);
    const product = updateProduct(db, id, body);
    res.json({ product });
  });

  router.get('/products/:id/movements', (req, res) => {
    const id = parseId(req.params.id);
    res.json({ movements: listInventoryMovements(db, id) });
  });

  router.get('/reports', (req, res) => {
    const startDate =
      typeof req.query.startDate === 'string' && req.query.startDate
        ? req.query.startDate
        : undefined;
    const endDate =
      typeof req.query.endDate === 'string' && req.query.endDate
        ? req.query.endDate
        : undefined;
    res.json(getReportSummary(db, startDate, endDate));
  });

  router.post('/voice/interpret', (req, res) => {
    const body = voiceInterpretSchema.parse(req.body);
    const response = interpretVoiceCommand(db, body);
    res.json(response);
  });

  router.get('/settings', (_req, res) => {
    res.json({ settings: getSettings(db) });
  });

  router.patch('/settings', (req, res) => {
    const body = patchSettingsSchema.parse(req.body);
    const settings = updateSettings(db, body);
    res.json({ settings });
  });

  router.post('/demo/reset', (req, res) => {
    const body = z
      .object({
        mode: z.enum(['demo', 'empty']).optional(),
        merchantName: z.string().min(2).max(120).optional(),
        language: languageSchema.optional(),
      })
      .parse(req.body ?? {});

    if (body.mode === 'empty') {
      clearBusinessData(db, {
        merchantName: body.merchantName,
        language: body.language,
      });
    } else {
      seedDemoBusiness(db, {
        preserveOnboarding: true,
        merchantName: body.merchantName,
        language: body.language,
      });
    }

    res.json({
      ok: true,
      mode: body.mode ?? 'demo',
      settings: getSettings(db),
      dashboard: getDashboardSummary(db),
    });
  });

  router.get('/export', (_req, res) => {
    res.json({
      exportedAt: new Date().toISOString(),
      settings: getSettings(db),
      customers: listCustomers(db),
      products: listProducts(db),
      transactions: listTransactions(db),
      inventoryMovements: listInventoryMovements(db),
    });
  });

  return router;
}
