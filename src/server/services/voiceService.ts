import type Database from 'better-sqlite3';
import type {
  LanguageCode,
  PendingTransactionDraft,
  TransactionType,
  VoiceInterpretRequest,
  VoiceInterpretResponse,
} from '../../shared/types.js';
import { formatINR, formatStock, paiseToRupees } from '../../shared/currency.js';
import { parseVoiceTranscript } from '../../shared/voiceParser.js';
import { findCustomerByName, listCustomers } from './customerService.js';
import { listProducts } from './productService.js';
import { getReportSummary, toLocalDateKey } from './analyticsService.js';
import { getSettings } from './settingsService.js';

function spokenAmount(paise: number, lang: LanguageCode): string {
  const rupees = paiseToRupees(paise);
  const formatted = Number.isInteger(rupees)
    ? rupees.toString()
    : rupees.toFixed(2);
  if (lang === 'hi') return `${formatted} रुपये`;
  if (lang === 'kn') return `${formatted} ರೂಪಾಯಿ`;
  return `${formatted} rupees`;
}

function resolveDateRange(label: 'today' | 'yesterday' | 'this_week' | 'this_month' | null): {
  startKey: string;
  endKey: string;
  periodLabel: string;
} {
  const now = new Date();
  const todayKey = toLocalDateKey(now);

  if (label === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const yKey = toLocalDateKey(y);
    return { startKey: yKey, endKey: yKey, periodLabel: 'yesterday' };
  }
  if (label === 'this_week') {
    const w = new Date(now);
    w.setDate(w.getDate() - 6);
    return { startKey: toLocalDateKey(w), endKey: todayKey, periodLabel: 'this week' };
  }
  if (label === 'this_month') {
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startKey: toLocalDateKey(m), endKey: todayKey, periodLabel: 'this month' };
  }
  return { startKey: todayKey, endKey: todayKey, periodLabel: 'today' };
}

function buildConfirmationPrompt(
  draft: PendingTransactionDraft,
  lang: LanguageCode
): string {
  const amtText = draft.amountPaise ? spokenAmount(draft.amountPaise, lang) : '';

  if (lang === 'hi') {
    switch (draft.transactionType) {
      case 'cash_sale':
        return `${amtText} की नकद बिक्री दर्ज करें?`;
      case 'upi_sale':
        return `${amtText} की यूपीआई बिक्री दर्ज करें?`;
      case 'credit_sale':
        return `${draft.customerName} के नाम ${amtText} का उधार दर्ज करें?`;
      case 'repayment':
        return `${draft.customerName} से ${amtText} की उधार वापसी दर्ज करें?`;
      case 'expense':
        return `${draft.expenseCategory || 'व्यापार'} के लिए ${amtText} का खर्च दर्ज करें?`;
      case 'inventory_purchase':
        return `${draft.quantity ? `${draft.quantity} ${draft.unit || ''} ` : ''}${draft.productName || 'सामान'} की ${amtText} की खरीदारी दर्ज करें?`;
    }
  }

  if (lang === 'kn') {
    switch (draft.transactionType) {
      case 'cash_sale':
        return `${amtText} ನಗದು ಮಾರಾಟ ದಾಖಲಿಸಬೇಕೇ?`;
      case 'upi_sale':
        return `${amtText} ಯುಪಿಐ ಮಾರಾಟ ದಾಖಲಿಸಬೇಕೇ?`;
      case 'credit_sale':
        return `${draft.customerName} ಅವರಿಗೆ ${amtText} ಉದ್ರಿ ಮಾರಾಟ ದಾಖಲಿಸಬೇಕೇ?`;
      case 'repayment':
        return `${draft.customerName} ಅವರಿಂದ ${amtText} ಬಾಕಿ ಪಾವತಿ ದಾಖಲಿಸಬೇಕೇ?`;
      case 'expense':
        return `${draft.expenseCategory || 'ವ್ಯಾಪಾರ'} ಖರ್ಚಿಗೆ ${amtText} ದಾಖಲಿಸಬೇಕೇ?`;
      case 'inventory_purchase':
        return `${draft.quantity ? `${draft.quantity} ${draft.unit || ''} ` : ''}${draft.productName || 'ಸರಕು'} ಖರೀದಿಗೆ ${amtText} ದಾಖಲಿಸಬೇಕೇ?`;
    }
  }

  switch (draft.transactionType) {
    case 'cash_sale':
      return `Record a cash sale of ${amtText}${draft.productName ? ` for ${draft.quantity ? `${draft.quantity} ${draft.unit || ''} ` : ''}${draft.productName}` : ''}?`;
    case 'upi_sale':
      return `Record a UPI sale of ${amtText}${draft.productName ? ` for ${draft.quantity ? `${draft.quantity} ${draft.unit || ''} ` : ''}${draft.productName}` : ''}?`;
    case 'credit_sale':
      return `Record a credit sale of ${amtText} for ${draft.customerName}?`;
    case 'repayment':
      return `Record a repayment of ${amtText} from ${draft.customerName}?`;
    case 'expense':
      return `Record an expense of ${amtText}${draft.expenseCategory ? ` for ${draft.expenseCategory}` : ''}?`;
    case 'inventory_purchase':
      return `Record a purchase of ${draft.quantity ? `${draft.quantity} ${draft.unit || ''} ` : ''}${draft.productName || 'inventory'} for ${amtText}?`;
  }
}

