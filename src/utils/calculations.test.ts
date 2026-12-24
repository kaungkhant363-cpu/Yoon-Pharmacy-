import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateFefoBatches,
  buildTopSellingReport,
  calculateAutoSellingPrice,
  calculateCreditStatus,
  calculateDueDate,
  calculateWeightedAverageCost,
  classifyExpiryStatus,
  roundUpToNext5,
} from './calculations';
import { exportProductsToCsv, parseAndValidateCsv } from './csv';
import type { Product, SaleRecord } from '../types/pharmacy';

test('weighted average cost matches December 15 and December 21 prompt example', () => {
  // Dec 15: 1 Box × 1,000 MMK
  // Dec 21: 1 Box × 1,300 MMK -> Updated Avg Cost = 1,150 MMK
  const updated = calculateWeightedAverageCost(1, 1000, 1, 1300);
  assert.equal(updated, 1150);
});

test('weighted average cost handles unequal quantities and zero stock', () => {
  assert.equal(calculateWeightedAverageCost(0, 0, 10, 2100), 2100);
  assert.equal(calculateWeightedAverageCost(4, 1000, 6, 2000), 1600);
});

test('auto selling price with 3% markup rounds UP to next multiple of 5 MMK', () => {
  assert.equal(roundUpToNext5(2163), 2165);
  assert.equal(roundUpToNext5(5150), 5150);
  assert.equal(roundUpToNext5(10300), 10300);

  const p1 = calculateAutoSellingPrice(2100, 3);
  assert.equal(p1.rawPrice, 2163);
  assert.equal(p1.finalPrice, 2165);

  const p2 = calculateAutoSellingPrice(5000, 3);
  assert.equal(p2.rawPrice, 5150);
  assert.equal(p2.finalPrice, 5150);

  const p3 = calculateAutoSellingPrice(10000, 3);
  assert.equal(p3.rawPrice, 10300);
  assert.equal(p3.finalPrice, 10300);
});

test('credit due date clamps between 1 and 30 days', () => {
  assert.equal(calculateDueDate('2026-12-01', 14), '2026-12-15');
  assert.equal(calculateDueDate('2026-12-01', 0), '2026-12-02');
  assert.equal(calculateDueDate('2026-12-01', 45), '2026-12-31');
});

test('overdue credit status stays overdue until remaining balance reaches zero', () => {
  assert.equal(
    calculateCreditStatus({ dueDate: '2026-12-10', remainingBalance: 5000 }, '2026-12-23', 3),
    'overdue'
  );
  assert.equal(
    calculateCreditStatus({ dueDate: '2026-12-10', remainingBalance: 0 }, '2026-12-23', 3),
    'settled'
  );
  assert.equal(
    calculateCreditStatus({ dueDate: '2026-12-25', remainingBalance: 12000 }, '2026-12-23', 3),
    'due_soon'
  );
});

test('FEFO allocation issues earliest expiring non-expired batch and blocks expired stock', () => {
  const batches = [
    { id: 'b-exp', batchNumber: 'EXP-1', expiryDate: '2026-12-01', quantity: 5, purchaseCost: 1000, receivedDate: '2026-01-01' },
    { id: 'b-late', batchNumber: 'LATE-1', expiryDate: '2028-01-01', quantity: 10, purchaseCost: 1200, receivedDate: '2026-08-01' },
    { id: 'b-soon', batchNumber: 'SOON-1', expiryDate: '2027-02-01', quantity: 3, purchaseCost: 1100, receivedDate: '2026-06-01' },
  ];

  const result = allocateFefoBatches(batches, 5, '2026-12-23');
  assert.equal(result.blockedExpiredQty, 5);
  assert.equal(result.shortage, 0);
  assert.equal(result.allocations.length, 2);
  assert.equal(result.allocations[0].batchNumber, 'SOON-1');
  assert.equal(result.allocations[0].quantity, 3);
  assert.equal(result.allocations[1].batchNumber, 'LATE-1');
  assert.equal(result.allocations[1].quantity, 2);
  assert.equal(result.updatedBatches.find((b) => b.id === 'b-exp')?.quantity, 5);
});

test('expiry classification identifies expired, 3-month, 6-month, and healthy stock', () => {
  assert.equal(classifyExpiryStatus('2026-12-20', '2026-12-23'), 'expired');
  assert.equal(classifyExpiryStatus('2027-02-15', '2026-12-23'), 'critical_3m');
  assert.equal(classifyExpiryStatus('2027-05-15', '2026-12-23'), 'warning_6m');
  assert.equal(classifyExpiryStatus('2028-01-01', '2026-12-23'), 'healthy');
});

