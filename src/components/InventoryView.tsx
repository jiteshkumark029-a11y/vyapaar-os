import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { computeReplenishmentEstimates } from '../lib/analytics';
import { downloadCSV, parseCSVText } from '../lib/csvExport';
import { formatCurrency, todayISO } from '../lib/i18n';
import { buildInventoryValuationPDF } from '../lib/pdfGenerator';
import { Product } from '../types';

export const InventoryView: React.FC = () => {
  const {
    activeBusiness,
    products,
    sales,
    stockAdjustments,
    saveProduct,
    deleteProduct,
    adjustStock,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'history'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<{ product: Product; type: 'in' | 'out' } | null>(
    null
  );
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState('');

  // Form fields
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [category, setCategory] = useState('General');
  const [unit, setUnit] = useState('pcs');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [taxRate, setTaxRate] = useState('5');
  const [stock, setStock] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');

  const openEditor = (prod?: Product) => {
    if (prod) {
      setEditing(prod);
      setName(prod.name);
      setSku(prod.sku || '');
      setBarcode(prod.barcode || '');
      setHsnCode(prod.hsnCode || '');
      setCategory(prod.category);
      setUnit(prod.unit);
      setPurchasePrice(String(prod.purchasePrice));
      setSellingPrice(String(prod.sellingPrice));
      setTaxRate(String(prod.taxRate));
      setStock(String(prod.stock));
      setLowStockThreshold(String(prod.lowStockThreshold));
    } else {
      setEditing(null);
      setName('');
      setSku('');
      setBarcode('');
      setHsnCode('');
      setCategory('General');
      setUnit('pcs');
      setPurchasePrice('');
      setSellingPrice('');
      setTaxRate('5');
      setStock('0');
      setLowStockThreshold('5');
    }
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveProduct(
      {
        name: name.trim(),
        sku: sku.trim(),
        barcode: barcode.trim(),
        hsnCode: hsnCode.trim(),
        category: category.trim() || 'General',
        unit: unit.trim() || 'pcs',
        purchasePrice: Number(purchasePrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        taxRate: Number(taxRate) || 0,
        stock: Number(stock) || 0,
        lowStockThreshold: Number(lowStockThreshold) || 0,
      },
      editing?.id
    );
    setShowModal(false);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterMode === 'low' && p.stock > p.lowStockThreshold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, filterMode]);

  const valuation = useMemo(() => {
    const cost = products.reduce((s, p) => s + Math.max(0, p.stock) * p.purchasePrice, 0);
    const retail = products.reduce((s, p) => s + Math.max(0, p.stock) * p.sellingPrice, 0);
    return { cost, retail, lowCount: products.filter((p) => p.stock <= p.lowStockThreshold).length };
  }, [products]);

  const replenishment = useMemo(
    () => computeReplenishmentEstimates(products, sales),
    [products, sales]
  );

  const handleExportCSV = () => {
    downloadCSV(
      'vyaparos-inventory.csv',
      ['Name', 'SKU', 'Barcode', 'HSN', 'Category', 'Unit', 'PurchasePrice', 'SellingPrice', 'TaxRate', 'Stock', 'LowThreshold'],
      products.map((p) => [
        p.name,
        p.sku || '',
        p.barcode || '',
        p.hsnCode || '',
        p.category,
        p.unit,
        p.purchasePrice,
        p.sellingPrice,
        p.taxRate,
        p.stock,
        p.lowStockThreshold,
      ])
    );
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCSVText(text);
    if (rows.length === 0) {
      showToast('No valid rows found in CSV.', 'error');
      return;
    }
    let count = 0;
    for (const row of rows.slice(0, 50)) {
      const pName = row.name || row.product_name;
      if (!pName) continue;
      await saveProduct({
        name: pName,
        sku: row.sku || '',
        barcode: row.barcode || '',
        hsnCode: row.hsn || '',
        category: row.category || 'General',
        unit: row.unit || 'pcs',
        purchasePrice: Number(row.purchaseprice || row.purchase_price || 0),
        sellingPrice: Number(row.sellingprice || row.selling_price || 0),
        taxRate: Number(row.taxrate || row.tax_rate || 0),
        stock: Number(row.stock || 0),
        lowStockThreshold: Number(row.lowthreshold || row.low_threshold || 5),
      });
      count++;
    }
    showToast(`Imported ${count} products from CSV`, 'success');
    e.target.value = '';
  };

  const handleExportPDF = async () => {
    if (!activeBusiness) return;
    const pdf = await buildInventoryValuationPDF(activeBusiness, filteredProducts);
    pdf.save(`VyaparOS-Inventory-Valuation-${todayISO()}.pdf`);
    showToast('Inventory valuation PDF saved', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Inventory & Stock
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {products.length} products · Valuation {formatCurrency(valuation.cost, currency)} (Cost) /{' '}
            {formatCurrency(valuation.retail, currency)} (Retail)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Import CSV
            <input type="file" accept=".csv" onChange={handleImportCSV} className="hidden" />
          </label>
          <button
            onClick={handleExportCSV}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={handleExportPDF}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            onClick={() => openEditor()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, barcode, category..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3.5 text-sm"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg ${
              filterMode === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All ({products.length})
          </button>
          <button
            onClick={() => setFilterMode('low')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg ${
              filterMode === 'low'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Low Stock ({valuation.lowCount})
          </button>
          <button
            onClick={() => setFilterMode('history')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg ${
              filterMode === 'history'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Adjustments ({stockAdjustments.length})
          </button>
        </div>
      </div>

      {filterMode === 'history' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {stockAdjustments.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No stock adjustments logged yet.</p>
          ) : (
            stockAdjustments.map((adj) => (
              <div key={adj.id} className="p-4 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">{adj.productName}</p>
                  <p className="text-xs text-slate-500">
                    {adj.reason} · {adj.previousStock} → {adj.newStock}
                  </p>
                </div>
                <span
                  className={`font-mono-num font-semibold ${
                    adj.quantityDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {adj.quantityDelta >= 0 ? `+${adj.quantityDelta}` : adj.quantityDelta}
                </span>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredProducts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No products match your filter.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Product</th>
                    <th className="py-3 px-4 font-medium">Category / SKU</th>
                    <th className="py-3 px-4 font-medium text-right">Purchase / Sell</th>
                    <th className="py-3 px-4 font-medium text-right">Stock</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.map((p) => {
                    const isLow = p.stock <= p.lowStockThreshold;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{p.name}</p>
                          <p className="text-xs text-slate-500">
                            GST {p.taxRate}% {p.hsnCode ? `· HSN ${p.hsnCode}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {p.category} {p.sku ? `· ${p.sku}` : ''}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-xs">
                          <div className="text-slate-500">{formatCurrency(p.purchasePrice, currency)}</div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(p.sellingPrice, currency)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isLow ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                            {p.stock} {p.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setAdjustTarget({ product: p, type: 'in' })}
                              title="Stock In"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setAdjustTarget({ product: p, type: 'out' })}
                              title="Stock Out"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openEditor(p)}
                              title="Edit"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => deleteProduct(p.id)}
                              title="Delete"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Replenishment Estimates */}
      {replenishment.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Estimated Stock Replenishment</h2>
            <span className="text-xs text-slate-500">Estimate based on 30-day sales velocity</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {replenishment.map((r) => (
              <div key={r.productId} className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 text-xs">
                <p className="font-semibold text-slate-900 dark:text-white truncate">{r.productName}</p>
                <p className="text-slate-500 mt-1">
                  Stock: {r.currentStock} · Sold 30d: {r.soldLast30Days}
                </p>
                <p className="mt-1 font-semibold text-teal-700 dark:text-teal-400">
                  Suggested reorder (est.): +{r.suggestedReorderQty}
                  {r.estimatedDaysLeft !== null ? ` (~${r.estimatedDaysLeft}d left)` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Product Editor Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold">{editing ? 'Edit Product' : 'Add Product'}</h2>
              <button onClick={() => setShowModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Product Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Unit (pcs, kg, L)</label>
                  <input
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">SKU</label>
                  <input
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Barcode</label>
                  <input
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">HSN Code</label>
                  <input
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Purchase Price</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Selling Price *</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">GST %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Current Stock</label>
                  <input
                    type="number"
                    step="any"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Low-Stock Alert Threshold</label>
                  <input
                    type="number"
                    min={0}
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h3 className="text-base font-bold">
              Stock {adjustTarget.type === 'in' ? 'In' : 'Out'} — {adjustTarget.product.name}
            </h3>
            <p className="text-xs text-slate-500">
              Current stock: {adjustTarget.product.stock} {adjustTarget.product.unit}
            </p>
            <input
              type="number"
              min={1}
              value={adjQty}
              onChange={(e) => setAdjQty(e.target.value)}
              placeholder="Quantity"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
            />
            <input
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Reason (e.g. Damaged, Opening Stock, Restock)"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAdjustTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await adjustStock(
                    adjustTarget.product.id,
                    adjustTarget.type,
                    Number(adjQty) || 1,
                    adjReason
                  );
                  setAdjustTarget(null);
                  setAdjQty('1');
                  setAdjReason('');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                Update Stock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