function buildClarificationQuestion(
  draft: PendingTransactionDraft,
  lang: LanguageCode
): string {
  const missing = draft.missingFields;
  if (missing.includes('customerName') && missing.includes('amountPaise')) {
    return lang === 'hi'
      ? 'कृपया ग्राहक का नाम और राशि दोनों बताएं।'
      : lang === 'kn'
        ? 'ದಯವಿಟ್ಟು ಗ್ರಾಹಕರ ಹೆಸರು ಮತ್ತು ಮೊತ್ತವನ್ನು ತಿಳಿಸಿ.'
        : 'Please share the customer name and amount.';
  }
  if (missing.includes('customerName')) {
    return lang === 'hi'
      ? 'यह किस ग्राहक के खाते में लिखना है?'
      : lang === 'kn'
        ? 'ಯಾವ ಗ್ರಾಹಕರ ಹೆಸರಿಗೆ ಬರೆಯಬೇಕು?'
        : 'Which customer is this transaction for?';
  }
  if (missing.includes('amountPaise')) {
    return lang === 'hi'
      ? 'कृपया रुपये में राशि बताएं।'
      : lang === 'kn'
        ? 'ದಯವಿಟ್ಟು ಎಷ್ಟು ರೂಪಾಯಿ ಎಂದು ತಿಳಿಸಿ.'
        : 'What is the amount in rupees?';
  }
  if (missing.includes('productName')) {
    return 'Which product did you purchase?';
  }
  return 'Could you please provide the missing details?';
}

function computeMissingFields(draft: PendingTransactionDraft): string[] {
  const missing: string[] = [];
  if (!draft.amountPaise || draft.amountPaise <= 0) {
    missing.push('amountPaise');
  }
  if (
    (draft.transactionType === 'credit_sale' || draft.transactionType === 'repayment') &&
    !draft.customerName
  ) {
    missing.push('customerName');
  }
  if (draft.transactionType === 'inventory_purchase' && !draft.productName) {
    missing.push('productName');
  }
  return missing;
}

