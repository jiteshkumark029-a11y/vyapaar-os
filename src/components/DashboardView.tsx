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
  Download,
  FileText,
  Mic,
  Package,
  Plus,
  TrendingUp,
  UserPlus,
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
        title: `Sale · ${s.customerName}`,
        sub: `${s.invoiceNumber} · ${formatDateShort(s.saleDate)} · ${s.paymentMethod.toUpperCase()}`,
        amount: s.grandTotal,
        kind: 'in' as const,
        date: s.saleDate,
      })),
      ...expenses.slice(0, 6).map((e) => ({
        id: e.id,
        title: e.title,
        sub: `${e.category} · ${formatDateShort(e.expenseDate)} · ${e.paymentMethod.toUpperCase()}`,
        amount: e.amount,
        kind: 'out' as const,
        date: e.expenseDate,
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

  return (
    <div className="space-y-6">
      {/* Header + Date Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {activeBusiness?.name || t(language, 'dashboard')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {formatDateShort(range.start)}
            {range.start !== range.end ? ` — ${formatDateShort(range.end)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto max-w-full">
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
                className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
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
                className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          onClick={() => onNavigate('sales')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {t(language, 'addSale')}
        </button>
        <button
          onClick={() => onNavigate('expenses')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Wallet className="w-4 h-4" />
          {t(language, 'addExpense')}
        </button>
        <button
          onClick={() => onNavigate('customers')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" />
          {t(language, 'addCustomer')}
        </button>
        <button
          onClick={() => onNavigate('invoices')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <FileText className="w-4 h-4" />
          {t(language, 'createInvoice')}
        </button>
        <button
          onClick={() => onNavigate('voice')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Mic className="w-4 h-4 text-teal-600" />
          {t(language, 'voice')}
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'todaySales')}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatCurrency(metrics.salesRevenue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cash/Digital: {formatCurrency(metrics.cashCollectedFromSales, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'todayPurchases')}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatCurrency(metrics.purchasesTotal, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Supplier dues: {formatCurrency(metrics.totalSupplierDues, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'todayExpenses')}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatCurrency(metrics.expensesTotal, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Operating & recurring bills
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'estimatedProfit')}
          </p>
          <p
            className={`mt-2 text-2xl font-bold font-mono-num ${
              metrics.estimatedProfit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(metrics.estimatedProfit, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Gross margin est. minus expenses
          </p>
        </div>
      </div>

      {/* Outstanding & Stock Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate('customers')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-teal-600/50 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t(language, 'customerUdhaar')}
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-1.5 text-xl font-bold font-mono-num text-amber-600 dark:text-amber-400">
            {formatCurrency(metrics.totalCustomerUdhaar, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {metrics.overdueUdhaarCount > 0
              ? `${metrics.overdueUdhaarCount} overdue (${formatCurrency(metrics.overdueUdhaarAmount, currency)})`
              : 'No overdue accounts'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('purchases')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-teal-600/50 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t(language, 'supplierDues')}
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-1.5 text-xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatCurrency(metrics.totalSupplierDues, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {suppliers.length} active suppliers
          </p>
        </button>

        <button
          onClick={() => onNavigate('inventory')}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-teal-600/50 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t(language, 'lowStockItems')}
            </span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <p
            className={`mt-1.5 text-xl font-bold font-mono-num ${
              metrics.lowStockProducts.length > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {metrics.lowStockProducts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Inventory cost value: {formatCurrency(metrics.inventoryCostValue, currency)}
          </p>
        </button>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'monthlyRevenue')}
            </h2>
            <span className="text-xs text-slate-500">Last 6 months</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={56} />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value || 0), currency)}
                  contentStyle={{ borderRadius: 12, fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#0f766e"
                  fill="#0f766e"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'incomeVsExpense')}
            </h2>
            <span className="text-xs text-slate-500">Monthly comparison</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={56} />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value || 0), currency)}
                  contentStyle={{ borderRadius: 12, fontSize: 12 }}
                />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#d97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Differentiating Smart Modules: Daily Report, Health Score, Quiet Leak Radar, Cashflow Forecast */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 1. Daily Business Report */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3 gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'dailyBusinessReport')}
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">{formatDateShort(todayISO())}</span>
              <button
                onClick={handleDownloadPeriodPDF}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                PDF
              </button>
            </div>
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

        {/* 2. Business Health Score */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'businessHealthScore')}
            </h2>
            <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              {health.label} · <span className="font-mono-num">{health.score}/100</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Calculated directly from your recorded sales frequency, expense ratio, udhaar recovery, and stock readiness.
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

        {/* 3. Quiet Leak Radar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'quietLeakRadar')}
            </h2>
            <span className="text-xs text-slate-500">15d vs prior 15d</span>
          </div>
          {quietLeaks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
              No silent expense spikes detected in the past 15 days. Expenses are within normal range.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {quietLeaks.map((leak) => (
                <div key={leak.category} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {leak.category}
                    </p>
                    <p className="text-xs text-slate-500">
                      Prev 15d: {formatCurrency(leak.previousAmount, currency)} → Recent:{' '}
                      {formatCurrency(leak.recentAmount, currency)}
                    </p>
                  </div>
                  <span className="text-xs font-mono-num font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    +{leak.increasePct}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Cashflow Forecast */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'cashflowForecast')}
            </h2>
            <span className="text-xs text-slate-500">Estimate</span>
          </div>
          {!cashflow.hasSufficientData ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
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

      {/* Recent Transactions & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'recentTransactions')}
            </h2>
            <button
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              View all sales
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">No transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        tx.kind === 'in'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600'
                          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600'
                      }`}
                    >
                      {tx.kind === 'in' ? (
                        <ArrowDownRight className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{tx.sub}</p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-mono-num font-semibold whitespace-nowrap ${
                      tx.kind === 'in'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.kind === 'in' ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(language, 'lowStockItems')}
            </h2>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              Manage inventory
            </button>
          </div>
          {metrics.lowStockProducts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">All products are sufficiently stocked.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.lowStockProducts.slice(0, 6).map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Alert threshold: {p.lowStockThreshold} {p.unit}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono-num font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {p.stock} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
