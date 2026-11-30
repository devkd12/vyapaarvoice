import { describe, expect, it } from 'vitest';
import { parseVoiceTranscript, type ParserContext } from '../src/shared/voiceParser.js';

const mockContext: ParserContext = {
  customers: [
    { id: 1, name: 'Ramesh' },
    { id: 2, name: 'Suresh' },
    { id: 3, name: 'Lakshmi' },
    { id: 4, name: 'Priya' },
    { id: 5, name: 'Manjunath' },
  ],
  products: [
    { id: 1, name: 'Rice', unit: 'kg', aliases: ['chawal', 'akki'] },
    { id: 2, name: 'Sugar', unit: 'kg', aliases: ['cheeni', 'sakkare'] },
    { id: 3, name: 'Milk', unit: 'L', aliases: ['doodh', 'haalu'] },
    { id: 4, name: 'Cooking Oil', unit: 'L', aliases: ['oil', 'tel', 'enne'] },
    { id: 5, name: 'Wheat Flour', unit: 'kg', aliases: ['atta'] },
    { id: 6, name: 'Tea Powder', unit: 'packet', aliases: ['tea', 'chai patti'] },
  ],
};

describe('Voice Intelligence Engine - Deterministic Parser', () => {
  it('parses cash sale in English', () => {
    const res = parseVoiceTranscript('Sold groceries worth 500 rupees in cash.', mockContext);
    expect(res.intent).toBe('RECORD_SALE');
    expect(res.entities.amountPaise).toBe(50000);
    expect(res.entities.paymentMethod).toBe('cash');
  });

  it('parses UPI sale with Indian comma formatting', () => {
    const res = parseVoiceTranscript('Sold groceries worth ₹1,250 via UPI.', mockContext);
    expect(res.intent).toBe('RECORD_SALE');
    expect(res.entities.amountPaise).toBe(125000);
    expect(res.entities.paymentMethod).toBe('upi');
  });

  it('parses credit sale for Ramesh', () => {
    const res = parseVoiceTranscript(
      'Ramesh took groceries worth 450 rupees on credit.',
      mockContext
    );
    expect(res.intent).toBe('RECORD_CREDIT_SALE');
    expect(res.entities.customerName).toBe('Ramesh');
    expect(res.entities.customerId).toBe(1);
    expect(res.entities.amountPaise).toBe(45000);
    expect(res.entities.paymentMethod).toBe('credit');
  });

  it('parses customer repayment', () => {
    const res = parseVoiceTranscript('Ramesh paid back 200 rupees today.', mockContext);
    expect(res.intent).toBe('RECORD_REPAYMENT');
    expect(res.entities.customerName).toBe('Ramesh');
    expect(res.entities.amountPaise).toBe(20000);
  });

  it('distinguishes quantity from amount in inventory purchase', () => {
    const res = parseVoiceTranscript(
      'Bought 20 kilos of rice for 1200 rupees.',
      mockContext
    );
    expect(res.intent).toBe('RECORD_PURCHASE');
    expect(res.entities.productName).toBe('Rice');
    expect(res.entities.productId).toBe(1);
    expect(res.entities.quantity).toBe(20);
    expect(res.entities.unit).toBe('kg');
    expect(res.entities.amountPaise).toBe(120000);
  });

  it('parses categorized business expense', () => {
    const res = parseVoiceTranscript('Paid 300 rupees for electricity.', mockContext);
    expect(res.intent).toBe('RECORD_EXPENSE');
    expect(res.entities.amountPaise).toBe(30000);
    expect(res.entities.expenseCategory).toBe('Electricity');
  });

  it('parses spoken English numbers', () => {
    const res = parseVoiceTranscript('Sold sugar worth five hundred rupees in cash', mockContext);
    expect(res.intent).toBe('RECORD_SALE');
    expect(res.entities.amountPaise).toBe(50000);
    expect(res.entities.productName).toBe('Sugar');
  });

  it('parses customer balance and total outstanding queries', () => {
    const q1 = parseVoiceTranscript('How much does Ramesh owe me?', mockContext);
    expect(q1.intent).toBe('QUERY_CUSTOMER_BALANCE');
    expect(q1.entities.customerName).toBe('Ramesh');

    const q2 = parseVoiceTranscript('How much money do customers owe me?', mockContext);
    expect(q2.intent).toBe('QUERY_TOTAL_OUTSTANDING');
  });

  it('parses sales, profit, and inventory queries', () => {
    expect(parseVoiceTranscript('What were my sales today?', mockContext).intent).toBe('QUERY_SALES');
    const profit = parseVoiceTranscript('What was my profit this week?', mockContext);
    expect(profit.intent).toBe('QUERY_PROFIT');
    expect(profit.entities.dateRangeLabel).toBe('this_week');

    const inv = parseVoiceTranscript('How much rice is left?', mockContext);
    expect(inv.intent).toBe('QUERY_INVENTORY');
    expect(inv.entities.productName).toBe('Rice');
  });

  it('parses Hinglish and Hindi Devanagari commands', () => {
    const h1 = parseVoiceTranscript('Aaj 500 rupaye ki sale hui.', mockContext);
    expect(h1.intent).toBe('RECORD_SALE');
    expect(h1.entities.amountPaise).toBe(50000);

    const h2 = parseVoiceTranscript('Ramesh ne 200 rupaye wapas diye.', mockContext);
    expect(h2.intent).toBe('RECORD_REPAYMENT');
    expect(h2.entities.customerName).toBe('Ramesh');
    expect(h2.entities.amountPaise).toBe(20000);

    const h3 = parseVoiceTranscript('रमेश ने 200 रुपये वापस दिए', mockContext);
    expect(h3.intent).toBe('RECORD_REPAYMENT');
    expect(h3.entities.customerName).toBe('Ramesh');
    expect(h3.entities.amountPaise).toBe(20000);
  });

  it('parses Kanglish and Kannada script commands', () => {
    const k1 = parseVoiceTranscript('Ivattu 500 rupayi sale aaytu.', mockContext);
    expect(k1.intent).toBe('RECORD_SALE');
    expect(k1.entities.amountPaise).toBe(50000);

    const k2 = parseVoiceTranscript('ಇವತ್ತು 500 ರೂಪಾಯಿ ಸೇಲ್ ಆಯ್ತು', mockContext);
    expect(k2.intent).toBe('RECORD_SALE');
    expect(k2.entities.amountPaise).toBe(50000);
  });

  it('parses confirm and cancel words across languages', () => {
    expect(parseVoiceTranscript('Yes', mockContext).intent).toBe('CONFIRM');
    expect(parseVoiceTranscript('Haan', mockContext).intent).toBe('CONFIRM');
    expect(parseVoiceTranscript('ಹೌದು', mockContext).intent).toBe('CONFIRM');
    expect(parseVoiceTranscript('Cancel', mockContext).intent).toBe('CANCEL');
    expect(parseVoiceTranscript('Nahi', mockContext).intent).toBe('CANCEL');
    expect(parseVoiceTranscript('ಬೇಡ', mockContext).intent).toBe('CANCEL');
  });
});
