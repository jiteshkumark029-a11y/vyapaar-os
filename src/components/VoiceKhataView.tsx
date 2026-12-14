import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mic, MicOff, Sparkles, Volume2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatCurrency, todayISO } from '../lib/i18n';
import {
  ParsedVoiceTransaction,
  VoiceTransactionType,
  parseVoiceTransaction,
} from '../lib/voiceParser';
import { PaymentMethod } from '../types';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export const VoiceKhataView: React.FC = () => {
  const {
    activeBusiness,
    customers,
    language,
    isOnline,
    saveCustomer,
    recordCustomerUdhaar,
    recordCustomerPayment,
    createSale,
    saveExpense,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const [speechLang, setSpeechLang] = useState<'hi-IN' | 'en-IN'>(
    language === 'hi' ? 'hi-IN' : 'en-IN'
  );
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [draft, setDraft] = useState<ParsedVoiceTransaction | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    if (!win.SpeechRecognition && !win.webkitSpeechRecognition) {
      setSpeechSupported(false);
    }
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const analyzeTranscript = async (text: string) => {
    if (!text.trim()) return;
    setAnalyzing(true);
    try {
      const parsed = await parseVoiceTransaction(
        text,
        speechLang === 'hi-IN' ? 'hi' : 'en',
        customers.map((c) => c.name),
        isOnline
      );
      setDraft(parsed);
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      showToast('Voice microphone is not supported in this browser; type your entry below.', 'info');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = speechLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        setTranscript(spoken);
        setListening(false);
        analyzeTranscript(spoken);
      };
      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed') {
          showToast('Microphone permission denied. Please allow mic access or type below.', 'error');
        } else {
          showToast(`Speech capture stopped (${ev.error}).`, 'info');
        }
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      showToast('Unable to start microphone.', 'error');
    }
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || draft.amount <= 0) {
      showToast('Please enter a valid positive amount before confirming.', 'error');
      return;
    }
    setSaving(true);
    try {
      const matchedCust = customers.find(
        (c) => c.name.toLowerCase() === draft.partyName.trim().toLowerCase()
      );

      if (draft.transactionType === 'udhaar_given') {
        const custId =
          matchedCust?.id ||
          (await saveCustomer({
            name: draft.partyName.trim() || 'Customer',
            phone: '',
            dueDate,
          }));
        if (custId) {
          await recordCustomerUdhaar(custId, draft.amount, dueDate, draft.notes, 'voice');
        }
      } else if (draft.transactionType === 'payment_received') {
        const custId =
          matchedCust?.id ||
          (await saveCustomer({
            name: draft.partyName.trim() || 'Customer',
            phone: '',
          }));
        if (custId) {
          await recordCustomerPayment(
            custId,
            draft.amount,
            draft.paymentMethod === 'credit' ? 'cash' : draft.paymentMethod,
            draft.notes,
            'voice'
          );
        }
      } else if (draft.transactionType === 'cash_sale') {
        await createSale({
          customerId: matchedCust?.id || 'walkin',
          customerName: matchedCust?.name || draft.partyName.trim() || 'Walk-in Customer',
          items: [
            {
              productId: '',
              productName: draft.notes || 'Voice Quick Sale',
              unit: 'pcs',
              quantity: 1,
              unitPrice: draft.amount,
              discount: 0,
              taxRate: 0,
              taxableAmount: draft.amount,
              taxAmount: 0,
              total: draft.amount,
            },
          ],
          discountTotal: 0,
          paidAmount: draft.amount,
          paymentMethod: draft.paymentMethod === 'credit' ? 'cash' : draft.paymentMethod,
          saleDate: todayISO(),
          notes: `Voice Khata: ${transcript}`,
          generateInvoice: false,
        });
      } else if (draft.transactionType === 'expense') {
        await saveExpense({
          title: draft.partyName.trim() || 'Shop Expense',
          category: 'Miscellaneous',
          amount: draft.amount,
          paymentMethod:
            draft.paymentMethod === 'credit'
              ? 'cash'
              : (draft.paymentMethod as 'cash' | 'upi' | 'card' | 'bank_transfer'),
          expenseDate: todayISO(),
          isRecurring: false,
          recurringInterval: 'none',
          notes: draft.notes,
        });
      }

      setDraft(null);
      setTranscript('');
      setDueDate('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Voice Khata (बोलकर खाता)
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Speak in Hindi or English. Nothing is saved until you review and confirm the parsed entry.
        </p>
      </div>

      {/* Voice Input Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSpeechLang('hi-IN')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                speechLang === 'hi-IN'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              हिन्दी / Hinglish
            </button>
            <button
              type="button"
              onClick={() => setSpeechLang('en-IN')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                speechLang === 'en-IN'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              English (India)
            </button>
          </div>

          <span className="text-xs text-slate-500">
            {isOnline ? 'AI + Offline Parser Ready' : 'Offline NLP Parser Active'}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center py-4 gap-3">
          <button
            type="button"
            onClick={toggleListening}
            disabled={!speechSupported}
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-transform active:scale-95 shadow-sm ${
              listening
                ? 'bg-rose-600 text-white'
                : 'bg-teal-700 text-white hover:bg-teal-800 disabled:bg-slate-300'
            }`}
            aria-label={listening ? 'Stop listening' : 'Start speaking'}
          >
            {listening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
          </button>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {listening
              ? 'Listening... Speak clearly now'
              : speechSupported
                ? 'Tap microphone and say e.g. "Ramesh ko 500 rupaye ka udhaar diya"'
                : 'Browser microphone unavailable — type or pick a phrase below'}
          </p>
        </div>

        {/* Editable Transcript Box */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Recognized or Typed Phrase
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder='e.g. "Ramesh ko 500 rupaye ka udhaar diya"'
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
            <button
              type="button"
              disabled={!transcript.trim() || analyzing}
              onClick={() => analyzeTranscript(transcript)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-teal-700 px-4 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {analyzing ? 'Parsing...' : 'Parse Entry'}
            </button>
          </div>
        </div>

        {/* Quick Example Chips (Clickable test buttons) */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            'Ramesh ko 500 rupaye ka udhaar diya',
            'Suresh ne 1200 rupaye UPI se jama kiye',
            'Tea and delivery expense 250 rupees',
            'Walk-in cash sale 450 rupees',
          ].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setTranscript(sample);
                analyzeTranscript(sample);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Volume2 className="w-3.5 h-3.5 text-teal-600" />
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* Mandatory Confirmation Screen */}
      {draft && (
        <form
          onSubmit={handleConfirmSave}
          className="rounded-2xl border border-teal-600/40 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
              <h2 className="text-base font-bold">Confirm Voice Entry Before Saving</h2>
            </div>
            <span className="text-xs text-slate-500">
              Source: {draft.parserSource === 'gemini' ? 'Smart AI' : 'Offline NLP'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Transaction Type</label>
              <select
                value={draft.transactionType}
                onChange={(e) =>
                  setDraft({ ...draft, transactionType: e.target.value as VoiceTransactionType })
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="udhaar_given">Udhaar Given (Credit to Customer)</option>
                <option value="payment_received">Payment Received (Jama)</option>
                <option value="cash_sale">Direct Sale</option>
                <option value="expense">Business Expense</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                {draft.transactionType === 'expense' ? 'Expense Title' : 'Customer Name'}
              </label>
              <input
                required
                value={draft.partyName}
                onChange={(e) => setDraft({ ...draft, partyName: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Amount ({currency})</label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={draft.amount}
                onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Payment Method</label>
              <select
                value={draft.paymentMethod}
                onChange={(e) => setDraft({ ...draft, paymentMethod: e.target.value as PaymentMethod })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="credit">Credit (Udhaar)</option>
              </select>
            </div>

            {draft.transactionType === 'udhaar_given' && (
              <div>
                <label className="block text-xs font-medium mb-1">Payment Due Date (Optional)</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
            )}

            <div className={draft.transactionType === 'udhaar_given' ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-medium mb-1">Notes</label>
              <input
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500">
              Preview: <strong className="text-slate-900 dark:text-white">{draft.partyName}</strong> ·{' '}
              <span className="font-mono-num font-bold">{formatCurrency(draft.amount, currency)}</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Discard
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Confirm & Save Transaction'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
