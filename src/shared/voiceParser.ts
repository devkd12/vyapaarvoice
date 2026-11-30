import type {
  ExtractedEntities,
  LanguageCode,
  PaymentMethod,
  VoiceIntent,
} from './types.js';
import { rupeesToPaise } from './currency.js';

export interface ParserContext {
  customers: Array<{ id: number; name: string }>;
  products: Array<{ id: number; name: string; unit: string; aliases: string[] }>;
}

export interface ParsedVoiceCommand {
  intent: VoiceIntent;
  confidence: number;
  entities: ExtractedEntities;
  normalizedTranscript: string;
}

const CONFIRM_WORDS = new Set([
  'yes',
  'y',
  'yeah',
  'yep',
  'ok',
  'okay',
  'confirm',
  'save',
  'save it',
  'go ahead',
  'do it',
  'haan',
  'ha',
  'han',
  'theek hai',
  'thik hai',
  'kar do',
  'kardo',
  'sari',
  'houdu',
  'hudu',
  'aama',
  'avunu',
  'हाँ',
  'हां',
  'जी',
  'ठीक है',
  'सेव करो',
  'ಹೌದು',
  'ಸರಿ',
  'ஆம்',
  'சரி',
  'అవును',
  'సరే',
]);

const CANCEL_WORDS = new Set([
  'no',
  'n',
  'nope',
  'cancel',
  'stop',
  'abort',
  'nevermind',
  'never mind',
  'dont',
  "don't",
  'discard',
  'nahi',
  'na',
  'mat karo',
  'ruko',
  'cancel karo',
  'beda',
  'illa',
  'vendam',
  'vaddu',
  'नहीं',
  'रद्द करो',
  'मत करो',
  'ಬೇಡ',
  'ರದ್ದು',
  'வேண்டாம்',
  'వద్దు',
]);

const PRODUCT_SYNONYMS: Record<string, string[]> = {
  rice: ['rice', 'chawal', 'akki', 'arisi', 'biyyam', 'चावल', 'ಅಕ್ಕಿ', 'அரிசி', 'బియ్యం'],
  sugar: ['sugar', 'cheeni', 'shakkar', 'sakkare', 'sakkarai', 'chekkara', 'चीनी', 'ಸಕ್ಕರೆ'],
  milk: ['milk', 'doodh', 'haalu', 'paal', 'paalu', 'दूध', 'ಹಾಲು'],
  'cooking oil': ['cooking oil', 'oil', 'tel', 'enne', 'sunflower oil', 'तेल', 'ಎಣ್ಣೆ'],
  'wheat flour': ['wheat flour', 'atta', 'flour', 'godhi hittu', 'aata', 'आटा', 'ಗೋಧಿ ಹಿಟ್ಟು'],
  'tea powder': ['tea powder', 'tea', 'chai patti', 'chaha pudi', 'chay patti', 'चाय पत्ती', 'ಚಹಾ ಪುಡಿ'],
};

const CUSTOMER_SCRIPT_ALIASES: Record<string, string> = {
  'रमेश': 'ramesh',
  'सुरेश': 'suresh',
  'लक्ष्मी': 'lakshmi',
  'प्रिया': 'priya',
  'मंजुनाथ': 'manjunath',
  'ರಮೇಶ್': 'ramesh',
  'ರಮೇಶ': 'ramesh',
  'ಸುರೇಶ್': 'suresh',
  'ಲಕ್ಷ್ಮಿ': 'lakshmi',
  'ಪ್ರಿಯಾ': 'priya',
  'ಮಂಜುನಾಥ್': 'manjunath',
};

