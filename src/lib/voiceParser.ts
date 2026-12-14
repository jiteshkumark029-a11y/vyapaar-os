import { Language, PaymentMethod } from '../types';

export type VoiceTransactionType = 'udhaar_given' | 'payment_received' | 'cash_sale' | 'expense';

export interface ParsedVoiceTransaction {
  transactionType: VoiceTransactionType;
  partyName: string;
  amount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  confidence: number;
  parserSource: 'gemini' | 'offline_nlp';
}

// Offline-first Hindi/Hinglish/English rule parser for voice transcripts
export function parseVoiceOffline(
  transcript: string,
  knownCustomerNames: string[] = []
): ParsedVoiceTransaction {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();

  // Extract numeric amount (supports "500", "1,200", "₹500", "500.50")
  const normalizedNumText = lower.replace(/,/g, '');
  const amountMatches = normalizedNumText.match(/\d+(?:\.\d{1,2})?/g);
  const amount = amountMatches ? Math.max(0, Number(amountMatches[0])) : 0;

  // Determine transaction type
  let transactionType: VoiceTransactionType = 'cash_sale';
  let paymentMethod: PaymentMethod = 'cash';

  const isUdhaarGiven =
    /udhaar|udhar|credit|baki|baaki|उधार|बाकी|diya|diye|dena/.test(lower) &&
    !/jama|wapas|vapas|mila|mile|received|paid back|वापस|जमा|दिए वापस/.test(lower);
  const isPaymentReceived =
    /jama|wapas|vapas|received|paid|payment|mila|mile|लौटाया|जमा|मिले|वापस/.test(lower);
  const isExpense =
    /kharch|kharcha|expense|spent|bill|rent|bijli|petrol|chai|tea|transport|kiraya|खर्च|बिल|किराया/.test(lower);

  if (isExpense) {
    transactionType = 'expense';
  } else if (isUdhaarGiven) {
    transactionType = 'udhaar_given';
    paymentMethod = 'credit';
  } else if (isPaymentReceived) {
    transactionType = 'payment_received';
  }

  if (transactionType !== 'udhaar_given') {
    if (/upi|gpay|phonepe|paytm|qr|यूपीआई/.test(lower)) paymentMethod = 'upi';
    else if (/card|कार्ड/.test(lower)) paymentMethod = 'card';
    else if (/bank|neft|imps|transfer|बैंक/.test(lower)) paymentMethod = 'bank_transfer';
    else paymentMethod = 'cash';
  }

  // Try matching known customer names first
  let partyName = '';
  for (const name of knownCustomerNames) {
    if (name && lower.includes(name.toLowerCase())) {
      partyName = name;
      break;
    }
  }

  // Heuristic extraction of name before "ko", "ne", "se", "for", "to"
  if (!partyName) {
    const koMatch = clean.match(/^([A-Za-z\u0900-\u097F\s]{2,32}?)\s+(?:ko|ne|se|ka|ki|ke|को|ने|से|का|to|from)\b/i);
    if (koMatch && koMatch[1]) {
      partyName = koMatch[1].trim();
    } else {
      const stripped = clean
        .replace(/\d+(?:[.,]\d+)?/g, '')
        .replace(/\b(rupaye|rupees|rs|inr|ka|ki|ke|ko|ne|udhaar|udhar|diya|jama|kiya|cash|upi|se|expense|kharcha|paid|received)\b/gi, '')
        .trim();
      partyName = stripped.split(/\s+/).slice(0, 3).join(' ') || (transactionType === 'expense' ? 'Shop Expense' : 'Walk-in Customer');
    }
  }

  return {
    transactionType,
    partyName,
    amount,
    paymentMethod,
    notes: clean.slice(0, 200),
    confidence: amount > 0 && partyName ? 0.78 : 0.45,
    parserSource: 'offline_nlp',
  };
}

export async function parseVoiceTransaction(
  transcript: string,
  language: Language,
  knownCustomerNames: string[],
  isOnline: boolean
): Promise<ParsedVoiceTransaction> {
  if (!isOnline) {
    return parseVoiceOffline(transcript, knownCustomerNames);
  }

  try {
    const res = await fetch('/api/voice-khata/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript,
        language,
        customerNames: knownCustomerNames.slice(0, 40),
      }),
    });

    if (!res.ok) {
      return parseVoiceOffline(transcript, knownCustomerNames);
    }

    const data = await res.json();
    const p = data?.parsed;
    if (!p || typeof p.amount !== 'number') {
      return parseVoiceOffline(transcript, knownCustomerNames);
    }

    const validTypes: VoiceTransactionType[] = ['udhaar_given', 'payment_received', 'cash_sale', 'expense'];
    const validMethods: PaymentMethod[] = ['cash', 'upi', 'card', 'bank_transfer', 'credit'];

    return {
      transactionType: validTypes.includes(p.transactionType) ? p.transactionType : 'cash_sale',
      partyName: String(p.partyName || 'Walk-in Customer').slice(0, 100),
      amount: Math.max(0, Number(p.amount) || 0),
      paymentMethod: validMethods.includes(p.paymentMethod) ? p.paymentMethod : 'cash',
      notes: String(p.notes || transcript).slice(0, 250),
      confidence: Number(p.confidence) || 0.85,
      parserSource: 'gemini',
    };
  } catch {
    return parseVoiceOffline(transcript, knownCustomerNames);
  }
}
