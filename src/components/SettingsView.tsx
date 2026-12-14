import React, { useEffect, useState } from 'react';
import {
  Building2,
  Download,
  Info,
  Loader2,
  Lock,
  Palette,
  Plus,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { downloadJSON } from '../lib/csvExport';
import { CurrencyCode, InvoiceTemplate, Language, ThemeMode } from '../types';

export const SettingsView: React.FC = () => {
  const {
    user,
    userProfile,
    activeBusiness,
    businesses,
    branding,
    isAppOwner,
    language,
    theme,
    auditLogs,
    setLanguage,
    setTheme,
    saveBusiness,
    uploadBusinessLogo,
    saveBranding,
    updateUserSettings,
    exportAllBusinessData,
    restoreBusinessBackup,
    deleteAccountAndData,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'business' | 'tax' | 'prefs' | 'branding' | 'backup'>('business');

  // Business form
  const [bizName, setBizName] = useState(activeBusiness?.name || '');
  const [ownerName, setOwnerName] = useState(activeBusiness?.ownerName || '');
  const [bizType, setBizType] = useState(activeBusiness?.businessType || 'Retail & Kirana');
  const [phone, setPhone] = useState(activeBusiness?.phone || '');
  const [email, setEmail] = useState(activeBusiness?.email || '');
  const [address, setAddress] = useState(activeBusiness?.address || '');
  const [state, setState] = useState(activeBusiness?.state || 'Maharashtra');
  const [gstin, setGstin] = useState(activeBusiness?.gstin || '');
  const [upiId, setUpiId] = useState(activeBusiness?.upiId || '');
  const [logoUrl, setLogoUrl] = useState(activeBusiness?.logoUrl || '');
  const [currency, setCurrency] = useState<CurrencyCode>(activeBusiness?.currency || 'INR');

  // Tax & Invoice settings
  const [gstEnabled, setGstEnabled] = useState(activeBusiness?.gstEnabled ?? true);
  const [defaultTaxRate, setDefaultTaxRate] = useState(String(activeBusiness?.defaultTaxRate ?? 18));
  const [invoicePrefix, setInvoicePrefix] = useState(activeBusiness?.invoicePrefix || 'VYP');
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState(
    String(activeBusiness?.nextInvoiceNumber ?? 101)
  );
  const [invoiceTemplate, setInvoiceTemplate] = useState<InvoiceTemplate>(
    activeBusiness?.invoiceTemplate || 'modern'
  );
  const [invoiceTerms, setInvoiceTerms] = useState(activeBusiness?.invoiceTerms || '');

  // New Business modal
  const [showNewBiz, setShowNewBiz] = useState(false);
  const [newBizName, setNewBizName] = useState('');

  // Branding Studio state
  const [bAppName, setBAppName] = useState(branding.appName);
  const [bTagline, setBTagline] = useState(branding.tagline);
  const [bPrimary, setBPrimary] = useState(branding.primaryColor);
  const [bAccent, setBAccent] = useState(branding.accentColor);
  const [bLogo, setBLogo] = useState(branding.logoUrl || '');
  const [bFavicon, setBFavicon] = useState(branding.faviconUrl || '');
  const [bTheme, setBTheme] = useState<'light' | 'dark'>(branding.defaultTheme || 'light');

  // Account delete confirm
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBrandLogo, setUploadingBrandLogo] = useState(false);

  useEffect(() => {
    if (!activeBusiness) return;
    setBizName(activeBusiness.name);
    setOwnerName(activeBusiness.ownerName);
    setBizType(activeBusiness.businessType || 'Retail & Kirana');
    setPhone(activeBusiness.phone || '');
    setEmail(activeBusiness.email || '');
    setAddress(activeBusiness.address || '');
    setState(activeBusiness.state || 'Maharashtra');
    setGstin(activeBusiness.gstin || '');
    setUpiId(activeBusiness.upiId || '');
    setLogoUrl(activeBusiness.logoUrl || '');
    setCurrency(activeBusiness.currency || 'INR');
    setGstEnabled(activeBusiness.gstEnabled);
    setDefaultTaxRate(String(activeBusiness.defaultTaxRate ?? 18));
    setInvoicePrefix(activeBusiness.invoicePrefix || 'VYP');
    setNextInvoiceNumber(String(activeBusiness.nextInvoiceNumber ?? 101));
    setInvoiceTemplate(activeBusiness.invoiceTemplate || 'modern');
    setInvoiceTerms(activeBusiness.invoiceTerms || '');
  }, [activeBusiness]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadBusinessLogo(file);
      setLogoUrl(url);
      await saveBusiness({ logoUrl: url });
      showToast('Business logo uploaded', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process selected logo.';
      showToast(msg, 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setLogoUrl('');
    await saveBusiness({ logoUrl: '' });
  };

  const handleUploadBrandLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBrandLogo(true);
    try {
      const url = await uploadBusinessLogo(file);
      setBLogo(url);
      showToast('App logo ready — click Publish Global Branding to save', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process app logo.';
      showToast(msg, 'error');
    } finally {
      setUploadingBrandLogo(false);
    }
  };

  const handleRestoreJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await restoreBusinessBackup(parsed);
    } catch {
      showToast('Invalid JSON backup file.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Settings & Branding Studio
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.email || 'Demo Sandbox'} · {businesses.length} business profile(s)
          </p>
        </div>

        <button
          onClick={() => setShowNewBiz(true)}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Plus className="w-4 h-4" />
          Add Business Profile
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
        {(
          [
            ['business', 'Business Profile'],
            ['tax', 'Tax & Invoices'],
            ['prefs', 'Language & Alerts'],
            ['branding', 'Branding Studio'],
            ['backup', 'Backup, Audit & About'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg whitespace-nowrap ${
              tab === key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Business Profile */}
      {tab === 'business' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBusiness({
              name: bizName,
              ownerName,
              businessType: bizType,
              phone,
              email,
              address,
              state,
              gstin,
              upiId,
              logoUrl,
              currency,
            });
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center gap-4">
            {logoUrl ? (
              <div className="relative shrink-0">
                <img
                  src={logoUrl}
                  alt={bizName || 'Business logo'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-contain bg-white p-1 border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  title="Remove logo"
                  aria-label="Remove logo"
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center shadow hover:bg-rose-600 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                <Building2 className="w-7 h-7" />
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  {uploadingLogo ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-teal-600" />
                  )}
                  {uploadingLogo ? 'Uploading...' : logoUrl ? 'Change Logo' : 'Upload Business Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/*"
                    disabled={uploadingLogo}
                    onChange={handleUploadLogo}
                    className="hidden"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                PNG, JPG, WebP or SVG · Auto-optimized for app header & PDF invoices
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Business Name</label>
              <input
                required
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Owner Name</label>
              <input
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Business Email</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">UPI ID (for Invoice QR)</label>
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">State</label>
              <input
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="AED">AED</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
          >
            Save Business Profile
          </button>
        </form>
      )}

      {/* Tax & Invoice Config */}
      {tab === 'tax' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBusiness({
              gstEnabled,
              defaultTaxRate: Number(defaultTaxRate) || 0,
              invoicePrefix,
              nextInvoiceNumber: Math.max(1, Number(nextInvoiceNumber) || 101),
              invoiceTemplate,
              invoiceTerms,
            });
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={gstEnabled}
              onChange={(e) => setGstEnabled(e.target.checked)}
            />
            Enable GST calculations (CGST / SGST / IGST) on sales & invoices
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Default GST Rate (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={defaultTaxRate}
                onChange={(e) => setDefaultTaxRate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Invoice Prefix</label>
              <input
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Next Invoice #</label>
              <input
                type="number"
                min={1}
                value={nextInvoiceNumber}
                onChange={(e) => setNextInvoiceNumber(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Default PDF Template</label>
            <select
              value={invoiceTemplate}
              onChange={(e) => setInvoiceTemplate(e.target.value as InvoiceTemplate)}
              className="w-full max-w-xs min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              <option value="modern">Modern</option>
              <option value="classic">Classic</option>
              <option value="compact">Compact</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Invoice Terms & Conditions</label>
            <textarea
              rows={3}
              value={invoiceTerms}
              onChange={(e) => setInvoiceTerms(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-sm font-semibold"
          >
            Save Tax & Invoice Settings
          </button>
        </form>
      )}

      {/* Language, Theme & Notifications */}
      {tab === 'prefs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5">Language (भाषा)</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Appearance Theme</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeMode)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System Default</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Low-stock inventory alerts</span>
              <input
                type="checkbox"
                checked={userProfile?.lowStockAlerts ?? true}
                onChange={(e) => updateUserSettings({ lowStockAlerts: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Overdue Udhaar reminders</span>
              <input
                type="checkbox"
                checked={userProfile?.udhaarReminders ?? true}
                onChange={(e) => updateUserSettings({ udhaarReminders: e.target.checked })}
              />
            </label>
          </div>
        </div>
      )}

      {/* Branding Studio */}
      {tab === 'branding' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-teal-600" />
              <h2 className="text-base font-bold">Branding Studio</h2>
            </div>
            {!isAppOwner && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Lock className="w-3.5 h-3.5" /> Read-only (Owner restricted)
              </span>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveBranding({
                appName: bAppName,
                tagline: bTagline,
                primaryColor: bPrimary,
                accentColor: bAccent,
                logoUrl: bLogo,
                faviconUrl: bFavicon,
                defaultTheme: bTheme,
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label className="block text-xs font-medium mb-1">Application Name</label>
              <input
                disabled={!isAppOwner}
                value={bAppName}
                onChange={(e) => setBAppName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tagline</label>
              <input
                disabled={!isAppOwner}
                value={bTagline}
                onChange={(e) => setBTagline(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Primary Color</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  disabled={!isAppOwner}
                  value={bPrimary}
                  onChange={(e) => setBPrimary(e.target.value)}
                  className="h-[42px] w-14 rounded-lg border border-slate-200"
                />
                <input
                  disabled={!isAppOwner}
                  value={bPrimary}
                  onChange={(e) => setBPrimary(e.target.value)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Accent Color</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  disabled={!isAppOwner}
                  value={bAccent}
                  onChange={(e) => setBAccent(e.target.value)}
                  className="h-[42px] w-14 rounded-lg border border-slate-200"
                />
                <input
                  disabled={!isAppOwner}
                  value={bAccent}
                  onChange={(e) => setBAccent(e.target.value)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">App Logo (Upload or URL)</label>
              <div className="flex items-center gap-2">
                {bLogo && (
                  <img
                    src={bLogo}
                    alt={bAppName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                )}
                <input
                  disabled={!isAppOwner}
                  value={bLogo}
                  onChange={(e) => setBLogo(e.target.value)}
                  placeholder="https://... or upload image"
                  className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
                />
                {isAppOwner && (
                  <label className="min-h-[42px] shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    {uploadingBrandLogo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,image/*"
                      disabled={uploadingBrandLogo}
                      onChange={handleUploadBrandLogo}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Favicon URL</label>
              <input
                disabled={!isAppOwner}
                value={bFavicon}
                onChange={(e) => setBFavicon(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs"
              />
            </div>
            <div className="sm:col-span-2 flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500">
                Permanent attribution: Crafted by Jitesh Kumar
              </span>
              {isAppOwner && (
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                >
                  Publish Global Branding
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Backup, Audit Logs & About */}
      {tab === 'backup' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-600" /> Data Backup & Restore
            </h2>
            <p className="text-xs text-slate-500">
              Export all business products, customers, sales, invoices, and expenses as a portable JSON file.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() =>
                  downloadJSON(
                    `vyaparos-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    exportAllBusinessData()
                  )
                }
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white"
              >
                <Download className="w-4 h-4" /> Export Full JSON Backup
              </button>
              <label className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4" /> Restore from JSON
                <input type="file" accept=".json" onChange={handleRestoreJSON} className="hidden" />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h2 className="text-base font-bold mb-3">Recent Audit Trail</h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit entries yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex justify-between gap-3">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {log.action}
                      </span>
                      <p className="text-slate-500">{log.summary}</p>
                    </div>
                    <span className="text-slate-400 shrink-0">{log.entityType}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Info className="w-4 h-4 text-teal-600" /> About {branding.appName}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {branding.appName} is an offline-capable small business ledger, GST billing, inventory,
              and Voice Khata platform designed for Indian shopkeepers.
            </p>
            <p className="text-xs text-slate-500 pt-1">Crafted by Jitesh Kumar</p>
          </div>

          {user && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                  Delete Account & Business Profiles
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Permanently removes your account and business records.
                </p>
              </div>
              {confirmDelete ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={deleteAccountAndData}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                  >
                    Yes, Delete Permanently
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-300 px-3.5 text-xs font-semibold text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Account
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Another Business Modal */}
      {showNewBiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-bold">Add Another Business Profile</h3>
            <input
              value={newBizName}
              onChange={(e) => setNewBizName(e.target.value)}
              placeholder="New Business Name"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowNewBiz(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!newBizName.trim()) return;
                  await saveBusiness({ name: newBizName.trim(), ownerName: user?.displayName || 'Owner' }, true);
                  setNewBizName('');
                  setShowNewBiz(false);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                Create Business
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
