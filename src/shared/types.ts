export type LanguageCode = 'en' | 'hi' | 'kn' | 'ta' | 'te';

export type TransactionType =
  | 'cash_sale'
  | 'upi_sale'
  | 'credit_sale'
  | 'expense'
  | 'repayment'
  | 'inventory_purchase';

export type PaymentMethod = 'cash' | 'upi' | 'credit' | 'bank';

export type VoiceIntent =
  | 'RECORD_SALE'
  | 'RECORD_CREDIT_SALE'
  | 'RECORD_EXPENSE'
  | 'RECORD_REPAYMENT'
  | 'RECORD_PURCHASE'
  | 'QUERY_CUSTOMER_BALANCE'
  | 'QUERY_TOTAL_OUTSTANDING'
  | 'QUERY_SALES'
  | 'QUERY_EXPENSES'
  | 'QUERY_PROFIT'
  | 'QUERY_INVENTORY'
  | 'PREPARE_PAYMENT_REMINDER'
  | 'CONFIRM'
  | 'CANCEL'
  | 'UNKNOWN';

export type VoiceAssistantState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'clarification_required'
  | 'awaiting_confirmation'
  | 'saving'
  | 'success'
  | 'error';

export interface BusinessSettings {
  id: number;
  merchantName: string;
  language: LanguageCode;
  voiceEnabled: boolean;
  onboardingCompleted: boolean;
  currency: string;
  updatedAt: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
}

export interface CustomerWithBalance extends Customer {
  creditTotalPaise: number;
  repaymentTotalPaise: number;
  outstandingBalancePaise: number;
  lastTransactionDate: string | null;
  transactionCount: number;
}

export interface Product {
  id: number;
  name: string;
  aliases: string[];
  unit: string;
  currentStock: number;
  purchaseCostPaise: number | null;
  sellingPricePaise: number | null;
  lowStockThreshold: number;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
}

export interface Transaction {
  id: number;
  type: TransactionType;
  amountPaise: number;
  customerId: number | null;
  customerName: string | null;
  productId: number | null;
  productName: string | null;
  quantity: number | null;
  unit: string | null;
  paymentMethod: PaymentMethod | null;
  expenseCategory: string | null;
  description: string;
  source: 'voice' | 'manual' | 'demo';
  idempotencyKey: string | null;
  transactionDate: string;
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
  deletedAt: string | null;
}

export interface InventoryMovement {
  id: number;
  productId: number;
  productName?: string;
  transactionId: number | null;
  movementType: 'purchase' | 'sale' | 'adjustment' | 'reversal';
  quantityDelta: number;
  stockAfter: number;
  unitCostPaise: number | null;
  notes: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  transactionId: number;
  action: 'create' | 'update' | 'soft_delete' | 'restore';
  beforeJson: string | null;
  afterJson: string | null;
  actor: string;
  createdAt: string;
}

export interface DailyChartPoint {
  date: string;
  label: string;
  salesPaise: number;
  expensesPaise: number;
  cashInflowPaise: number;
}

export interface DashboardSummary {
  merchantName: string;
  language: LanguageCode;
  todaySalesPaise: number;
  todayCashSalesPaise: number;
  todayUpiSalesPaise: number;
  todayCreditSalesPaise: number;
  todayExpensesPaise: number;
  todayPurchasesPaise: number;
  todayRepaymentsPaise: number;
  todayNetCashFlowPaise: number;
  totalOutstandingPaise: number;
  estimatedProfitPaise: number | null;
  profitAvailable: boolean;
  profitCoveragePercent: number;
  profitNote: string;
  sevenDayChart: DailyChartPoint[];
  recentTransactions: Transaction[];
  lowStockProducts: Product[];
  customersWithOutstanding: CustomerWithBalance[];
}

export interface ReportSummary {
  startDate: string;
  endDate: string;
  totalSalesPaise: number;
  cashSalesPaise: number;
  upiSalesPaise: number;
  creditSalesPaise: number;
  repaymentsPaise: number;
  expensesPaise: number;
  purchasesPaise: number;
  cashInflowPaise: number;
  cashOutflowPaise: number;
  netCashFlowPaise: number;
  totalOutstandingPaise: number;
  estimatedGrossProfitPaise: number | null;
  costedSalesPaise: number;
  cogsPaise: number;
  profitAvailable: boolean;
  profitCoveragePercent: number;
  profitNote: string;
  dailyBreakdown: DailyChartPoint[];
  expenseByCategory: Array<{ category: string; amountPaise: number }>;
  paymentBreakdown: Array<{ method: string; amountPaise: number; count: number }>;
}

export interface ExtractedEntities {
  amountPaise: number | null;
  customerId: number | null;
  customerName: string | null;
  productId: number | null;
  productName: string | null;
  quantity: number | null;
  unit: string | null;
  paymentMethod: PaymentMethod | null;
  date: string | null;
  dateRangeLabel: 'today' | 'yesterday' | 'this_week' | 'this_month' | null;
  expenseCategory: string | null;
}

export interface PendingTransactionDraft {
  intent: VoiceIntent;
  transactionType: TransactionType;
  amountPaise: number | null;
  customerId: number | null;
  customerName: string | null;
  productId: number | null;
  productName: string | null;
  quantity: number | null;
  unit: string | null;
  paymentMethod: PaymentMethod | null;
  expenseCategory: string | null;
  description: string;
  transactionDate: string;
  missingFields: string[];
  originalTranscript: string;
}

export interface VoiceInterpretRequest {
  transcript: string;
  language?: LanguageCode;
  pendingDraft?: PendingTransactionDraft | null;
}

export interface VoiceInterpretResponse {
  intent: VoiceIntent;
  confidence: number;
  status:
    | 'awaiting_confirmation'
    | 'clarification_required'
    | 'query_answered'
    | 'confirm_action'
    | 'cancel_action'
    | 'reminder_prepared'
    | 'unknown';
  entities: ExtractedEntities;
  pendingDraft: PendingTransactionDraft | null;
  spokenResponse: string;
  displayMessage: string;
  queryData?: Record<string, unknown>;
  reminderPreview?: {
    customerId: number;
    customerName: string;
    phone: string | null;
    outstandingPaise: number;
    messageText: string;
    whatsappUrl: string | null;
  };
  supportedExamples?: string[];
}
