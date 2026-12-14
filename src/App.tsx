import React, { useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { InventoryView } from './components/InventoryView';
import { InvoicesView } from './components/InvoicesView';
import { Layout } from './components/Layout';
import { PurchasesView } from './components/PurchasesView';
import { SalesView } from './components/SalesView';
import { SettingsView } from './components/SettingsView';
import { VoiceKhataView } from './components/VoiceKhataView';
import { AppProvider, useApp } from './contexts/AppContext';
import { AppTab } from './types';

const AppRouter: React.FC = () => {
  const { authReady, user, isDemoMode, businesses, loadingData } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white font-bold flex items-center justify-center mx-auto">
            V₹
          </div>
          <p className="text-xs text-slate-500">Loading VyaparOS...</p>
        </div>
      </div>
    );
  }

  if (!isDemoMode) {
    if (!user) {
      return <AuthScreen mode="auth" />;
    }
    if (!user.emailVerified) {
      return <AuthScreen mode="verify" />;
    }
    if (loadingData && businesses.length === 0) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
          <p className="text-xs text-slate-500">Syncing business ledger...</p>
        </div>
      );
    }
    if (businesses.length === 0) {
      return <AuthScreen mode="onboarding" />;
    }
  }

  return (
    <Layout activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
      {activeTab === 'sales' && <SalesView onNavigate={setActiveTab} />}
      {activeTab === 'purchases' && <PurchasesView />}
      {activeTab === 'customers' && <CustomersView />}
      {activeTab === 'voice' && <VoiceKhataView />}
      {activeTab === 'inventory' && <InventoryView />}
      {activeTab === 'invoices' && <InvoicesView />}
      {activeTab === 'expenses' && <ExpensesView />}
      {activeTab === 'settings' && <SettingsView />}
    </Layout>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
