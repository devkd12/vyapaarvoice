import type {
  BusinessSettings,
  CustomerWithBalance,
  DashboardSummary,
  InventoryMovement,
  LanguageCode,
  PaymentMethod,
  Product,
  ReportSummary,
  Transaction,
  TransactionType,
  VoiceInterpretRequest,
  VoiceInterpretResponse,
} from '@shared/types';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.code
    );
  }
  return data as T;
}

export const api = {
  health: () =>
    request<{ status: string; database: string; timestamp: string }>('/api/health'),

  getDashboard: () => request<DashboardSummary>('/api/dashboard'),

  getTransactions: (params?: {
    search?: string;
    type?: string;
    startDate?: string;
    endDate?: string;
    customerId?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.type && params.type !== 'all') qs.set('type', params.type);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.customerId) qs.set('customerId', String(params.customerId));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ transactions: Transaction[] }>(`/api/transactions${suffix}`);
  },

  createTransaction: (payload: {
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
  }) =>
    request<{ transaction: Transaction; duplicate: boolean }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTransaction: (
    id: number,
    patch: {
      amountPaise?: number;
      description?: string;
      paymentMethod?: PaymentMethod | null;
      expenseCategory?: string | null;
      transactionDate?: string;
    }
  ) =>
    request<{ transaction: Transaction }>(`/api/transactions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteTransaction: (id: number) =>
    request<{ deletedId: number }>(`/api/transactions/${id}`, {
      method: 'DELETE',
    }),

  getCustomers: (search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<{ customers: CustomerWithBalance[] }>(`/api/customers${qs}`);
  },

  createCustomer: (payload: {
    name: string;
    phone?: string | null;
    notes?: string | null;
  }) =>
    request<{ customer: CustomerWithBalance }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCustomerLedger: (id: number) =>
    request<{
      customer: CustomerWithBalance;
      creditTransactions: Transaction[];
      repaymentTransactions: Transaction[];
      allTransactions: Transaction[];
    }>(`/api/customers/${id}/ledger`),

  getProducts: (search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<{ products: Product[] }>(`/api/products${qs}`);
  },

  createProduct: (payload: {
    name: string;
    unit?: string;
    currentStock?: number;
    purchaseCostPaise?: number | null;
    sellingPricePaise?: number | null;
    lowStockThreshold?: number;
  }) =>
    request<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    id: number,
    patch: {
      name?: string;
      unit?: string;
      purchaseCostPaise?: number | null;
      sellingPricePaise?: number | null;
      lowStockThreshold?: number;
      stockDelta?: number;
      newStock?: number;
      adjustmentNote?: string;
    }
  ) =>
    request<{ product: Product }>(`/api/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getProductMovements: (id: number) =>
    request<{ movements: InventoryMovement[] }>(`/api/products/${id}/movements`),

  getReports: (startDate?: string, endDate?: string) => {
    const qs = new URLSearchParams();
    if (startDate) qs.set('startDate', startDate);
    if (endDate) qs.set('endDate', endDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<ReportSummary>(`/api/reports${suffix}`);
  },

  interpretVoice: (payload: VoiceInterpretRequest) =>
    request<VoiceInterpretResponse>('/api/voice/interpret', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSettings: () => request<{ settings: BusinessSettings }>('/api/settings'),

  updateSettings: (patch: {
    merchantName?: string;
    language?: LanguageCode;
    voiceEnabled?: boolean;
    onboardingCompleted?: boolean;
  }) =>
    request<{ settings: BusinessSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  resetDemo: (payload?: {
    mode?: 'demo' | 'empty';
    merchantName?: string;
    language?: LanguageCode;
  }) =>
    request<{
      ok: boolean;
      mode: string;
      settings: BusinessSettings;
      dashboard: DashboardSummary;
    }>('/api/demo/reset', {
      method: 'POST',
      body: JSON.stringify(payload ?? { mode: 'demo' }),
    }),

  exportAll: () => request<Record<string, unknown>>('/api/export'),
};
