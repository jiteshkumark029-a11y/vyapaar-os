import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Download,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { downloadCSV } from '../lib/csvExport';
import { formatCurrency, formatDateShort, todayISO } from '../lib/i18n';
import { buildCustomerStatementPDF, buildUdhaarSummaryPDF } from '../lib/pdfGenerator';
import { Customer, FollowUpStatus, PaymentMethod } from '../types';

export const CustomersView: React.FC = () => {
  const {
    activeBusiness,
    customers,
    ledgerEntries,
    language,
    saveCustomer,
    deleteCustomer,
    recordCustomerPayment,
    recordCustomerUdhaar,
    showToast,
  } = useApp();

  const currency = activeBusiness?.currency || 'INR';
  const today = todayISO();
  const in7Days = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'overdue' | 'upcoming'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);

  // Add / Edit Customer form
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cState, setCState] = useState(activeBusiness?.state || '');
  const [cGstin, setCGstin] = useState('');
  const [cDueDate, setCDueDate] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Payment / Udhaar modal
  const [actionMode, setActionMode] = useState<'payment' | 'udhaar' | null>(null);
  const [actionAmount, setActionAmount] = useState('');
  const [actionMethod, setActionMethod] = useState<PaymentMethod>('upi');
  const [actionDueDate, setActionDueDate] = useState('');
  const [actionNotes, setActionNotes] = useState('');

  // WhatsApp Confirmation Modal (explicit user-confirmed action)
  const [whatsappCustomer, setWhatsappCustomer] = useState<Customer | null>(null);
  const [whatsappMessage, setWhatsappMessage] = useState('');

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) || null,
    [customers, selectedId]
  );

  const customerLedger = useMemo(
    () => ledgerEntries.filter((l) => l.partyType === 'customer' && l.partyId === selectedId),
    [ledgerEntries, selectedId]
  );

  const summary = useMemo(() => {
    const totalPending = customers.reduce((s, c) => s + Math.max(0, c.pendingAmount), 0);
    const overdue = customers.filter((c) => c.pendingAmount > 0 && c.dueDate && c.dueDate < today);
    const upcoming = customers.filter(
      (c) => c.pendingAmount > 0 && c.dueDate && c.dueDate >= today && c.dueDate <= in7Days
    );
    return {
      totalPending,
      overdueCount: overdue.length,
      overdueAmount: overdue.reduce((s, c) => s + c.pendingAmount, 0),
      upcomingCount: upcoming.length,
    };
  }, [customers, today, in7Days]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'pending' && c.pendingAmount <= 0) return false;
      if (filter === 'overdue' && !(c.pendingAmount > 0 && c.dueDate && c.dueDate < today))
        return false;
      if (
        filter === 'upcoming' &&
        !(c.pendingAmount > 0 && c.dueDate && c.dueDate >= today && c.dueDate <= in7Days)
      )
        return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.phone.includes(q);
    });
  }, [customers, filter, search, today, in7Days]);

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCName('');
    setCPhone('');
    setCEmail('');
    setCAddress('');
    setCState(activeBusiness?.state || '');
    setCGstin('');
    setCDueDate('');
    setCNotes('');
    setShowAddCustomer(true);
  };

  const openEditCustomer = (cust: Customer) => {
    setEditingCustomer(cust);
    setCName(cust.name);
    setCPhone(cust.phone || '');
    setCEmail(cust.email || '');
    setCAddress(cust.address || '');
    setCState(cust.state || activeBusiness?.state || '');
    setCGstin(cust.gstin || '');
    setCDueDate(cust.dueDate || '');
    setCNotes(cust.notes || '');
    setShowAddCustomer(true);
  };

  const handleSaveCustomerForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    const id = await saveCustomer(
      {
        name: cName.trim(),
        phone: cPhone.trim(),
        email: cEmail.trim(),
        address: cAddress.trim(),
        state: cState.trim(),
        gstin: cGstin.trim().toUpperCase(),
        dueDate: cDueDate,
        notes: cNotes.trim(),
      },
      editingCustomer?.id
    );
    if (id) setSelectedId(id);
    setEditingCustomer(null);
    setCName('');
    setCPhone('');
    setCEmail('');
    setCAddress('');
    setCGstin('');
    setCDueDate('');
    setCNotes('');
    setShowAddCustomer(false);
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!deletingCustomer) return;
    const targetId = deletingCustomer.id;
    await deleteCustomer(targetId);
    if (selectedId === targetId) setSelectedId(null);
    setDeletingCustomer(null);
  };

  const openWhatsAppConfirm = (cust: Customer) => {
    const msg =
      language === 'hi'
        ? `नमस्ते ${cust.name} जी, ${activeBusiness?.name || 'VyaparOS'} की ओर से याद दिलाना है कि आपका बकाया उधार ${formatCurrency(cust.pendingAmount, currency)} है। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!`
        : `Hello ${cust.name}, friendly reminder from ${activeBusiness?.name || 'our store'} regarding your pending balance of ${formatCurrency(cust.pendingAmount, currency)}${cust.dueDate ? ` (due ${formatDateShort(cust.dueDate)})` : ''}. Thank you!`;
    setWhatsappMessage(msg);
    setWhatsappCustomer(cust);
  };

  const handleConfirmWhatsApp = async () => {
    if (!whatsappCustomer) return;
    const digits = whatsappCustomer.phone.replace(/\D/g, '');
    const phoneParam = digits.length === 10 ? `91${digits}` : digits;
    const url = `https://wa.me/${phoneParam}?text=${encodeURIComponent(whatsappMessage)}`;
    await saveCustomer({ followUpStatus: 'reminded' }, whatsappCustomer.id);
    setWhatsappCustomer(null);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleExportStatement = (cust: Customer) => {
    const entries = ledgerEntries.filter((l) => l.partyId === cust.id);
    downloadCSV(
      `${cust.name.replace(/\s+/g, '_')}_statement.csv`,
      ['Date', 'Type', 'Amount', 'Method', 'Source', 'Notes'],
      entries.map((e) => [
        e.entryDate,
        e.entryType,
        e.amount,
        e.paymentMethod || '',
        e.source,
        e.notes || '',
      ])
    );
  };

  const handleExportStatementPDF = async (cust: Customer) => {
    if (!activeBusiness) return;
    const entries = ledgerEntries.filter((l) => l.partyId === cust.id);
    const pdf = await buildCustomerStatementPDF(activeBusiness, cust, entries);
    pdf.save(`${cust.name.replace(/\s+/g, '_')}_Statement.pdf`);
    showToast(`Statement PDF saved for ${cust.name}`, 'success');
  };

  const handleExportUdhaarPDF = async () => {
    if (!activeBusiness) return;
    const pdf = await buildUdhaarSummaryPDF(activeBusiness, filteredCustomers);
    pdf.save(`VyaparOS-Udhaar-Ledger-${todayISO()}.pdf`);
    showToast('Udhaar ledger PDF saved', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Customers & Smart Udhaar
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Total Udhaar: <span className="font-mono-num font-semibold">{formatCurrency(summary.totalPending, currency)}</span>
            {summary.overdueCount > 0 && (
              <span className="text-rose-600 dark:text-rose-400">
                {' '}
                · {summary.overdueCount} overdue ({formatCurrency(summary.overdueAmount, currency)})
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportUdhaarPDF}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            Udhaar Ledger PDF
          </button>
          <button
            onClick={openAddCustomer}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer by name or phone..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3.5 text-sm"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
          {(
            [
              ['all', `All (${customers.length})`],
              ['pending', 'Pending'],
              ['overdue', `Overdue (${summary.overdueCount})`],
              ['upcoming', `Due 7d (${summary.upcomingCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg whitespace-nowrap ${
                filter === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Split View: Customer List + Selected Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No customers match this view.</div>
          ) : (
            filteredCustomers.map((c) => {
              const isOverdue = c.pendingAmount > 0 && c.dueDate && c.dueDate < today;
              const isSelected = c.id === selectedId;
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(c.id);
                    }
                  }}
                  className={`w-full text-left p-4 flex items-center justify-between gap-2.5 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                    isSelected ? 'bg-teal-50/70 dark:bg-teal-950/30' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {c.name}
                      </span>
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                          <AlertCircle className="w-3 h-3" /> Overdue
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {c.phone || 'No phone'}
                      {c.dueDate && c.pendingAmount > 0 ? ` · Due ${formatDateShort(c.dueDate)}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="text-right mr-1">
                      <p
                        className={`text-sm font-mono-num font-bold ${
                          c.pendingAmount > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatCurrency(c.pendingAmount, currency)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {c.pendingAmount > 0 ? 'Pending' : 'Settled'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditCustomer(c);
                      }}
                      title="Edit Customer"
                      aria-label={`Edit ${c.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingCustomer(c);
                      }}
                      title="Delete Customer"
                      aria-label={`Delete ${c.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          {!selectedCustomer ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Select a customer to view their Udhaar ledger
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Record partial payments, issue credit, or send a confirmed WhatsApp reminder.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-bold">{selectedCustomer.name}</h2>
                  <p className="text-xs text-slate-500">
                    {selectedCustomer.phone || 'No phone'}
                    {selectedCustomer.address ? ` · ${selectedCustomer.address}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => openEditCustomer(selectedCustomer)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    onClick={() => setDeletingCustomer(selectedCustomer)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 px-3 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                  <button
                    onClick={() => handleExportStatementPDF(selectedCustomer)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Statement PDF
                  </button>
                  <button
                    onClick={() => handleExportStatement(selectedCustomer)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <span className="text-slate-500">Total Billed</span>
                  <p className="mt-1 font-mono-num font-bold text-sm">
                    {formatCurrency(selectedCustomer.totalPurchases, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <span className="text-slate-500">Total Paid</span>
                  <p className="mt-1 font-mono-num font-bold text-sm text-emerald-600">
                    {formatCurrency(selectedCustomer.totalPaid, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <span className="text-slate-500">Pending Udhaar</span>
                  <p className="mt-1 font-mono-num font-bold text-sm text-amber-600">
                    {formatCurrency(selectedCustomer.pendingAmount, currency)}
                  </p>
                </div>
              </div>

              {/* Follow-up & Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1">Due Date</label>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <input
                      type="date"
                      value={selectedCustomer.dueDate || ''}
                      onChange={(e) =>
                        saveCustomer({ dueDate: e.target.value }, selectedCustomer.id)
                      }
                      className="flex-1 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Follow-Up Status</label>
                  <select
                    value={selectedCustomer.followUpStatus}
                    onChange={(e) =>
                      saveCustomer(
                        { followUpStatus: e.target.value as FollowUpStatus },
                        selectedCustomer.id
                      )
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="reminded">Reminded</option>
                    <option value="promised">Promised to Pay</option>
                    <option value="overdue">Overdue Follow-up</option>
                  </select>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    setActionMode('payment');
                    setActionAmount(String(selectedCustomer.pendingAmount || ''));
                  }}
                  className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Receive Payment
                </button>
                <button
                  onClick={() => {
                    setActionMode('udhaar');
                    setActionAmount('');
                  }}
                  className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Give Udhaar
                </button>
                {selectedCustomer.pendingAmount > 0 && (
                  <button
                    onClick={() => openWhatsAppConfirm(selectedCustomer)}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    WhatsApp Reminder
                  </button>
                )}
              </div>

              {/* Ledger Entries */}
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-2">Credit / Debit Ledger</h3>
                {customerLedger.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No ledger entries yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {customerLedger.map((entry) => {
                      const isCreditGiven = entry.entryType === 'credit_given';
                      return (
                        <div key={entry.id} className="py-2.5 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {isCreditGiven ? 'Udhaar Given' : 'Payment Received'} · {entry.source}
                            </p>
                            <p className="text-slate-500">
                              {formatDateShort(entry.entryDate)}
                              {entry.notes ? ` · ${entry.notes}` : ''}
                            </p>
                          </div>
                          <span
                            className={`font-mono-num font-semibold ${
                              isCreditGiven ? 'text-amber-600' : 'text-emerald-600'
                            }`}
                          >
                            {isCreditGiven ? '+' : '-'}
                            {formatCurrency(entry.amount, currency)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {showAddCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold">
                {editingCustomer ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <button
                onClick={() => {
                  setShowAddCustomer(false);
                  setEditingCustomer(null);
                }}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomerForm} className="space-y-3">
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Customer Full Name *"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="Phone Number (for WhatsApp reminders)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="Email (Optional)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <input
                value={cAddress}
                onChange={(e) => setCAddress(e.target.value)}
                placeholder="Address"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={cState}
                  onChange={(e) => setCState(e.target.value)}
                  placeholder="State"
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
                <input
                  value={cGstin}
                  onChange={(e) => setCGstin(e.target.value.toUpperCase())}
                  placeholder="GSTIN (Optional)"
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Default Payment Due Date</label>
                <input
                  type="date"
                  value={cDueDate}
                  onChange={(e) => setCDueDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
              </div>
              <input
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Notes (Optional)"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
              >
                {editingCustomer ? 'Update Customer' : 'Save Customer'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation Modal */}
      {deletingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete Customer?
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Are you sure you want to remove <strong>{deletingCustomer.name}</strong>?
                </p>
              </div>
              <button
                onClick={() => setDeletingCustomer(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {deletingCustomer.pendingAmount > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                Note: This customer still has{' '}
                <strong className="font-mono-num">
                  {formatCurrency(deletingCustomer.pendingAmount, currency)}
                </strong>{' '}
                pending Udhaar. Past invoices and ledger history will remain preserved.
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeletingCustomer(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDeleteCustomer}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Delete Customer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment / Udhaar Modal */}
      {actionMode && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h3 className="text-base font-bold">
              {actionMode === 'payment' ? 'Record Payment Received' : 'Give Udhaar (Credit)'}
            </h3>
            <p className="text-xs text-slate-500">{selectedCustomer.name}</p>
            <input
              type="number"
              min={1}
              step="any"
              value={actionAmount}
              onChange={(e) => setActionAmount(e.target.value)}
              placeholder="Amount in INR *"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
            />
            {actionMode === 'payment' ? (
              <select
                value={actionMethod}
                onChange={(e) => setActionMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            ) : (
              <input
                type="date"
                value={actionDueDate}
                onChange={(e) => setActionDueDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            )}
            <input
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setActionMode(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const amt = Number(actionAmount);
                  if (!amt || amt <= 0) return;
                  if (actionMode === 'payment') {
                    await recordCustomerPayment(selectedCustomer.id, amt, actionMethod, actionNotes);
                  } else {
                    await recordCustomerUdhaar(selectedCustomer.id, amt, actionDueDate, actionNotes);
                  }
                  setActionMode(null);
                  setActionNotes('');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                Save Entry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User-Confirmed WhatsApp Reminder Preview */}
      {whatsappCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-bold">Confirm WhatsApp Reminder</h3>
            <p className="text-xs text-slate-500">
              Review and edit the message before opening WhatsApp. Nothing is sent automatically.
            </p>
            <textarea
              rows={4}
              value={whatsappMessage}
              onChange={(e) => setWhatsappMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setWhatsappCustomer(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmWhatsApp}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                Confirm & Open WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