const EXPENSE_CATEGORIES: Array<{ category: string; keywords: string[] }> = [
  { category: 'Electricity', keywords: ['electricity', 'electric', 'power', 'current', 'bijli', 'bescom', 'बिजली', 'ವಿದ್ಯುತ್'] },
  { category: 'Rent', keywords: ['rent', 'kiraya', 'badige', 'किराया', 'ಬಾಡಿಗೆ'] },
  { category: 'Transport', keywords: ['transport', 'delivery', 'auto', 'petrol', 'diesel', 'freight', 'bhada', 'किराया गाड़ी'] },
  { category: 'Salary', keywords: ['salary', 'wage', 'wages', 'staff', 'pagar', 'sambaala', 'पगार', 'ಸಂಬಳ'] },
  { category: 'Maintenance', keywords: ['repair', 'maintenance', 'cleaning', 'plumber', 'marammat'] },
  { category: 'Phone & Internet', keywords: ['internet', 'wifi', 'recharge', 'phone', 'mobile bill'] },
  { category: 'Supplies', keywords: ['bags', 'packing', 'packaging', 'stationery', 'supplies'] },
];

const UNIT_MAP: Record<string, string> = {
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  किलो: 'kg',
  ಕೆಜಿ: 'kg',
  g: 'g',
  gm: 'g',
  gram: 'g',
  grams: 'g',
  l: 'L',
  ltr: 'L',
  litre: 'L',
  litres: 'L',
  liter: 'L',
  liters: 'L',
  लीटर: 'L',
  ಲೀಟರ್: 'L',
  pkt: 'packet',
  packet: 'packet',
  packets: 'packet',
  pack: 'packet',
  packs: 'packet',
  bag: 'bag',
  bags: 'bag',
  piece: 'piece',
  pieces: 'piece',
  pcs: 'piece',
  bottle: 'bottle',
  bottles: 'bottle',
  dozen: 'dozen',
};

const SPOKEN_ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Hindi
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
  bees: 20, tees: 30, chalis: 40, pachaas: 50, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  // Kannada
  ondu: 1, eradu: 2, mooru: 3, naalku: 4, aidu: 5, aaru: 6, elu: 7, entu: 8, ombhattu: 9, hattu: 10,
  ippattu: 20, muvattu: 30, nalavattu: 40, aivattu: 50,
};

const SPOKEN_MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  sau: 100,
  so: 100,
  nooru: 100,
  noor: 100,
  ainooru: 500,
  thousand: 1000,
  k: 1000,
  hajar: 1000,
  hazaar: 1000,
  savira: 1000,
  saavira: 1000,
  lakh: 100000,
  lac: 100000,
};

function convertSpokenNumbers(text: string): string {
  // Handle single-word special Kannada/Hindi shortcuts like "ainooru" -> 500
  let out = text.replace(/\bainooru\b/gi, '500');
  const tokens = out.split(/\s+/);
  const result: string[] = [];
  let i = 0;

  while (i < tokens.length) {
    const clean = tokens[i].toLowerCase().replace(/[^a-z0-9.]/g, '');
    if (clean in SPOKEN_ONES || clean in SPOKEN_MULTIPLIERS) {
      let total = 0;
      let current = 0;
      let consumed = 0;
      let j = i;
      while (j < tokens.length) {
        const w = tokens[j].toLowerCase().replace(/[^a-z0-9.]/g, '');
        if (w in SPOKEN_ONES) {
          current += SPOKEN_ONES[w];
          consumed++;
          j++;
        } else if (w in SPOKEN_MULTIPLIERS) {
          const mult = SPOKEN_MULTIPLIERS[w];
          if (mult === 100) {
            current = (current === 0 ? 1 : current) * 100;
          } else {
            current = (current === 0 ? 1 : current) * mult;
            total += current;
            current = 0;
          }
          consumed++;
          j++;
        } else {
          break;
        }
      }
      if (consumed > 0) {
        result.push(String(total + current));
        i += consumed;
        continue;
      }
    }
    result.push(tokens[i]);
    i++;
  }

  return result.join(' ');
}

function normalizeScriptDigits(input: string): string {
  // Convert Devanagari / Kannada digits if present
  const devanagari = '०१२३४५६७८९';
  const kannada = '೦೧೨೩೪೫೬೭೮೯';
  return input
    .split('')
    .map((ch) => {
      const d = devanagari.indexOf(ch);
      if (d !== -1) return String(d);
      const k = kannada.indexOf(ch);
      if (k !== -1) return String(k);
      return ch;
    })
    .join('');
}

