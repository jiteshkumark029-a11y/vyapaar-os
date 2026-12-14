import { Customer, Expense, Product, Purchase, Sale, Supplier } from '../types';
import { todayISO } from './i18n';

export type DateFilterPreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

export function getDateRange(
  preset: DateFilterPreset,
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  const now = new Date();
  const toISO = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const today = todayISO();
  if (preset === 'today') return { start: today, end: today };

  if (preset === 'yesterday') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yISO = toISO(yest);
    return { start: yISO, end: yISO };
  }

  if (preset === 'week') {
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);
    return { start: toISO(weekStart), end: today };
  }

  if (preset === 'month') {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toISO(monthStart), end: today };
  }

  return {
    start: customStart || today,
    end: customEnd || today,
  };
}

export function isWithinRange(dateStr: string, start: string, end: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= start && d <= end;
}

export interface DashboardMetrics {
  salesRevenue: number;
  cashCollectedFromSales: number;
  creditIssuedInPeriod: number;
  purchasesTotal: number;
  expensesTotal: number;
  estimatedProfit: number;
  grossMarginEstimate: number;
  totalCustomerUdhaar: number;
  overdueUdhaarCount: number;
  overdueUdhaarAmount: number;
  totalSupplierDues: number;
  lowStockProducts: Product[];
  inventoryCostValue: number;
  inventoryRetailValue: number;
}

export function computeDashboardMetrics(
  sales: Sale[],
  purchases: Purchase[],
  expenses: Expense[],
  customers: Customer[],
  suppliers: Supplier[],
  products: Product[],
  range: { start: string; end: string }
): DashboardMetrics {
  const activeSales = sales.filter((s) => s.status !== 'cancelled' && isWithinRange(s.saleDate, range.start, range.end));
  const rangePurchases = purchases.filter((p) => isWithinRange(p.purchaseDate, range.start, range.end));
  const rangeExpenses = expenses.filter((e) => isWithinRange(e.expenseDate, range.start, range.end));

  const salesRevenue = activeSales.reduce((sum, s) => sum + (s.grandTotal || 0), 0);
  const cashCollectedFromSales = activeSales.reduce((sum, s) => sum + (s.paidAmount || 0), 0);
  const creditIssuedInPeriod = activeSales.reduce((sum, s) => sum + (s.dueAmount || 0), 0);
  const purchasesTotal = rangePurchases.reduce((sum, p) => sum + (p.grandTotal || 0), 0);
  const expensesTotal = rangeExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  // Estimate COGS from product purchase prices when available, falling back to purchases total
  const productMap = new Map(products.map((p) => [p.id, p]));
  let estimatedCOGS = 0;
  let hasMappedItems = false;
  for (const sale of activeSales) {
    for (const item of sale.items || []) {
      const prod = productMap.get(item.productId);
      if (prod && prod.purchasePrice > 0) {
        estimatedCOGS += prod.purchasePrice * item.quantity;
        hasMappedItems = true;
      }
    }
  }
  const costBasis = hasMappedItems ? estimatedCOGS : purchasesTotal;
  const grossMarginEstimate = salesRevenue - costBasis;
  const estimatedProfit = grossMarginEstimate - expensesTotal;

  const today = todayISO();
  const totalCustomerUdhaar = customers.reduce((sum, c) => sum + Math.max(0, c.pendingAmount || 0), 0);
  const overdueCustomers = customers.filter(
    (c) => (c.pendingAmount || 0) > 0 && c.dueDate && c.dueDate < today
  );
  const overdueUdhaarCount = overdueCustomers.length;
  const overdueUdhaarAmount = overdueCustomers.reduce((sum, c) => sum + (c.pendingAmount || 0), 0);

  const totalSupplierDues = suppliers.reduce((sum, s) => sum + Math.max(0, s.pendingDues || 0), 0);
  const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);

  const inventoryCostValue = products.reduce((sum, p) => sum + Math.max(0, p.stock) * (p.purchasePrice || 0), 0);
  const inventoryRetailValue = products.reduce((sum, p) => sum + Math.max(0, p.stock) * (p.sellingPrice || 0), 0);

  return {
    salesRevenue,
    cashCollectedFromSales,
    creditIssuedInPeriod,
    purchasesTotal,
    expensesTotal,
    estimatedProfit,
    grossMarginEstimate,
    totalCustomerUdhaar,
    overdueUdhaarCount,
    overdueUdhaarAmount,
    totalSupplierDues,
    lowStockProducts,
    inventoryCostValue,
    inventoryRetailValue,
  };
}

