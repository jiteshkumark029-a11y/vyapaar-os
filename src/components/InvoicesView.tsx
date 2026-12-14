import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Copy,
  Download,
  Eye,
  FileText,
  Plus,
  Printer,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatCurrency, formatDateShort, todayISO } from '../lib/i18n';
import { buildInvoicePDF } from '../lib/pdfGenerator';
import { Invoice, InvoiceTemplate, LineItem } from '../types';

export const InvoicesView: React.FC = () => {
  const {
    activeBusiness,
    invoices,
    sales,
    customers,
    products,
    saveBusiness,
    createStandaloneInvoice,
    updateInvoicePayment,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const [search, setSearch] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [previewQr, setPreviewQr] = useState<string>('');
  const [showCreate, setShowCreate] = useState(false);

  // Create invoice form
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [invNumber, setInvNumber] = useState(
    `${activeBusiness?.invoicePrefix || 'VYP'}-${activeBusiness?.nextInvoiceNumber || 101}`
  );
  const [invDate, setInvDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerState, setCustomerState] = useState(activeBusiness?.state || '');
  const [customerGstin, setCustomerGstin] = useState('');
  const [template, setTemplate] = useState<InvoiceTemplate>(
    activeBusiness?.invoiceTemplate || 'modern'
  );
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [paidAmount, setPaidAmount] = useState('');
  const [terms, setTerms] = useState(activeBusiness?.invoiceTerms || '');
  const [items, setItems] = useState<LineItem[]>([
    {
      productId: '',
      productName: '',
      hsnCode: '',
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

  // Invoice numbering quick config
  const [showPrefixModal, setShowPrefixModal] = useState(false);
  const [prefixInput, setPrefixInput] = useState(activeBusiness?.invoicePrefix || 'VYP');
  const [nextNumInput, setNextNumInput] = useState(String(activeBusiness?.nextInvoiceNumber || 101));

  useEffect(() => {
    if (!previewInvoice || !activeBusiness?.upiId || previewInvoice.balanceDue <= 0) {
      setPreviewQr('');
      return;
    }
    const upi = `upi://pay?pa=${encodeURIComponent(activeBusiness.upiId)}&pn=${encodeURIComponent(
      activeBusiness.name
    )}&am=${previewInvoice.balanceDue.toFixed(2)}&cu=${currency}&tn=${encodeURIComponent(
      previewInvoice.invoiceNumber
    )}`;
    QRCode.toDataURL(upi, { width: 120, margin: 1 })
      .then(setPreviewQr)
      .catch(() => setPreviewQr(''));
  }, [previewInvoice, activeBusiness, currency]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter(
      (i) =>
        !q ||
        i.invoiceNumber.toLowerCase().includes(q) ||
        i.customerName.toLowerCase().includes(q)
    );
  }, [invoices, search]);

  const recalcLine = (line: LineItem): LineItem => {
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

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const discountTotal = items.reduce((s, i) => s + i.discount, 0);
  const taxableAmount = Math.max(0, subtotal - discountTotal);
  const taxTotal = items.reduce((s, i) => s + i.taxAmount, 0);
  const grandTotal = Number((taxableAmount + taxTotal).toFixed(2));
  const isInterState =
    Boolean(customerState && activeBusiness?.state) &&
    customerState.toLowerCase() !== (activeBusiness?.state || '').toLowerCase();

  const prefillFromSale = (saleId: string) => {
    setSelectedSaleId(saleId);
    const s = sales.find((x) => x.id === saleId);
    if (!s) return;
    const c = customers.find((x) => x.id === s.customerId);
    setInvNumber(s.invoiceNumber);
    setInvDate(s.saleDate);
    setCustomerId(s.customerId);
    setCustomerName(s.customerName);
    setCustomerPhone(c?.phone || '');
    setCustomerAddress(c?.address || '');
    setCustomerState(c?.state || activeBusiness?.state || '');
    setCustomerGstin(c?.gstin || '');
    setPaymentMethod(s.paymentMethod);
    setPaidAmount(String(s.paidAmount));
    setItems(s.items);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = items.filter((i) => i.productName.trim() && i.quantity > 0);
    if (!customerName.trim() || valid.length === 0) {
      showToast('Customer name and at least one item are required.', 'error');
      return;
    }
    const paid = paidAmount === '' ? grandTotal : Math.min(grandTotal, Number(paidAmount));
    const balanceDue = Number(Math.max(0, grandTotal - paid).toFixed(2));

    await createStandaloneInvoice({
      saleId: selectedSaleId || '',
      invoiceNumber: invNumber.trim(),
      invoiceDate: invDate,
      dueDate,
      customerId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerAddress: customerAddress.trim(),
      customerGstin: customerGstin.trim().toUpperCase(),
      customerState: customerState.trim(),
      items: valid,
      subtotal: Number(subtotal.toFixed(2)),
      discountTotal: Number(discountTotal.toFixed(2)),
      taxableAmount: Number(taxableAmount.toFixed(2)),
      cgstTotal: isInterState ? 0 : Number((taxTotal / 2).toFixed(2)),
      sgstTotal: isInterState ? 0 : Number((taxTotal / 2).toFixed(2)),
      igstTotal: isInterState ? Number(taxTotal.toFixed(2)) : 0,
      grandTotal,
      paidAmount: paid,
      balanceDue,
      paymentMethod,
      template,
      terms,
      status: balanceDue === 0 ? 'paid' : paid > 0 ? 'partial' : 'issued',
    });
    setShowCreate(false);
  };

  const handleDownloadPDF = async (inv: Invoice, duplicateCopy = false) => {
    if (!activeBusiness) return;
    const pdf = await buildInvoicePDF(inv, activeBusiness, { duplicateCopy });
    pdf.save(`${inv.invoiceNumber}${duplicateCopy ? '-DUPLICATE' : ''}.pdf`);
    showToast(duplicateCopy ? 'Duplicate copy PDF downloaded' : 'Invoice PDF downloaded', 'success');
  };

  const handleShareInvoice = async (inv: Invoice) => {
    if (!activeBusiness) return;
    const pdf = await buildInvoicePDF(inv, activeBusiness);
    const blob = pdf.output('blob');
    const file = new File([blob], `${inv.invoiceNumber}.pdf`, { type: 'application/pdf' });

    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: `Invoice ${inv.invoiceNumber}`,
          text: `Invoice from ${activeBusiness.name} for ${formatCurrency(inv.grandTotal, currency)}`,
          files: [file],
        });
        return;
      } catch {
        // User cancelled or share unavailable
      }
    }

    const msg = `Invoice ${inv.invoiceNumber} from ${activeBusiness.name}\nAmount: ${formatCurrency(
      inv.grandTotal,
      currency
    )}\nBalance Due: ${formatCurrency(inv.balanceDue, currency)}`;
    if (navigator.share) {
      await navigator.share({ title: `Invoice ${inv.invoiceNumber}`, text: msg }).catch(() => {});
    } else {
      await navigator.clipboard?.writeText(msg);
      showToast('Invoice summary copied to clipboard. Downloading PDF too.', 'info');
      pdf.save(`${inv.invoiceNumber}.pdf`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            GST PDF Invoices
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Prefix: <span className="font-mono-num font-semibold">{activeBusiness?.invoicePrefix || 'VYP'}</span>{' '}
            · Next #{activeBusiness?.nextInvoiceNumber || 101}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setPrefixInput(activeBusiness?.invoicePrefix || 'VYP');
              setNextNumInput(String(activeBusiness?.nextInvoiceNumber || 101));
              setShowPrefixModal(true);
            }}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium"
          >
            Numbering & Format
          </button>
          <button
            onClick={() => {
              setInvNumber(
                `${activeBusiness?.invoicePrefix || 'VYP'}-${activeBusiness?.nextInvoiceNumber || 101}`
              );
              setShowCreate(true);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="w-4 h-4" />
            Create Invoice
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md no-print">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by invoice number or customer name..."
          className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3.5 text-sm"
        />
      </div>

      {/* Invoice List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden no-print">
        {filteredInvoices.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium">No invoices yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Create a new GST invoice or generate one directly from a recorded sale.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Invoice #</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">GST Breakdown</th>
                  <th className="py-3 px-4 font-medium text-right">Total / Due</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-mono-num font-semibold">{inv.invoiceNumber}</p>
                      <p className="text-xs text-slate-500">{formatDateShort(inv.invoiceDate)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium">{inv.customerName}</p>
                      <p className="text-xs text-slate-500 capitalize">
                        {inv.template} · {inv.status}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                      {inv.igstTotal > 0
                        ? `IGST: ${formatCurrency(inv.igstTotal, currency)}`
                        : `CGST+SGST: ${formatCurrency(inv.cgstTotal + inv.sgstTotal, currency)}`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      <div className="font-semibold">{formatCurrency(inv.grandTotal, currency)}</div>
                      {inv.balanceDue > 0 && (
                        <div className="text-xs text-amber-600">
                          Due: {formatCurrency(inv.balanceDue, currency)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setPreviewInvoice(inv)}
                          title="Preview"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownloadPDF(inv, false)}
                          title="Download PDF"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownloadPDF(inv, true)}
                          title="Download Duplicate Copy"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleShareInvoice(inv)}
                          title="Share Invoice"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live A4 Preview Modal */}
      {previewInvoice && activeBusiness && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="bg-slate-100 px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 no-print">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Invoice Preview · {previewInvoice.invoiceNumber}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {previewInvoice.balanceDue > 0 && (
                  <button
                    onClick={() => {
                      updateInvoicePayment(previewInvoice.id, previewInvoice.grandTotal);
                      setPreviewInvoice({
                        ...previewInvoice,
                        paidAmount: previewInvoice.grandTotal,
                        balanceDue: 0,
                        status: 'paid',
                      });
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Mark Paid
                  </button>
                )}
                <button
                  onClick={() => handleDownloadPDF(previewInvoice, false)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  onClick={() => handleDownloadPDF(previewInvoice, true)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
                <button
                  onClick={() => window.print()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  onClick={() => setPreviewInvoice(null)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* A4 Printable Sheet */}
            <div className="p-6 sm:p-10 space-y-6 text-sm bg-white text-slate-900">
              <div
                className={`flex flex-wrap justify-between gap-4 pb-5 ${
                  previewInvoice.template === 'modern'
                    ? 'border-b-2 border-teal-700'
                    : 'border-b border-slate-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  {activeBusiness.logoUrl && (
                    <img
                      src={activeBusiness.logoUrl}
                      alt={activeBusiness.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-contain border border-slate-200"
                    />
                  )}
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{activeBusiness.name}</h2>
                    <p className="text-xs text-slate-600">{activeBusiness.address}</p>
                    <p className="text-xs text-slate-600">
                      {[activeBusiness.state, activeBusiness.phone, activeBusiness.email]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {activeBusiness.gstin && (
                      <p className="text-xs font-mono-num font-semibold text-slate-800 mt-0.5">
                        GSTIN: {activeBusiness.gstin}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold tracking-wide text-teal-800">
                    {activeBusiness.gstEnabled ? 'TAX INVOICE' : 'INVOICE'}
                  </p>
                  <p className="font-mono-num font-semibold text-sm">
                    #{previewInvoice.invoiceNumber}
                  </p>
                  <p className="text-xs text-slate-500">
                    Date: {formatDateShort(previewInvoice.invoiceDate)}
                  </p>
                  {previewInvoice.dueDate && (
                    <p className="text-xs text-slate-500">
                      Due: {formatDateShort(previewInvoice.dueDate)}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-bold text-slate-500 uppercase mb-1">Bill To</p>
                  <p className="font-semibold text-sm text-slate-900">
                    {previewInvoice.customerName}
                  </p>
                  {previewInvoice.customerAddress && (
                    <p className="text-slate-600">{previewInvoice.customerAddress}</p>
                  )}
                  {previewInvoice.customerPhone && (
                    <p className="text-slate-600">Ph: {previewInvoice.customerPhone}</p>
                  )}
                  {previewInvoice.customerGstin && (
                    <p className="font-mono-num font-semibold">
                      GSTIN: {previewInvoice.customerGstin}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-500 uppercase mb-1">Payment</p>
                  <p className="uppercase font-medium">{previewInvoice.paymentMethod || 'CASH'}</p>
                  <p className="capitalize">Status: {previewInvoice.status}</p>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">GST</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previewInvoice.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <span className="font-medium">{it.productName}</span>
                        {it.hsnCode && (
                          <span className="block text-[10px] text-slate-500">HSN: {it.hsnCode}</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {it.quantity} {it.unit || 'pcs'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {formatCurrency(it.unitPrice, currency)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num">{it.taxRate}%</td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold">
                        {formatCurrency(it.total, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3">
                <div className="space-y-3">
                  {previewQr && (
                    <div className="flex items-center gap-3">
                      <img src={previewQr} alt="UPI QR" className="w-20 h-20 border rounded-lg" />
                      <div className="text-xs text-slate-600">
                        <p className="font-semibold text-slate-900">Scan to Pay via UPI</p>
                        <p>{activeBusiness.upiId}</p>
                      </div>
                    </div>
                  )}
                  {previewInvoice.terms && (
                    <div className="text-[11px] text-slate-500">
                      <p className="font-semibold text-slate-700">Terms & Conditions</p>
                      <p>{previewInvoice.terms}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Taxable Amount</span>
                    <span className="font-mono-num">
                      {formatCurrency(previewInvoice.taxableAmount, currency)}
                    </span>
                  </div>
                  {previewInvoice.cgstTotal > 0 && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500">CGST</span>
                        <span className="font-mono-num">
                          {formatCurrency(previewInvoice.cgstTotal, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">SGST</span>
                        <span className="font-mono-num">
                          {formatCurrency(previewInvoice.sgstTotal, currency)}
                        </span>
                      </div>
                    </>
                  )}
                  {previewInvoice.igstTotal > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">IGST</span>
                      <span className="font-mono-num">
                        {formatCurrency(previewInvoice.igstTotal, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200">
                    <span>Grand Total</span>
                    <span className="font-mono-num">
                      {formatCurrency(previewInvoice.grandTotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount Paid</span>
                    <span className="font-mono-num">
                      {formatCurrency(previewInvoice.paidAmount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Balance Due</span>
                    <span className="font-mono-num">
                      {formatCurrency(previewInvoice.balanceDue, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-8 flex justify-end">
                <div className="text-center border-t border-slate-400 pt-1.5 px-6 text-xs text-slate-600">
                  For {activeBusiness.name} · Authorized Signatory
                </div>
              </div>

              <p className="text-[10px] text-center text-slate-400 pt-2">
                Powered by VyaparOS | Crafted by Jitesh Kumar
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold">Create GST Invoice</h2>
              <button onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="mt-4 space-y-4">
              {sales.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Optional: Prefill from an Existing Sale
                  </label>
                  <select
                    value={selectedSaleId}
                    onChange={(e) => prefillFromSale(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                  >
                    <option value="">-- Create New Standalone Invoice --</option>
                    {sales.slice(0, 30).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.invoiceNumber} · {s.customerName} · {formatCurrency(s.grandTotal, currency)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={invNumber}
                  onChange={(e) => setInvNumber(e.target.value)}
                  placeholder="Invoice Number"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                />
                <input
                  type="date"
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
                <select
                  value={template}
                  onChange={(e) => setTemplate(e.target.value as InvoiceTemplate)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="modern">Modern Template</option>
                  <option value="classic">Classic Template</option>
                  <option value="compact">Compact Template</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Name *"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
                <input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Customer Phone"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
                <input
                  value={customerState}
                  onChange={(e) => setCustomerState(e.target.value)}
                  placeholder="Customer State (for IGST/CGST)"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
                <input
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                  placeholder="Customer GSTIN (Optional)"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                />
              </div>

              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={it.productId}
                      onChange={(e) => {
                        const p = products.find((x) => x.id === e.target.value);
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? recalcLine({
                                  ...row,
                                  productId: p?.id || '',
                                  productName: p?.name || row.productName,
                                  hsnCode: p?.hsnCode || '',
                                  unit: p?.unit || 'pcs',
                                  unitPrice: p?.sellingPrice ?? row.unitPrice,
                                  taxRate: p?.taxRate ?? row.taxRate,
                                })
                              : row
                          )
                        );
                      }}
                      className="col-span-4 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                    >
                      <option value="">Custom Item</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder="Item name"
                      value={it.productName}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcLine({ ...r, productName: e.target.value }) : r
                          )
                        )
                      }
                      className="col-span-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={it.quantity}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcLine({ ...r, quantity: Number(e.target.value) }) : r
                          )
                        )
                      }
                      className="col-span-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      value={it.unitPrice}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcLine({ ...r, unitPrice: Number(e.target.value) }) : r
                          )
                        )
                      }
                      className="col-span-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={it.taxRate}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcLine({ ...r, taxRate: Number(e.target.value) }) : r
                          )
                        )
                      }
                      className="col-span-1 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1 text-xs font-mono-num"
                    />
                  </div>
                ))}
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
                        taxRate: activeBusiness?.gstEnabled ? 18 : 0,
                        taxableAmount: 0,
                        taxAmount: 0,
                        total: 0,
                      },
                    ])
                  }
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400"
                >
                  + Add Line
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs">
                  <span className="text-slate-500">
                    {isInterState ? 'IGST' : 'CGST + SGST'}: {formatCurrency(taxTotal, currency)}
                  </span>
                  <p className="text-base font-bold font-mono-num">
                    Total: {formatCurrency(grandTotal, currency)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder={`Paid (${grandTotal})`}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-32 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono-num"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                  >
                    Save Invoice
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Numbering Format Modal */}
      {showPrefixModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-bold">Invoice Numbering Format</h3>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Prefix (e.g. VYP, INV-26)</label>
              <input
                value={prefixInput}
                onChange={(e) => setPrefixInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Next Sequence Number</label>
              <input
                type="number"
                min={1}
                value={nextNumInput}
                onChange={(e) => setNextNumInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowPrefixModal(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await saveBusiness({
                    invoicePrefix: prefixInput.trim() || 'VYP',
                    nextInvoiceNumber: Math.max(1, Number(nextNumInput) || 101),
                  });
                  setShowPrefixModal(false);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                Save Format
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
