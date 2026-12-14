import React, { useMemo, useState } from 'react';
import { Download, FileText, Plus, Search, Trash2, X, XCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatCurrency, formatDateShort, todayISO } from '../lib/i18n';
import { buildSaleBillPDF, buildSalesRegisterPDF } from '../lib/pdfGenerator';
import { AppTab, LineItem, PaymentMethod, Sale } from '../types';

export const SalesView: React.FC<{ onNavigate: (tab: AppTab) => void }> = ({ onNavigate }) => {
  const {
    activeBusiness,
    sales,
    customers,
    products,
    saveCustomer,
    createSale,
    cancelSale,
    createStandaloneInvoice,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Sale['status']>('all');
  const [showNewSale, setShowNewSale] = useState(false);

  // New Sale Form state
  const [customerId, setCustomerId] = useState('walkin');
  const [walkinName, setWalkinName] = useState('Walk-in Customer');
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const [saleDate, setSaleDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [overallDiscount, setOverallDiscount] = useState(0);
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [generateInvoice, setGenerateInvoice] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [items, setItems] = useState<LineItem[]>([
    {
      productId: '',
      productName: '',
      unit: 'pcs',
      quantity: 1,
      unitPrice: 0,
      discount: 0,
      taxRate: activeBusiness?.gstEnabled ? activeBusiness.defaultTaxRate ?? 18 : 0,
      taxableAmount: 0,
      taxAmount: 0,
      total: 0,
    },
  ]);

  const [cancelTarget, setCancelTarget] = useState<Sale | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const recalculateLine = (line: LineItem): LineItem => {
    const gross = line.quantity * line.unitPrice;
    const taxable = Math.max(0, gross - line.discount);
    const tax = Number(((taxable * line.taxRate) / 100).toFixed(2));
    return {
      ...line,
      taxableAmount: Number(taxable.toFixed(2)),
      taxAmount: tax,
      total: Number((taxable + tax).toFixed(2)),
    };
  };

  const updateLine = (idx: number, patch: Partial<LineItem>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        return recalculateLine({ ...item, ...patch });
      })
    );
  };

  const selectProductForLine = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      updateLine(idx, { productId: '', productName: '' });
      return;
    }
    updateLine(idx, {
      productId: prod.id,
      productName: prod.name,
      hsnCode: prod.hsnCode || '',
      unit: prod.unit,
      unitPrice: prod.sellingPrice,
      taxRate: activeBusiness?.gstEnabled ? prod.taxRate : 0,
    });
  };

  const subtotal = useMemo(() => items.reduce((s, i) => s + i.unitPrice * i.quantity, 0), [items]);
  const lineDiscountSum = useMemo(() => items.reduce((s, i) => s + i.discount, 0), [items]);
  const taxTotal = useMemo(() => items.reduce((s, i) => s + i.taxAmount, 0), [items]);
  const grandTotal = Math.max(0, Number((subtotal - lineDiscountSum - overallDiscount + taxTotal).toFixed(2)));
  const resolvedPaid =
    paymentMethod === 'credit'
      ? Number(paidAmountInput || 0)
      : paidAmountInput === ''
        ? grandTotal
        : Number(paidAmountInput);
  const dueAmount = Math.max(0, Number((grandTotal - resolvedPaid).toFixed(2)));

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter]);

  const handleQuickCreateCustomer = async () => {
    if (!newCustName.trim()) return;
    const id = await saveCustomer({ name: newCustName.trim(), phone: newCustPhone.trim() });
    if (id) {
      setCustomerId(id);
      setNewCustName('');
      setNewCustPhone('');
      setShowQuickCustomer(false);
    }
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.productName.trim() && i.quantity > 0 && i.unitPrice >= 0);
    if (validItems.length === 0) {
      showToast('Add at least one valid product or item.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const cust = customers.find((c) => c.id === customerId);
      const finalCustName = cust ? cust.name : walkinName.trim() || 'Walk-in Customer';
      await createSale({
        customerId: cust ? cust.id : 'walkin',
        customerName: finalCustName,
        items: validItems,
        discountTotal: lineDiscountSum + overallDiscount,
        paidAmount: resolvedPaid,
        paymentMethod,
        saleDate,
        notes,
        generateInvoice,
      });
      setShowNewSale(false);
      setItems([
        {
          productId: '',
          productName: '',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 0,
          discount: 0,
          taxRate: activeBusiness?.gstEnabled ? activeBusiness.defaultTaxRate ?? 18 : 0,
          taxableAmount: 0,
          taxAmount: 0,
          total: 0,
        },
      ]);
      setOverallDiscount(0);
      setPaidAmountInput('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateInvoiceFromSale = async (sale: Sale) => {
    if (!activeBusiness) return;
    const cust = customers.find((c) => c.id === sale.customerId);
    const isInterState =
      cust?.state &&
      activeBusiness.state &&
      cust.state.toLowerCase() !== activeBusiness.state.toLowerCase();
    const taxableAmount = Math.max(0, sale.subtotal - sale.discountTotal);
    await createStandaloneInvoice({
      saleId: sale.id,
      invoiceNumber: sale.invoiceNumber,
      invoiceDate: sale.saleDate,
      dueDate: sale.dueAmount > 0 ? todayISO() : '',
      customerId: sale.customerId,
      customerName: sale.customerName,
      customerPhone: cust?.phone || '',
      customerAddress: cust?.address || '',
      customerGstin: cust?.gstin || '',
      customerState: cust?.state || activeBusiness.state || '',
      items: sale.items,
      subtotal: sale.subtotal,
      discountTotal: sale.discountTotal,
      taxableAmount,
      cgstTotal: isInterState ? 0 : Number((sale.taxTotal / 2).toFixed(2)),
      sgstTotal: isInterState ? 0 : Number((sale.taxTotal / 2).toFixed(2)),
      igstTotal: isInterState ? sale.taxTotal : 0,
      grandTotal: sale.grandTotal,
      paidAmount: sale.paidAmount,
      balanceDue: sale.dueAmount,
      paymentMethod: sale.paymentMethod,
      template: activeBusiness.invoiceTemplate || 'modern',
      terms: activeBusiness.invoiceTerms || '',
      status: sale.dueAmount === 0 ? 'paid' : sale.paidAmount > 0 ? 'partial' : 'issued',
    });
    onNavigate('invoices');
  };

  const handleDownloadSaleBill = async (sale: Sale) => {
    if (!activeBusiness) return;
    const cust = customers.find((c) => c.id === sale.customerId);
    const pdf = await buildSaleBillPDF(sale, activeBusiness, cust);
    pdf.save(`${sale.invoiceNumber}-Bill.pdf`);
    showToast(`Bill ${sale.invoiceNumber} saved as PDF`, 'success');
  };

  const handleDownloadSalesRegister = async () => {
    if (!activeBusiness) return;
    const pdf = await buildSalesRegisterPDF(
      activeBusiness,
      filteredSales,
      statusFilter === 'all' ? 'All Sales' : `Status: ${statusFilter.toUpperCase()}`
    );
    pdf.save(`VyaparOS-Sales-Register-${todayISO()}.pdf`);
    showToast('Sales register PDF saved', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sales & Billing
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {sales.length} total recorded sales · Automatic stock & udhaar sync
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadSalesRegister}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Sales PDF
          </button>
          <button
            onClick={() => setShowNewSale(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Sale
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, customer, or payment mode..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
          {(['all', 'paid', 'partial', 'unpaid', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg capitalize whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Sales Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredSales.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No sales found</p>
            <p className="text-xs text-slate-500 mt-1">
              Record your first sale to update inventory and generate GST invoices automatically.
            </p>
            <button
              onClick={() => setShowNewSale(true)}
              className="mt-4 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              Record First Sale
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Invoice & Date</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Method & Status</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium text-right">Paid / Due</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {s.invoiceNumber}
                      </p>
                      <p className="text-xs text-slate-500">{formatDateShort(s.saleDate)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {s.customerName}
                      </p>
                      <p className="text-xs text-slate-500">{s.items.length} item(s)</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      <span className="uppercase font-medium">{s.paymentMethod}</span>
                      <span className="mx-1.5">·</span>
                      <span
                        className={`font-semibold capitalize ${
                          s.status === 'paid'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : s.status === 'cancelled'
                              ? 'text-slate-400 line-through'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold">
                      {formatCurrency(s.grandTotal, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs">
                      <div className="text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(s.paidAmount, currency)}
                      </div>
                      {s.dueAmount > 0 && (
                        <div className="text-amber-600 dark:text-amber-400">
                          Due: {formatCurrency(s.dueAmount, currency)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => handleDownloadSaleBill(s)}
                          title="Download Bill PDF"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleCreateInvoiceFromSale(s)}
                          title="Generate Invoice"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {s.status !== 'cancelled' && (
                          <button
                            onClick={() => setCancelTarget(s)}
                            title="Cancel Sale"
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Sale Modal */}
      {showNewSale && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold">Record New Sale</h2>
              <button
                onClick={() => setShowNewSale(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSale} className="mt-4 space-y-5">
              {/* Customer & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Customer
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickCustomer(!showQuickCustomer)}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {showQuickCustomer ? 'Select existing' : '+ Quick Add Customer'}
                    </button>
                  </div>

                  {showQuickCustomer ? (
                    <div className="flex gap-2">
                      <input
                        placeholder="Name"
                        value={newCustName}
                        onChange={(e) => setNewCustName(e.target.value)}
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                      />
                      <input
                        placeholder="Phone"
                        value={newCustPhone}
                        onChange={(e) => setNewCustPhone(e.target.value)}
                        className="w-28 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleQuickCreateCustomer}
                        className="px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <select
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="walkin">Walk-in Customer</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  {customerId === 'walkin' && !showQuickCustomer && (
                    <input
                      value={walkinName}
                      onChange={(e) => setWalkinName(e.target.value)}
                      placeholder="Walk-in customer name (optional)"
                      className="mt-2 w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Sale Date
                  </label>
                  <input
                    type="date"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Products / Items
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          productId: '',
                          productName: '',
                          unit: 'pcs',
                          quantity: 1,
                          unitPrice: 0,
                          discount: 0,
                          taxRate: activeBusiness?.gstEnabled ? activeBusiness.defaultTaxRate ?? 18 : 0,
                          taxableAmount: 0,
                          taxAmount: 0,
                          total: 0,
                        },
                      ])
                    }
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    + Add Line Item
                  </button>
                </div>

                {items.map((line, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/60"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <div className="sm:col-span-5">
                        <select
                          value={line.productId}
                          onChange={(e) => selectProductForLine(idx, e.target.value)}
                          className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                        >
                          <option value="">-- Custom / Select Product --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (Stock: {p.stock} {p.unit})
                            </option>
                          ))}
                        </select>
                        {!line.productId && (
                          <input
                            placeholder="Custom item name"
                            value={line.productName}
                            onChange={(e) => updateLine(idx, { productName: e.target.value })}
                            className="mt-1.5 w-full min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                          />
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-500">Qty</label>
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          value={line.quantity}
                          onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono-num"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-500">Price</label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={line.unitPrice}
                          onChange={(e) => updateLine(idx, { unitPrice: Number(e.target.value) })}
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono-num"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-500">GST %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={line.taxRate}
                          onChange={(e) => updateLine(idx, { taxRate: Number(e.target.value) })}
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono-num"
                        />
                      </div>
                      <div className="sm:col-span-1 flex items-end justify-end">
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Tax: {formatCurrency(line.taxAmount, currency)}</span>
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        Line Total: {formatCurrency(line.total, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Payment & Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="credit">Credit (Udhaar)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Extra Discount
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={overallDiscount}
                        onChange={(e) => setOverallDiscount(Number(e.target.value))}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Amount Paid Now
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={grandTotal}
                        placeholder={String(paymentMethod === 'credit' ? 0 : grandTotal)}
                        value={paidAmountInput}
                        onChange={(e) => setPaidAmountInput(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={generateInvoice}
                      onChange={(e) => setGenerateInvoice(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    Also generate GST Invoice record automatically
                  </label>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subtotal</span>
                    <span className="font-mono-num">{formatCurrency(subtotal, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tax (GST)</span>
                    <span className="font-mono-num">{formatCurrency(taxTotal, currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-base pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span>Grand Total</span>
                    <span className="font-mono-num">{formatCurrency(grandTotal, currency)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Balance Due (Udhaar)</span>
                    <span className="font-mono-num font-semibold text-amber-600">
                      {formatCurrency(dueAmount, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewSale(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-6 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Save Sale'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Sale Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-base font-bold">Cancel Sale {cancelTarget.invoiceNumber}?</h3>
            <p className="mt-1 text-xs text-slate-500">
              This restores item quantities to inventory, adjusts customer udhaar, and logs an audit entry.
            </p>
            <input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation (e.g., Customer returned items)"
              className="mt-4 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  setCancelTarget(null);
                  setCancelReason('');
                }}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Keep Sale
              </button>
              <button
                onClick={async () => {
                  await cancelSale(cancelTarget.id, cancelReason);
                  setCancelTarget(null);
                  setCancelReason('');
                }}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
