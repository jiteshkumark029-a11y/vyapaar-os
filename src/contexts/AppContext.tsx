import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { buildDemoDataset } from '../lib/demoData';
import {
  OperationType,
  auth,
  db,
  generateId,
  googleProvider,
  handleFirestoreError,
  storage,
  testConnection,
} from '../lib/firebase';
import { APP_OWNER_EMAIL, todayISO } from '../lib/i18n';
import { compressLogoImage } from '../lib/imageUtils';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import {
  AuditLog,
  BrandingConfig,
  Business,
  Customer,
  Expense,
  Invoice,
  Language,
  LedgerEntry,
  LineItem,
  PaymentMethod,
  Product,
  Purchase,
  PurchaseItem,
  SCHEMA_LIMITS,
  Sale,
  StockAdjustment,
  Supplier,
  ThemeMode,
  UserProfile,
} from '../types';

const DEFAULT_BRANDING: BrandingConfig = {
  appName: 'VyaparOS',
  tagline: 'Smart Business Ledger, GST Billing & Inventory',
  primaryColor: '#0f766e',
  accentColor: '#0d9488',
  logoUrl: '',
  faviconUrl: '',
  defaultTheme: 'light',
  updatedBy: APP_OWNER_EMAIL,
};

const DEMO_STORAGE_KEY = 'vyaparos_demo_sandbox_v1';

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  userProfile: UserProfile | null;
  isDemoMode: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  businesses: Business[];
  activeBusiness: Business | null;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  invoices: Invoice[];
  ledgerEntries: LedgerEntry[];
  stockAdjustments: StockAdjustment[];
  auditLogs: AuditLog[];
  branding: BrandingConfig;
  language: Language;
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  isAppOwner: boolean;
  loadingData: boolean;
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  setLanguage: (lang: Language) => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
  enterDemoSandbox: () => void;
  exitDemoSandbox: () => void;
  switchBusiness: (businessId: string) => Promise<void>;
  saveBusiness: (data: Partial<Business>, createNew?: boolean) => Promise<string>;
  uploadBusinessLogo: (file: File) => Promise<string>;
  uploadExpenseAttachment: (file: File) => Promise<string>;
  saveProduct: (data: Partial<Product>, existingId?: string) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  adjustStock: (productId: string, type: 'in' | 'out', qty: number, reason: string) => Promise<void>;
  saveCustomer: (data: Partial<Customer>, existingId?: string) => Promise<string>;
  deleteCustomer: (customerId: string) => Promise<void>;
  recordCustomerPayment: (
    customerId: string,
    amount: number,
    method: PaymentMethod,
    notes?: string,
    source?: 'manual' | 'voice'
  ) => Promise<void>;
  recordCustomerUdhaar: (
    customerId: string,
    amount: number,
    dueDate?: string,
    notes?: string,
    source?: 'manual' | 'voice'
  ) => Promise<void>;
  saveSupplier: (data: Partial<Supplier>, existingId?: string) => Promise<string>;
  deleteSupplier: (supplierId: string) => Promise<void>;
  recordSupplierPayment: (supplierId: string, amount: number, method: PaymentMethod, notes?: string) => Promise<void>;
  createSale: (input: {
    customerId: string;
    customerName: string;
    items: LineItem[];
    discountTotal: number;
    paidAmount: number;
    paymentMethod: PaymentMethod;
    saleDate: string;
    notes?: string;
    generateInvoice?: boolean;
  }) => Promise<{ saleId: string; invoiceId?: string }>;
  cancelSale: (saleId: string, reason: string) => Promise<void>;
  createPurchase: (input: {
    supplierId: string;
    supplierName: string;
    billNumber: string;
    items: PurchaseItem[];
    paidAmount: number;
    purchaseDate: string;
    notes?: string;
  }) => Promise<void>;
  saveExpense: (data: Partial<Expense>, existingId?: string) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  createStandaloneInvoice: (input: Omit<Invoice, 'id' | 'ownerId' | 'businessId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateInvoicePayment: (invoiceId: string, paidAmount: number) => Promise<void>;
  cancelInvoice: (invoiceId: string) => Promise<void>;
  saveBranding: (config: Partial<BrandingConfig>) => Promise<void>;
  updateUserSettings: (patch: Partial<UserProfile>) => Promise<void>;
  exportAllBusinessData: () => Record<string, unknown>;
  restoreBusinessBackup: (payload: Record<string, unknown>) => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function clampStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string>('');
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [branding, setBranding] = useState<BrandingConfig>(DEFAULT_BRANDING);

  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('vyaparos_lang');
    return saved === 'hi' ? 'hi' : 'en';
  });
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('vyaparos_theme');
    return saved === 'dark' || saved === 'light' || saved === 'system' ? saved : 'light';
  });
  const [loadingData, setLoadingData] = useState(false);
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Apply theme to <html>
  const resolvedTheme: 'light' | 'dark' = useMemo(() => {
    if (theme === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return theme;
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  // Apply branding CSS vars & document title
  useEffect(() => {
    document.documentElement.style.setProperty('--brand-primary', branding.primaryColor || '#0f766e');
    document.documentElement.style.setProperty('--brand-accent', branding.accentColor || '#0d9488');
    if (branding.appName) {
      document.title = `${branding.appName} — ${branding.tagline || 'Business OS'}`;
    }
  }, [branding]);

  // Startup connection check & branding read
  useEffect(() => {
    testConnection();
    getDoc(doc(db, 'appConfig', 'branding'))
      .then((snap) => {
        if (snap.exists()) {
          setBranding({ ...DEFAULT_BRANDING, ...(snap.data() as BrandingConfig) });
        }
      })
      .catch(() => {
        // Ignore if unconfigured
      });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser && fbUser.emailVerified) {
        setIsDemoMode(false);
        const userRef = doc(db, 'users', fbUser.uid);
        try {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            const profile: UserProfile = {
              uid: fbUser.uid,
              displayName: clampStr(fbUser.displayName || fbUser.email?.split('@')[0] || 'Business Owner', 100),
              email: clampStr(fbUser.email || '', 160),
              phone: clampStr(fbUser.phoneNumber || '', 24),
              language,
              theme,
              activeBusinessId: '',
              notificationsEnabled: true,
              lowStockAlerts: true,
              udhaarReminders: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, profile);
            setUserProfile(profile);
          } else {
            const data = snap.data() as UserProfile;
            setUserProfile(data);
            if (data.language) setLanguageState(data.language);
            if (data.theme) setThemeState(data.theme);
            if (data.activeBusinessId) setActiveBusinessId(data.activeBusinessId);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
        }
      } else if (!fbUser) {
        setUserProfile(null);
        setBusinesses([]);
        setProducts([]);
        setCustomers([]);
        setSuppliers([]);
        setSales([]);
        setPurchases([]);
        setExpenses([]);
        setInvoices([]);
        setLedgerEntries([]);
        setStockAdjustments([]);
        setAuditLogs([]);
      }
    });
    return unsub;
  }, []);

  // Load businesses for verified user
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isDemoMode) return;
    setLoadingData(true);
    const q = query(collection(db, 'businesses'), where('ownerId', '==', user.uid), limit(10));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Business);
        setBusinesses(list);
        setActiveBusinessId((prev) => {
          if (prev && list.some((b) => b.id === prev)) return prev;
          return list[0]?.id || '';
        });
        setLoadingData(false);
      },
      (err) => {
        setLoadingData(false);
        handleFirestoreError(err, OperationType.LIST, 'businesses');
      }
    );
    return unsub;
  }, [authReady, user?.uid, user?.emailVerified, isDemoMode]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === activeBusinessId) || businesses[0] || null,
    [businesses, activeBusinessId]
  );

  // Subscribe to subcollections of activeBusiness
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !activeBusiness?.id || isDemoMode) return;
    const bizId = activeBusiness.id;
    const trackPending = (key: string, hasPending: boolean) => {
      setPendingMap((prev) => (prev[key] === hasPending ? prev : { ...prev, [key]: hasPending }));
    };

    const subs = [
      {
        key: 'products',
        path: `businesses/${bizId}/products`,
        q: query(collection(db, `businesses/${bizId}/products`), limit(300)),
        setter: (docs: Product[]) => setProducts(docs),
      },
      {
        key: 'customers',
        path: `businesses/${bizId}/customers`,
        q: query(collection(db, `businesses/${bizId}/customers`), limit(300)),
        setter: (docs: Customer[]) => setCustomers(docs),
      },
      {
        key: 'suppliers',
        path: `businesses/${bizId}/suppliers`,
        q: query(collection(db, `businesses/${bizId}/suppliers`), limit(150)),
        setter: (docs: Supplier[]) => setSuppliers(docs),
      },
      {
        key: 'sales',
        path: `businesses/${bizId}/sales`,
        q: query(collection(db, `businesses/${bizId}/sales`), orderBy('saleDate', 'desc'), limit(250)),
        setter: (docs: Sale[]) => setSales(docs),
      },
      {
        key: 'purchases',
        path: `businesses/${bizId}/purchases`,
        q: query(collection(db, `businesses/${bizId}/purchases`), orderBy('purchaseDate', 'desc'), limit(200)),
        setter: (docs: Purchase[]) => setPurchases(docs),
      },
      {
        key: 'expenses',
        path: `businesses/${bizId}/expenses`,
        q: query(collection(db, `businesses/${bizId}/expenses`), orderBy('expenseDate', 'desc'), limit(250)),
        setter: (docs: Expense[]) => setExpenses(docs),
      },
      {
        key: 'invoices',
        path: `businesses/${bizId}/invoices`,
        q: query(collection(db, `businesses/${bizId}/invoices`), orderBy('invoiceDate', 'desc'), limit(200)),
        setter: (docs: Invoice[]) => setInvoices(docs),
      },
      {
        key: 'ledgerEntries',
        path: `businesses/${bizId}/ledgerEntries`,
        q: query(collection(db, `businesses/${bizId}/ledgerEntries`), orderBy('entryDate', 'desc'), limit(300)),
        setter: (docs: LedgerEntry[]) => setLedgerEntries(docs),
      },
      {
        key: 'stockAdjustments',
        path: `businesses/${bizId}/stockAdjustments`,
        q: query(collection(db, `businesses/${bizId}/stockAdjustments`), limit(150)),
        setter: (docs: StockAdjustment[]) => setStockAdjustments(docs),
      },
      {
        key: 'auditLogs',
        path: `businesses/${bizId}/auditLogs`,
        q: query(collection(db, `businesses/${bizId}/auditLogs`), limit(100)),
        setter: (docs: AuditLog[]) => setAuditLogs(docs),
      },
    ];

    const unsubs = subs.map((s) =>
      onSnapshot(
        s.q,
        { includeMetadataChanges: true },
        (snap) => {
          trackPending(s.key, snap.metadata.hasPendingWrites);
          s.setter(snap.docs.map((d) => d.data() as never));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, s.path)
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [authReady, user?.uid, user?.emailVerified, activeBusiness?.id, isDemoMode]);

  const pendingSyncCount = useMemo(
    () => Object.values(pendingMap).filter(Boolean).length,
    [pendingMap]
  );

  // Persist demo sandbox changes in localStorage cleanly separated from real Firestore
  const saveDemoSnapshot = useCallback(
    (next: {
      businesses?: Business[];
      products?: Product[];
      customers?: Customer[];
      suppliers?: Supplier[];
      sales?: Sale[];
      purchases?: Purchase[];
      expenses?: Expense[];
      invoices?: Invoice[];
      ledgerEntries?: LedgerEntry[];
      stockAdjustments?: StockAdjustment[];
      auditLogs?: AuditLog[];
    }) => {
      if (!isDemoMode) return;
      const merged = {
        businesses: next.businesses ?? businesses,
        products: next.products ?? products,
        customers: next.customers ?? customers,
        suppliers: next.suppliers ?? suppliers,
        sales: next.sales ?? sales,
        purchases: next.purchases ?? purchases,
        expenses: next.expenses ?? expenses,
        invoices: next.invoices ?? invoices,
        ledgerEntries: next.ledgerEntries ?? ledgerEntries,
        stockAdjustments: next.stockAdjustments ?? stockAdjustments,
        auditLogs: next.auditLogs ?? auditLogs,
      };
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(merged));
    },
    [isDemoMode, businesses, products, customers, suppliers, sales, purchases, expenses, invoices, ledgerEntries, stockAdjustments, auditLogs]
  );

  const enterDemoSandbox = useCallback(() => {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.businesses?.length) {
          setBusinesses(parsed.businesses);
          setActiveBusinessId(parsed.businesses[0].id);
          setProducts(parsed.products || []);
          setCustomers(parsed.customers || []);
          setSuppliers(parsed.suppliers || []);
          setSales(parsed.sales || []);
          setPurchases(parsed.purchases || []);
          setExpenses(parsed.expenses || []);
          setInvoices(parsed.invoices || []);
          setLedgerEntries(parsed.ledgerEntries || []);
          setStockAdjustments(parsed.stockAdjustments || []);
          setAuditLogs(parsed.auditLogs || []);
          setIsDemoMode(true);
          return;
        }
      } catch {
        // Fallback to fresh demo seed
      }
    }
    const seed = buildDemoDataset();
    setBusinesses([seed.business]);
    setActiveBusinessId(seed.business.id);
    setProducts(seed.products);
    setCustomers(seed.customers);
    setSuppliers(seed.suppliers);
    setSales(seed.sales);
    setPurchases(seed.purchases);
    setExpenses(seed.expenses);
    setInvoices(seed.invoices);
    setLedgerEntries(seed.ledgerEntries);
    setStockAdjustments([]);
    setAuditLogs([
      {
        id: 'demo_log_1',
        ownerId: 'demo_user',
        businessId: seed.business.id,
        action: 'DEMO_INITIALIZED',
        entityType: 'business',
        entityId: seed.business.id,
        summary: 'Demo Sandbox initialized with sample Indian retail records.',
      },
    ]);
    setIsDemoMode(true);
  }, []);

  const exitDemoSandbox = useCallback(() => {
    setIsDemoMode(false);
    setBusinesses([]);
    setActiveBusinessId('');
    setProducts([]);
    setCustomers([]);
    setSuppliers([]);
    setSales([]);
    setPurchases([]);
    setExpenses([]);
    setInvoices([]);
    setLedgerEntries([]);
    setStockAdjustments([]);
    setAuditLogs([]);
  }, []);

  const setLanguage = async (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('vyaparos_lang', lang);
    if (user && user.emailVerified && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { language: lang, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  };

  const setTheme = async (nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
    localStorage.setItem('vyaparos_theme', nextTheme);
    if (user && user.emailVerified && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { theme: nextTheme, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  };

  const loginWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });
    await sendEmailVerification(cred.user);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
      showToast('Verification email sent. Please check your inbox.', 'success');
    }
  };

  const refreshVerification = async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setUser(updated ? ({ ...updated } as User) : null);
    if (updated.emailVerified) {
      window.location.reload();
      return true;
    }
    return false;
  };

  const logout = async () => {
    if (isDemoMode) {
      exitDemoSandbox();
      return;
    }
    await signOut(auth);
  };

  const writeAudit = (
    batch: ReturnType<typeof writeBatch> | null,
    bizId: string,
    action: string,
    entityType: string,
    entityId: string,
    summary: string
  ) => {
    const id = generateId('log');
    const logItem: AuditLog = {
      id,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      action: clampStr(action, 64),
      entityType: clampStr(entityType, 40),
      entityId: clampStr(entityId, 128),
      summary: clampStr(summary, 300),
      actorEmail: clampStr(user?.email || 'demo@vyaparos.in', 160),
      createdAt: serverTimestamp(),
    };
    if (isDemoMode) {
      setAuditLogs((prev) => [{ ...logItem, createdAt: new Date().toISOString() }, ...prev]);
      return;
    }
    if (batch) {
      batch.set(doc(db, `businesses/${bizId}/auditLogs`, id), logItem);
    }
  };

  const switchBusiness = async (businessId: string) => {
    setActiveBusinessId(businessId);
    if (user && user.emailVerified && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          activeBusinessId: businessId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  };

  const saveBusiness = async (data: Partial<Business>, createNew = false): Promise<string> => {
    const id = createNew || !activeBusiness ? generateId('biz') : activeBusiness.id;
    const ownerId = user?.uid || 'demo_user';
    const payload: Business = {
      id,
      ownerId,
      name: clampStr(data.name || activeBusiness?.name || 'My Business', SCHEMA_LIMITS.NAME_MAX),
      ownerName: clampStr(
        data.ownerName || activeBusiness?.ownerName || user?.displayName || 'Owner',
        100
      ),
      businessType: clampStr(data.businessType ?? activeBusiness?.businessType ?? 'Retail Shop', 60),
      address: clampStr(data.address ?? activeBusiness?.address ?? '', SCHEMA_LIMITS.ADDRESS_MAX),
      state: clampStr(data.state ?? activeBusiness?.state ?? 'Maharashtra', 60),
      phone: clampStr(data.phone ?? activeBusiness?.phone ?? '', SCHEMA_LIMITS.PHONE_MAX),
      email: clampStr(data.email ?? activeBusiness?.email ?? user?.email ?? '', SCHEMA_LIMITS.EMAIL_MAX),
      gstin: clampStr(data.gstin ?? activeBusiness?.gstin ?? '', SCHEMA_LIMITS.GSTIN_MAX).toUpperCase(),
      upiId: clampStr(data.upiId ?? activeBusiness?.upiId ?? '', 80),
      logoUrl: clampStr(data.logoUrl ?? activeBusiness?.logoUrl ?? '', 65000),
      currency: (data.currency ?? activeBusiness?.currency ?? 'INR') as Business['currency'],
      gstEnabled: data.gstEnabled ?? activeBusiness?.gstEnabled ?? true,
      defaultTaxRate: Number(data.defaultTaxRate ?? activeBusiness?.defaultTaxRate ?? 18),
      invoicePrefix: clampStr(data.invoicePrefix ?? activeBusiness?.invoicePrefix ?? 'VYP', 16) || 'VYP',
      nextInvoiceNumber: Number(data.nextInvoiceNumber ?? activeBusiness?.nextInvoiceNumber ?? 101),
      invoiceTemplate: (data.invoiceTemplate ?? activeBusiness?.invoiceTemplate ?? 'modern') as Business['invoiceTemplate'],
      invoiceTerms: clampStr(
        data.invoiceTerms ?? activeBusiness?.invoiceTerms ?? 'Thank you for your business!',
        SCHEMA_LIMITS.TERMS_MAX
      ),
      createdAt: createNew || !activeBusiness ? serverTimestamp() : activeBusiness.createdAt,
      updatedAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const nextList = createNew
        ? [...businesses, payload]
        : businesses.map((b) => (b.id === id ? payload : b));
      setBusinesses(nextList);
      setActiveBusinessId(id);
      saveDemoSnapshot({ businesses: nextList });
      showToast('Business profile saved (Demo Sandbox)', 'success');
      return id;
    }

    const bizRef = doc(db, 'businesses', id);
    try {
      if (createNew || !activeBusiness) {
        await setDoc(bizRef, payload);
        if (user) {
          await updateDoc(doc(db, 'users', user.uid), {
            activeBusinessId: id,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const { id: _id, ownerId: _o, createdAt: _c, ...updateFields } = payload;
        await updateDoc(bizRef, { ...updateFields, updatedAt: serverTimestamp() });
      }
      setActiveBusinessId(id);
      showToast('Business profile saved', 'success');
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${id}`);
    }
  };

  const uploadBusinessLogo = async (file: File): Promise<string> => {
    const { blob, dataUrl } = await compressLogoImage(file);
    if (isDemoMode || !user || !isOnline) {
      return dataUrl;
    }
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '') || 'logo.png';
      const path = `users/${user.uid}/logos/${Date.now()}_${safeName}`;
      const storageRef = ref(storage, path);
      await Promise.race([
        uploadBytes(storageRef, blob),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Storage upload timeout')), 5000)
        ),
      ]);
      const remoteUrl = await getDownloadURL(storageRef);
      return remoteUrl || dataUrl;
    } catch {
      // If Firebase Storage bucket/CORS is unconfigured, fall back to compressed inline logo so it still saves cleanly in Firestore
      return dataUrl;
    }
  };

  const uploadExpenseAttachment = async (file: File): Promise<string> => {
    if (isDemoMode || !user) return '';
    const path = `users/${user.uid}/receipts/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '')}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file);
    return getDownloadURL(storageRef);
  };

  const saveProduct = async (data: Partial<Product>, existingId?: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    const id = existingId || generateId('prod');
    const existing = existingId ? products.find((p) => p.id === existingId) : undefined;
    const payload: Product = {
      id,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      name: clampStr(data.name, SCHEMA_LIMITS.PRODUCT_NAME_MAX),
      sku: clampStr(data.sku || '', 64),
      barcode: clampStr(data.barcode || '', 64),
      hsnCode: clampStr(data.hsnCode || '', 24),
      category: clampStr(data.category || 'General', 64),
      unit: clampStr(data.unit || 'pcs', 24),
      purchasePrice: Math.max(0, Number(data.purchasePrice ?? 0)),
      sellingPrice: Math.max(0, Number(data.sellingPrice ?? 0)),
      taxRate: Math.max(0, Math.min(100, Number(data.taxRate ?? 0))),
      stock: Number(data.stock ?? 0),
      lowStockThreshold: Math.max(0, Number(data.lowStockThreshold ?? 5)),
      createdAt: existing ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const next = existing
        ? products.map((p) => (p.id === id ? payload : p))
        : [payload, ...products];
      setProducts(next);
      saveDemoSnapshot({ products: next });
      showToast('Product saved', 'success');
      return;
    }

    try {
      if (existing) {
        const { id: _id, ownerId: _o, businessId: _b, createdAt: _c, ...rest } = payload;
        await updateDoc(doc(db, `businesses/${bizId}/products`, id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, `businesses/${bizId}/products`, id), payload);
      }
      showToast('Product saved', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/products/${id}`);
    }
  };

  const deleteProduct = async (productId: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    if (isDemoMode) {
      const next = products.filter((p) => p.id !== productId);
      setProducts(next);
      saveDemoSnapshot({ products: next });
      showToast('Product removed', 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, `businesses/${bizId}/products`, productId));
      showToast('Product removed', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `businesses/${bizId}/products/${productId}`);
    }
  };

  const adjustStock = async (productId: string, type: 'in' | 'out', qty: number, reason: string) => {
    if (!activeBusiness) return;
    const product = products.find((p) => p.id === productId);
    if (!product || qty <= 0) return;

    const bizId = activeBusiness.id;
    const delta = type === 'in' ? qty : -qty;
    const newStock = Math.max(0, product.stock + delta);
    const adjId = generateId('adj');
    const adj: StockAdjustment = {
      id: adjId,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      productId,
      productName: product.name,
      type,
      quantityDelta: delta,
      previousStock: product.stock,
      newStock,
      reason: clampStr(reason || `Manual stock ${type}`, 200),
      createdAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const nextProds = products.map((p) => (p.id === productId ? { ...p, stock: newStock } : p));
      const nextAdj = [{ ...adj, createdAt: new Date().toISOString() }, ...stockAdjustments];
      setProducts(nextProds);
      setStockAdjustments(nextAdj);
      saveDemoSnapshot({ products: nextProds, stockAdjustments: nextAdj });
      showToast('Stock updated', 'success');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${bizId}/products`, productId), {
        stock: newStock,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `businesses/${bizId}/stockAdjustments`, adjId), adj);
      writeAudit(batch, bizId, 'STOCK_ADJUST', 'product', productId, `${product.name}: ${product.stock} -> ${newStock}`);
      await batch.commit();
      showToast('Stock updated', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/products/${productId}`);
    }
  };

  const saveCustomer = async (data: Partial<Customer>, existingId?: string): Promise<string> => {
    if (!activeBusiness) return '';
    const bizId = activeBusiness.id;
    const id = existingId || generateId('cust');
    const existing = existingId ? customers.find((c) => c.id === existingId) : undefined;
    const payload: Customer = {
      id,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      name: clampStr(data.name ?? existing?.name, SCHEMA_LIMITS.NAME_MAX),
      phone: clampStr(data.phone ?? existing?.phone ?? '', SCHEMA_LIMITS.PHONE_MAX),
      email: clampStr(data.email ?? existing?.email ?? '', SCHEMA_LIMITS.EMAIL_MAX),
      address: clampStr(data.address ?? existing?.address ?? '', SCHEMA_LIMITS.ADDRESS_MAX),
      state: clampStr(data.state ?? existing?.state ?? activeBusiness.state ?? '', 60),
      gstin: clampStr(data.gstin ?? existing?.gstin ?? '', SCHEMA_LIMITS.GSTIN_MAX).toUpperCase(),
      totalPurchases: existing ? existing.totalPurchases : Number(data.totalPurchases ?? 0),
      totalPaid: existing ? existing.totalPaid : Number(data.totalPaid ?? 0),
      pendingAmount: existing ? existing.pendingAmount : Number(data.pendingAmount ?? 0),
      dueDate: clampStr(data.dueDate ?? existing?.dueDate ?? '', 32),
      followUpStatus: (data.followUpStatus ?? existing?.followUpStatus ?? 'none') as Customer['followUpStatus'],
      notes: clampStr(data.notes ?? existing?.notes ?? '', SCHEMA_LIMITS.SHORT_NOTES_MAX),
      createdAt: existing ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const next = existing
        ? customers.map((c) => (c.id === id ? payload : c))
        : [payload, ...customers];
      setCustomers(next);
      saveDemoSnapshot({ customers: next });
      showToast('Customer saved', 'success');
      return id;
    }

    try {
      if (existing) {
        const { id: _id, ownerId: _o, businessId: _b, createdAt: _c, ...rest } = payload;
        await updateDoc(doc(db, `businesses/${bizId}/customers`, id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, `businesses/${bizId}/customers`, id), payload);
      }
      showToast('Customer saved', 'success');
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/customers/${id}`);
    }
  };

  const deleteCustomer = async (customerId: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    if (isDemoMode) {
      const next = customers.filter((c) => c.id !== customerId);
      setCustomers(next);
      saveDemoSnapshot({ customers: next });
      showToast('Customer deleted', 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, `businesses/${bizId}/customers`, customerId));
      showToast('Customer deleted', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `businesses/${bizId}/customers/${customerId}`);
    }
  };

  const recordCustomerPayment = async (
    customerId: string,
    amount: number,
    method: PaymentMethod,
    notes = '',
    source: 'manual' | 'voice' = 'manual'
  ) => {
    if (!activeBusiness || amount <= 0) return;
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;
    const bizId = activeBusiness.id;
    const newPaid = customer.totalPaid + amount;
    const newPending = Math.max(0, customer.pendingAmount - amount);
    const followUp = newPending === 0 ? 'none' : customer.followUpStatus;
    const entryId = generateId('led');

    const entry: LedgerEntry = {
      id: entryId,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      partyType: 'customer',
      partyId: customer.id,
      partyName: customer.name,
      entryType: 'payment_received',
      amount,
      paymentMethod: method,
      entryDate: todayISO(),
      notes: clampStr(notes || 'Payment received', SCHEMA_LIMITS.SHORT_NOTES_MAX),
      source,
      createdAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const nextCusts = customers.map((c) =>
        c.id === customerId
          ? { ...c, totalPaid: newPaid, pendingAmount: newPending, followUpStatus: followUp }
          : c
      );
      const nextLedger = [{ ...entry, createdAt: new Date().toISOString() }, ...ledgerEntries];
      setCustomers(nextCusts);
      setLedgerEntries(nextLedger);
      saveDemoSnapshot({ customers: nextCusts, ledgerEntries: nextLedger });
      showToast('Payment recorded', 'success');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${bizId}/customers`, customerId), {
        totalPaid: newPaid,
        pendingAmount: newPending,
        followUpStatus: followUp,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `businesses/${bizId}/ledgerEntries`, entryId), entry);
      writeAudit(batch, bizId, 'UDHAAR_PAYMENT', 'customer', customerId, `${customer.name} paid ₹${amount}`);
      await batch.commit();
      showToast('Payment recorded', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/customers/${customerId}`);
    }
  };

  const recordCustomerUdhaar = async (
    customerId: string,
    amount: number,
    dueDate = '',
    notes = '',
    source: 'manual' | 'voice' = 'manual'
  ) => {
    if (!activeBusiness || amount <= 0) return;
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;
    const bizId = activeBusiness.id;
    const newTotal = customer.totalPurchases + amount;
    const newPending = customer.pendingAmount + amount;
    const entryId = generateId('led');

    const entry: LedgerEntry = {
      id: entryId,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      partyType: 'customer',
      partyId: customer.id,
      partyName: customer.name,
      entryType: 'credit_given',
      amount,
      paymentMethod: 'credit',
      entryDate: todayISO(),
      notes: clampStr(notes || 'Udhaar entry', SCHEMA_LIMITS.SHORT_NOTES_MAX),
      source,
      createdAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const nextCusts = customers.map((c) =>
        c.id === customerId
          ? {
              ...c,
              totalPurchases: newTotal,
              pendingAmount: newPending,
              dueDate: dueDate || c.dueDate || '',
              followUpStatus: c.followUpStatus === 'none' ? 'reminded' : c.followUpStatus,
            }
          : c
      );
      const nextLedger = [{ ...entry, createdAt: new Date().toISOString() }, ...ledgerEntries];
      setCustomers(nextCusts);
      setLedgerEntries(nextLedger);
      saveDemoSnapshot({ customers: nextCusts, ledgerEntries: nextLedger });
      showToast('Udhaar entry saved', 'success');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${bizId}/customers`, customerId), {
        totalPurchases: newTotal,
        pendingAmount: newPending,
        dueDate: clampStr(dueDate || customer.dueDate || '', 32),
        followUpStatus: customer.followUpStatus === 'none' ? 'reminded' : customer.followUpStatus,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `businesses/${bizId}/ledgerEntries`, entryId), entry);
      writeAudit(batch, bizId, 'UDHAAR_GIVEN', 'customer', customerId, `${customer.name} udhaar ₹${amount}`);
      await batch.commit();
      showToast('Udhaar entry saved', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/customers/${customerId}`);
    }
  };

  const saveSupplier = async (data: Partial<Supplier>, existingId?: string): Promise<string> => {
    if (!activeBusiness) return '';
    const bizId = activeBusiness.id;
    const id = existingId || generateId('sup');
    const existing = existingId ? suppliers.find((s) => s.id === existingId) : undefined;
    const payload: Supplier = {
      id,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      name: clampStr(data.name ?? existing?.name, SCHEMA_LIMITS.NAME_MAX),
      phone: clampStr(data.phone ?? existing?.phone ?? '', SCHEMA_LIMITS.PHONE_MAX),
      email: clampStr(data.email ?? existing?.email ?? '', SCHEMA_LIMITS.EMAIL_MAX),
      address: clampStr(data.address ?? existing?.address ?? '', SCHEMA_LIMITS.ADDRESS_MAX),
      gstin: clampStr(data.gstin ?? existing?.gstin ?? '', SCHEMA_LIMITS.GSTIN_MAX).toUpperCase(),
      totalPurchases: existing ? existing.totalPurchases : 0,
      totalPaid: existing ? existing.totalPaid : 0,
      pendingDues: existing ? existing.pendingDues : 0,
      createdAt: existing ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const next = existing
        ? suppliers.map((s) => (s.id === id ? payload : s))
        : [payload, ...suppliers];
      setSuppliers(next);
      saveDemoSnapshot({ suppliers: next });
      showToast('Supplier saved', 'success');
      return id;
    }

    try {
      if (existing) {
        const { id: _id, ownerId: _o, businessId: _b, createdAt: _c, ...rest } = payload;
        await updateDoc(doc(db, `businesses/${bizId}/suppliers`, id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, `businesses/${bizId}/suppliers`, id), payload);
      }
      showToast('Supplier saved', 'success');
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/suppliers/${id}`);
    }
  };

  const deleteSupplier = async (supplierId: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    if (isDemoMode) {
      const next = suppliers.filter((s) => s.id !== supplierId);
      setSuppliers(next);
      saveDemoSnapshot({ suppliers: next });
      showToast('Supplier deleted', 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, `businesses/${bizId}/suppliers`, supplierId));
      showToast('Supplier deleted', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `businesses/${bizId}/suppliers/${supplierId}`);
    }
  };

  const recordSupplierPayment = async (
    supplierId: string,
    amount: number,
    method: PaymentMethod,
    notes = ''
  ) => {
    if (!activeBusiness || amount <= 0) return;
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) return;
    const bizId = activeBusiness.id;
    const newPaid = supplier.totalPaid + amount;
    const newDues = Math.max(0, supplier.pendingDues - amount);
    const entryId = generateId('led');

    const entry: LedgerEntry = {
      id: entryId,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      partyType: 'supplier',
      partyId: supplier.id,
      partyName: supplier.name,
      entryType: 'payment_made',
      amount,
      paymentMethod: method,
      entryDate: todayISO(),
      notes: clampStr(notes || 'Supplier payment', SCHEMA_LIMITS.SHORT_NOTES_MAX),
      source: 'manual',
      createdAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const nextSups = suppliers.map((s) =>
        s.id === supplierId ? { ...s, totalPaid: newPaid, pendingDues: newDues } : s
      );
      const nextLedger = [{ ...entry, createdAt: new Date().toISOString() }, ...ledgerEntries];
      setSuppliers(nextSups);
      setLedgerEntries(nextLedger);
      saveDemoSnapshot({ suppliers: nextSups, ledgerEntries: nextLedger });
      showToast('Supplier payment recorded', 'success');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${bizId}/suppliers`, supplierId), {
        totalPaid: newPaid,
        pendingDues: newDues,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `businesses/${bizId}/ledgerEntries`, entryId), entry);
      writeAudit(batch, bizId, 'SUPPLIER_PAYMENT', 'supplier', supplierId, `Paid ${supplier.name} ₹${amount}`);
      await batch.commit();
      showToast('Supplier payment recorded', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/suppliers/${supplierId}`);
    }
  };

  const createSale = async (input: {
    customerId: string;
    customerName: string;
    items: LineItem[];
    discountTotal: number;
    paidAmount: number;
    paymentMethod: PaymentMethod;
    saleDate: string;
    notes?: string;
    generateInvoice?: boolean;
  }): Promise<{ saleId: string; invoiceId?: string }> => {
    if (!activeBusiness) return { saleId: '' };
    const bizId = activeBusiness.id;
    const ownerId = user?.uid || 'demo_user';
    const saleId = generateId('sale');
    const invoiceNumber = `${activeBusiness.invoicePrefix || 'VYP'}-${activeBusiness.nextInvoiceNumber || 101}`;

    const subtotal = input.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    const taxTotal = input.items.reduce((s, i) => s + i.taxAmount, 0);
    const grandTotal = Math.max(0, Number((subtotal - input.discountTotal + taxTotal).toFixed(2)));
    const paidAmount = Math.max(0, Math.min(grandTotal, Number(input.paidAmount)));
    const dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));
    const status: Sale['status'] =
      dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

    const saleDoc: Sale = {
      id: saleId,
      ownerId,
      businessId: bizId,
      invoiceNumber,
      customerId: input.customerId || 'walkin',
      customerName: clampStr(input.customerName || 'Walk-in Customer', SCHEMA_LIMITS.NAME_MAX),
      items: input.items.slice(0, SCHEMA_LIMITS.MAX_LINE_ITEMS),
      subtotal: Number(subtotal.toFixed(2)),
      discountTotal: Number(input.discountTotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      grandTotal,
      paidAmount,
      dueAmount,
      paymentMethod: input.paymentMethod,
      status,
      saleDate: input.saleDate || todayISO(),
      notes: clampStr(input.notes || '', SCHEMA_LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const customer = customers.find((c) => c.id === input.customerId);
    const isInterState =
      customer?.state &&
      activeBusiness.state &&
      customer.state.toLowerCase() !== activeBusiness.state.toLowerCase();
    const taxableAmount = Math.max(0, Number((subtotal - input.discountTotal).toFixed(2)));
    const invoiceId = input.generateInvoice ? generateId('inv') : undefined;
    const invoiceDoc: Invoice | null = invoiceId
      ? {
          id: invoiceId,
          ownerId,
          businessId: bizId,
          saleId,
          invoiceNumber,
          invoiceDate: saleDoc.saleDate,
          dueDate: dueAmount > 0 ? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) : '',
          customerId: customer?.id || '',
          customerName: saleDoc.customerName,
          customerPhone: customer?.phone || '',
          customerAddress: customer?.address || '',
          customerGstin: customer?.gstin || '',
          customerState: customer?.state || activeBusiness.state || '',
          items: saleDoc.items,
          subtotal: saleDoc.subtotal,
          discountTotal: saleDoc.discountTotal,
          taxableAmount,
          cgstTotal: isInterState ? 0 : Number((taxTotal / 2).toFixed(2)),
          sgstTotal: isInterState ? 0 : Number((taxTotal / 2).toFixed(2)),
          igstTotal: isInterState ? Number(taxTotal.toFixed(2)) : 0,
          grandTotal,
          paidAmount,
          balanceDue: dueAmount,
          paymentMethod: input.paymentMethod,
          template: activeBusiness.invoiceTemplate || 'modern',
          terms: activeBusiness.invoiceTerms || '',
          status: dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'issued',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      : null;

    if (isDemoMode) {
      const nextSales = [saleDoc, ...sales];
      const nextProds = products.map((p) => {
        const line = input.items.find((i) => i.productId === p.id);
        return line ? { ...p, stock: Math.max(0, p.stock - line.quantity) } : p;
      });
      const nextCusts = customer
        ? customers.map((c) =>
            c.id === customer.id
              ? {
                  ...c,
                  totalPurchases: c.totalPurchases + grandTotal,
                  totalPaid: c.totalPaid + paidAmount,
                  pendingAmount: c.pendingAmount + dueAmount,
                }
              : c
          )
        : customers;
      const nextBiz = businesses.map((b) =>
        b.id === bizId ? { ...b, nextInvoiceNumber: (b.nextInvoiceNumber || 101) + 1 } : b
      );
      const nextInvoices = invoiceDoc ? [invoiceDoc, ...invoices] : invoices;
      setSales(nextSales);
      setProducts(nextProds);
      setCustomers(nextCusts);
      setBusinesses(nextBiz);
      setInvoices(nextInvoices);
      saveDemoSnapshot({
        sales: nextSales,
        products: nextProds,
        customers: nextCusts,
        businesses: nextBiz,
        invoices: nextInvoices,
      });
      showToast('Sale saved', 'success');
      return { saleId, invoiceId };
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, `businesses/${bizId}/sales`, saleId), saleDoc);
      batch.update(doc(db, 'businesses', bizId), {
        nextInvoiceNumber: (activeBusiness.nextInvoiceNumber || 101) + 1,
        updatedAt: serverTimestamp(),
      });

      for (const item of input.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          const nextStock = Math.max(0, prod.stock - item.quantity);
          batch.update(doc(db, `businesses/${bizId}/products`, prod.id), {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
          const adjId = generateId('adj');
          batch.set(doc(db, `businesses/${bizId}/stockAdjustments`, adjId), {
            id: adjId,
            ownerId,
            businessId: bizId,
            productId: prod.id,
            productName: prod.name,
            type: 'sale',
            quantityDelta: -item.quantity,
            previousStock: prod.stock,
            newStock: nextStock,
            reason: `Sale ${invoiceNumber}`,
            referenceId: saleId,
            createdAt: serverTimestamp(),
          });
        }
      }

      if (customer) {
        batch.update(doc(db, `businesses/${bizId}/customers`, customer.id), {
          totalPurchases: customer.totalPurchases + grandTotal,
          totalPaid: customer.totalPaid + paidAmount,
          pendingAmount: customer.pendingAmount + dueAmount,
          updatedAt: serverTimestamp(),
        });
        if (dueAmount > 0) {
          const ledId = generateId('led');
          batch.set(doc(db, `businesses/${bizId}/ledgerEntries`, ledId), {
            id: ledId,
            ownerId,
            businessId: bizId,
            partyType: 'customer',
            partyId: customer.id,
            partyName: customer.name,
            entryType: 'credit_given',
            amount: dueAmount,
            paymentMethod: input.paymentMethod,
            referenceId: saleId,
            entryDate: saleDoc.saleDate,
            notes: `Due from Sale ${invoiceNumber}`,
            source: 'sale',
            createdAt: serverTimestamp(),
          });
        }
      }

      if (invoiceDoc && invoiceId) {
        batch.set(doc(db, `businesses/${bizId}/invoices`, invoiceId), invoiceDoc);
      }

      writeAudit(batch, bizId, 'SALE_CREATED', 'sale', saleId, `Sale ${invoiceNumber} for ${saleDoc.customerName} (₹${grandTotal})`);
      await batch.commit();
      showToast('Sale saved', 'success');
      return { saleId, invoiceId };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/sales/${saleId}`);
    }
  };

  const cancelSale = async (saleId: string, reason: string) => {
    if (!activeBusiness) return;
    const sale = sales.find((s) => s.id === saleId);
    if (!sale || sale.status === 'cancelled') return;
    const bizId = activeBusiness.id;
    const ownerId = user?.uid || 'demo_user';

    if (isDemoMode) {
      const nextSales = sales.map((s) =>
        s.id === saleId ? { ...s, status: 'cancelled' as const, notes: reason || s.notes } : s
      );
      const nextProds = products.map((p) => {
        const line = sale.items.find((i) => i.productId === p.id);
        return line ? { ...p, stock: p.stock + line.quantity } : p;
      });
      setSales(nextSales);
      setProducts(nextProds);
      saveDemoSnapshot({ sales: nextSales, products: nextProds });
      showToast('Sale cancelled and stock restored', 'info');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${bizId}/sales`, saleId), {
        status: 'cancelled',
        notes: clampStr(reason || 'Cancelled by user', SCHEMA_LIMITS.NOTES_MAX),
        updatedAt: serverTimestamp(),
      });
      // Restore stock
      for (const item of sale.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          const nextStock = prod.stock + item.quantity;
          batch.update(doc(db, `businesses/${bizId}/products`, prod.id), {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
          const adjId = generateId('adj');
          batch.set(doc(db, `businesses/${bizId}/stockAdjustments`, adjId), {
            id: adjId,
            ownerId,
            businessId: bizId,
            productId: prod.id,
            productName: prod.name,
            type: 'return',
            quantityDelta: item.quantity,
            previousStock: prod.stock,
            newStock: nextStock,
            reason: `Cancelled Sale ${sale.invoiceNumber}`,
            referenceId: saleId,
            createdAt: serverTimestamp(),
          });
        }
      }
      // Adjust customer balance if linked
      const cust = customers.find((c) => c.id === sale.customerId);
      if (cust) {
        batch.update(doc(db, `businesses/${bizId}/customers`, cust.id), {
          totalPurchases: Math.max(0, cust.totalPurchases - sale.grandTotal),
          totalPaid: Math.max(0, cust.totalPaid - sale.paidAmount),
          pendingAmount: Math.max(0, cust.pendingAmount - sale.dueAmount),
          updatedAt: serverTimestamp(),
        });
      }
      writeAudit(batch, bizId, 'SALE_CANCELLED', 'sale', saleId, `Cancelled ${sale.invoiceNumber}: ${reason}`);
      await batch.commit();
      showToast('Sale cancelled and stock restored', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/sales/${saleId}`);
    }
  };

  const createPurchase = async (input: {
    supplierId: string;
    supplierName: string;
    billNumber: string;
    items: PurchaseItem[];
    paidAmount: number;
    purchaseDate: string;
    notes?: string;
  }) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    const ownerId = user?.uid || 'demo_user';
    const purchaseId = generateId('pur');

    const subtotal = input.items.reduce((s, i) => s + i.unitCost * i.quantity, 0);
    const taxTotal = input.items.reduce((s, i) => s + i.taxAmount, 0);
    const grandTotal = Number((subtotal + taxTotal).toFixed(2));
    const paidAmount = Math.max(0, Math.min(grandTotal, Number(input.paidAmount)));
    const dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));
    const paymentStatus: Purchase['paymentStatus'] =
      dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

    const purchaseDoc: Purchase = {
      id: purchaseId,
      ownerId,
      businessId: bizId,
      billNumber: clampStr(input.billNumber || `PUR-${Date.now().toString().slice(-4)}`, 40),
      supplierId: input.supplierId,
      supplierName: clampStr(input.supplierName, SCHEMA_LIMITS.NAME_MAX),
      items: input.items.slice(0, SCHEMA_LIMITS.MAX_LINE_ITEMS),
      subtotal: Number(subtotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      grandTotal,
      paidAmount,
      dueAmount,
      paymentStatus,
      purchaseDate: input.purchaseDate || todayISO(),
      notes: clampStr(input.notes || '', SCHEMA_LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const supplier = suppliers.find((s) => s.id === input.supplierId);

    if (isDemoMode) {
      const nextPurchases = [purchaseDoc, ...purchases];
      const nextProds = products.map((p) => {
        const line = input.items.find((i) => i.productId === p.id);
        return line ? { ...p, stock: p.stock + line.quantity } : p;
      });
      const nextSups = supplier
        ? suppliers.map((s) =>
            s.id === supplier.id
              ? {
                  ...s,
                  totalPurchases: s.totalPurchases + grandTotal,
                  totalPaid: s.totalPaid + paidAmount,
                  pendingDues: s.pendingDues + dueAmount,
                }
              : s
          )
        : suppliers;
      setPurchases(nextPurchases);
      setProducts(nextProds);
      setSuppliers(nextSups);
      saveDemoSnapshot({ purchases: nextPurchases, products: nextProds, suppliers: nextSups });
      showToast('Purchase recorded & stock added', 'success');
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, `businesses/${bizId}/purchases`, purchaseId), purchaseDoc);
      for (const item of input.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          const nextStock = prod.stock + item.quantity;
          batch.update(doc(db, `businesses/${bizId}/products`, prod.id), {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
          const adjId = generateId('adj');
          batch.set(doc(db, `businesses/${bizId}/stockAdjustments`, adjId), {
            id: adjId,
            ownerId,
            businessId: bizId,
            productId: prod.id,
            productName: prod.name,
            type: 'purchase',
            quantityDelta: item.quantity,
            previousStock: prod.stock,
            newStock: nextStock,
            reason: `Purchase ${purchaseDoc.billNumber}`,
            referenceId: purchaseId,
            createdAt: serverTimestamp(),
          });
        }
      }
      if (supplier) {
        batch.update(doc(db, `businesses/${bizId}/suppliers`, supplier.id), {
          totalPurchases: supplier.totalPurchases + grandTotal,
          totalPaid: supplier.totalPaid + paidAmount,
          pendingDues: supplier.pendingDues + dueAmount,
          updatedAt: serverTimestamp(),
        });
      }
      writeAudit(batch, bizId, 'PURCHASE_CREATED', 'purchase', purchaseId, `Purchase ${purchaseDoc.billNumber} from ${supplier?.name || purchaseDoc.supplierName}`);
      await batch.commit();
      showToast('Purchase recorded & stock added', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/purchases/${purchaseId}`);
    }
  };

  const saveExpense = async (data: Partial<Expense>, existingId?: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    const id = existingId || generateId('exp');
    const existing = existingId ? expenses.find((e) => e.id === existingId) : undefined;
    const payload: Expense = {
      id,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      title: clampStr(data.title, SCHEMA_LIMITS.PRODUCT_NAME_MAX),
      category: clampStr(data.category || 'General', 64),
      amount: Math.max(0.01, Number(data.amount ?? 0)),
      paymentMethod: (data.paymentMethod ?? 'cash') as Expense['paymentMethod'],
      expenseDate: clampStr(data.expenseDate || todayISO(), 32),
      isRecurring: Boolean(data.isRecurring),
      recurringInterval: (data.isRecurring ? data.recurringInterval || 'monthly' : 'none') as Expense['recurringInterval'],
      attachmentUrl: clampStr(data.attachmentUrl || existing?.attachmentUrl || '', 1000),
      notes: clampStr(data.notes || '', SCHEMA_LIMITS.NOTES_MAX),
      createdAt: existing ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const next = existing
        ? expenses.map((e) => (e.id === id ? payload : e))
        : [payload, ...expenses];
      setExpenses(next);
      saveDemoSnapshot({ expenses: next });
      showToast('Expense saved', 'success');
      return;
    }

    try {
      if (existing) {
        const { id: _id, ownerId: _o, businessId: _b, createdAt: _c, ...rest } = payload;
        await updateDoc(doc(db, `businesses/${bizId}/expenses`, id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, `businesses/${bizId}/expenses`, id), payload);
      }
      showToast('Expense saved', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/expenses/${id}`);
    }
  };

  const deleteExpense = async (expenseId: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    if (isDemoMode) {
      const next = expenses.filter((e) => e.id !== expenseId);
      setExpenses(next);
      saveDemoSnapshot({ expenses: next });
      showToast('Expense deleted', 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, `businesses/${bizId}/expenses`, expenseId));
      showToast('Expense deleted', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `businesses/${bizId}/expenses/${expenseId}`);
    }
  };

  const createStandaloneInvoice = async (
    input: Omit<Invoice, 'id' | 'ownerId' | 'businessId' | 'createdAt' | 'updatedAt'>
  ): Promise<string> => {
    if (!activeBusiness) return '';
    const bizId = activeBusiness.id;
    const id = generateId('inv');
    const invoiceDoc: Invoice = {
      ...input,
      id,
      ownerId: user?.uid || 'demo_user',
      businessId: bizId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isDemoMode) {
      const nextInv = [invoiceDoc, ...invoices];
      const nextBiz = businesses.map((b) =>
        b.id === bizId ? { ...b, nextInvoiceNumber: (b.nextInvoiceNumber || 101) + 1 } : b
      );
      setInvoices(nextInv);
      setBusinesses(nextBiz);
      saveDemoSnapshot({ invoices: nextInv, businesses: nextBiz });
      showToast('Invoice created', 'success');
      return id;
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, `businesses/${bizId}/invoices`, id), invoiceDoc);
      batch.update(doc(db, 'businesses', bizId), {
        nextInvoiceNumber: (activeBusiness.nextInvoiceNumber || 101) + 1,
        updatedAt: serverTimestamp(),
      });
      writeAudit(batch, bizId, 'INVOICE_CREATED', 'invoice', id, `Invoice ${invoiceDoc.invoiceNumber}`);
      await batch.commit();
      showToast('Invoice created', 'success');
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}/invoices/${id}`);
    }
  };

  const updateInvoicePayment = async (invoiceId: string, paidAmount: number) => {
    if (!activeBusiness) return;
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'cancelled') return;
    const bizId = activeBusiness.id;
    const clampedPaid = Math.max(0, Math.min(inv.grandTotal, paidAmount));
    const balanceDue = Number(Math.max(0, inv.grandTotal - clampedPaid).toFixed(2));
    const status: Invoice['status'] = balanceDue === 0 ? 'paid' : clampedPaid > 0 ? 'partial' : 'issued';

    if (isDemoMode) {
      const next = invoices.map((i) =>
        i.id === invoiceId ? { ...i, paidAmount: clampedPaid, balanceDue, status } : i
      );
      setInvoices(next);
      saveDemoSnapshot({ invoices: next });
      showToast('Invoice payment updated', 'success');
      return;
    }

    try {
      await updateDoc(doc(db, `businesses/${bizId}/invoices`, invoiceId), {
        paidAmount: clampedPaid,
        balanceDue,
        status,
        updatedAt: serverTimestamp(),
      });
      showToast('Invoice payment updated', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/invoices/${invoiceId}`);
    }
  };

  const cancelInvoice = async (invoiceId: string) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    if (isDemoMode) {
      const next = invoices.map((i) => (i.id === invoiceId ? { ...i, status: 'cancelled' as const } : i));
      setInvoices(next);
      saveDemoSnapshot({ invoices: next });
      return;
    }
    try {
      await updateDoc(doc(db, `businesses/${bizId}/invoices`, invoiceId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      showToast('Invoice marked cancelled', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${bizId}/invoices/${invoiceId}`);
    }
  };

  const isAppOwner = useMemo(
    () => Boolean(user?.email && user.email === APP_OWNER_EMAIL && user.emailVerified),
    [user]
  );

  const saveBranding = async (config: Partial<BrandingConfig>) => {
    if (!isAppOwner) {
      showToast('Only the authorized application owner can modify global branding.', 'error');
      return;
    }
    const next: BrandingConfig = {
      appName: clampStr(config.appName ?? branding.appName, 60) || 'VyaparOS',
      tagline: clampStr(config.tagline ?? branding.tagline, 160),
      primaryColor: clampStr(config.primaryColor ?? branding.primaryColor, 16) || '#0f766e',
      accentColor: clampStr(config.accentColor ?? branding.accentColor, 16) || '#0d9488',
      logoUrl: clampStr(config.logoUrl ?? branding.logoUrl ?? '', 65000),
      faviconUrl: clampStr(config.faviconUrl ?? branding.faviconUrl ?? '', 65000),
      defaultTheme: (config.defaultTheme ?? branding.defaultTheme ?? 'light') as 'light' | 'dark',
      updatedBy: user?.email || APP_OWNER_EMAIL,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'appConfig', 'branding'), next);
      setBranding(next);
      showToast('Global branding updated', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'appConfig/branding');
    }
  };

  const updateUserSettings = async (patch: Partial<UserProfile>) => {
    if (!user || isDemoMode) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      setUserProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      showToast('Preferences updated', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const exportAllBusinessData = () => ({
    exportedAt: new Date().toISOString(),
    business: activeBusiness,
    products,
    customers,
    suppliers,
    sales,
    purchases,
    expenses,
    invoices,
    ledgerEntries,
  });

  const restoreBusinessBackup = async (payload: Record<string, unknown>) => {
    if (!activeBusiness) return;
    const bizId = activeBusiness.id;
    const ownerId = user?.uid || 'demo_user';
    const restoreItems = <T extends { id: string }>(arr: unknown): T[] =>
      Array.isArray(arr) ? (arr.filter((x) => x && typeof x === 'object' && 'id' in x) as T[]) : [];

    const pList = restoreItems<Product>(payload.products).map((p) => ({ ...p, ownerId, businessId: bizId }));
    const cList = restoreItems<Customer>(payload.customers).map((c) => ({ ...c, ownerId, businessId: bizId }));
    const eList = restoreItems<Expense>(payload.expenses).map((e) => ({ ...e, ownerId, businessId: bizId }));

    if (isDemoMode) {
      setProducts(pList);
      setCustomers(cList);
      setExpenses(eList);
      saveDemoSnapshot({ products: pList, customers: cList, expenses: eList });
      showToast('Backup restored in Demo Sandbox', 'success');
      return;
    }

    try {
      const batch = writeBatch(db);
      for (const p of pList.slice(0, 100)) {
        batch.set(doc(db, `businesses/${bizId}/products`, p.id), {
          ...p,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const c of cList.slice(0, 100)) {
        batch.set(doc(db, `businesses/${bizId}/customers`, c.id), {
          ...c,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const e of eList.slice(0, 100)) {
        batch.set(doc(db, `businesses/${bizId}/expenses`, e.id), {
          ...e,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast(`Restored ${pList.length} products, ${cList.length} customers, ${eList.length} expenses`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${bizId}`);
    }
  };

  const deleteAccountAndData = async () => {
    if (!user) return;
    try {
      for (const b of businesses) {
        await deleteDoc(doc(db, 'businesses', b.id));
      }
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteUser(user);
      showToast('Account and business profiles deleted', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Re-authentication required before deleting account.';
      showToast(msg, 'error');
    }
  };

  return (
    <AppContext.Provider
      value={{
        authReady,
        user,
        userProfile,
        isDemoMode,
        isOnline,
        pendingSyncCount,
        businesses,
        activeBusiness,
        products,
        customers,
        suppliers,
        sales,
        purchases,
        expenses,
        invoices,
        ledgerEntries,
        stockAdjustments,
        auditLogs,
        branding,
        language,
        theme,
        resolvedTheme,
        isAppOwner,
        loadingData,
        toast,
        showToast,
        setLanguage,
        setTheme,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerification,
        refreshVerification,
        logout,
        enterDemoSandbox,
        exitDemoSandbox,
        switchBusiness,
        saveBusiness,
        uploadBusinessLogo,
        uploadExpenseAttachment,
        saveProduct,
        deleteProduct,
        adjustStock,
        saveCustomer,
        deleteCustomer,
        recordCustomerPayment,
        recordCustomerUdhaar,
        saveSupplier,
        deleteSupplier,
        recordSupplierPayment,
        createSale,
        cancelSale,
        createPurchase,
        saveExpense,
        deleteExpense,
        createStandaloneInvoice,
        updateInvoicePayment,
        cancelInvoice,
        saveBranding,
        updateUserSettings,
        exportAllBusinessData,
        restoreBusinessBackup,
        deleteAccountAndData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