export interface MonthlyChartPoint {
  month: string;
  revenue: number;
  expenses: number;
  purchases: number;
  profit: number;
}

export function buildMonthlyChartSeries(
  sales: Sale[],
  expenses: Expense[],
  purchases: Purchase[],
  monthsBack = 6
): MonthlyChartPoint[] {
  const now = new Date();
  const buckets: { key: string; label: string; revenue: number; expenses: number; purchases: number }[] = [];

  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short' });
    buckets.push({ key, label, revenue: 0, expenses: 0, purchases: 0 });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));

  for (const s of sales) {
    if (s.status === 'cancelled') continue;
    const key = (s.saleDate || '').slice(0, 7);
    const b = bucketMap.get(key);
    if (b) b.revenue += s.grandTotal || 0;
  }

  for (const e of expenses) {
    const key = (e.expenseDate || '').slice(0, 7);
    const b = bucketMap.get(key);
    if (b) b.expenses += e.amount || 0;
  }

  for (const p of purchases) {
    const key = (p.purchaseDate || '').slice(0, 7);
    const b = bucketMap.get(key);
    if (b) b.purchases += p.grandTotal || 0;
  }

  return buckets.map((b) => ({
    month: b.label,
    revenue: Math.round(b.revenue),
    expenses: Math.round(b.expenses),
    purchases: Math.round(b.purchases),
    profit: Math.round(b.revenue - b.expenses - b.purchases * 0.7),
  }));
}

export interface QuietLeakAlert {
  category: string;
  recentAmount: number;
  previousAmount: number;
  increasePct: number;
}

