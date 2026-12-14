import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  CloudOff,
  Download,
  FileText,
  Home,
  Languages,
  LogOut,
  Menu,
  Mic,
  Moon,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { t } from '../lib/i18n';
import { AppTab } from '../types';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ activeTab, onSelectTab, children }) => {
  const {
    businesses,
    activeBusiness,
    switchBusiness,
    branding,
    language,
    setLanguage,
    resolvedTheme,
    setTheme,
    isOnline,
    pendingSyncCount,
    isDemoMode,
    exitDemoSandbox,
    logout,
    toast,
  } = useApp();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const activeLogo = activeBusiness?.logoUrl || branding.logoUrl || '';
  const bizInitials = (activeBusiness?.name || branding.appName || 'V')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: t(language, 'dashboard'), icon: Home },
    { id: 'sales', label: t(language, 'sales'), icon: ShoppingBag },
    { id: 'customers', label: t(language, 'customers'), icon: BookOpen },
    { id: 'voice', label: t(language, 'voice'), icon: Mic },
    { id: 'inventory', label: t(language, 'inventory'), icon: Package },
    { id: 'invoices', label: t(language, 'invoices'), icon: FileText },
    { id: 'purchases', label: t(language, 'purchases'), icon: Truck },
    { id: 'expenses', label: t(language, 'expenses'), icon: BarChart3 },
    { id: 'settings', label: t(language, 'settings'), icon: Settings },
  ];

  const handleNav = (id: AppTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30 no-print">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.appName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-lg text-white font-bold flex items-center justify-center text-xs shrink-0"
                style={{ backgroundColor: branding.primaryColor || '#0f766e' }}
              >
                V₹
              </div>
            )}
            <span className="font-display font-bold text-base tracking-tight truncate">
              {branding.appName}
            </span>
          </div>
        </div>

        {/* Business Switcher */}
        {businesses.length > 0 && (
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <label className="sr-only">Active Business</label>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-2">
              {activeBusiness?.logoUrl ? (
                <img
                  src={activeBusiness.logoUrl}
                  alt={activeBusiness.name}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-md object-contain bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <select
                value={activeBusiness?.id || ''}
                onChange={(e) => switchBusiness(e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none truncate"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id} className="bg-white dark:bg-slate-900">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!isInstalled && (isInstallable || isIOS) && (
            <button
              onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
              className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {t(language, 'installApp')}
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Languages className="w-3.5 h-3.5" />
              {language === 'en' ? 'हिन्दी' : 'English'}
            </button>
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => (isDemoMode ? exitDemoSandbox() : logout())}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              aria-label={t(language, 'logout')}
              title={t(language, 'logout')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 pt-1">
            {t(language, 'craftedBy')}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Sleek Mobile Top Bar (48px height) */}
        <header className="lg:hidden sticky top-0 z-30 h-12 bg-white/90 dark:bg-slate-900/90 backdrop-blur-lg border-b border-slate-200/80 dark:border-slate-800/80 px-3 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            {activeLogo ? (
              <img
                src={activeLogo}
                alt={activeBusiness?.name || branding.appName}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div
                className="w-7 h-7 rounded-lg text-white font-bold flex items-center justify-center text-[11px] shrink-0"
                style={{ backgroundColor: branding.primaryColor || '#0f766e' }}
              >
                {bizInitials}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display font-bold text-sm tracking-tight leading-tight truncate text-slate-900 dark:text-white">
                {activeBusiness?.name || branding.appName}
              </p>
              <p className="text-[10px] leading-tight text-slate-500 dark:text-slate-400 truncate">
                {branding.appName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="min-h-[44px] px-2.5 text-xs font-semibold rounded-xl text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800"
            >
              {language === 'en' ? 'हिं' : 'EN'}
            </button>
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800"
              aria-label="Toggle theme"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Demo Mode / Offline Notice */}
        {(isDemoMode || !isOnline || pendingSyncCount > 0) && (
          <div className="px-3 sm:px-6 pt-3 no-print space-y-2">
            {isDemoMode && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  Demo Sandbox — Sample shop data stored locally.
                </span>
                <button
                  onClick={exitDemoSandbox}
                  className="font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  Sign In
                </button>
              </div>
            )}
            {(!isOnline || pendingSyncCount > 0) && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                <CloudOff className="w-4 h-4 shrink-0" />
                <span>
                  {!isOnline
                    ? t(language, 'offlineMode')
                    : `Syncing ${pendingSyncCount} pending local changes to cloud...`}
                </span>
              </div>
            )}
          </div>
        )}

        <main className="flex-1 px-3.5 sm:px-6 lg:px-8 py-4 sm:py-5 pb-20 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        <footer className="hidden lg:flex items-center justify-between px-8 py-4 border-t border-slate-200/70 dark:border-slate-800/70 text-xs text-slate-400 dark:text-slate-500 no-print">
          <span>
            {branding.appName} · {activeBusiness?.name}
          </span>
          <span>{t(language, 'craftedBy')}</span>
        </footer>
      </div>

      {/* Stylish Mobile Bottom Tab Bar (54px height + safe area) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[54px] pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200/90 dark:border-slate-800 grid grid-cols-5 items-center no-print shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.08)] dark:shadow-none">
        {[
          { id: 'dashboard' as AppTab, label: 'Home', icon: Home },
          { id: 'sales' as AppTab, label: 'Sales', icon: ShoppingBag },
          { id: 'voice' as AppTab, label: 'Voice', icon: Mic },
          { id: 'customers' as AppTab, label: 'Udhaar', icon: BookOpen },
          { id: 'invoices' as AppTab, label: 'Bills', icon: Receipt },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const isVoice = tab.id === 'voice';
          return (
            <button
              key={tab.id}
              onClick={() => handleNav(tab.id)}
              className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400 active:text-slate-900 dark:active:text-white'
              }`}
            >
              {active && (
                <span className="absolute top-0 w-7 h-0.5 rounded-full bg-teal-600 dark:bg-teal-400" />
              )}
              <span
                className={`flex items-center justify-center rounded-xl px-2.5 py-0.5 transition-colors ${
                  isVoice && !active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400'
                    : active
                      ? 'bg-teal-50 dark:bg-teal-950/70'
                      : ''
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <span className={`text-[10px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-76 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col p-4 z-10 overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                {activeLogo ? (
                  <img
                    src={activeLogo}
                    alt={activeBusiness?.name || branding.appName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div
                    className="w-9 h-9 rounded-xl text-white font-bold flex items-center justify-center text-xs shrink-0"
                    style={{ backgroundColor: branding.primaryColor || '#0f766e' }}
                  >
                    {bizInitials}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm truncate text-slate-900 dark:text-white">
                    {activeBusiness?.name || branding.appName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {branding.appName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {businesses.length > 1 && (
              <select
                value={activeBusiness?.id || ''}
                onChange={(e) => switchBusiness(e.target.value)}
                className="mt-3 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-semibold"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <div className="mt-3 space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  {t(language, 'installApp')}
                </button>
              )}
              <button
                onClick={() => (isDemoMode ? exitDemoSandbox() : logout())}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600"
              >
                <LogOut className="w-4 h-4" />
                {t(language, 'logout')}
              </button>
              <p className="text-[11px] text-center text-slate-400 pt-1">
                {t(language, 'craftedBy')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* iOS Install Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Install {branding.appName} on iPhone / iPad
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari toolbar.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-18 lg:bottom-6 right-3.5 left-3.5 sm:left-auto sm:max-w-sm z-50 rounded-xl px-4 py-3 text-xs font-semibold shadow-lg text-white ${
            toast.type === 'error'
              ? 'bg-rose-600'
              : toast.type === 'success'
                ? 'bg-teal-700'
                : 'bg-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