test('top selling report aggregates quantities, profits, and customer breakdown', () => {
  const products = [
    { id: 'p1', name: 'Amoxil 500mg', genericName: 'Amoxicillin', unit: 'Box' },
  ] as Product[];

  const sales: SaleRecord[] = [
    {
      id: 's1',
      receiptNumber: 'INV-001',
      saleDate: '2026-12-22',
      createdAt: '2026-12-22T09:00:00Z',
      customerId: 'c1',
      customerName: 'Shwe Clinic',
      paymentMethod: 'cash',
      items: [
        {
          productId: 'p1',
          productName: 'Amoxil 500mg',
          genericName: 'Amoxicillin',
          unitLabel: 'Box',
          isSubUnit: false,
          unitsPerPackage: 10,
          quantity: 4,
          primaryQuantity: 4,
          unitPrice: 5150,
          lineDiscount: 0,
          lineTotal: 20600,
          unitAvgCostSnapshot: 5000,
          cogsTotal: 20000,
          batchAllocations: [],
        },
      ],
      subtotal: 20600,
      invoiceDiscount: 0,
      totalAmount: 20600,
      totalCogs: 20000,
      grossProfit: 600,
      amountPaidNow: 20600,
      remainingBalance: 0,
      cashierRole: 'owner',
    },
    {
      id: 's2',
      receiptNumber: 'INV-002',
      saleDate: '2026-12-23',
      createdAt: '2026-12-23T10:00:00Z',
      customerId: 'c2',
      customerName: 'Aung Pharmacy',
      paymentMethod: 'credit',
      items: [
        {
          productId: 'p1',
          productName: 'Amoxil 500mg',
          genericName: 'Amoxicillin',
          unitLabel: 'Box',
          isSubUnit: false,
          unitsPerPackage: 10,
          quantity: 6,
          primaryQuantity: 6,
          unitPrice: 5150,
          lineDiscount: 0,
          lineTotal: 30900,
          unitAvgCostSnapshot: 5000,
          cogsTotal: 30000,
          batchAllocations: [],
        },
      ],
      subtotal: 30900,
      invoiceDiscount: 0,
      totalAmount: 30900,
      totalCogs: 30000,
      grossProfit: 900,
      amountPaidNow: 0,
      remainingBalance: 30900,
      cashierRole: 'owner',
    },
  ];

  const report = buildTopSellingReport(sales, products, { start: '2026-12-01', end: '2026-12-31' });
  assert.equal(report.length, 1);
  assert.equal(report[0].quantitySold, 10);
  assert.equal(report[0].totalSales, 51500);
  assert.equal(report[0].totalProfit, 1500);
  assert.equal(report[0].customerCount, 2);
  assert.equal(report[0].customers[0].customerName, 'Aung Pharmacy');
  assert.equal(report[0].customers[0].quantityPrimary, 6);
});

test('CSV parser detects required columns, duplicates, invalid rows, and exports cleanly', () => {
  const existing = [
    {
      id: 'prod-1',
      name: 'Paracetamol 500mg',
      genericName: 'Paracetamol',
      brandName: 'Biogesic',
      category: 'Analgesic',
      packageSpec: '10x10',
      unit: 'Box',
      unitsPerPackage: 10,
      barcode: '8850001',
      trackStock: true,
      inStock: 15,
      supplierId: 'sup-1',
      lastPurchaseCost: 2100,
      lastPurchaseDate: '2026-12-15',
      updatedAverageCost: 2100,
      pricingMode: 'auto',
      markupPercent: 3,
      sellingPrice: 2165,
      batches: [
        { id: 'b1', batchNumber: 'B1', expiryDate: '2027-09-01', quantity: 15, purchaseCost: 2100, receivedDate: '2026-12-15' },
      ],
      createdAt: '2026-12-15',
      updatedAt: '2026-12-15',
    },
  ] as Product[];

  const csvText = [
    'Name,Generic Name,Package,Expired Date,Unit,Cost,Price,Track Stock,In Stock',
    'Paracetamol 500mg,Paracetamol,10x10,2027-10-01,Box,2200,2263,Yes,20',
    'Ibuprofen 400mg,Ibuprofen,10x10,2028-01-15,Box,3000,3090,Yes,10',
    ',Missing Name,10x10,bad-date,Box,-5,100,Maybe,5',
  ].join('\n');

  const preview = parseAndValidateCsv(csvText, existing);
  assert.equal(preview.missingColumns.length, 0);
  assert.equal(preview.duplicateCount, 1);
  assert.equal(preview.newCount, 1);
  assert.equal(preview.errorCount, 1);
  assert.equal(preview.rows[0].price, 2265); // rounded up to multiple of 5

  const exported = exportProductsToCsv(existing);
  assert.ok(exported.startsWith('Name,Generic Name,Package,Expired Date,Unit,Cost,Price,Track Stock,In Stock'));
  assert.ok(exported.includes('Paracetamol 500mg'));
});
