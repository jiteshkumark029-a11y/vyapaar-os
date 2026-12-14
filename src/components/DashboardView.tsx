import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  Download,
  FileText,
  Mic,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  DateFilterPreset,
  buildMonthlyChartSeries,
  computeBusinessHealth,
  computeCashflowForecast,
  computeDashboardMetrics,
  detectQuietLeaks,
  getDateRange,
} from '../lib/analytics';
import { formatCurrency, formatDateShort, t, todayISO } from '../lib/i18n';
import { buildFinancialReportPDF } from '../lib/pdfGenerator';
import { AppTab } from '../types';

export const DashboardView: React.FC<{ onNavigate: (tab: AppTab) => void }> = ({ onNavigate }) => {
  const {
    activeBusiness,
    sales,
    purchases,
    expenses,
    customers,
    suppliers,
    products,
    language,
    showToast,
  } = useApp();

  const [preset, setPreset] = useState<DateFilterPreset>('today');
  const [customStart, setCustomStart] = useState(todayISO());
  const [customEnd, setCustomEnd] = useState(todayISO());

  const currency = activeBusiness?.currency || 'INR';
  const range = useMemo(
    () => getDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(sales, purchases, expenses, customers, suppliers, products, range),
    [sales, purchases, expenses, customers, suppliers, products, range]
  );

  const periodSalesCount = useMemo(
    () =>
      sales.filter(
        (s) => s.status !== 'cancelled' && s.saleDate >= range.start && s.saleDate <= range.end
      ).length,
    [sales, range]
  );

  const todayMetrics = useMemo(() => {
    const today = todayISO();
    return computeDashboardMetrics(sales, purchases, expenses, customers, suppliers, products, {
      start: today,
      end: today,
    });
  }, [sales, purchases, expenses, customers, suppliers, products]);

  const monthlySeries = useMemo(
    () => buildMonthlyChartSeries(sales, expenses, purchases, 6),
    [sales, expenses, purchases]
  );

  const quietLeaks = useMemo(() => detectQuietLeaks(expenses), [expenses]);
  const cashflow = useMemo(
    () => computeCashflowForecast(sales, expenses, purchases, customers),
    [sales, expenses, purchases, customers]
  );
  const health = useMemo(
    () => computeBusinessHealth(sales, expenses, customers, products),
    [sales, expenses, customers, products]
  );

  const recentTransactions = useMemo(() => {
    const combined = [
      ...sales.slice(0, 8).map((s) => ({
        id: s.id,
        title: s.customerName,
        sub: `${s.invoiceNumber} · ${formatDateShort(s.saleDate)} · ${s.paymentMethod.toUpperCase()}`,
        amount: s.grandTotal,
        kind: 'in' as const,
        date: s.saleDate,
        target: 'sales' as AppTab,
      })),
      ...expenses.slice(0, 6).map((e) => ({
        id: e.id,
        title: e.title,
        sub: `${e.category} · ${formatDateShort(e.expenseDate)} · ${e.paymentMethod.toUpperCase()}`,
        amount: e.amount,
        kind: 'out' as const,
        date: e.expenseDate,
        target: 'expenses' as AppTab,
      })),
    ];
    return combined.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 7);
  }, [sales, expenses]);

  const handleDownloadPeriodPDF = async () => {
    if (!activeBusiness) return;
    const periodSales = sales.filter((s) => s.saleDate >= range.start && s.saleDate <= range.end);
    const periodExpenses = expenses.filter((e) => e.expenseDate >= range.start && e.expenseDate <= range.end);
    const pdf = await buildFinancialReportPDF(
      activeBusiness,
      periodSales,
      periodExpenses,
      `${formatDateShort(range.start)} to ${formatDateShort(range.end)}`
    );
    pdf.save(`VyaparOS-Business-Report-${range.start}.pdf`);
    showToast('Business report PDF saved', 'success');
  };

  const quickActions: {
    id: AppTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    primary?: boolean;
    iconColor?: string;
  }[] = [
    {
      id: 'sales',
      label: t(language, 'addSale'),
      shortLabel: language === 'hi' ? 'बिक्री' : 'Sale',
      icon: Plus,
      primary: true,
    },
    {
      id: 'voice',
      label: t(language, 'voice'),
      shortLabel: language === 'hi' ? 'वॉइस' : 'Voice',
      icon: Mic,
      iconColor: 'text-teal-600 dark:text-teal-400',
    },
    {
      id: 'customers',
      label: t(language, 'addCustomer'),
      shortLabel: language === 'hi' ? 'उधार' : 'Udhaar',
      icon: BookOpen,
      iconColor: 'text-amber-600 dark:text-amber-400',
    },
    {
      id: 'expenses',
      label: t(language, 'addExpense'),
      shortLabel: language === 'hi' ? 'खर्च' : 'Expense',
      icon: Wallet,
      iconColor: 'text-rose-600 dark:text-rose-400',
    },
    {
      id: 'invoices',
      label: t(language, 'createInvoice'),
      shortLabel: language === 'hi' ? 'बिल' : 'Bill',
      icon: FileText,
      iconColor: 'text-slate-700 dark:text-slate-300',
    },
  ];

  const periodLabel =
    range.start === range.end
      ? formatDateShort(range.start)
      : `${formatDateShort(range.start)} — ${formatDateShort(range.end)}`;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Period Selector Rail */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/75 dark:bg-slate-800/90 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              ['today', t(language, 'today')],
              ['yesterday', t(language, 'yesterday')],
              ['week', t(language, 'thisWeek')],
              ['month', t(language, 'thisMonth')],
              ['custom', t(language, 'customRange')],
            ] as [DateFilterPreset, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setPreset(key)}
              className={`px-3.5 py-1.5 min-h-[36px] text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                preset === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="flex-1 sm:flex-initial min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
            />
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="flex-1 sm:flex-initial min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
            />
          </div>
        )}
      </div>

      {/* Hero Business Position Card */}
      <section className="rounded-3xl bg-slate-900 dark:bg-slate-900 text-white border border-slate-800 p-5 sm:p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {activeBusiness?.logoUrl ? (
              <img
                src={activeBusiness.logoUrl}
                alt={activeBusiness.name}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-2xl object-contain bg-white p-1 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-teal-400 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-display font-bold tracking-tight truncate text-white">
                {activeBusiness?.name || t(language, 'dashboard')}
              </h1>
              <p className="text-xs text-slate-400 truncate">{periodLabel}</p>
            </div>
          </div>

          <button
            onClick={handleDownloadPeriodPDF}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-teal-400" />
            <span>PDF</span>
          </button>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-400">{t(language, 'todaySales')}</p>
            <p className="mt-1 text-3xl sm:text-4xl font-bold font-mono-num tracking-tight text-white">
              {formatCurrency(metrics.salesRevenue, currency)}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-medium text-slate-400">{t(language, 'estimatedProfit')}</p>
            <p
              className={`mt-0.5 text-xl sm:text-2xl font-bold font-mono-num ${
                metrics.estimatedProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {metrics.estimatedProfit >= 0 ? '+' : ''}
              {formatCurrency(metrics.estimatedProfit, currency)}
            </p>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-800 grid grid-cols-3 gap-3">
          <div>
            <p className="text-[11px] text-slate-400 truncate">Cash / UPI In</p>
            <p className="mt-0.5 text-sm sm:text-base font-bold font-mono-num text-teal-300 truncate">
              {formatCurrency(metrics.cashCollectedFromSales, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400 truncate">{t(language, 'todayPurchases')}</p>
            <p className="mt-0.5 text-sm sm:text-base font-bold font-mono-num text-white truncate">
              {formatCurrency(metrics.purchasesTotal, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400 truncate">{t(language, 'todayExpenses')}</p>
            <p className="mt-0.5 text-sm sm:text-base font-bold font-mono-num text-amber-300 truncate">
              {formatCurrency(metrics.expensesTotal, currency)}
            </p>
          </div>
        </div>
      </section>

      {/* Mobile-First Thumb Launchpad + Desktop Quick Action Row */}
      <section aria-label="Quick Actions">
        <div className="grid grid-cols-5 gap-2 sm:hidden">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                onClick={() => onNavigate(act.id)}
                className="flex flex-col items-center gap-1.5 py-1 group"
              >
                <span
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform active:scale-95 ${
                    act.primary
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${act.primary ? 'text-white' : act.iconColor}`} />
                </span>
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 leading-tight truncate max-w-full">
                  {act.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden sm:flex flex-wrap items-center gap-2.5">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                onClick={() => onNavigate(act.id)}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  act.primary
                    ? 'bg-teal-700 text-white hover:bg-teal-800 shadow-xs'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-4 h-4 ${act.primary ? 'text-white' : act.iconColor}`} />
                {act.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Balances & Stock Strip (2x2 on mobile, 4-col on desktop) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          onClick={() => onNavigate('customers')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 hover:border-teal-600/50 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-3 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {t(language, 'customerUdhaar')}
          </p>
          <p className="mt-1 text-base sm:text-xl font-bold font-mono-num text-amber-600 dark:text-amber-400 truncate">
            {formatCurrency(metrics.totalCustomerUdhaar, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {metrics.overdueUdhaarCount > 0
              ? `${metrics.overdueUdhaarCount} overdue`
              : 'On schedule'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('purchases')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 hover:border-teal-600/50 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-3 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {t(language, 'supplierDues')}
          </p>
          <p className="mt-1 text-base sm:text-xl font-bold font-mono-num text-slate-900 dark:text-white truncate">
            {formatCurrency(metrics.totalSupplierDues, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {suppliers.length} suppliers
          </p>
        </button>

        <button
          onClick={() => onNavigate('inventory')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 hover:border-teal-600/50 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                metrics.lowStockProducts.length > 0
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <Package className="w-4 h-4" />
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-3 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {t(language, 'lowStockItems')}
          </p>
          <p
            className={`mt-1 text-base sm:text-xl font-bold font-mono-num ${
              metrics.lowStockProducts.length > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {metrics.lowStockProducts.length} items
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Stock: {formatCurrency(metrics.inventoryCostValue, currency)}
          </p>
        </button>

        <button
          onClick={() => onNavigate('sales')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 hover:border-teal-600/50 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-3 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Total Bills
          </p>
          <p className="mt-1 text-base sm:text-xl font-bold font-mono-num text-slate-900 dark:text-white truncate">
            {periodSalesCount} sales
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {customers.length} customers
          </p>
        </button>
      </section>

      {/* Recent Transactions & Low Stock (High-utility mobile priority) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'recentTransactions')}
            </h2>
            <button
              onClick={() => onNavigate('sales')}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              View all
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">No transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx) => (
                <button
                  key={tx.id}
                  onClick={() => onNavigate(tx.target)}
                  className="w-full min-h-[58px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-1 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        tx.kind === 'in'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.kind === 'in' ? (
                        <ArrowDownRight className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tx.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{tx.sub}</p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-mono-num font-bold whitespace-nowrap ${
                      tx.kind === 'in'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.kind === 'in' ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'lowStockItems')}
            </h2>
            <button
              onClick={() => onNavigate('inventory')}
              className="min-h-[36px] px-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              Manage
            </button>
          </div>
          {metrics.lowStockProducts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">All products are sufficiently stocked.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.lowStockProducts.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  onClick={() => onNavigate('inventory')}
                  className="w-full min-h-[54px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-1 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Threshold: {p.lowStockThreshold} {p.unit}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {p.stock} {p.unit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'monthlyRevenue')}
            </h2>
            <span className="text-[11px] font-medium text-slate-500">6 Months</span>
          </div>
          <div className="h-52 sm:h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0f766e" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.14} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} width={50} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value || 0), currency)}
                  contentStyle={{ borderRadius: 12, fontSize: 12, borderColor: '#e2e8f0' }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#0f766e"
                  fill="url(#revGradient)"
                  strokeWidth={2.25}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'incomeVsExpense')}
            </h2>
            <span className="text-[11px] font-medium text-slate-500">Monthly comparison</span>
          </div>
          <div className="h-52 sm:h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.14} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} width={50} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value || 0), currency)}
                  contentStyle={{ borderRadius: 12, fontSize: 12, borderColor: '#e2e8f0' }}
                />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#d97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Smart Analytics Modules: Daily Report, Health Score, Quiet Leak Radar, Cashflow Forecast */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3 gap-2">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'dailyBusinessReport')}
            </h2>
            <span className="text-xs text-slate-500">{formatDateShort(todayISO())}</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Today's Billed Sales</span>
              <span className="font-mono-num font-semibold">
                {formatCurrency(todayMetrics.salesRevenue, currency)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Cash / UPI Collected</span>
              <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(todayMetrics.cashCollectedFromSales, currency)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Today's Expenses</span>
              <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                {formatCurrency(todayMetrics.expensesTotal, currency)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Today's Estimated Profit</span>
              <span className="font-mono-num font-bold">
                {formatCurrency(todayMetrics.estimatedProfit, currency)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Total Pending Udhaar</span>
              <span className="font-mono-num font-semibold text-amber-600 dark:text-amber-400">
                {formatCurrency(todayMetrics.totalCustomerUdhaar, currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'businessHealthScore')}
            </h2>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
              {health.label} · <span className="font-mono-num">{health.score}/100</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Calculated directly from recorded sales frequency, expense ratio, udhaar recovery, and stock readiness.
          </p>
          <div className="space-y-3 text-xs">
            {[
              { label: 'Sales Consistency (14d)', val: health.salesConsistency },
              { label: 'Expense Control', val: health.expenseControl },
              { label: 'Udhaar Recovery Rate', val: health.udhaarRecovery },
              { label: 'Stock Readiness', val: health.stockReadiness },
            ].map((bar) => (
              <div key={bar.label}>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-300">{bar.label}</span>
                  <span className="font-mono-num font-semibold">{bar.val}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{ width: `${bar.val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'quietLeakRadar')}
            </h2>
            <span className="text-xs text-slate-500">15d vs prior 15d</span>
          </div>
          {quietLeaks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-5">
              No silent expense spikes detected in the past 15 days. Expenses are within normal range.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {quietLeaks.map((leak) => (
                <div key={leak.category} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {leak.category}
                    </p>
                    <p className="text-xs text-slate-500">
                      Prev 15d: {formatCurrency(leak.previousAmount, currency)} → Recent:{' '}
                      {formatCurrency(leak.recentAmount, currency)}
                    </p>
                  </div>
                  <span className="text-xs font-mono-num font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    +{leak.increasePct}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t(language, 'cashflowForecast')}
            </h2>
            <span className="text-xs text-slate-500">Estimate</span>
          </div>
          {!cashflow.hasSufficientData ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-5">
              Add sales and expenses to generate a 14-day and 30-day cashflow estimate.
            </p>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <span className="text-xs text-slate-500">14-Day Est. Net</span>
                  <p
                    className={`mt-1 text-base font-bold font-mono-num ${
                      cashflow.projected14dNet >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatCurrency(cashflow.projected14dNet, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <span className="text-xs text-slate-500">30-Day Est. Net</span>
                  <p
                    className={`mt-1 text-base font-bold font-mono-num ${
                      cashflow.projected30dNet >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatCurrency(cashflow.projected30dNet, currency)}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                Avg daily inflow {formatCurrency(cashflow.avgDailyInflow, currency)} vs outflow{' '}
                {formatCurrency(cashflow.avgDailyOutflow, currency)} · Expected udhaar recovery{' '}
                {formatCurrency(cashflow.expectedReceivables14d, currency)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
