import { useCallback, useEffect, useState } from 'react';
import type {
  CreditPayment,
  CreditRecord,
  Customer,
  ExpenseRecord,
  NotificationSettings,
  PharmacyState,
  Product,
  PurchaseInvoice,
  PurchaseInvoiceItem,
  SaleItem,
  SaleRecord,
  StockAdjustment,
  StoreProfile,
  Supplier,
  UserRole,
} from '../types/pharmacy';
import { createDemoSeedState, createEmptyBusinessState } from '../data/seedData';
import {
  allocateFefoBatches,
  calculateAutoSellingPrice,
  calculateDueDate,
  calculateWeightedAverageCost,
  getTodayISO,
  roundUpToNext5,
} from '../utils/calculations';
import type { ParsedCsvRow } from '../utils/csv';

const STORAGE_KEY = 'yoon_pharmacy_pos_v1';
const ROLE_STORAGE_KEY = 'yoon_pharmacy_role_v1';

export interface RolePermissions {
  canEditProducts: boolean;
  canAdjustStock: boolean;
  canRecordPurchases: boolean;
  canManageCredits: boolean;
  canViewProfitReports: boolean;
  canManageSettings: boolean;
  canImportCsv: boolean;
}

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  owner: {
    canEditProducts: true,
    canAdjustStock: true,
    canRecordPurchases: true,
    canManageCredits: true,
    canViewProfitReports: true,
    canManageSettings: true,
    canImportCsv: true,
  },
  pharmacist: {
    canEditProducts: true,
    canAdjustStock: true,
    canRecordPurchases: true,
    canManageCredits: true,
    canViewProfitReports: true,
    canManageSettings: false,
    canImportCsv: true,
  },
  cashier: {
    canEditProducts: false,
    canAdjustStock: false,
    canRecordPurchases: false,
    canManageCredits: true,
    canViewProfitReports: false,
    canManageSettings: false,
    canImportCsv: false,
  },
};

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadInitialState(): PharmacyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PharmacyState;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.sales)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh demo seed state if storage is unreadable
  }
  return createDemoSeedState();
}

function loadInitialRole(): UserRole {
  try {
    const raw = localStorage.getItem(ROLE_STORAGE_KEY);
    if (raw === 'owner' || raw === 'pharmacist' || raw === 'cashier') return raw;
  } catch {
    // ignore
  }
  return 'owner';
}

export interface NewPurchaseLineInput {
  productId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
}

export interface CommitSaleInput {
  customerId: string;
  customerName: string;
  paymentMethod: 'cash' | 'kbzpay' | 'credit';
  creditDays?: number;
  invoiceDiscount: number;
  amountPaidNow?: number;
  notes?: string;
  items: Array<{
    productId: string;
    isSubUnit: boolean;
    quantity: number;
    unitPrice: number;
    lineDiscount: number;
  }>;
}