// Quiet Leak Radar: compares last 15 days vs preceding 15 days per expense category
export function detectQuietLeaks(expenses: Expense[]): QuietLeakAlert[] {
  const now = new Date();
  const dayMs = 86400000;
  const recentTotals = new Map<string, number>();
  const prevTotals = new Map<string, number>();

  for (const e of expenses) {
    const d = new Date(`${(e.expenseDate || '').slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    const diffDays = Math.floor((now.getTime() - d.getTime()) / dayMs);
    if (diffDays >= 0 && diffDays < 15) {
      recentTotals.set(e.category, (recentTotals.get(e.category) || 0) + e.amount);
    } else if (diffDays >= 15 && diffDays < 30) {
      prevTotals.set(e.category, (prevTotals.get(e.category) || 0) + e.amount);
    }
  }

  const alerts: QuietLeakAlert[] = [];
  for (const [category, recent] of recentTotals.entries()) {
    const prev = prevTotals.get(category) || 0;
    if (prev > 0 && recent > prev * 1.1) {
      alerts.push({
        category,
        recentAmount: recent,
        previousAmount: prev,
        increasePct: Math.round(((recent - prev) / prev) * 100),
      });
    } else if (prev === 0 && recent >= 500) {
      alerts.push({
        category,
        recentAmount: recent,
        previousAmount: 0,
        increasePct: 100,
      });
    }
  }
  return alerts.sort((a, b) => b.increasePct - a.increasePct).slice(0, 4);
}

export interface CashflowForecastResult {
  avgDailyInflow: number;
  avgDailyOutflow: number;
  expectedReceivables14d: number;
  projected14dNet: number;
  projected30dNet: number;
  hasSufficientData: boolean;
}

export function computeCashflowForecast(
  sales: Sale[],
  expenses: Expense[],
  purchases: Purchase[],
  customers: Customer[]
): CashflowForecastResult {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);

  const recentSales = sales.filter((s) => s.status !== 'cancelled' && s.saleDate >= cutoff);
  const recentExpenses = expenses.filter((e) => e.expenseDate >= cutoff);
  const recentPurchases = purchases.filter((p) => p.purchaseDate >= cutoff);

  const inflow30 = recentSales.reduce((s, x) => s + (x.paidAmount || 0), 0);
  const outflow30 =
    recentExpenses.reduce((s, x) => s + (x.amount || 0), 0) +
    recentPurchases.reduce((s, x) => s + (x.paidAmount || 0), 0);

  const avgDailyInflow = inflow30 / 30;
  const avgDailyOutflow = outflow30 / 30;

  // Expected receivables due in next 14 days
  const in14d = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);
  const expectedReceivables14d = customers
    .filter((c) => (c.pendingAmount || 0) > 0 && (!c.dueDate || c.dueDate <= in14d))
    .reduce((sum, c) => sum + (c.pendingAmount || 0) * 0.65, 0);

  const projected14dNet = (avgDailyInflow - avgDailyOutflow) * 14 + expectedReceivables14d;
  const projected30dNet = (avgDailyInflow - avgDailyOutflow) * 30 + expectedReceivables14d;

  return {
    avgDailyInflow,
    avgDailyOutflow,
    expectedReceivables14d,
    projected14dNet,
    projected30dNet,
    hasSufficientData: recentSales.length > 0 || recentExpenses.length > 0,
  };
}

export interface HealthIndicator {
  score: number;
  label: 'Strong' | 'Steady' | 'Needs Attention' | 'No Data';
  salesConsistency: number;
  expenseControl: number;
  udhaarRecovery: number;
  stockReadiness: number;
}

export function computeBusinessHealth(
  sales: Sale[],
  expenses: Expense[],
  customers: Customer[],
  products: Product[]
): HealthIndicator {
  if (sales.length === 0 && expenses.length === 0 && products.length === 0) {
    return {
      score: 0,
      label: 'No Data',
      salesConsistency: 0,
      expenseControl: 0,
      udhaarRecovery: 0,
      stockReadiness: 0,
    };
  }

  const now = new Date();
  const cutoff14 = new Date(now.getTime() - 14 * 86400000).toISOString().slice(0, 10);
  const activeSales = sales.filter((s) => s.status !== 'cancelled');
  const activeDays = new Set(activeSales.filter((s) => s.saleDate >= cutoff14).map((s) => s.saleDate)).size;
  const salesConsistency = Math.min(100, Math.round((activeDays / 10) * 100));

  const totalRev = activeSales.reduce((s, x) => s + x.grandTotal, 0);
  const totalExp = expenses.reduce((s, x) => s + x.amount, 0);
  const expenseRatio = totalRev > 0 ? totalExp / totalRev : 0.5;
  const expenseControl = Math.max(0, Math.min(100, Math.round((1 - Math.min(1, expenseRatio)) * 100)));

  const totalUdhaar = customers.reduce((s, c) => s + Math.max(0, c.pendingAmount), 0);
  const totalBilled = customers.reduce((s, c) => s + Math.max(0, c.totalPurchases), 0);
  const recoveryRatio = totalBilled > 0 ? 1 - totalUdhaar / totalBilled : 1;
  const udhaarRecovery = Math.max(0, Math.min(100, Math.round(recoveryRatio * 100)));

  const healthyStockCount = products.filter((p) => p.stock > p.lowStockThreshold).length;
  const stockReadiness = products.length > 0 ? Math.round((healthyStockCount / products.length) * 100) : 100;

  const score = Math.round(
    salesConsistency * 0.3 + expenseControl * 0.3 + udhaarRecovery * 0.25 + stockReadiness * 0.15
  );

  const label = score >= 75 ? 'Strong' : score >= 50 ? 'Steady' : 'Needs Attention';
  return { score, label, salesConsistency, expenseControl, udhaarRecovery, stockReadiness };
}

export interface StockSuggestion {
  productId: string;
  productName: string;
  currentStock: number;
  soldLast30Days: number;
  estimatedDaysLeft: number | null;
  suggestedReorderQty: number;
}

export function computeReplenishmentEstimates(products: Product[], sales: Sale[]): StockSuggestion[] {
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const qtyByProduct = new Map<string, number>();

  for (const s of sales) {
    if (s.status === 'cancelled' || s.saleDate < cutoff) continue;
    for (const item of s.items || []) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    }
  }

  return products
    .map((p) => {
      const sold30 = qtyByProduct.get(p.id) || 0;
      const dailyVelocity = sold30 / 30;
      const estimatedDaysLeft = dailyVelocity > 0 ? Math.max(0, Math.round(p.stock / dailyVelocity)) : null;
      const target14dStock = Math.max(p.lowStockThreshold * 2, Math.ceil(dailyVelocity * 14));
      const suggestedReorderQty = Math.max(0, target14dStock - p.stock);
      return {
        productId: p.id,
        productName: p.name,
        currentStock: p.stock,
        soldLast30Days: sold30,
        estimatedDaysLeft,
        suggestedReorderQty,
      };
    })
    .filter((s) => s.suggestedReorderQty > 0 || (s.estimatedDaysLeft !== null && s.estimatedDaysLeft <= 10))
    .sort((a, b) => (a.estimatedDaysLeft ?? 999) - (b.estimatedDaysLeft ?? 999))
    .slice(0, 8);
}
