import type {
  CreditRecord,
  CreditStatus,
  ExpenseRecord,
  ExpiryStatus,
  Product,
  ProductBatch,
  ReportPeriod,
  SaleItemBatchAllocation,
  SaleRecord,
} from '../types/pharmacy';

/**
 * Formats an amount in Myanmar Kyat (MMK) with thousands separators.
 */
export function formatMMK(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('en-US')} MMK`;
}

/**
 * Returns today's date in YYYY-MM-DD format (local time).
 */
export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD date string safely as UTC midnight to avoid timezone drift.
 */
export function parseISODate(dateStr: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

/**
 * Difference in calendar days: targetDate - referenceDate.
 * Positive = target is in the future. Negative = target is in the past.
 */
export function diffDaysISO(targetDate: string, referenceDate: string): number {
  const t = parseISODate(targetDate);
  const r = parseISODate(referenceDate);
  if (!t || !r) return 0;
  return Math.round((t.getTime() - r.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Moving Weighted Average Cost Formula:
 * Updated Average Cost =
 *   [(Existing Stock × Existing Average Cost) + (New Purchase Quantity × New Purchase Cost)]
 *   ÷ Total Stock Quantity
 */
export function calculateWeightedAverageCost(
  existingStock: number,
  existingAvgCost: number,
  newQty: number,
  newUnitCost: number
): number {
  const safeExistingStock = Math.max(0, Number.isFinite(existingStock) ? existingStock : 0);
  const safeExistingCost = Math.max(0, Number.isFinite(existingAvgCost) ? existingAvgCost : 0);
  const safeNewQty = Math.max(0, Number.isFinite(newQty) ? newQty : 0);
  const safeNewCost = Math.max(0, Number.isFinite(newUnitCost) ? newUnitCost : 0);

  const totalStock = safeExistingStock + safeNewQty;
  if (totalStock <= 0) {
    return Math.round(safeNewCost > 0 ? safeNewCost : safeExistingCost);
  }

  const totalValue = safeExistingStock * safeExistingCost + safeNewQty * safeNewCost;
  return Math.round((totalValue / totalStock) * 100) / 100;
}

/**
 * Rounds UP to the next multiple of 5 MMK so every final selling price ends in 0 or 5.
 * Examples:
 * - 2163 -> 2165
 * - 5150 -> 5150
 * - 10300 -> 10300
 */
export function roundUpToNext5(rawPrice: number): number {
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) return 0;
  // Tiny epsilon prevents floating point artifacts like 5150.000000000001 rounding to 5155
  const clean = Math.round(rawPrice * 1000) / 1000;
  return Math.ceil(clean / 5) * 5;
}

/**
 * Automatic Selling Price calculation:
 * Raw = Updated Average Cost × (1 + Markup% / 100)
 * Final = round UP to next multiple of 5 MMK
 */
export function calculateAutoSellingPrice(
  updatedAverageCost: number,
  markupPercent: number = 3
): { rawPrice: number; finalPrice: number } {
  const cost = Math.max(0, Number.isFinite(updatedAverageCost) ? updatedAverageCost : 0);
  const markup = Math.max(0, Number.isFinite(markupPercent) ? markupPercent : 0);
  const rawPrice = Math.round(cost * (1 + markup / 100) * 100) / 100;
  const finalPrice = roundUpToNext5(rawPrice);
  return { rawPrice, finalPrice };
}

/**
 * Checks if a manual selling price satisfies the "ends in 0 or 5" requirement.
 */
export function isValidMMKPrice(price: number): boolean {
  if (!Number.isFinite(price) || price < 0) return false;
  const rounded = Math.round(price);
  return rounded === price && rounded % 5 === 0;
}

/**
 * Calculates credit due date by clamping credit period between 1 and 30 days.
 */
export function calculateDueDate(saleDateISO: string, creditDays: number): string {
  const clampedDays = Math.min(30, Math.max(1, Math.round(creditDays || 1)));
  const start = parseISODate(saleDateISO) ?? parseISODate(getTodayISO())!;
  start.setUTCDate(start.getUTCDate() + clampedDays);
  const y = start.getUTCFullYear();
  const m = String(start.getUTCMonth() + 1).padStart(2, '0');
  const d = String(start.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Evaluates batch/product expiry status relative to a reference date.
 * - expired: expiryDate < referenceDate (or <= referenceDate? Standard pharmacy: strictly before today or on/before today is blocked)
 *   Here: expiryDate <= referenceDate is treated as expired so expired stock cannot be sold.
 * - critical_3m: within 90 days
 * - warning_6m: within 180 days
 * - healthy: > 180 days
 */
export function classifyExpiryStatus(
  expiryDateISO: string,
  referenceDateISO: string = getTodayISO()
): ExpiryStatus {
  if (!expiryDateISO) return 'none';
  const parsed = parseISODate(expiryDateISO);
  if (!parsed) return 'none';

  const daysRemaining = diffDaysISO(expiryDateISO, referenceDateISO);
  if (daysRemaining <= 0) return 'expired';
  if (daysRemaining <= 90) return 'critical_3m';
  if (daysRemaining <= 180) return 'warning_6m';
  return 'healthy';
}

/**
 * Evaluates earliest expiry date across batches with positive stock.
 */
export function getEarliestBatchExpiry(batches: ProductBatch[], includeExpired = true): string {
  const eligible = batches
    .filter((b) => b.quantity > 0 && b.expiryDate)
    .filter((b) => includeExpired || classifyExpiryStatus(b.expiryDate) !== 'expired')
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  return eligible[0]?.expiryDate ?? '';
}

/**
 * Total sellable (non-expired) stock across product batches.
 */
export function getSellableStock(
  product: Pick<Product, 'trackStock' | 'inStock' | 'batches'>,
  referenceDateISO: string = getTodayISO()
): number {
  if (!product.trackStock) return 999999;
  if (!product.batches || product.batches.length === 0) return product.inStock;
  return product.batches.reduce((sum, batch) => {
    if (batch.quantity <= 0) return sum;
    if (batch.expiryDate && classifyExpiryStatus(batch.expiryDate, referenceDateISO) === 'expired') {
      return sum;
    }
    return sum + batch.quantity;
  }, 0);
}

/**
 * FEFO (First Expired, First Out) stock allocation.
 * Strictly blocks expired batches from being issued in sales.
 */
export function allocateFefoBatches(
  batches: ProductBatch[],
  requestedPrimaryQty: number,
  referenceDateISO: string = getTodayISO()
): {
  allocations: SaleItemBatchAllocation[];
  updatedBatches: ProductBatch[];
  shortage: number;
  blockedExpiredQty: number;
} {
  let remaining = Math.max(0, requestedPrimaryQty);
  let blockedExpiredQty = 0;

  const working = batches.map((b) => ({ ...b }));
  // Sort by expiry ascending; batches without expiry go last
  const sortedIndices = working
    .map((b, idx) => ({ b, idx }))
    .sort((a, b) => {
      const aExp = a.b.expiryDate || '9999-12-31';
      const bExp = b.b.expiryDate || '9999-12-31';
      return aExp.localeCompare(bExp);
    });

  const allocations: SaleItemBatchAllocation[] = [];

  for (const { idx } of sortedIndices) {
    const batch = working[idx];
    if (batch.quantity <= 0) continue;

    if (batch.expiryDate && classifyExpiryStatus(batch.expiryDate, referenceDateISO) === 'expired') {
      blockedExpiredQty += batch.quantity;
      continue;
    }

    if (remaining <= 0) continue;

    const take = Math.min(batch.quantity, remaining);
    // Avoid tiny floating point remainders
    const cleanTake = Math.round(take * 10000) / 10000;
    batch.quantity = Math.round((batch.quantity - cleanTake) * 10000) / 10000;
    remaining = Math.round((remaining - cleanTake) * 10000) / 10000;

    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantity: cleanTake,
    });
  }

  return {
    allocations,
    updatedBatches: working,
    shortage: Math.max(0, remaining),
    blockedExpiredQty,
  };
}

/**
 * Converts a quantity in package or sub-unit back to primary package unit.
 */
export function convertToPrimaryUnit(
  qty: number,
  isSubUnit: boolean,
  unitsPerPackage: number
): number {
  const ratio = Math.max(1, unitsPerPackage || 1);
  const raw = isSubUnit ? qty / ratio : qty;
  return Math.round(raw * 10000) / 10000;
}

/**
 * Calculates sub-unit selling price rounded UP to nearest 5 MMK.
 */
export function calculateSubUnitPrice(primarySellingPrice: number, unitsPerPackage: number): number {
  const ratio = Math.max(1, unitsPerPackage || 1);
  if (ratio <= 1) return roundUpToNext5(primarySellingPrice);
  return roundUpToNext5(primarySellingPrice / ratio);
}

/**
 * Determines credit record status. Overdue records NEVER become settled/hidden until remainingBalance <= 0.
 */
export function calculateCreditStatus(
  credit: Pick<CreditRecord, 'remainingBalance' | 'dueDate'>,
  referenceDateISO: string = getTodayISO(),
  upcomingDueDays: number = 3
): CreditStatus {
  if (credit.remainingBalance <= 0) return 'settled';
  const daysUntilDue = diffDaysISO(credit.dueDate, referenceDateISO);
  if (daysUntilDue < 0) return 'overdue';
  if (daysUntilDue <= upcomingDueDays) return 'due_soon';
  return 'active';
}

/**
 * Resolves start and end ISO dates for a report period filter.
 */
export function getDateRangeForPeriod(
  period: ReportPeriod,
  referenceDateISO: string = getTodayISO(),
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  if (period === 'custom' && customStart && customEnd) {
    return customStart <= customEnd
      ? { start: customStart, end: customEnd }
      : { start: customEnd, end: customStart };
  }

  const ref = parseISODate(referenceDateISO) ?? parseISODate(getTodayISO())!;
  const toISO = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

  if (period === 'daily') {
    return { start: toISO(ref), end: toISO(ref) };
  }
  if (period === 'weekly') {
    const start = new Date(ref.getTime());
    start.setUTCDate(start.getUTCDate() - 6);
    return { start: toISO(start), end: toISO(ref) };
  }
  // monthly
  const start = new Date(ref.getTime());
  start.setUTCDate(1);
  return { start: toISO(start), end: toISO(ref) };
}

export interface TopSellingCustomerBreakdown {
  customerId: string;
  customerName: string;
  quantityPrimary: number;
  totalSales: number;
}

export interface TopSellingEntry {
  productId: string;
  productName: string;
  genericName: string;
  unit: string;
  quantitySold: number;
  totalSales: number;
  totalCogs: number;
  totalProfit: number;
  customerCount: number;
  customers: TopSellingCustomerBreakdown[];
}

/**
 * Computes Top 1–20 best-selling medicines with customer breakdowns for a date range.
 */
export function buildTopSellingReport(
  sales: SaleRecord[],
  products: Product[],
  range: { start: string; end: string },
  limit: number = 20
): TopSellingEntry[] {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const map = new Map<
    string,
    {
      productId: string;
      productName: string;
      genericName: string;
      unit: string;
      quantitySold: number;
      totalSales: number;
      totalCogs: number;
      customerMap: Map<string, TopSellingCustomerBreakdown>;
    }
  >();

  for (const sale of sales) {
    if (sale.saleDate < range.start || sale.saleDate > range.end) continue;

    // Distribute invoice discount proportionally across line items for accurate net sales/profit
    const discountRatio =
      sale.subtotal > 0 ? Math.max(0, 1 - sale.invoiceDiscount / sale.subtotal) : 1;

    for (const item of sale.items) {
      const prod = productMap.get(item.productId);
      let entry = map.get(item.productId);
      if (!entry) {
        entry = {
          productId: item.productId,
          productName: prod?.name ?? item.productName,
          genericName: prod?.genericName ?? item.genericName,
          unit: prod?.unit ?? item.unitLabel,
          quantitySold: 0,
          totalSales: 0,
          totalCogs: 0,
          customerMap: new Map(),
        };
        map.set(item.productId, entry);
      }

      const netLineSales = Math.round(item.lineTotal * discountRatio);
      entry.quantitySold = Math.round((entry.quantitySold + item.primaryQuantity) * 100) / 100;
      entry.totalSales += netLineSales;
      entry.totalCogs += Math.round(item.cogsTotal);

      const cKey = sale.customerId || sale.customerName;
      let cust = entry.customerMap.get(cKey);
      if (!cust) {
        cust = {
          customerId: sale.customerId,
          customerName: sale.customerName || 'Walk-in Customer',
          quantityPrimary: 0,
          totalSales: 0,
        };
        entry.customerMap.set(cKey, cust);
      }
      cust.quantityPrimary = Math.round((cust.quantityPrimary + item.primaryQuantity) * 100) / 100;
      cust.totalSales += netLineSales;
    }
  }

  return Array.from(map.values())
    .map((e) => {
      const customers = Array.from(e.customerMap.values()).sort(
        (a, b) => b.quantityPrimary - a.quantityPrimary
      );
      return {
        productId: e.productId,
        productName: e.productName,
        genericName: e.genericName,
        unit: e.unit,
        quantitySold: e.quantitySold,
        totalSales: Math.round(e.totalSales),
        totalCogs: Math.round(e.totalCogs),
        totalProfit: Math.round(e.totalSales - e.totalCogs),
        customerCount: customers.length,
        customers,
      };
    })
    .sort((a, b) => b.totalSales - a.totalSales || b.quantitySold - a.quantitySold)
    .slice(0, Math.min(20, Math.max(1, limit)));
}

/**
 * Computes financial summary for a given date range using Updated Average Cost for stock valuation.
 */
export function computeFinancialSummary(
  sales: SaleRecord[],
  products: Product[],
  expenses: ExpenseRecord[],
  credits: CreditRecord[],
  range: { start: string; end: string }
) {
  const filteredSales = sales.filter((s) => s.saleDate >= range.start && s.saleDate <= range.end);
  const filteredExpenses = expenses.filter((e) => e.date >= range.start && e.date <= range.end);

  const totalSales = filteredSales.reduce((s, r) => s + r.totalAmount, 0);
  const totalCogs = filteredSales.reduce((s, r) => s + r.totalCogs, 0);
  const grossProfit = totalSales - totalCogs;
  const totalExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = grossProfit - totalExpenses;

  const cashSales = filteredSales
    .filter((s) => s.paymentMethod === 'cash')
    .reduce((s, r) => s + r.totalAmount, 0);
  const kbzPaySales = filteredSales
    .filter((s) => s.paymentMethod === 'kbzpay')
    .reduce((s, r) => s + r.totalAmount, 0);
  const creditSales = filteredSales
    .filter((s) => s.paymentMethod === 'credit')
    .reduce((s, r) => s + r.totalAmount, 0);

  // Inventory valuation strictly uses Updated Average Cost
  const stockValuation = products.reduce((sum, p) => {
    if (!p.trackStock) return sum;
    return sum + Math.max(0, p.inStock) * Math.max(0, p.updatedAverageCost);
  }, 0);

  const totalOutstandingCredit = credits.reduce(
    (sum, c) => sum + Math.max(0, c.remainingBalance),
    0
  );

  return {
    invoiceCount: filteredSales.length,
    totalSales: Math.round(totalSales),
    totalCogs: Math.round(totalCogs),
    grossProfit: Math.round(grossProfit),
    totalExpenses: Math.round(totalExpenses),
    netProfit: Math.round(netProfit),
    cashSales: Math.round(cashSales),
    kbzPaySales: Math.round(kbzPaySales),
    creditSales: Math.round(creditSales),
    stockValuation: Math.round(stockValuation),
    totalOutstandingCredit: Math.round(totalOutstandingCredit),
  };
}
