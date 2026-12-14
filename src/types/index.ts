// Schema length bounds synchronized with firebase-blueprint.json & firestore.rules
export const SCHEMA_LIMITS = {
  NAME_MAX: 120,
  PRODUCT_NAME_MAX: 140,
  PHONE_MAX: 24,
  EMAIL_MAX: 160,
  ADDRESS_MAX: 300,
  GSTIN_MAX: 20,
  NOTES_MAX: 400,
  SHORT_NOTES_MAX: 300,
  TERMS_MAX: 500,
  MAX_LINE_ITEMS: 50,
} as const;

export type Language = 'en' | 'hi';
export type ThemeMode = 'light' | 'dark' | 'system';
export type CurrencyCode = 'INR' | 'USD' | 'AED';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit';
export type ExpensePaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer';
export type InvoiceTemplate = 'classic' | 'modern' | 'compact';
export type FollowUpStatus = 'none' | 'reminded' | 'promised' | 'overdue';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  language: Language;
  theme: ThemeMode;
  activeBusinessId?: string;
  notificationsEnabled?: boolean;
  lowStockAlerts?: boolean;
  udhaarReminders?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  ownerName: string;
  businessType?: string;
  address?: string;
  state?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  upiId?: string;
  logoUrl?: string;
  currency: CurrencyCode;
  gstEnabled: boolean;
  defaultTaxRate?: number;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  invoiceTemplate?: InvoiceTemplate;
  invoiceTerms?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  ownerId: string;
  businessId: string;
  name: string;
  sku?: string;
  barcode?: string;
  hsnCode?: string;
  category: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  taxRate: number;
  stock: number;
  lowStockThreshold: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  ownerId: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  state?: string;
  gstin?: string;
  totalPurchases: number;
  totalPaid: number;
  pendingAmount: number;
  dueDate?: string;
  followUpStatus: FollowUpStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  ownerId: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  totalPurchases: number;
  totalPaid: number;
  pendingDues: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LineItem {
  productId: string;
  productName: string;
  hsnCode?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxableAmount: number;
  taxAmount: number;
  total: number;
}

export interface Sale {
  id: string;
  ownerId: string;
  businessId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  items: LineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  status: 'paid' | 'partial' | 'unpaid' | 'cancelled';
  saleDate: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

export interface Purchase {
  id: string;
  ownerId: string;
  businessId: string;
  billNumber: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseItem[];
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  purchaseDate: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  ownerId: string;
  businessId: string;
  title: string;
  category: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  expenseDate: string;
  isRecurring: boolean;
  recurringInterval: 'none' | 'weekly' | 'monthly';
  attachmentUrl?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Invoice {
  id: string;
  ownerId: string;
  businessId: string;
  saleId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerGstin?: string;
  customerState?: string;
  items: LineItem[];
  subtotal: number;
  discountTotal?: number;
  taxableAmount: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod?: string;
  template: InvoiceTemplate;
  terms?: string;
  status: 'issued' | 'paid' | 'partial' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id: string;
  ownerId: string;
  businessId: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  entryType: 'credit_given' | 'payment_received' | 'purchase_due' | 'payment_made';
  amount: number;
  paymentMethod?: string;
  referenceId?: string;
  entryDate: string;
  notes?: string;
  source: 'manual' | 'sale' | 'purchase' | 'voice';
  createdAt?: unknown;
}

export interface StockAdjustment {
  id: string;
  ownerId: string;
  businessId: string;
  productId: string;
  productName: string;
  type: 'in' | 'out' | 'sale' | 'purchase' | 'return';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  referenceId?: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  businessId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actorEmail?: string;
  createdAt?: unknown;
}

export interface BrandingConfig {
  appName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  logoUrl?: string;
  faviconUrl?: string;
  defaultTheme: 'light' | 'dark';
  updatedBy: string;
  updatedAt?: unknown;
}

export type AppTab =
  | 'dashboard'
  | 'sales'
  | 'purchases'
  | 'customers'
  | 'voice'
  | 'inventory'
  | 'invoices'
  | 'expenses'
  | 'settings';