export function interpretVoiceCommand(
  db: Database.Database,
  req: VoiceInterpretRequest
): VoiceInterpretResponse {
  const settings = getSettings(db);
  const lang: LanguageCode = req.language ?? settings.language;
  const transcript = (req.transcript || '').trim();

  if (!transcript) {
    return {
      intent: 'UNKNOWN',
      confidence: 0,
      status: 'unknown',
      entities: {
        amountPaise: null,
        customerId: null,
        customerName: null,
        productId: null,
        productName: null,
        quantity: null,
        unit: null,
        paymentMethod: null,
        date: null,
        dateRangeLabel: null,
        expenseCategory: null,
      },
      pendingDraft: req.pendingDraft ?? null,
      spokenResponse: 'I did not hear anything. Please speak or type your command.',
      displayMessage: 'No speech or text detected.',
    };
  }

  const customers = listCustomers(db).map((c) => ({ id: c.id, name: c.name }));
  const products = listProducts(db).map((p) => ({
    id: p.id,
    name: p.name,
    unit: p.unit,
    aliases: p.aliases,
  }));

  const parsed = parseVoiceTranscript(transcript, { customers, products }, lang);

  // Handle pending draft state (Confirm, Cancel, or Clarification reply)
  if (req.pendingDraft) {
    if (parsed.intent === 'CONFIRM') {
      if (req.pendingDraft.missingFields.length > 0) {
        const question = buildClarificationQuestion(req.pendingDraft, lang);
        return {
          intent: req.pendingDraft.intent,
          confidence: 0.9,
          status: 'clarification_required',
          entities: parsed.entities,
          pendingDraft: req.pendingDraft,
          spokenResponse: question,
          displayMessage: question,
        };
      }
      return {
        intent: 'CONFIRM',
        confidence: 0.98,
        status: 'confirm_action',
        entities: parsed.entities,
        pendingDraft: req.pendingDraft,
        spokenResponse:
          lang === 'hi'
            ? 'लेन-देन सहेजा जा रहा है।'
            : lang === 'kn'
              ? 'ವಹಿವಾಟು ಉಳಿಸಲಾಗುತ್ತಿದೆ.'
              : 'Saving transaction now.',
        displayMessage: 'Confirmed. Saving transaction...',
      };
    }

    if (parsed.intent === 'CANCEL') {
      return {
        intent: 'CANCEL',
        confidence: 0.98,
        status: 'cancel_action',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse:
          lang === 'hi'
            ? 'ठीक है, लेन-देन रद्द कर दिया गया।'
            : lang === 'kn'
              ? 'ಸರಿ, ವಹಿವಾಟನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.'
              : 'Cancelled. Nothing was saved.',
        displayMessage: 'Pending transaction cancelled. Nothing was saved.',
      };
    }

    // If pending draft needed clarification, merge newly supplied entities!
    if (req.pendingDraft.missingFields.length > 0) {
      const merged: PendingTransactionDraft = { ...req.pendingDraft };
      if (!merged.amountPaise && parsed.entities.amountPaise) {
        merged.amountPaise = parsed.entities.amountPaise;
      }
      if (!merged.customerName) {
        if (parsed.entities.customerName) {
          merged.customerName = parsed.entities.customerName;
          merged.customerId = parsed.entities.customerId;
        } else if (
          req.pendingDraft.missingFields.includes('customerName') &&
          /^[a-zA-Z\s]{2,24}$/.test(transcript)
        ) {
          const candidate = transcript.trim();
          const matched = findCustomerByName(db, candidate);
          merged.customerName = matched
            ? matched.name
            : candidate.charAt(0).toUpperCase() + candidate.slice(1);
          merged.customerId = matched ? matched.id : null;
        }
      }
      if (!merged.productName && parsed.entities.productName) {
        merged.productName = parsed.entities.productName;
        merged.productId = parsed.entities.productId;
        merged.unit = merged.unit || parsed.entities.unit;
      }

      merged.missingFields = computeMissingFields(merged);
      if (merged.missingFields.length === 0) {
        const prompt = buildConfirmationPrompt(merged, lang);
        return {
          intent: merged.intent,
          confidence: 0.92,
          status: 'awaiting_confirmation',
          entities: parsed.entities,
          pendingDraft: merged,
          spokenResponse: prompt,
          displayMessage: prompt,
        };
      }

      const question = buildClarificationQuestion(merged, lang);
      return {
        intent: merged.intent,
        confidence: 0.85,
        status: 'clarification_required',
        entities: parsed.entities,
        pendingDraft: merged,
        spokenResponse: question,
        displayMessage: question,
      };
    }
  }

  // Standalone Confirm/Cancel without active pending draft
  if (parsed.intent === 'CONFIRM' || parsed.intent === 'CANCEL') {
    return {
      intent: parsed.intent,
      confidence: 0.8,
      status: 'unknown',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: 'There is no pending transaction right now. Tell me a sale, expense, or question.',
      displayMessage: 'No active pending transaction to confirm or cancel.',
    };
  }

  // Handle Read-Only Queries immediately (NO confirmation required)
  if (parsed.intent === 'QUERY_CUSTOMER_BALANCE') {
    if (!parsed.entities.customerName) {
      const reply = 'Which customer balance would you like to check?';
      return {
        intent: parsed.intent,
        confidence: 0.8,
        status: 'query_answered',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse: reply,
        displayMessage: reply,
      };
    }
    const cust = findCustomerByName(db, parsed.entities.customerName);
    if (!cust) {
      const reply = `No customer named ${parsed.entities.customerName} was found in your ledger.`;
      return {
        intent: parsed.intent,
        confidence: 0.9,
        status: 'query_answered',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse: reply,
        displayMessage: reply,
      };
    }
    const formatted = formatINR(cust.outstandingBalancePaise);
    const reply =
      lang === 'hi'
        ? `${cust.name} पर ${spokenAmount(cust.outstandingBalancePaise, 'hi')} बकाया है।`
        : lang === 'kn'
          ? `${cust.name} ಅವರು ${spokenAmount(cust.outstandingBalancePaise, 'kn')} ಬಾಕಿ ಕೊಡಬೇಕಾಗಿದೆ.`
          : cust.outstandingBalancePaise === 0
            ? `${cust.name} has no outstanding balance.`
            : `${cust.name} owes you ${formatted}.`;

    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'query_answered',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: `${cust.name}'s current outstanding balance is ${formatted}.`,
      queryData: {
        customerId: cust.id,
        customerName: cust.name,
        outstandingBalancePaise: cust.outstandingBalancePaise,
      },
    };
  }

  if (parsed.intent === 'QUERY_TOTAL_OUTSTANDING') {
    const all = listCustomers(db);
    const owing = all.filter((c) => c.outstandingBalancePaise > 0);
    const total = owing.reduce((s, c) => s + c.outstandingBalancePaise, 0);
    const reply =
      lang === 'hi'
        ? `${owing.length} ग्राहकों पर कुल ${spokenAmount(total, 'hi')} बकाया है।`
        : lang === 'kn'
          ? `${owing.length} ಗ್ರಾಹಕರಿಂದ ಒಟ್ಟು ${spokenAmount(total, 'kn')} ಬಾಕಿ ಬರಬೇಕಿದೆ.`
          : `Customers owe you a total of ${formatINR(total)} across ${owing.length} accounts.`;

    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'query_answered',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: reply,
      queryData: { totalOutstandingPaise: total, customerCount: owing.length },
    };
  }

  if (parsed.intent === 'QUERY_SALES') {
    const { startKey, endKey, periodLabel } = resolveDateRange(
      parsed.entities.dateRangeLabel
    );
    const report = getReportSummary(db, startKey, endKey);
    const reply =
      lang === 'hi'
        ? `कुल बिक्री ${spokenAmount(report.totalSalesPaise, 'hi')} रही (नकद ${formatINR(report.cashSalesPaise)}, यूपीआई ${formatINR(report.upiSalesPaise)}, उधार ${formatINR(report.creditSalesPaise)})।`
        : lang === 'kn'
          ? `ಒಟ್ಟು ಮಾರಾಟ ${spokenAmount(report.totalSalesPaise, 'kn')} ಆಗಿದೆ.`
          : `Your sales ${periodLabel} total ${formatINR(report.totalSalesPaise)} (Cash ${formatINR(report.cashSalesPaise)}, UPI ${formatINR(report.upiSalesPaise)}, Credit ${formatINR(report.creditSalesPaise)}).`;

    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'query_answered',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: reply,
      queryData: {
        period: periodLabel,
        totalSalesPaise: report.totalSalesPaise,
      },
    };
  }

  if (parsed.intent === 'QUERY_EXPENSES') {
    const { startKey, endKey, periodLabel } = resolveDateRange(
      parsed.entities.dateRangeLabel
    );
    const report = getReportSummary(db, startKey, endKey);
    const reply = `Your expenses ${periodLabel} total ${formatINR(report.expensesPaise)}.`;
    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'query_answered',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: reply,
      queryData: {
        period: periodLabel,
        expensesPaise: report.expensesPaise,
      },
    };
  }

  if (parsed.intent === 'QUERY_PROFIT') {
    const { startKey, endKey, periodLabel } = resolveDateRange(
      parsed.entities.dateRangeLabel ?? 'this_week'
    );
    const report = getReportSummary(db, startKey, endKey);
    const reply =
      report.profitAvailable && report.estimatedGrossProfitPaise !== null
        ? `Your estimated gross profit ${periodLabel} is ${formatINR(report.estimatedGrossProfitPaise)} based on ${report.profitCoveragePercent}% of sales with product cost data.`
        : `Profit cannot be estimated for ${periodLabel} yet. ${report.profitNote}`;

    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'query_answered',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: reply,
      queryData: {
        period: periodLabel,
        estimatedGrossProfitPaise: report.estimatedGrossProfitPaise,
        profitAvailable: report.profitAvailable,
      },
    };
  }

  if (parsed.intent === 'QUERY_INVENTORY') {
    const allProducts = listProducts(db);
    if (parsed.entities.productName) {
      const target = allProducts.find(
        (p) =>
          p.name.toLowerCase() === parsed.entities.productName?.toLowerCase() ||
          p.id === parsed.entities.productId
      );
      if (!target) {
        const reply = `${parsed.entities.productName} was not found in your inventory.`;
        return {
          intent: parsed.intent,
          confidence: parsed.confidence,
          status: 'query_answered',
          entities: parsed.entities,
          pendingDraft: null,
          spokenResponse: reply,
          displayMessage: reply,
        };
      }
      const stockText = formatStock(target.currentStock, target.unit);
      const reply =
        lang === 'hi'
          ? `${target.name} का स्टॉक ${stockText} बचा है।`
          : lang === 'kn'
            ? `${target.name} ಸ್ಟಾಕ್ ${stockText} ಉಳಿದಿದೆ.`
            : `You have ${stockText} of ${target.name} left in stock.${target.stockStatus !== 'in_stock' ? ' It is currently low on stock.' : ''}`;

      return {
        intent: parsed.intent,
        confidence: parsed.confidence,
        status: 'query_answered',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse: reply,
        displayMessage: reply,
        queryData: { productId: target.id, currentStock: target.currentStock, unit: target.unit },
      };
    }

    const low = allProducts.filter((p) => p.stockStatus !== 'in_stock');
    const reply =
      low.length > 0
        ? `You track ${allProducts.length} products. ${low.length} items are low on stock: ${low.map((p) => `${p.name} (${formatStock(p.currentStock, p.unit)})`).join(', ')}.`
        : `You track ${allProducts.length} products and all items are adequately stocked.`;

    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'query_answered',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: reply,
    };
  }

  // Handle WhatsApp Payment Reminder preparation
  if (parsed.intent === 'PREPARE_PAYMENT_REMINDER') {
    if (!parsed.entities.customerName) {
      const reply = 'Which customer should I prepare a payment reminder for?';
      return {
        intent: parsed.intent,
        confidence: 0.8,
        status: 'query_answered',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse: reply,
        displayMessage: reply,
      };
    }
    const cust = findCustomerByName(db, parsed.entities.customerName);
    if (!cust) {
      const reply = `Customer ${parsed.entities.customerName} was not found.`;
      return {
        intent: parsed.intent,
        confidence: 0.85,
        status: 'query_answered',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse: reply,
        displayMessage: reply,
      };
    }
    if (cust.outstandingBalancePaise <= 0) {
      const reply = `${cust.name} has no pending balance, so no reminder is needed.`;
      return {
        intent: parsed.intent,
        confidence: 0.9,
        status: 'query_answered',
        entities: parsed.entities,
        pendingDraft: null,
        spokenResponse: reply,
        displayMessage: reply,
      };
    }

    const msg = `Namaste ${cust.name}, gentle reminder from ${settings.merchantName}: your pending balance is ${formatINR(cust.outstandingBalancePaise)}. Kindly clear it at your convenience. Thank you!`;
    const waUrl = cust.phone
      ? `https://wa.me/91${cust.phone}?text=${encodeURIComponent(msg)}`
      : null;

    const reply = cust.phone
      ? `I prepared a WhatsApp reminder for ${cust.name} for ${formatINR(cust.outstandingBalancePaise)}. Review and confirm to open WhatsApp.`
      : `I prepared a reminder message for ${cust.name} (${formatINR(cust.outstandingBalancePaise)}), but no phone number is saved on file.`;

    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'reminder_prepared',
      entities: parsed.entities,
      pendingDraft: null,
      spokenResponse: reply,
      displayMessage: reply,
      reminderPreview: {
        customerId: cust.id,
        customerName: cust.name,
        phone: cust.phone,
        outstandingPaise: cust.outstandingBalancePaise,
        messageText: msg,
        whatsappUrl: waUrl,
      },
    };
  }

  // Mutating Financial Intents -> Build Pending Draft & Require Confirmation
  const txTypeMap: Partial<Record<typeof parsed.intent, TransactionType>> = {
    RECORD_SALE:
      parsed.entities.paymentMethod === 'upi' ? 'upi_sale' : 'cash_sale',
    RECORD_CREDIT_SALE: 'credit_sale',
    RECORD_EXPENSE: 'expense',
    RECORD_REPAYMENT: 'repayment',
    RECORD_PURCHASE: 'inventory_purchase',
  };

  const txType = txTypeMap[parsed.intent];
  if (txType) {
    let description = transcript;
    if (txType === 'cash_sale' || txType === 'upi_sale') {
      description = parsed.entities.productName
        ? `Sold ${parsed.entities.quantity ? `${parsed.entities.quantity} ${parsed.entities.unit || ''} ` : ''}${parsed.entities.productName} (${txType === 'upi_sale' ? 'UPI' : 'Cash'})`
        : `Voice ${txType === 'upi_sale' ? 'UPI' : 'cash'} sale`;
    } else if (txType === 'credit_sale') {
      description = `${parsed.entities.customerName || 'Customer'} credit sale${parsed.entities.productName ? ` (${parsed.entities.productName})` : ''}`;
    } else if (txType === 'repayment') {
      description = `${parsed.entities.customerName || 'Customer'} udhaar repayment`;
    } else if (txType === 'expense') {
      description = parsed.entities.expenseCategory
        ? `${parsed.entities.expenseCategory} expense`
        : 'Business expense';
    } else if (txType === 'inventory_purchase') {
      description = parsed.entities.productName
        ? `Purchased ${parsed.entities.quantity ? `${parsed.entities.quantity} ${parsed.entities.unit || ''} ` : ''}${parsed.entities.productName}`
        : 'Inventory purchase';
    }

    const draft: PendingTransactionDraft = {
      intent: parsed.intent,
      transactionType: txType,
      amountPaise: parsed.entities.amountPaise,
      customerId: parsed.entities.customerId,
      customerName: parsed.entities.customerName,
      productId: parsed.entities.productId,
      productName: parsed.entities.productName,
      quantity: parsed.entities.quantity,
      unit: parsed.entities.unit,
      paymentMethod:
        txType === 'credit_sale'
          ? 'credit'
          : txType === 'upi_sale'
            ? 'upi'
            : parsed.entities.paymentMethod ?? 'cash',
      expenseCategory: parsed.entities.expenseCategory,
      description,
      transactionDate: parsed.entities.date ?? new Date().toISOString(),
      missingFields: [],
      originalTranscript: transcript,
    };

    draft.missingFields = computeMissingFields(draft);

    if (draft.missingFields.length > 0) {
      const question = buildClarificationQuestion(draft, lang);
      return {
        intent: parsed.intent,
        confidence: parsed.confidence,
        status: 'clarification_required',
        entities: parsed.entities,
        pendingDraft: draft,
        spokenResponse: question,
        displayMessage: question,
      };
    }

    // Validate repayment won't fail silently later
    if (txType === 'repayment' && draft.customerName && draft.amountPaise) {
      const cust = findCustomerByName(db, draft.customerName);
      if (cust && cust.outstandingBalancePaise === 0) {
        const msg = `${cust.name} currently has ₹0 outstanding balance, so a repayment cannot be recorded.`;
        return {
          intent: parsed.intent,
          confidence: parsed.confidence,
          status: 'query_answered',
          entities: parsed.entities,
          pendingDraft: null,
          spokenResponse: msg,
          displayMessage: msg,
        };
      }
      if (cust && draft.amountPaise > cust.outstandingBalancePaise) {
        const msg = `${cust.name} only owes ${formatINR(cust.outstandingBalancePaise)}. Repayment of ${formatINR(draft.amountPaise)} exceeds their balance.`;
        return {
          intent: parsed.intent,
          confidence: parsed.confidence,
          status: 'query_answered',
          entities: parsed.entities,
          pendingDraft: null,
          spokenResponse: msg,
          displayMessage: msg,
        };
      }
    }

    const prompt = buildConfirmationPrompt(draft, lang);
    return {
      intent: parsed.intent,
      confidence: parsed.confidence,
      status: 'awaiting_confirmation',
      entities: parsed.entities,
      pendingDraft: draft,
      spokenResponse: prompt,
      displayMessage: prompt,
    };
  }

  return {
    intent: 'UNKNOWN',
    confidence: parsed.confidence,
    status: 'unknown',
    entities: parsed.entities,
    pendingDraft: null,
    spokenResponse:
      lang === 'hi'
        ? 'माफ़ कीजिए, मैं समझ नहीं पाया। कृपया बिक्री, उधार, खर्च या सवाल बोलें।'
        : lang === 'kn'
          ? 'ಕ್ಷಮಿಸಿ, ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮಾರಾಟ, ಉದ್ರಿ, ಖರ್ಚು ಅಥವಾ ಪ್ರಶ್ನೆ ಕೇಳಿ.'
          : "Sorry, I didn't recognize that command. Try saying 'Sold groceries worth 500 rupees in cash' or 'How much does Ramesh owe me?'",
    displayMessage:
      'Command not recognized. Please try one of the supported business command patterns.',
    supportedExamples: [
      'Sold groceries worth 500 rupees in cash',
      'Ramesh took groceries worth 450 rupees on credit',
      'Ramesh paid back 200 rupees today',
      'Bought 20 kilos of rice for 1200 rupees',
      'Paid 300 rupees for electricity',
      'How much does Ramesh owe me?',
    ],
  };
}
