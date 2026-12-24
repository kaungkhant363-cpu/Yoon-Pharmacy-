export type UserRole = 'owner' | 'pharmacist' | 'cashier';

export type PaymentMethod = 'cash' | 'kbzpay' | 'credit';

export type DeliveryMethod = 'Bus Gate' | 'Ninja Van' | 'Royal Express' | 'Other';

export type PricingMode = 'auto' | 'manual';

export type ExpiryStatus = 'expired' | 'critical_3m' | 'warning_6m' | 'healthy' | 'none';

export type CreditStatus = 'settled' | 'overdue' | 'due_soon' | 'active';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export type AppSection =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'credits'
  | 'reports'
  | 'settings';

export interface ProductBatch {
  id: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD or ''
  quantity: number; // stored in primary product unit (e.g. Box/Bottle)
  purchaseCost: number; // MMK per primary unit
  receivedDate: string; // YYYY-MM-DD
  supplierId?: string;
}

export interface Product {
  id: string;
  name: string;
  genericName: string;
  brandName: string;
  category: string;
  packageSpec: string; // e.g., "10x10", "1000/Bottle"
  unit: string; // primary stock unit: Box, Bottle, Vial, etc.
  subUnit?: string; // smaller unit: Strip, Tablet, Capsule, etc.
  unitsPerPackage: number; // conversion ratio (e.g. 10 strips per box, or 1 if no sub-unit)
  barcode: string;
  trackStock: boolean;
  inStock: number; // total stock in primary unit (synced with batches when tracked)
  supplierId: string;
  // Critical cost separation fields
  lastPurchaseCost: number; // NEVER overwritten by average cost
  lastPurchaseDate: string; // YYYY-MM-DD
  updatedAverageCost: number; // moving weighted average cost per primary unit
  // Pricing engine
  pricingMode: PricingMode;
  markupPercent: number; // default 3%
  sellingPrice: number; // final price per primary unit (always ends in 0 or 5)
  batches: ProductBatch[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address: string;
  contactPerson?: string;
  notes?: string;
  createdAt: string;
}

export interface PurchaseInvoiceItem {
  id: string;
  productId: string;
  productName: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  previousStock: number;
  previousAvgCost: number;
  newAvgCost: number;
  newSellingPrice: number;
}

export interface PurchaseInvoice {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string; // YYYY-MM-DD
  items: PurchaseInvoiceItem[];
  totalAmount: number;
  notes?: string;
  createdBy: UserRole;
  createdAt: string;
}

export interface StockAdjustment {
  id: string;
  productId: string;
  productName: string;
  date: string; // YYYY-MM-DD
  type: 'addition' | 'deduction' | 'damage' | 'expiry_writeoff';
  quantityChange: number; // signed
  unitCost: number; // cost basis used for WAC recalculation on additions
  previousStock: number;
  newStock: number;
  previousAvgCost: number;
  newAvgCost: number;
  reason: string;
  batchNumber?: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  deliveryMethod: DeliveryMethod;
  deliveryCustom?: string;
  deliveryAddress: string;
  notes?: string;
  createdAt: string;
}

export interface SaleItemBatchAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number; // in primary unit
}

export interface SaleItem {
  productId: string;
  productName: string;
  genericName: string;
  unitLabel: string; // primary unit or sub-unit sold
  isSubUnit: boolean;
  unitsPerPackage: number;
  quantity: number; // qty of unitLabel
  primaryQuantity: number; // converted to primary unit for stock/WAC
  unitPrice: number; // MMK
  lineDiscount: number; // MMK
  lineTotal: number; // MMK after line discount
  unitAvgCostSnapshot: number; // WAC per primary unit at time of sale
  cogsTotal: number; // cost of goods sold
  batchAllocations: SaleItemBatchAllocation[];
}

export interface SaleRecord {
  id: string;
  receiptNumber: string;
  saleDate: string; // YYYY-MM-DD
  createdAt: string; // ISO
  customerId: string;
  customerName: string;
  paymentMethod: PaymentMethod;
  creditDays?: number; // 1 to 30
  dueDate?: string; // YYYY-MM-DD
  items: SaleItem[];
  subtotal: number;
  invoiceDiscount: number;
  totalAmount: number;
  totalCogs: number;
  grossProfit: number;
  amountPaidNow: number; // 0 for pure credit, or partial/full
  remainingBalance: number;
  notes?: string;
  cashierRole: UserRole;
}

export interface CreditPayment {
  id: string;
  creditRecordId: string;
  customerId: string;
  paymentDate: string; // YYYY-MM-DD
  amount: number;
  method: 'cash' | 'kbzpay';
  reference?: string;
  notes?: string;
  recordedAt: string;
  recordedBy: UserRole;
}

export interface CreditRecord {
  id: string;
  saleId: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  saleDate: string; // YYYY-MM-DD
  creditDays: number; // 1..30
  dueDate: string; // YYYY-MM-DD
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  payments: CreditPayment[];
  settledAt?: string;
  acknowledgedDate?: string; // for alert snooze UI only - NEVER hides record
}

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
  createdAt: string;
}

export interface NotificationSettings {
  upcomingDueDays: number; // days before due date to remind (e.g. 3)
  reminderFrequency: 'daily' | 'every_2_days' | 'weekly';
  expiryWarningMonths: 3 | 6;
  enableOverdueBanner: boolean;
  defaultMarkupPercent: number;
}

export interface StoreProfile {
  name: string;
  subtitle: string;
  phone: string;
  address: string;
  receiptFooter: string;
  isDemoData: boolean;
}

export interface PharmacyState {
  version: number;
  storeProfile: StoreProfile;
  settings: NotificationSettings;
  products: Product[];
  suppliers: Supplier[];
  purchases: PurchaseInvoice[];
  adjustments: StockAdjustment[];
  customers: Customer[];
  sales: SaleRecord[];
  credits: CreditRecord[];
  expenses: ExpenseRecord[];
  lastBackupAt?: string;
}
