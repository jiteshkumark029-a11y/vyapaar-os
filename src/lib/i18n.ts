import { CurrencyCode, Language } from '../types';

export const APP_OWNER_EMAIL = 'jiteshkumark029@gmail.com';

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '-';
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const translations = {
  en: {
    dashboard: 'Dashboard',
    sales: 'Sales',
    purchases: 'Purchases',
    customers: 'Udhaar & Customers',
    voice: 'Voice Khata',
    inventory: 'Inventory',
    invoices: 'GST Invoices',
    expenses: 'Expenses & P&L',
    settings: 'Settings',
    todaySales: 'Sales',
    todayPurchases: 'Purchases',
    todayExpenses: 'Expenses',
    estimatedProfit: 'Estimated Profit',
    customerUdhaar: 'Customer Udhaar',
    supplierDues: 'Supplier Dues',
    lowStockItems: 'Low Stock Items',
    recentTransactions: 'Recent Transactions',
    monthlyRevenue: 'Monthly Revenue',
    incomeVsExpense: 'Income vs Expense',
    quickActions: 'Quick Actions',
    addSale: 'Add Sale',
    addExpense: 'Add Expense',
    addCustomer: 'Add Customer',
    createInvoice: 'Create Invoice',
    today: 'Today',
    yesterday: 'Yesterday',
    thisWeek: 'This Week',
    thisMonth: 'This Month',
    customRange: 'Custom',
    dailyBusinessReport: 'Daily Business Report',
    quietLeakRadar: 'Quiet Leak Radar',
    cashflowForecast: 'Cashflow Forecast',
    businessHealthScore: 'Business Health Score',
    offlineMode: 'Offline Mode — Changes are saved locally and sync automatically when online',
    onlineSynced: 'Synced with Cloud',
    installApp: 'Install App',
    logout: 'Sign Out',
    searchPlaceholder: 'Search...',
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    print: 'Print',
    downloadPdf: 'Download PDF',
    share: 'Share',
    duplicateCopy: 'Duplicate Copy',
    craftedBy: 'Crafted by Jitesh Kumar',
  },
  hi: {
    dashboard: 'डैशबोर्ड',
    sales: 'बिक्री (Sales)',
    purchases: 'खरीद (Purchase)',
    customers: 'उधार और ग्राहक',
    voice: 'बोलकर खाता (Voice)',
    inventory: 'स्टॉक / इन्वेंटरी',
    invoices: 'जीएसटी बिल (Invoice)',
    expenses: 'खर्च और मुनाफ़ा',
    settings: 'सेटिंग्स',
    todaySales: 'बिक्री',
    todayPurchases: 'खरीद',
    todayExpenses: 'खर्च',
    estimatedProfit: 'अनुमानित मुनाफ़ा',
    customerUdhaar: 'ग्राहक उधार बाकी',
    supplierDues: 'सप्लायर बकाया',
    lowStockItems: 'कम स्टॉक वाले सामान',
    recentTransactions: 'हाल के लेन-देन',
    monthlyRevenue: 'मासिक बिक्री ग्राफ',
    incomeVsExpense: 'आमदनी बनाम खर्च',
    quickActions: 'तुरंत कार्य',
    addSale: 'नई बिक्री जोड़ें',
    addExpense: 'खर्च लिखें',
    addCustomer: 'नया ग्राहक',
    createInvoice: 'नया बिल बनाएं',
    today: 'आज',
    yesterday: 'कल',
    thisWeek: 'इस सप्ताह',
    thisMonth: 'इस महीने',
    customRange: 'तारीख चुनें',
    dailyBusinessReport: 'दैनिक व्यापार रिपोर्ट',
    quietLeakRadar: 'बढ़ते खर्च रडार',
    cashflowForecast: 'कैशफ्लो अनुमान',
    businessHealthScore: 'व्यापार स्वास्थ्य स्कोर',
    offlineMode: 'ऑफ़लाइन मोड — बदलाव फ़ोन में सुरक्षित हैं, इंटरनेट आते ही सिंक होंगे',
    onlineSynced: 'क्लाउड से सिंक',
    installApp: 'ऐप इंस्टॉल करें',
    logout: 'लॉग आउट',
    searchPlaceholder: 'खोजें...',
    save: 'सेव करें',
    cancel: 'रद्द करें',
    delete: 'हटाएं',
    edit: 'बदलें',
    print: 'प्रिंट',
    downloadPdf: 'PDF डाउनलोड',
    share: 'शेयर करें',
    duplicateCopy: 'डुप्लीकेट कॉपी',
    craftedBy: 'Crafted by Jitesh Kumar',
  },
} as const;

export function t(lang: Language, key: keyof typeof translations.en): string {
  return translations[lang]?.[key] ?? translations.en[key];
}
