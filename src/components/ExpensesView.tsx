import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileText, Paperclip, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { computeDashboardMetrics, getDateRange } from '../lib/analytics';
import { downloadCSV } from '../lib/csvExport';
import { formatCurrency, formatDateShort, todayISO } from '../lib/i18n';
import { buildFinancialReportPDF } from '../lib/pdfGenerator';
import { ExpensePaymentMethod } from '../types';

const EXPENSE_CATEGORIES = [
  'Rent',
  'Utilities',
  'Transport',
  'Packaging',
  'Salaries',
  'Supplies',
  'Marketing',
  'Maintenance',
  'Miscellaneous',
];

const CHART_COLORS = ['#0f766e', '#0284c7', '#d97706', '#dc2626', '#4f46e5', '#059669', '#64748b'];

export const ExpensesView: React.FC = () => {
  const {
    activeBusiness,
    sales,
    purchases,
    expenses,
    customers,
    suppliers,
    products,
    saveExpense,
    deleteExpense,
    uploadExpenseAttachment,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('month');
  const [showAdd, setShowAdd] = useState(false);

  // Add Expense form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>('upi');
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringInterval, setRecurringInterval] = useState<'monthly' | 'weekly'>('monthly');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [notes, setNotes] = useState('');

  const range = useMemo(() => getDateRange(period), [period]);
  const metrics = useMemo(
    () => computeDashboardMetrics(sales, purchases, expenses, customers, suppliers, products, range),
    [sales, purchases, expenses, customers, suppliers, products, range]
  );

  const periodExpenses = useMemo(
    () => expenses.filter((e) => e.expenseDate >= range.start && e.expenseDate <= range.end),
    [expenses, range]
  );

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of periodExpenses) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);
  }, [periodExpenses]);

  const dailySeries = useMemo(() => {
    const map = new Map<string, { date: string; expenses: number; revenue: number }>();
    for (const e of periodExpenses) {
      const cur = map.get(e.expenseDate) || { date: e.expenseDate, expenses: 0, revenue: 0 };
      cur.expenses += e.amount;
      map.set(e.expenseDate, cur);
    }
    for (const s of sales) {
      if (s.status === 'cancelled') continue;
      if (s.saleDate >= range.start && s.saleDate <= range.end) {
        const cur = map.get(s.saleDate) || { date: s.saleDate, expenses: 0, revenue: 0 };
        cur.revenue += s.grandTotal;
        map.set(s.saleDate, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.date > b.date ? 1 : -1));
  }, [periodExpenses, sales, range]);

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadExpenseAttachment(file);
      if (url) {
        setAttachmentUrl(url);
        showToast('Receipt attached', 'success');
      }
    } catch {
      showToast('Failed to upload attachment.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(amount) <= 0) return;
    await saveExpense({
      title: title.trim(),
      category,
      amount: Number(amount),
      paymentMethod,
      expenseDate,
      isRecurring,
      recurringInterval: isRecurring ? recurringInterval : 'none',
      attachmentUrl,
      notes,
    });
    setShowAdd(false);
    setTitle('');
    setAmount('');
    setAttachmentUrl('');
    setNotes('');
  };

  const handleExportPDF = async () => {
    if (!activeBusiness) return;
    const periodSales = sales.filter((s) => s.saleDate >= range.start && s.saleDate <= range.end);
    const pdf = await buildFinancialReportPDF(
      activeBusiness,
      periodSales,
      periodExpenses,
      `${formatDateShort(range.start)} to ${formatDateShort(range.end)}`
    );
    pdf.save(`VyaparOS-Financial-Report-${range.start}.pdf`);
    showToast('High-quality PDF report saved', 'success');
  };

  const handleExportCSV = () => {
    downloadCSV(
      `vyaparos-expenses-${range.start}.csv`,
      ['Date', 'Title', 'Category', 'Amount', 'Method', 'Recurring', 'Notes'],
      periodExpenses.map((e) => [
        e.expenseDate,
        e.title,
        e.category,
        e.amount,
        e.paymentMethod,
        e.isRecurring ? e.recurringInterval : 'no',
        e.notes || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Expenses & Profit Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Clear separation of billed revenue, cash collected, credit issued, and net profit
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={handleExportPDF}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
          >
            <FileText className="w-3.5 h-3.5" /> PDF Report
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        </div>
      </div>

      {/* Period Toggle */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
        {(
          [
            ['today', 'Daily'],
            ['week', 'Weekly'],
            ['month', 'Monthly'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setPeriod(k)}
            className={`px-4 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg ${
              period === k
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Financial Clarity Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs text-slate-500">Billed Revenue</span>
          <p className="mt-1 text-lg font-bold font-mono-num">
            {formatCurrency(metrics.salesRevenue, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs text-slate-500">Cash / Digital Received</span>
          <p className="mt-1 text-lg font-bold font-mono-num text-emerald-600">
            {formatCurrency(metrics.cashCollectedFromSales, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs text-slate-500">Credit Issued (Period)</span>
          <p className="mt-1 text-lg font-bold font-mono-num text-amber-600">
            {formatCurrency(metrics.creditIssuedInPeriod, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs text-slate-500">Operating Expenses</span>
          <p className="mt-1 text-lg font-bold font-mono-num text-rose-600">
            {formatCurrency(metrics.expensesTotal, currency)}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs text-slate-500">Estimated Net Profit</span>
          <p
            className={`mt-1 text-lg font-bold font-mono-num ${
              metrics.estimatedProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatCurrency(metrics.estimatedProfit, currency)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold mb-4">Date-wise Revenue vs Expense</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={52} />
                <Tooltip formatter={(val) => formatCurrency(Number(val || 0), currency)} />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expense" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold mb-4">Category-wise Expense Share</h2>
          {categoryChartData.length === 0 ? (
            <p className="text-xs text-slate-500 py-16 text-center">No expenses in this period.</p>
          ) : (
            <div className="h-60 w-full flex items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {categoryChartData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatCurrency(Number(val || 0), currency)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Expense Ledger */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {periodExpenses.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No expenses logged for this period.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {periodExpenses.map((exp) => (
              <div key={exp.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm truncate">{exp.title}</p>
                    {exp.isRecurring && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-400">
                        <Repeat className="w-3 h-3" /> {exp.recurringInterval}
                      </span>
                    )}
                    {exp.attachmentUrl && (
                      <a
                        href={exp.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-500 hover:text-teal-700"
                        title="View receipt"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {exp.category} · {formatDateShort(exp.expenseDate)} · {exp.paymentMethod.toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                    {formatCurrency(exp.amount, currency)}
                  </span>
                  <button
                    onClick={() => deleteExpense(exp.id)}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                    aria-label="Delete expense"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold">Add Business Expense</h2>
              <button onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Expense Title (e.g. Electricity Bill) *"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount *"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                  />
                  Recurring expense
                </label>
                {isRecurring && (
                  <select
                    value={recurringInterval}
                    onChange={(e) => setRecurringInterval(e.target.value as 'monthly' | 'weekly')}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                  </select>
                )}
              </div>

              <div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400 cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" />
                  {uploading ? 'Uploading receipt...' : attachmentUrl ? 'Receipt attached' : 'Attach receipt photo (optional)'}
                  <input type="file" accept="image/*" onChange={handleUploadReceipt} className="hidden" />
                </label>
              </div>

              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={uploading}
                className="w-full min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold"
              >
                Save Expense
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