export function usePharmacyStore() {
  const [state, setState] = useState<PharmacyState>(loadInitialState);
  const [role, setRoleState] = useState<UserRole>(loadInitialRole);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota full handling kept graceful
    }
  }, [state]);

  const setRole = useCallback((nextRole: UserRole) => {
    setRoleState(nextRole);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, nextRole);
    } catch {
      // ignore
    }
  }, []);

  const permissions = ROLE_PERMISSIONS[role];

  // --- PRODUCTS ---
  const saveProduct = useCallback((productInput: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
    const today = getTodayISO();
    setState((prev) => {
      const avgCost = Math.max(0, productInput.updatedAverageCost);
      const finalPrice =
        productInput.pricingMode === 'auto'
          ? calculateAutoSellingPrice(avgCost, productInput.markupPercent).finalPrice
          : roundUpToNext5(productInput.sellingPrice);

      const syncedInStock = productInput.trackStock
        ? productInput.batches.length > 0
          ? productInput.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0)
          : Math.max(0, productInput.inStock)
        : 0;

      if (productInput.id) {
        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productInput.id
              ? {
                  ...p,
                  ...productInput,
                  id: p.id,
                  inStock: syncedInStock,
                  sellingPrice: finalPrice,
                  updatedAt: today,
                }
              : p
          ),
        };
      }

      const newProduct: Product = {
        ...productInput,
        id: genId('prod'),
        inStock: syncedInStock,
        sellingPrice: finalPrice,
        createdAt: today,
        updatedAt: today,
      };
      return {
        ...prev,
        products: [newProduct, ...prev.products],
      };
    });
  }, []);

  const deleteProduct = useCallback((productId: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
  }, []);

  // --- WEIGHTED AVERAGE COST STOCK ADJUSTMENT ---
  const recordStockAdjustment = useCallback(
    (input: {
      productId: string;
      type: StockAdjustment['type'];
      quantity: number; // positive number
      unitCost: number;
      reason: string;
      batchNumber?: string;
      expiryDate?: string;
    }) => {
      const today = getTodayISO();
      setState((prev) => {
        const product = prev.products.find((p) => p.id === input.productId);
        if (!product) return prev;

        const qty = Math.max(0, input.quantity);
        if (qty === 0) return prev;

        const signedChange = input.type === 'addition' ? qty : -qty;
        const previousStock = product.inStock;
        const newStock = Math.max(0, previousStock + signedChange);
        const previousAvgCost = product.updatedAverageCost;

        // Moving Weighted Average Cost recalculated on every stock addition/adjustment
        const newAvgCost =
          input.type === 'addition'
            ? calculateWeightedAverageCost(previousStock, previousAvgCost, qty, input.unitCost)
            : previousAvgCost;

        const newSellingPrice =
          product.pricingMode === 'auto'
            ? calculateAutoSellingPrice(newAvgCost, product.markupPercent).finalPrice
            : product.sellingPrice;

        let updatedBatches = [...product.batches];
        if (input.type === 'addition') {
          const bNo = input.batchNumber?.trim() || `ADJ-${today.slice(2).replace(/-/g, '')}`;
          updatedBatches.push({
            id: genId('b'),
            batchNumber: bNo,
            expiryDate: input.expiryDate || '',
            quantity: qty,
            purchaseCost: input.unitCost,
            receivedDate: today,
          });
        } else {
          // Deduct from matching batch or earliest batch
          let remaining = qty;
          updatedBatches = updatedBatches.map((b) => ({ ...b }));
          if (input.batchNumber) {
            for (const b of updatedBatches) {
              if (b.batchNumber === input.batchNumber && remaining > 0 && b.quantity > 0) {
                const take = Math.min(b.quantity, remaining);
                b.quantity = Math.max(0, b.quantity - take);
                remaining -= take;
              }
            }
          }
          // If remaining, deduct from earliest expiry first
          const indices = updatedBatches
            .map((b, i) => ({ b, i }))
            .sort((a, b) => (a.b.expiryDate || '9999-12-31').localeCompare(b.b.expiryDate || '9999-12-31'));
          for (const { i } of indices) {
            if (remaining <= 0) break;
            if (updatedBatches[i].quantity > 0) {
              const take = Math.min(updatedBatches[i].quantity, remaining);
              updatedBatches[i].quantity = Math.max(0, updatedBatches[i].quantity - take);
              remaining -= take;
            }
          }
        }

        const adjustment: StockAdjustment = {
          id: genId('adj'),
          productId: product.id,
          productName: product.name,
          date: today,
          type: input.type,
          quantityChange: signedChange,
          unitCost: input.unitCost,
          previousStock,
          newStock,
          previousAvgCost,
          newAvgCost,
          reason: input.reason.trim() || 'Manual stock adjustment',
          batchNumber: input.batchNumber,
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === product.id
              ? {
                  ...p,
                  inStock: newStock,
                  updatedAverageCost: newAvgCost,
                  sellingPrice: newSellingPrice,
                  batches: updatedBatches,
                  updatedAt: today,
                }
              : p
          ),
          adjustments: [adjustment, ...prev.adjustments],
        };
      });
    },
    []
  );

  // --- SUPPLIERS ---
  const saveSupplier = useCallback((supplier: Omit<Supplier, 'id' | 'createdAt'> & { id?: string }) => {
    const today = getTodayISO();
    setState((prev) => {
      if (supplier.id) {
        return {
          ...prev,
          suppliers: prev.suppliers.map((s) =>
            s.id === supplier.id ? { ...s, ...supplier, id: s.id } : s
          ),
        };
      }
      return {
        ...prev,
        suppliers: [{ ...supplier, id: genId('sup'), createdAt: today }, ...prev.suppliers],
      };
    });
  }, []);

  // --- PURCHASES (WITH WEIGHTED AVERAGE COST + AUTO SELLING PRICE) ---
  const recordPurchaseInvoice = useCallback(
    (input: {
      invoiceNumber: string;
      supplierId: string;
      purchaseDate: string;
      notes?: string;
      lines: NewPurchaseLineInput[];
    }): PurchaseInvoice | null => {
      if (input.lines.length === 0) return null;

      const supplier = state.suppliers.find((s) => s.id === input.supplierId);
      const updatedProducts = state.products.map((p) => ({
        ...p,
        batches: p.batches.map((b) => ({ ...b })),
      }));
      const invoiceItems: PurchaseInvoiceItem[] = [];

      for (const line of input.lines) {
        const prod = updatedProducts.find((p) => p.id === line.productId);
        if (!prod || line.quantity <= 0) continue;

        const previousStock = Math.max(0, prod.inStock);
        const previousAvgCost = Math.max(0, prod.updatedAverageCost);
        const newAvgCost = calculateWeightedAverageCost(
          previousStock,
          previousAvgCost,
          line.quantity,
          line.unitCost
        );
        const newSellingPrice =
          prod.pricingMode === 'auto'
            ? calculateAutoSellingPrice(newAvgCost, prod.markupPercent).finalPrice
            : prod.sellingPrice;

        // Update product carefully: NEVER overwrite lastPurchaseCost with average cost
        prod.lastPurchaseCost = line.unitCost;
        prod.lastPurchaseDate = input.purchaseDate;
        prod.updatedAverageCost = newAvgCost;
        prod.sellingPrice = newSellingPrice;
        prod.supplierId = input.supplierId || prod.supplierId;
        prod.inStock = previousStock + line.quantity;
        prod.trackStock = true;
        prod.updatedAt = input.purchaseDate;
        prod.batches.push({
          id: genId('b'),
          batchNumber: line.batchNumber.trim() || `LOT-${input.purchaseDate.slice(2).replace(/-/g, '')}`,
          expiryDate: line.expiryDate,
          quantity: line.quantity,
          purchaseCost: line.unitCost,
          receivedDate: input.purchaseDate,
          supplierId: input.supplierId,
        });

        invoiceItems.push({
          id: genId('poi'),
          productId: prod.id,
          productName: prod.name,
          batchNumber: line.batchNumber.trim() || `LOT-${input.purchaseDate.slice(2).replace(/-/g, '')}`,
          expiryDate: line.expiryDate,
          quantity: line.quantity,
          unitCost: line.unitCost,
          lineTotal: Math.round(line.quantity * line.unitCost),
          previousStock,
          previousAvgCost,
          newAvgCost,
          newSellingPrice,
        });
      }

      if (invoiceItems.length === 0) return null;

      const createdInvoice: PurchaseInvoice = {
        id: genId('po'),
        invoiceNumber:
          input.invoiceNumber.trim() ||
          `PO-${input.purchaseDate.slice(2).replace(/-/g, '')}-${String(state.purchases.length + 1).padStart(2, '0')}`,
        supplierId: input.supplierId,
        supplierName: supplier?.name ?? 'Unknown Supplier',
        purchaseDate: input.purchaseDate,
        items: invoiceItems,
        totalAmount: invoiceItems.reduce((s, i) => s + i.lineTotal, 0),
        notes: input.notes?.trim(),
        createdBy: role,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        products: updatedProducts,
        purchases: [createdInvoice, ...prev.purchases],
      }));

      return createdInvoice;
    },
    [state, role]
  );

  // --- CUSTOMERS ---
  const saveCustomer = useCallback((customer: Omit<Customer, 'id' | 'createdAt'> & { id?: string }) => {
    const today = getTodayISO();
    setState((prev) => {
      if (customer.id) {
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === customer.id ? { ...c, ...customer, id: c.id } : c
          ),
        };
      }
      return {
        ...prev,
        customers: [{ ...customer, id: genId('cust'), createdAt: today }, ...prev.customers],
      };
    });
  }, []);

  // --- POS SALES (FEFO + EXPIRED BLOCKING + CREDIT LEDGER) ---
  const commitSale = useCallback(
    (input: CommitSaleInput): { sale?: SaleRecord; error?: string } => {
      const today = getTodayISO();
      const updatedProducts = state.products.map((p) => ({
        ...p,
        batches: p.batches.map((b) => ({ ...b })),
      }));
      const saleItems: SaleItem[] = [];

      for (const req of input.items) {
        const prod = updatedProducts.find((p) => p.id === req.productId);
        if (!prod) {
          return { error: 'One of the cart products no longer exists.' };
        }
        const ratio = Math.max(1, prod.unitsPerPackage || 1);
        const primaryQty = req.isSubUnit ? req.quantity / ratio : req.quantity;
        const unitLabel = req.isSubUnit && prod.subUnit ? prod.subUnit : prod.unit;

        let allocations: SaleItem['batchAllocations'] = [];
        if (prod.trackStock) {
          const fefo = allocateFefoBatches(prod.batches, primaryQty, today);
          if (fefo.shortage > 0.0001) {
            return {
              error:
                fefo.blockedExpiredQty > 0
                  ? `Cannot sell "${prod.name}": expired stock is blocked (${fefo.blockedExpiredQty} ${prod.unit} expired).`
                  : `Insufficient valid stock for "${prod.name}".`,
            };
          }
          allocations = fefo.allocations;
          prod.batches = fefo.updatedBatches;
          prod.inStock = Math.max(
            0,
            Math.round(prod.batches.reduce((s, b) => s + b.quantity, 0) * 10000) / 10000
          );
          prod.updatedAt = today;
        }

        const rawLineTotal = Math.round(req.unitPrice * req.quantity);
        const lineTotal = Math.max(0, rawLineTotal - Math.max(0, req.lineDiscount));
        const cogsTotal = Math.round(prod.updatedAverageCost * primaryQty);

        saleItems.push({
          productId: prod.id,
          productName: prod.name,
          genericName: prod.genericName,
          unitLabel,
          isSubUnit: req.isSubUnit,
          unitsPerPackage: ratio,
          quantity: req.quantity,
          primaryQuantity: Math.round(primaryQty * 10000) / 10000,
          unitPrice: req.unitPrice,
          lineDiscount: Math.max(0, req.lineDiscount),
          lineTotal,
          unitAvgCostSnapshot: prod.updatedAverageCost,
          cogsTotal,
          batchAllocations: allocations,
        });
      }

      const subtotal = saleItems.reduce((s, i) => s + i.lineTotal, 0);
      const invoiceDiscount = Math.min(subtotal, Math.max(0, input.invoiceDiscount));
      const totalAmount = Math.max(0, subtotal - invoiceDiscount);
      const totalCogs = saleItems.reduce((s, i) => s + i.cogsTotal, 0);
      const grossProfit = totalAmount - totalCogs;

      const isCredit = input.paymentMethod === 'credit';
      const creditDays = isCredit ? Math.min(30, Math.max(1, input.creditDays ?? 7)) : undefined;
      const dueDate = isCredit && creditDays ? calculateDueDate(today, creditDays) : undefined;
      const amountPaidNow = isCredit
        ? Math.min(totalAmount, Math.max(0, input.amountPaidNow ?? 0))
        : totalAmount;
      const remainingBalance = Math.max(0, totalAmount - amountPaidNow);

      const seq = String(state.sales.length + 1).padStart(3, '0');
      const receiptNumber = `YP-${today.slice(2, 7).replace('-', '')}-${seq}`;

      const sale: SaleRecord = {
        id: genId('sale'),
        receiptNumber,
        saleDate: today,
        createdAt: new Date().toISOString(),
        customerId: input.customerId || 'walk-in',
        customerName: input.customerName || 'Walk-in Customer',
        paymentMethod: input.paymentMethod,
        creditDays,
        dueDate,
        items: saleItems,
        subtotal,
        invoiceDiscount,
        totalAmount,
        totalCogs,
        grossProfit,
        amountPaidNow,
        remainingBalance,
        notes: input.notes?.trim(),
        cashierRole: role,
      };

      const nextCredits = [...state.credits];
      if (isCredit && remainingBalance > 0) {
        const creditId = genId('cred');
        const initialPayments: CreditPayment[] =
          amountPaidNow > 0
            ? [
                {
                  id: genId('pay'),
                  creditRecordId: creditId,
                  customerId: sale.customerId,
                  paymentDate: today,
                  amount: amountPaidNow,
                  method: 'cash',
                  notes: 'Down payment at checkout',
                  recordedAt: new Date().toISOString(),
                  recordedBy: role,
                },
              ]
            : [];

        const creditRecord: CreditRecord = {
          id: creditId,
          saleId: sale.id,
          receiptNumber: sale.receiptNumber,
          customerId: sale.customerId,
          customerName: sale.customerName,
          saleDate: today,
          creditDays: creditDays!,
          dueDate: dueDate!,
          totalAmount,
          paidAmount: amountPaidNow,
          remainingBalance,
          payments: initialPayments,
        };
        nextCredits.unshift(creditRecord);
      }

      setState((prev) => ({
        ...prev,
        products: updatedProducts,
        sales: [sale, ...prev.sales],
        credits: nextCredits,
      }));

      return { sale };
    },
    [state, role]
  );

  // --- CREDIT PAYMENTS ---
  const recordCreditPayment = useCallback(
    (input: {
      creditRecordId: string;
      amount: number;
      method: 'cash' | 'kbzpay';
      paymentDate: string;
      reference?: string;
      notes?: string;
    }) => {
      setState((prev) => {
        const credit = prev.credits.find((c) => c.id === input.creditRecordId);
        if (!credit || credit.remainingBalance <= 0) return prev;

        const appliedAmount = Math.min(credit.remainingBalance, Math.max(0, Math.round(input.amount)));
        if (appliedAmount <= 0) return prev;

        const payment: CreditPayment = {
          id: genId('pay'),
          creditRecordId: credit.id,
          customerId: credit.customerId,
          paymentDate: input.paymentDate,
          amount: appliedAmount,
          method: input.method,
          reference: input.reference?.trim(),
          notes: input.notes?.trim(),
          recordedAt: new Date().toISOString(),
          recordedBy: role,
        };

        const newPaid = credit.paidAmount + appliedAmount;
        const newRemaining = Math.max(0, credit.totalAmount - newPaid);

        return {
          ...prev,
          credits: prev.credits.map((c) =>
            c.id === credit.id
              ? {
                  ...c,
                  paidAmount: newPaid,
                  remainingBalance: newRemaining,
                  payments: [payment, ...c.payments],
                  settledAt: newRemaining === 0 ? new Date().toISOString() : undefined,
                }
              : c
          ),
          sales: prev.sales.map((s) =>
            s.id === credit.saleId
              ? {
                  ...s,
                  amountPaidNow: newPaid,
                  remainingBalance: newRemaining,
                }
              : s
          ),
        };
      });
    },
    [role]
  );

  // --- EXPENSES ---
  const addExpense = useCallback((expense: Omit<ExpenseRecord, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      expenses: [{ ...expense, id: genId('exp'), createdAt: new Date().toISOString() }, ...prev.expenses],
    }));
  }, []);

  const deleteExpense = useCallback((expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
  }, []);

  // --- CSV IMPORT COMMIT ---
  const applyCsvImport = useCallback((rows: ParsedCsvRow[], updateDuplicates: boolean) => {
    const today = getTodayISO();
    let added = 0;
    let updated = 0;
    const nextProducts = [...state.products];

    for (const row of rows) {
      if (row.status === 'error') continue;

      if (row.status === 'duplicate' && row.matchedProductId) {
        if (!updateDuplicates) continue;
        const idx = nextProducts.findIndex((p) => p.id === row.matchedProductId);
        if (idx >= 0) {
          const existing = nextProducts[idx];
          const nextAvgCost =
            row.inStock > 0
              ? calculateWeightedAverageCost(
                  existing.inStock,
                  existing.updatedAverageCost,
                  row.inStock,
                  row.cost
                )
              : existing.updatedAverageCost;
          const nextBatches = [...existing.batches];
          if (row.trackStock && row.inStock > 0) {
            nextBatches.push({
              id: genId('b'),
              batchNumber: `CSV-${today.slice(2).replace(/-/g, '')}`,
              expiryDate: row.expiredDate,
              quantity: row.inStock,
              purchaseCost: row.cost,
              receivedDate: today,
            });
          }
          nextProducts[idx] = {
            ...existing,
            genericName: row.genericName || existing.genericName,
            unit: row.unit || existing.unit,
            trackStock: row.trackStock,
            inStock: existing.inStock + (row.trackStock ? row.inStock : 0),
            lastPurchaseCost: row.cost > 0 ? row.cost : existing.lastPurchaseCost,
            lastPurchaseDate: today,
            updatedAverageCost: nextAvgCost,
            sellingPrice: roundUpToNext5(row.price),
            batches: nextBatches,
            updatedAt: today,
          };
          updated++;
        }
        continue;
      }

      if (row.status === 'new') {
        const newProd: Product = {
          id: genId('prod'),
          name: row.name,
          genericName: row.genericName || row.name,
          brandName: '',
          category: 'Imported',
          packageSpec: row.packageSpec || '1',
          unit: row.unit,
          unitsPerPackage: 1,
          barcode: '',
          trackStock: row.trackStock,
          inStock: row.trackStock ? row.inStock : 0,
          supplierId: state.suppliers[0]?.id ?? '',
          lastPurchaseCost: row.cost,
          lastPurchaseDate: today,
          updatedAverageCost: row.cost,
          pricingMode: 'manual',
          markupPercent: state.settings.defaultMarkupPercent,
          sellingPrice: roundUpToNext5(row.price),
          batches:
            row.trackStock && row.inStock > 0
              ? [
                  {
                    id: genId('b'),
                    batchNumber: `CSV-${today.slice(2).replace(/-/g, '')}`,
                    expiryDate: row.expiredDate,
                    quantity: row.inStock,
                    purchaseCost: row.cost,
                    receivedDate: today,
                  },
                ]
              : [],
          createdAt: today,
          updatedAt: today,
        };
        nextProducts.unshift(newProd);
        added++;
      }
    }

    setState((prev) => ({ ...prev, products: nextProducts }));
    return { added, updated };
  }, [state]);

  // --- SETTINGS, BACKUP & RESTORE ---
  const updateSettings = useCallback((settings: Partial<NotificationSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...settings },
    }));
  }, []);

  const updateStoreProfile = useCallback((profile: Partial<StoreProfile>) => {
    setState((prev) => ({
      ...prev,
      storeProfile: { ...prev.storeProfile, ...profile },
    }));
  }, []);

  const markBackupCreated = useCallback(() => {
    setState((prev) => ({
      ...prev,
      lastBackupAt: new Date().toISOString(),
    }));
  }, []);

  const restoreFromBackup = useCallback((parsed: PharmacyState): boolean => {
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.sales)) {
      return false;
    }
    setState(parsed);
    return true;
  }, []);

  const resetToDemoData = useCallback(() => {
    setState(createDemoSeedState());
  }, []);

  const startFreshBusiness = useCallback(() => {
    setState((prev) => createEmptyBusinessState(prev.storeProfile.name || 'Yoon Pharmacy'));
  }, []);

  return {
    state,
    role,
    setRole,
    permissions,
    saveProduct,
    deleteProduct,
    recordStockAdjustment,
    saveSupplier,
    recordPurchaseInvoice,
    saveCustomer,
    commitSale,
    recordCreditPayment,
    addExpense,
    deleteExpense,
    applyCsvImport,
    updateSettings,
    updateStoreProfile,
    markBackupCreated,
    restoreFromBackup,
    resetToDemoData,
    startFreshBusiness,
  };
}