function resolveDateFromText(lower: string): { date: string | null; range: ExtractedEntities['dateRangeLabel'] } {
  const now = new Date();
  const toIsoDate = (d: Date) => d.toISOString();

  if (/\b(yesterday|kal|ninne|कल|ನಿನ್ನೆ)\b/i.test(lower)) {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { date: toIsoDate(y), range: 'yesterday' };
  }
  if (/\b(this week|week|hafta|hafte|vaara|सप्ताह|ವಾರ)\b/i.test(lower)) {
    return { date: null, range: 'this_week' };
  }
  if (/\b(this month|month|mahina|tingalu|महीना|ತಿಂಗಳು)\b/i.test(lower)) {
    return { date: null, range: 'this_month' };
  }
  if (/\b(today|aaj|ivattu|indina|indu|आज|ಇವತ್ತು|ಇಂದು|இன்று|ఈరోజు)\b/i.test(lower)) {
    return { date: toIsoDate(now), range: 'today' };
  }
  return { date: null, range: null };
}

function extractQuantityAndUnit(text: string): {
  quantity: number | null;
  unit: string | null;
  cleanedText: string;
} {
  const unitKeys = Object.keys(UNIT_MAP).join('|');
  const regex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${unitKeys})(?=\\s|$|[.,!?])`, 'i');
  const match = text.match(regex);
  if (!match) {
    return { quantity: null, unit: null, cleanedText: text };
  }
  const qty = parseFloat(match[1]);
  const rawUnit = match[2].toLowerCase();
  const unit = UNIT_MAP[rawUnit] || rawUnit;
  const cleanedText = text.replace(match[0], ' ').replace(/\s+/g, ' ').trim();
  return {
    quantity: Number.isFinite(qty) && qty > 0 ? qty : null,
    unit,
    cleanedText,
  };
}

function extractAmountPaise(textWithoutQty: string): number | null {
  // Prefer numbers explicitly tagged with currency words/symbols
  const currencyPatterns = [
    /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|rupee|rupaye|rupayi|rupai|rs\.?|inr|रुपये|रुपए|ರೂಪಾಯಿ|ரூபாய்|రూపాయలు)/i,
    /(?:worth|for|of|ka|ki|ke)\s*([\d,]+(?:\.\d{1,2})?)/i,
  ];

  for (const pattern of currencyPatterns) {
    const m = textWithoutQty.match(pattern);
    if (m && m[1]) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) {
        return rupeesToPaise(val);
      }
    }
  }

  // Fallback: any standalone numeric value remaining
  const fallback = textWithoutQty.match(/\b([\d,]+(?:\.\d{1,2})?)\b/);
  if (fallback && fallback[1]) {
    const val = parseFloat(fallback[1].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0) {
      return rupeesToPaise(val);
    }
  }

  return null;
}

function extractCustomer(
  original: string,
  lower: string,
  knownCustomers: Array<{ id: number; name: string }>
): { customerId: number | null; customerName: string | null } {
  // 1. Check known customers (longest name first)
  const sorted = [...knownCustomers].sort((a, b) => b.name.length - a.name.length);
  for (const c of sorted) {
    const escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(original)) {
      return { customerId: c.id, customerName: c.name };
    }
  }

  // 2. Check Devanagari / Kannada script aliases for known customers
  for (const [scriptName, latinKey] of Object.entries(CUSTOMER_SCRIPT_ALIASES)) {
    if (original.includes(scriptName)) {
      const matched = knownCustomers.find((c) => c.name.toLowerCase() === latinKey);
      if (matched) {
        return { customerId: matched.id, customerName: matched.name };
      }
      return {
        customerId: null,
        customerName: latinKey.charAt(0).toUpperCase() + latinKey.slice(1),
      };
    }
  }

  // 3. Heuristic extraction for unseen customer names
  const stopWords = new Set([
    'today', 'yesterday', 'cash', 'upi', 'credit', 'udhaar', 'sale', 'sales', 'groceries',
    'rupees', 'rupaye', 'rupayi', 'electricity', 'rent', 'rice', 'sugar', 'milk', 'oil',
    'me', 'my', 'i', 'we', 'how', 'much', 'what', 'were', 'did', 'does', 'aaj', 'ivattu',
    'customers', 'customer', 'money', 'payment', 'reminder', 'bill', 'shop', 'store',
  ]);

  const patterns = [
    /\b([A-Z][a-z]{2,20})\s+(?:took|bought|owes|paid|gave|returned|ne|ko|ge)\b/,
    /\b(?:for|to|from|does)\s+([A-Z][a-z]{2,20})\b/,
    /^([a-z]{3,20})\s+(?:took|paid|gave|owes|ne|ko|ge)\b/i,
  ];

  for (const p of patterns) {
    const m = original.match(p) || lower.match(p);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (!stopWords.has(candidate.toLowerCase())) {
        const formatted = candidate.charAt(0).toUpperCase() + candidate.slice(1).toLowerCase();
        return { customerId: null, customerName: formatted };
      }
    }
  }

  return { customerId: null, customerName: null };
}

function extractProduct(
  original: string,
  lower: string,
  knownProducts: Array<{ id: number; name: string; unit: string; aliases: string[] }>
): { productId: number | null; productName: string | null; defaultUnit: string | null } {
  for (const prod of knownProducts) {
    const namesToCheck = [prod.name, ...prod.aliases];
    const synonyms = PRODUCT_SYNONYMS[prod.name.toLowerCase()] || [];
    for (const term of [...namesToCheck, ...synonyms]) {
      if (!term) continue;
      if (/[^\x00-\x7F]/.test(term)) {
        if (original.includes(term)) {
          return { productId: prod.id, productName: prod.name, defaultUnit: prod.unit };
        }
      } else {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
          return { productId: prod.id, productName: prod.name, defaultUnit: prod.unit };
        }
      }
    }
  }

  // Fallback check against built-in synonyms even if product isn't seeded yet
  for (const [canonical, terms] of Object.entries(PRODUCT_SYNONYMS)) {
    for (const term of terms) {
      const matched = /[^\x00-\x7F]/.test(term)
        ? original.includes(term)
        : new RegExp(`\\b${term}\\b`, 'i').test(lower);
      if (matched) {
        const title = canonical
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        return { productId: null, productName: title, defaultUnit: null };
      }
    }
  }

  return { productId: null, productName: null, defaultUnit: null };
}

function extractPaymentMethod(lower: string, original: string): PaymentMethod | null {
  if (/\b(upi|gpay|google pay|phonepe|paytm|online|qr|scan)\b/i.test(lower) || /यूपीआई|ಯುಪಿಐ/.test(original)) {
    return 'upi';
  }
  if (/\b(credit|udhaar|udhar|baki|baaki|khata|due|owe|udri)\b/i.test(lower) || /उधार|बकाया|ಉದ್ರಿ|ಬಾಕಿ/.test(original)) {
    return 'credit';
  }
  if (/\b(cash|nagad|rokda|hand cash)\b/i.test(lower) || /नकद|कैश|ನಗದು/.test(original)) {
    return 'cash';
  }
  return null;
}

function extractExpenseCategory(lower: string, original: string): string | null {
  for (const entry of EXPENSE_CATEGORIES) {
    for (const kw of entry.keywords) {
      if (/[^\x00-\x7F]/.test(kw)) {
        if (original.includes(kw)) return entry.category;
      } else if (new RegExp(`\\b${kw}\\b`, 'i').test(lower)) {
        return entry.category;
      }
    }
  }
  return null;
}

export function parseVoiceTranscript(
  rawTranscript: string,
  context: ParserContext,
  _language: LanguageCode = 'en'
): ParsedVoiceCommand {
  const normalizedDigits = normalizeScriptDigits(rawTranscript.trim());
  const normalized = convertSpokenNumbers(normalizedDigits);
  const lower = normalized.toLowerCase().replace(/[?!.,]+$/g, '').trim();

  // Check short confirmation/cancellation commands first (include \p{M} for Indic vowel signs/matras)
  const bare = lower.replace(/[^\p{L}\p{M}\p{N}\s']/gu, '').replace(/\s+/g, ' ').trim();
  const bareTokens = bare.split(' ').filter(Boolean);
  if (
    CONFIRM_WORDS.has(bare) ||
    (bareTokens.length <= 3 && bareTokens.every((tok) => CONFIRM_WORDS.has(tok)))
  ) {
    return {
      intent: 'CONFIRM',
      confidence: 0.98,
      entities: emptyEntities(),
      normalizedTranscript: normalized,
    };
  }
  if (
    CANCEL_WORDS.has(bare) ||
    (bareTokens.length <= 3 && bareTokens.every((tok) => CANCEL_WORDS.has(tok)))
  ) {
    return {
      intent: 'CANCEL',
      confidence: 0.98,
      entities: emptyEntities(),
      normalizedTranscript: normalized,
    };
  }

  const { quantity, unit: parsedUnit, cleanedText } = extractQuantityAndUnit(normalized);
  const amountPaise = extractAmountPaise(cleanedText);
  const customer = extractCustomer(normalized, lower, context.customers);
  const product = extractProduct(normalized, lower, context.products);
  const paymentMethod = extractPaymentMethod(lower, normalized);
  const expenseCategory = extractExpenseCategory(lower, normalized);
  const { date, range } = resolveDateFromText(lower);

  const entities: ExtractedEntities = {
    amountPaise,
    customerId: customer.customerId,
    customerName: customer.customerName,
    productId: product.productId,
    productName: product.productName,
    quantity,
    unit: parsedUnit ?? product.defaultUnit,
    paymentMethod,
    date,
    dateRangeLabel: range,
    expenseCategory,
  };

  // Intent classification rules (ordered carefully for accuracy)

  // 1. Payment Reminder
  if (
    /\b(reminder|remind|whatsapp|message|sandesh|yaad)\b/i.test(lower) ||
    /रिमाइंडर|ಜ್ಞಾಪನೆ/.test(normalized)
  ) {
    return {
      intent: 'PREPARE_PAYMENT_REMINDER',
      confidence: 0.9,
      entities,
      normalizedTranscript: normalized,
    };
  }

  // 2. Queries (Question indicators or query keywords without transaction verbs)
  const isQuestion =
    rawTranscript.includes('?') ||
    /^(how|what|check|show|tell|kitna|kitni|kitne|kya|eshtu|yestu|yenu)\b/i.test(lower) ||
    /\b(how much|how many|what were|what was|kitna|kitni|eshtu|yestu|कितना|कितनी|ಎಷ್ಟು|எவ்வளவு|ఎంత)\b/i.test(lower);

  if (isQuestion) {
    if (
      /\b(profit|margin|earned|kamai|munafa|labha|laabha)\b/i.test(lower) ||
      /मुनाफा|लाभ|ಲಾಭ/.test(normalized)
    ) {
      return { intent: 'QUERY_PROFIT', confidence: 0.92, entities, normalizedTranscript: normalized };
    }

    if (
      /\b(left|remaining|stock|inventory|available|bacha|baki hai|ulidide|stock ide)\b/i.test(lower) ||
      /बचा|स्टॉक|ಬಾಕಿ ಇದೆ|ದಾಸ್ತಾನು/.test(normalized)
    ) {
      return { intent: 'QUERY_INVENTORY', confidence: 0.9, entities, normalizedTranscript: normalized };
    }

    if (
      /\b(expense|expenses|spent|spend|kharch|kharcha|kharchu)\b/i.test(lower) ||
      /खर्च|ಖರ್ಚು/.test(normalized)
    ) {
      return { intent: 'QUERY_EXPENSES', confidence: 0.9, entities, normalizedTranscript: normalized };
    }

    if (
      /\b(sale|sales|sold|bikri|sell|vyapaar|maarata)\b/i.test(lower) ||
      /बिक्री|सेल|ಮಾರಾಟ|ಸೇಲ್/.test(normalized)
    ) {
      return { intent: 'QUERY_SALES', confidence: 0.92, entities, normalizedTranscript: normalized };
    }

    if (
      /\b(owe|owes|owing|balance|due|udhaar|udhar|baki|baaki|kottidare|kodabeku)\b/i.test(lower) ||
      /उधार|बकाया|ಬಾಕಿ|ಕೊಡಬೇಕು/.test(normalized)
    ) {
      if (entities.customerName && !/\bcustomers\b/i.test(lower)) {
        return {
          intent: 'QUERY_CUSTOMER_BALANCE',
          confidence: 0.94,
          entities,
          normalizedTranscript: normalized,
        };
      }
      return {
        intent: 'QUERY_TOTAL_OUTSTANDING',
        confidence: 0.92,
        entities,
        normalizedTranscript: normalized,
      };
    }

    if (entities.productName) {
      return { intent: 'QUERY_INVENTORY', confidence: 0.8, entities, normalizedTranscript: normalized };
    }
    if (entities.customerName) {
      return { intent: 'QUERY_CUSTOMER_BALANCE', confidence: 0.82, entities, normalizedTranscript: normalized };
    }
  }

  // 3. Repayment (customer paid back / returned / wapas diye / kottaru)
  if (
    /\b(paid back|pay back|repaid|repayment|returned|received from|collected from|wapas|vaapas|wapis|vapassu|kottaru|kottidare)\b/i.test(
      lower
    ) ||
    /वापस|जमा किए|ವಾಪಸ್|ಮರುಪಾವತಿ/.test(normalized)
  ) {
    return {
      intent: 'RECORD_REPAYMENT',
      confidence: 0.94,
      entities,
      normalizedTranscript: normalized,
    };
  }

  // 4. Inventory Purchase (bought stock / purchased / kharida / tandivi / kondidivi)
  if (
    /\b(bought|purchase|purchased|restock|stock added|kharida|khareeda|leke aaya|tandivi|kondidde|tande)\b/i.test(
      lower
    ) ||
    /खरीदा|ಖರೀದಿ|ತಂದೆ/.test(normalized)
  ) {
    return {
      intent: 'RECORD_PURCHASE',
      confidence: 0.93,
      entities,
      normalizedTranscript: normalized,
    };
  }

  // 5. Credit Sale (took on credit / udhaar / baki / credit sale)
  if (
    paymentMethod === 'credit' ||
    /\b(took|taken|on credit|udhaar|udhar|udri)\b/i.test(lower) ||
    /उधार लिया|ಉದ್ರಿ/.test(normalized)
  ) {
    return {
      intent: 'RECORD_CREDIT_SALE',
      confidence: 0.93,
      entities: { ...entities, paymentMethod: 'credit' },
      normalizedTranscript: normalized,
    };
  }

  // 6. Expense (paid for electricity/rent/etc or spent/kharch)
  if (
    expenseCategory !== null ||
    /\b(expense|spent|spend|paid for|bill paid|kharch|kharcha|kharchu)\b/i.test(lower) ||
    /खर्च|ಖರ್ಚು/.test(normalized)
  ) {
    return {
      intent: 'RECORD_EXPENSE',
      confidence: 0.9,
      entities,
      normalizedTranscript: normalized,
    };
  }

  // 7. Cash or UPI Sale
  if (
    /\b(sold|sale|sales|sell|bikri|becha|aaytu|aytu|hui|hua)\b/i.test(lower) ||
    /बिक्री|सेल|बेचा|ಮಾರಾಟ|ಸೇಲ್/.test(normalized)
  ) {
    return {
      intent: 'RECORD_SALE',
      confidence: 0.92,
      entities: {
        ...entities,
        paymentMethod: paymentMethod ?? 'cash',
      },
      normalizedTranscript: normalized,
    };
  }

  // 8. Check for "paid X rupees" with customer name vs general payment
  if (/\b(paid|gave|diya|diye|kotta)\b/i.test(lower) && entities.customerName && entities.amountPaise) {
    return {
      intent: 'RECORD_REPAYMENT',
      confidence: 0.82,
      entities,
      normalizedTranscript: normalized,
    };
  }

  if (/\b(paid|gave)\b/i.test(lower) && entities.amountPaise) {
    return {
      intent: 'RECORD_EXPENSE',
      confidence: 0.78,
      entities,
      normalizedTranscript: normalized,
    };
  }

  return {
    intent: 'UNKNOWN',
    confidence: 0.2,
    entities,
    normalizedTranscript: normalized,
  };
}

function emptyEntities(): ExtractedEntities {
  return {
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
  };
}
