import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Truck, UserPlus, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatCurrency, formatDateShort, todayISO } from '../lib/i18n';
import { buildPurchaseBillPDF, buildPurchasesRegisterPDF } from '../lib/pdfGenerator';
import { PaymentMethod, Purchase, PurchaseItem, Supplier } from '../types';

export const PurchasesView: React.FC = () => {
  const {
    activeBusiness,
    purchases,
    suppliers,
    products,
    saveSupplier,
    deleteSupplier,
    createPurchase,
    recordSupplierPayment,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const [tab, setTab] = useState<'purchases' | 'suppliers'>('purchases');
  const [search, setSearch] = useState('');
  const [showNewPurchase, setShowNewPurchase] = useState(false);
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [paySupplierId, setPaySupplierId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');

  // Add / Edit Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supGstin, setSupGstin] = useState('');

  // New Purchase form
  const [supplierId, setSupplierId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [paidAmount, setPaidAmount] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([
    { productId: '', productName: '', quantity: 1, unitCost: 0, taxRate: 5, taxAmount: 0, total: 0 },
  ]);

  const recalcItem = (item: PurchaseItem): PurchaseItem => {
    const sub = item.quantity * item.unitCost;
    const tax = Number(((sub * item.taxRate) / 100).toFixed(2));
    return { ...item, taxAmount: tax, total: Number((sub + tax).toFixed(2)) };
  };

  const grandTotal = useMemo(() => items.reduce((s, i) => s + i.total, 0), [items]);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter(
      (p) =>
        !q ||
        p.billNumber.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q)
    );
  }, [purchases, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.phone.includes(q)
    );
  }, [suppliers, search]);

  const openAddSupplier = () => {
    setEditingSupplier(null);
    setSupName('');
    setSupPhone('');
    setSupEmail('');
    setSupAddress('');
    setSupGstin('');
    setShowNewSupplier(true);
  };

  const openEditSupplier = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupName(sup.name);
    setSupPhone(sup.phone || '');
    setSupEmail(sup.email || '');
    setSupAddress(sup.address || '');
    setSupGstin(sup.gstin || '');
    setShowNewSupplier(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    const id = await saveSupplier(
      {
        name: supName.trim(),
        phone: supPhone.trim(),
        email: supEmail.trim(),
        address: supAddress.trim(),
        gstin: supGstin.trim().toUpperCase(),
      },
      editingSupplier?.id
    );
    if (id && !editingSupplier) setSupplierId(id);
    setEditingSupplier(null);
    setSupName('');
    setSupPhone('');
    setSupEmail('');
    setSupAddress('');
    setSupGstin('');
    setShowNewSupplier(false);
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deletingSupplier) return;
    const targetId = deletingSupplier.id;
    await deleteSupplier(targetId);
    if (supplierId === targetId) setSupplierId('');
    setDeletingSupplier(null);
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = items.filter((i) => i.productName.trim() && i.quantity > 0);
    if (!supplierId || valid.length === 0) {
      showToast('Select a supplier and at least one product.', 'error');
      return;
    }
    const sup = suppliers.find((s) => s.id === supplierId);
    await createPurchase({
      supplierId,
      supplierName: sup?.name || 'Supplier',
      billNumber,
      items: valid,
      paidAmount: paidAmount === '' ? grandTotal : Number(paidAmount),
      purchaseDate,
    });
    setShowNewPurchase(false);
    setBillNumber('');
    setPaidAmount('');
    setItems([{ productId: '', productName: '', quantity: 1, unitCost: 0, taxRate: 5, taxAmount: 0, total: 0 }]);
  };

  const handleDownloadPurchaseBill = async (purchase: Purchase) => {
    if (!activeBusiness) return;
    const sup = suppliers.find((s) => s.id === purchase.supplierId);
    const pdf = await buildPurchaseBillPDF(purchase, activeBusiness, sup);
    pdf.save(`${purchase.billNumber || 'Purchase'}-Voucher.pdf`);
    showToast(`Purchase bill ${purchase.billNumber} saved as PDF`, 'success');
  };

  const handleDownloadPurchasesRegister = async () => {
    if (!activeBusiness) return;
    const pdf = await buildPurchasesRegisterPDF(activeBusiness, filteredPurchases);
    pdf.save(`VyaparOS-Purchases-Register-${todayISO()}.pdf`);
    showToast('Purchases register PDF saved', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Purchases & Suppliers
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track supplier bills, payables, and automatic inventory restocking
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadPurchasesRegister}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Purchases PDF
          </button>
          <button
            onClick={openAddSupplier}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Add Supplier
          </button>
          <button
            onClick={() => setShowNewPurchase(true)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Record Purchase
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
          <button
            onClick={() => setTab('purchases')}
            className={`px-4 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg ${
              tab === 'purchases'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Purchase History ({purchases.length})
          </button>
          <button
            onClick={() => setTab('suppliers')}
            className={`px-4 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg ${
              tab === 'suppliers'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Suppliers ({suppliers.length})
          </button>
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      {tab === 'purchases' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredPurchases.length === 0 ? (
            <div className="p-10 text-center">
              <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium">No purchase entries yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Log supplier bills to automatically add stock and track payables.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Bill # & Date</th>
                    <th className="py-3 px-4 font-medium">Supplier</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Total</th>
                    <th className="py-3 px-4 font-medium text-right">Paid / Due</th>
                    <th className="py-3 px-4 font-medium text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPurchases.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4">
                        <p className="font-mono-num font-semibold">{p.billNumber}</p>
                        <p className="text-xs text-slate-500">{formatDateShort(p.purchaseDate)}</p>
                      </td>
                      <td className="py-3 px-4 font-medium">{p.supplierName}</td>
                      <td className="py-3 px-4 text-xs capitalize font-semibold">
                        <span
                          className={
                            p.paymentStatus === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                          }
                        >
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold">
                        {formatCurrency(p.grandTotal, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs">
                        <div>{formatCurrency(p.paidAmount, currency)}</div>
                        {p.dueAmount > 0 && (
                          <div className="text-rose-600">Due: {formatCurrency(p.dueAmount, currency)}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleDownloadPurchaseBill(p)}
                          title="Download Purchase Bill PDF"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : filteredSuppliers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
          No suppliers found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSuppliers.map((sup) => (
            <div
              key={sup.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 dark:text-white truncate">{sup.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {sup.phone || 'No phone'} {sup.gstin ? `· GSTIN: ${sup.gstin}` : ''}
                  </p>
                  {sup.address && (
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{sup.address}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditSupplier(sup)}
                    title="Edit Supplier"
                    aria-label={`Edit ${sup.name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingSupplier(sup)}
                    title="Delete Supplier"
                    aria-label={`Delete ${sup.name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Pending Payable</span>
                <span className="font-mono-num font-bold text-rose-600">
                  {formatCurrency(sup.pendingDues, currency)}
                </span>
              </div>
              {sup.pendingDues > 0 && (
                <button
                  onClick={() => {
                    setPaySupplierId(sup.id);
                    setPayAmount(String(sup.pendingDues));
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Record Payment
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      {showNewSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold">
                {editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
              </h2>
              <button
                onClick={() => {
                  setShowNewSupplier(false);
                  setEditingSupplier(null);
                }}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSupplier} className="space-y-3">
              <input
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Supplier / Distributor Name *"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="Phone Number"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="email"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                placeholder="Email (Optional)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                value={supGstin}
                onChange={(e) => setSupGstin(e.target.value.toUpperCase())}
                placeholder="GSTIN (Optional)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
              <input
                value={supAddress}
                onChange={(e) => setSupAddress(e.target.value)}
                placeholder="Address"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
              >
                {editingSupplier ? 'Update Supplier' : 'Save Supplier'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Supplier Confirmation Modal */}
      {deletingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete Supplier?
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Are you sure you want to remove <strong>{deletingSupplier.name}</strong>?
                </p>
              </div>
              <button
                onClick={() => setDeletingSupplier(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {deletingSupplier.pendingDues > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                Note: You still have{' '}
                <strong className="font-mono-num">
                  {formatCurrency(deletingSupplier.pendingDues, currency)}
                </strong>{' '}
                payable to this supplier. Past purchase bills remain preserved.
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeletingSupplier(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeleteSupplier}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Delete Supplier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Purchase Modal */}
      {showNewPurchase && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold">Record Purchase Entry</h2>
              <button onClick={() => setShowNewPurchase(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePurchase} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                >
                  <option value="">Select Supplier *</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="Supplier Bill #"
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                />
              </div>

              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50 dark:bg-slate-950"
                  >
                    <select
                      value={item.productId}
                      onChange={(e) => {
                        const p = products.find((x) => x.id === e.target.value);
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? recalcItem({
                                  ...row,
                                  productId: p?.id || '',
                                  productName: p?.name || '',
                                  unitCost: p?.purchasePrice || 0,
                                  taxRate: p?.taxRate || 0,
                                })
                              : row
                          )
                        );
                      }}
                      className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                    >
                      <option value="">Select Product</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcItem({ ...r, quantity: Number(e.target.value) }) : r
                          )
                        )
                      }
                      placeholder="Qty"
                      className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.unitCost}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcItem({ ...r, unitCost: Number(e.target.value) }) : r
                          )
                        )
                      }
                      placeholder="Cost"
                      className="sm:col-span-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.taxRate}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? recalcItem({ ...r, taxRate: Number(e.target.value) }) : r
                          )
                        )
                      }
                      placeholder="Tax %"
                      className="sm:col-span-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-mono-num"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      { productId: '', productName: '', quantity: 1, unitCost: 0, taxRate: 5, taxAmount: 0, total: 0 },
                    ])
                  }
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400"
                >
                  + Add Product Row
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-xs text-slate-500">Grand Total</span>
                  <p className="text-lg font-bold font-mono-num">
                    {formatCurrency(grandTotal, currency)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    max={grandTotal}
                    placeholder={`Paid (${grandTotal})`}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-36 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold"
                  >
                    Save Purchase
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Supplier Payment Modal */}
      {paySupplierId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-bold">Pay Supplier Due</h3>
            <input
              type="number"
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="bank_transfer">Bank Transfer</option>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
            </select>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPaySupplierId(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await recordSupplierPayment(paySupplierId, Number(payAmount), payMethod);
                  setPaySupplierId(null);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                Confirm Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
