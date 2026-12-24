import type { PharmacyState, Product, SaleRecord } from '../types/pharmacy';
import { calculateAutoSellingPrice, calculateDueDate } from '../utils/calculations';

function offsetDateISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function createEmptyBusinessState(storeName = 'Yoon Pharmacy'): PharmacyState {
  return {
    version: 1,
    storeProfile: {
      name: storeName,
      subtitle: 'Wholesale & Retail Pharmacy',
      phone: '',
      address: '',
      receiptFooter: 'Thank you for your business. Goods sold are checked for expiry.',
      isDemoData: false,
    },
    settings: {
      upcomingDueDays: 3,
      reminderFrequency: 'daily',
      expiryWarningMonths: 6,
      enableOverdueBanner: true,
      defaultMarkupPercent: 3,
    },
    products: [],
    suppliers: [],
    purchases: [],
    adjustments: [],
    customers: [],
    sales: [],
    credits: [],
    expenses: [],
  };
}

export function createDemoSeedState(referenceToday?: string): PharmacyState {
  const now = new Date();
  const today =
    referenceToday ??
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const d = (offset: number) => offsetDateISO(today, offset);

  const suppliers = [
    {
      id: 'sup-1',
      name: 'Shwe Taung Pharma Distribution',
      phone: '09-421008811',
      address: 'No. 48, Anawrahta Rd, Pabedan, Yangon',
      contactPerson: 'U Kyaw Zin',
      notes: 'Primary antibiotic & analgesic wholesaler',
      createdAt: d(-120),
    },
    {
      id: 'sup-2',
      name: 'Myanmar Apex Medical Supply',
      phone: '09-795552100',
      address: 'Bldg 12, Bayintnaung Wholesale, Mayangone',
      contactPerson: 'Daw Aye Myat',
      notes: 'IV fluids, vitamins, and imported OTC lines',
      createdAt: d(-95),
    },
    {
      id: 'sup-3',
      name: 'Dagon Life Sciences',
      phone: '09-510239844',
      address: 'No. 214, Merchant Rd, Botataung, Yangon',
      contactPerson: 'Ko Min Thu',
      notes: 'Chronic care, cardiac & diabetes stock',
      createdAt: d(-80),
    },
  ];

  const makeProduct = (
    cfg: Omit<Product, 'sellingPrice' | 'createdAt' | 'updatedAt'> & { manualPrice?: number }
  ): Product => {
    const auto = calculateAutoSellingPrice(cfg.updatedAverageCost, cfg.markupPercent);
    return {
      ...cfg,
      sellingPrice: cfg.pricingMode === 'manual' && cfg.manualPrice ? cfg.manualPrice : auto.finalPrice,
      createdAt: d(-60),
      updatedAt: cfg.lastPurchaseDate,
    };
  };

  const products: Product[] = [
    makeProduct({
      id: 'prod-1',
      name: 'Paracetamol 500mg',
      genericName: 'Paracetamol',
      brandName: 'Biogesic',
      category: 'Analgesic',
      packageSpec: '10x10',
      unit: 'Box',
      subUnit: 'Strip',
      unitsPerPackage: 10,
      barcode: '885000100101',
      trackStock: true,
      inStock: 42,
      supplierId: 'sup-1',
      lastPurchaseCost: 2200,
      lastPurchaseDate: d(-2),
      updatedAverageCost: 2100, // Auto 3% -> 2163 -> 2165
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-1a', batchNumber: 'PC-2510', expiryDate: d(75), quantity: 12, purchaseCost: 1950, receivedDate: d(-45), supplierId: 'sup-1' },
        { id: 'b-1b', batchNumber: 'PC-2604', expiryDate: d(380), quantity: 30, purchaseCost: 2200, receivedDate: d(-2), supplierId: 'sup-1' },
      ],
    }),
    makeProduct({
      id: 'prod-2',
      name: 'Amoxicillin 500mg',
      genericName: 'Amoxicillin Trihydrate',
      brandName: 'Amoxil',
      category: 'Antibiotic',
      packageSpec: '10x10',
      unit: 'Box',
      subUnit: 'Strip',
      unitsPerPackage: 10,
      barcode: '885000100102',
      trackStock: true,
      inStock: 28,
      supplierId: 'sup-1',
      lastPurchaseCost: 10400,
      lastPurchaseDate: d(-5),
      updatedAverageCost: 10000, // Auto 3% -> 10300 -> 10300
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-2a', batchNumber: 'AM-2601', expiryDate: d(140), quantity: 8, purchaseCost: 9500, receivedDate: d(-40), supplierId: 'sup-1' },
        { id: 'b-2b', batchNumber: 'AM-2609', expiryDate: d(420), quantity: 20, purchaseCost: 10400, receivedDate: d(-5), supplierId: 'sup-1' },
      ],
    }),
    makeProduct({
      id: 'prod-3',
      name: 'Omeprazole 20mg',
      genericName: 'Omeprazole',
      brandName: 'Losec',
      category: 'Gastrointestinal',
      packageSpec: '10x10',
      unit: 'Box',
      subUnit: 'Strip',
      unitsPerPackage: 10,
      barcode: '885000100103',
      trackStock: true,
      inStock: 35,
      supplierId: 'sup-3',
      lastPurchaseCost: 5150,
      lastPurchaseDate: d(-4),
      updatedAverageCost: 5000, // Auto 3% -> 5150 -> 5150
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-3a', batchNumber: 'OM-2612', expiryDate: d(310), quantity: 35, purchaseCost: 5150, receivedDate: d(-4), supplierId: 'sup-3' },
      ],
    }),
    makeProduct({
      id: 'prod-4',
      name: 'Azithromycin 500mg',
      genericName: 'Azithromycin',
      brandName: 'Zithromax',
      category: 'Antibiotic',
      packageSpec: '1x3',
      unit: 'Box',
      subUnit: 'Tablet',
      unitsPerPackage: 3,
      barcode: '885000100104',
      trackStock: true,
      inStock: 18,
      supplierId: 'sup-1',
      lastPurchaseCost: 4800,
      lastPurchaseDate: d(-9),
      updatedAverageCost: 4650,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-4a', batchNumber: 'AZ-2508', expiryDate: d(-14), quantity: 4, purchaseCost: 4400, receivedDate: d(-180), supplierId: 'sup-1' }, // EXPIRED batch (blocked!)
        { id: 'b-4b', batchNumber: 'AZ-2607', expiryDate: d(240), quantity: 14, purchaseCost: 4800, receivedDate: d(-9), supplierId: 'sup-1' },
      ],
    }),
    makeProduct({
      id: 'prod-5',
      name: 'Cetirizine 10mg',
      genericName: 'Cetirizine HCl',
      brandName: 'Zyrtec',
      category: 'Antihistamine',
      packageSpec: '10x10',
      unit: 'Box',
      subUnit: 'Strip',
      unitsPerPackage: 10,
      barcode: '885000100105',
      trackStock: true,
      inStock: 50,
      supplierId: 'sup-2',
      lastPurchaseCost: 2650,
      lastPurchaseDate: d(-10),
      updatedAverageCost: 2550,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-5a', batchNumber: 'CT-2603', expiryDate: d(58), quantity: 15, purchaseCost: 2450, receivedDate: d(-75), supplierId: 'sup-2' }, // <= 3 months
        { id: 'b-5b', batchNumber: 'CT-2610', expiryDate: d(490), quantity: 35, purchaseCost: 2650, receivedDate: d(-10), supplierId: 'sup-2' },
      ],
    }),
    makeProduct({
      id: 'prod-6',
      name: 'Metformin 500mg',
      genericName: 'Metformin HCl',
      brandName: 'Glucophage',
      category: 'Diabetes Care',
      packageSpec: '1000/Bottle',
      unit: 'Bottle',
      subUnit: 'Tablet',
      unitsPerPackage: 1000,
      barcode: '885000100106',
      trackStock: true,
      inStock: 14,
      supplierId: 'sup-3',
      lastPurchaseCost: 19500,
      lastPurchaseDate: d(-7),
      updatedAverageCost: 18800,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-6a', batchNumber: 'MF-2605', expiryDate: d(155), quantity: 6, purchaseCost: 18000, receivedDate: d(-55), supplierId: 'sup-3' }, // <= 6 months
        { id: 'b-6b', batchNumber: 'MF-2611', expiryDate: d(540), quantity: 8, purchaseCost: 19500, receivedDate: d(-7), supplierId: 'sup-3' },
      ],
    }),
    makeProduct({
      id: 'prod-7',
      name: 'Amlodipine 5mg',
      genericName: 'Amlodipine Besylate',
      brandName: 'Norvasc',
      category: 'Cardiovascular',
      packageSpec: '10x10',
      unit: 'Box',
      subUnit: 'Strip',
      unitsPerPackage: 10,
      barcode: '885000100107',
      trackStock: true,
      inStock: 24,
      supplierId: 'sup-3',
      lastPurchaseCost: 6200,
      lastPurchaseDate: d(-12),
      updatedAverageCost: 6050,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-7a', batchNumber: 'AL-2606', expiryDate: d(390), quantity: 24, purchaseCost: 6200, receivedDate: d(-12), supplierId: 'sup-3' },
      ],
    }),
    makeProduct({
      id: 'prod-8',
      name: 'Vitamin C 500mg',
      genericName: 'Ascorbic Acid',
      brandName: 'Cebion',
      category: 'Vitamins',
      packageSpec: '100/Bottle',
      unit: 'Bottle',
      subUnit: 'Tablet',
      unitsPerPackage: 100,
      barcode: '885000100108',
      trackStock: true,
      inStock: 60,
      supplierId: 'sup-2',
      lastPurchaseCost: 7500,
      lastPurchaseDate: d(-15),
      updatedAverageCost: 7300,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-8a', batchNumber: 'VC-2608', expiryDate: d(450), quantity: 60, purchaseCost: 7300, receivedDate: d(-15), supplierId: 'sup-2' },
      ],
    }),
    makeProduct({
      id: 'prod-9',
      name: 'Ibuprofen 400mg',
      genericName: 'Ibuprofen',
      brandName: 'Brufen',
      category: 'Analgesic',
      packageSpec: '10x10',
      unit: 'Box',
      subUnit: 'Strip',
      unitsPerPackage: 10,
      barcode: '885000100109',
      trackStock: true,
      inStock: 6,
      supplierId: 'sup-1',
      lastPurchaseCost: 3400,
      lastPurchaseDate: d(-22),
      updatedAverageCost: 3300,
      pricingMode: 'manual',
      markupPercent: 3,
      manualPrice: 3500,
      batches: [
        { id: 'b-9a', batchNumber: 'IB-2504', expiryDate: d(-8), quantity: 6, purchaseCost: 3300, receivedDate: d(-200), supplierId: 'sup-1' }, // ALL stock expired -> blocked!
      ],
    }),
    makeProduct({
      id: 'prod-10',
      name: 'Normal Saline 0.9% 500ml',
      genericName: 'Sodium Chloride 0.9%',
      brandName: 'B.Braun',
      category: 'IV Fluids',
      packageSpec: '20/Carton',
      unit: 'Carton',
      subUnit: 'Bottle',
      unitsPerPackage: 20,
      barcode: '885000100110',
      trackStock: true,
      inStock: 16,
      supplierId: 'sup-2',
      lastPurchaseCost: 22000,
      lastPurchaseDate: d(-6),
      updatedAverageCost: 21500,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-10a', batchNumber: 'NS-2609', expiryDate: d(320), quantity: 16, purchaseCost: 21500, receivedDate: d(-6), supplierId: 'sup-2' },
      ],
    }),
    makeProduct({
      id: 'prod-11',
      name: 'ORS Electrolyte Powder',
      genericName: 'Oral Rehydration Salts',
      brandName: 'Oreda',
      category: 'Gastrointestinal',
      packageSpec: '50/Box',
      unit: 'Box',
      subUnit: 'Sachet',
      unitsPerPackage: 50,
      barcode: '885000100111',
      trackStock: true,
      inStock: 32,
      supplierId: 'sup-2',
      lastPurchaseCost: 8200,
      lastPurchaseDate: d(-8),
      updatedAverageCost: 8000,
      pricingMode: 'auto',
      markupPercent: 3,
      batches: [
        { id: 'b-11a', batchNumber: 'OR-2610', expiryDate: d(410), quantity: 32, purchaseCost: 8000, receivedDate: d(-8), supplierId: 'sup-2' },
      ],
    }),
    makeProduct({
      id: 'prod-12',
      name: 'Surgical Mask 3-Ply',
      genericName: 'Disposable Medical Mask',
      brandName: 'MedCare',
      category: 'Medical Supply',
      packageSpec: '50/Box',
      unit: 'Box',
      unitsPerPackage: 1,
      barcode: '885000100112',
      trackStock: false,
      inStock: 0,
      supplierId: 'sup-2',
      lastPurchaseCost: 2800,
      lastPurchaseDate: d(-14),
      updatedAverageCost: 2800,
      pricingMode: 'auto',
      markupPercent: 5,
      batches: [],
    }),
  ];

  const customers = [
    {
      id: 'cust-1',
      name: 'Shwe Mandalay Pharmacy',
      phone: '09-20114455',
      address: '84th St, Chanayethazan, Mandalay',
      deliveryMethod: 'Bus Gate' as const,
      deliveryAddress: 'Aung Mingalar Highway - Shwe Mandalay Express Gate',
      notes: 'Regular weekly wholesale order',
      createdAt: d(-90),
    },
    {
      id: 'cust-2',
      name: 'Nay Pyi Taw Family Clinic',
      phone: '09-43099211',
      address: 'Thabyaygone Quarter, Nay Pyi Taw',
      deliveryMethod: 'Royal Express' as const,
      deliveryAddress: 'Royal Express Thabyaygone Branch Pickup',
      notes: 'Prefers 14-day credit terms',
      createdAt: d(-70),
    },
    {
      id: 'cust-3',
      name: 'Aung Thu Kha Medical Store',
      phone: '09-778812340',
      address: 'No. 14, Main Rd, Bago',
      deliveryMethod: 'Ninja Van' as const,
      deliveryAddress: 'Bago Township, Near Shwemawdaw Pagoda Rd',
      notes: 'Usually pays via KBZPay',
      createdAt: d(-60),
    },
    {
      id: 'cust-4',
      name: 'Taunggyi Green Cross Clinic',
      phone: '09-521007788',
      address: 'Bogyoke Aung San Rd, Taunggyi',
      deliveryMethod: 'Bus Gate' as const,
      deliveryAddress: 'JJ Express Cargo Gate, Yangon',
      notes: 'Chronic care & IV fluids bulk buyer',
      createdAt: d(-45),
    },
    {
      id: 'cust-5',
      name: 'Hlaing Thar Yar Care Pharmacy',
      phone: '09-965432110',
      address: 'No. 91, Anawrahta Quarter, Hlaing Thar Yar',
      deliveryMethod: 'Other' as const,
      deliveryCustom: 'Own Store Rider',
      deliveryAddress: 'Direct drop-off at clinic counter',
      createdAt: d(-30),
    },
  ];

  // Historical purchase record demonstrating Dec 15 / Dec 21 WAC logic cleanly
  const purchases = [
    {
      id: 'po-1',
      invoiceNumber: 'PO-261201',
      supplierId: 'sup-1',
      supplierName: 'Shwe Taung Pharma Distribution',
      purchaseDate: d(-8),
      items: [
        {
          id: 'poi-1',
          productId: 'prod-1',
          productName: 'Paracetamol 500mg',
          batchNumber: 'PC-2510',
          expiryDate: d(75),
          quantity: 12,
          unitCost: 1950,
          lineTotal: 23400,
          previousStock: 0,
          previousAvgCost: 0,
          newAvgCost: 1950,
          newSellingPrice: 2010,
        },
      ],
      totalAmount: 23400,
      notes: 'Initial opening batch',
      createdBy: 'owner' as const,
      createdAt: `${d(-8)}T09:15:00Z`,
    },
    {
      id: 'po-2',
      invoiceNumber: 'PO-261209',
      supplierId: 'sup-1',
      supplierName: 'Shwe Taung Pharma Distribution',
      purchaseDate: d(-2),
      items: [
        {
          id: 'poi-2',
          productId: 'prod-1',
          productName: 'Paracetamol 500mg',
          batchNumber: 'PC-2604',
          expiryDate: d(380),
          quantity: 30,
          unitCost: 2200,
          lineTotal: 66000,
          previousStock: 12,
          previousAvgCost: 1950,
          newAvgCost: 2100,
          newSellingPrice: 2165,
        },
      ],
      totalAmount: 66000,
      notes: 'Restock batch — weighted average updated automatically',
      createdBy: 'owner' as const,
      createdAt: `${d(-2)}T11:30:00Z`,
    },
  ];

  // Historical sales
  const saleData: Array<{
    id: string;
    receiptNumber: string;
    saleDate: string;
    customerId: string;
    customerName: string;
    paymentMethod: 'cash' | 'kbzpay' | 'credit';
    creditDays?: number;
    items: Array<{ productId: string; qty: number }>;
    paidNowRatio?: number;
  }> = [
    {
      id: 'sale-1',
      receiptNumber: 'YP-2612-001',
      saleDate: d(-18),
      customerId: 'cust-1',
      customerName: 'Shwe Mandalay Pharmacy',
      paymentMethod: 'credit',
      creditDays: 10, // OVERDUE by 8 days!
      items: [
        { productId: 'prod-2', qty: 10 },
        { productId: 'prod-3', qty: 8 },
      ],
      paidNowRatio: 0,
    },
    {
      id: 'sale-2',
      receiptNumber: 'YP-2612-002',
      saleDate: d(-14),
      customerId: 'cust-4',
      customerName: 'Taunggyi Green Cross Clinic',
      paymentMethod: 'credit',
      creditDays: 7, // OVERDUE by 7 days!
      items: [
        { productId: 'prod-10', qty: 6 },
        { productId: 'prod-6', qty: 3 },
      ],
      paidNowRatio: 0,
    },
    {
      id: 'sale-3',
      receiptNumber: 'YP-2612-003',
      saleDate: d(-5),
      customerId: 'cust-2',
      customerName: 'Nay Pyi Taw Family Clinic',
      paymentMethod: 'credit',
      creditDays: 7, // DUE SOON (in 2 days)
      items: [
        { productId: 'prod-1', qty: 20 },
        { productId: 'prod-7', qty: 5 },
      ],
      paidNowRatio: 0,
    },
    {
      id: 'sale-4',
      receiptNumber: 'YP-2612-004',
      saleDate: d(-3),
      customerId: 'cust-3',
      customerName: 'Aung Thu Kha Medical Store',
      paymentMethod: 'kbzpay',
      items: [
        { productId: 'prod-8', qty: 8 },
        { productId: 'prod-5', qty: 12 },
        { productId: 'prod-11', qty: 6 },
      ],
    },
    {
      id: 'sale-5',
      receiptNumber: 'YP-2612-005',
      saleDate: d(-1),
      customerId: 'cust-1',
      customerName: 'Shwe Mandalay Pharmacy',
      paymentMethod: 'cash',
      items: [
        { productId: 'prod-1', qty: 15 },
        { productId: 'prod-2', qty: 6 },
        { productId: 'prod-3', qty: 10 },
      ],
    },
    {
      id: 'sale-6',
      receiptNumber: 'YP-2612-006',
      saleDate: today,
      customerId: 'cust-5',
      customerName: 'Hlaing Thar Yar Care Pharmacy',
      paymentMethod: 'kbzpay',
      items: [
        { productId: 'prod-4', qty: 5 },
        { productId: 'prod-8', qty: 4 },
        { productId: 'prod-1', qty: 10 },
      ],
    },
    {
      id: 'sale-7',
      receiptNumber: 'YP-2612-007',
      saleDate: today,
      customerId: 'cust-3',
      customerName: 'Aung Thu Kha Medical Store',
      paymentMethod: 'cash',
      items: [
        { productId: 'prod-7', qty: 6 },
        { productId: 'prod-5', qty: 10 },
      ],
    },
  ];

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const sales: SaleRecord[] = saleData.map((s) => {
    const items = s.items.map((it) => {
      const p = prodMap.get(it.productId)!;
      const lineTotal = p.sellingPrice * it.qty;
      const cogsTotal = Math.round(p.updatedAverageCost * it.qty);
      return {
        productId: p.id,
        productName: p.name,
        genericName: p.genericName,
        unitLabel: p.unit,
        isSubUnit: false,
        unitsPerPackage: p.unitsPerPackage,
        quantity: it.qty,
        primaryQuantity: it.qty,
        unitPrice: p.sellingPrice,
        lineDiscount: 0,
        lineTotal,
        unitAvgCostSnapshot: p.updatedAverageCost,
        cogsTotal,
        batchAllocations: p.batches[0]
          ? [{ batchId: p.batches[0].id, batchNumber: p.batches[0].batchNumber, expiryDate: p.batches[0].expiryDate, quantity: it.qty }]
          : [],
      };
    });
    const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
    const totalCogs = items.reduce((sum, i) => sum + i.cogsTotal, 0);
    const isCredit = s.paymentMethod === 'credit';
    const amountPaidNow = isCredit ? 0 : subtotal;
    return {
      id: s.id,
      receiptNumber: s.receiptNumber,
      saleDate: s.saleDate,
      createdAt: `${s.saleDate}T10:30:00Z`,
      customerId: s.customerId,
      customerName: s.customerName,
      paymentMethod: s.paymentMethod,
      creditDays: isCredit ? s.creditDays : undefined,
      dueDate: isCredit && s.creditDays ? calculateDueDate(s.saleDate, s.creditDays) : undefined,
      items,
      subtotal,
      invoiceDiscount: 0,
      totalAmount: subtotal,
      totalCogs,
      grossProfit: subtotal - totalCogs,
      amountPaidNow,
      remainingBalance: subtotal - amountPaidNow,
      cashierRole: 'owner',
    };
  });

  // Build credit records including 1 partial payment on sale-1
  const s1 = sales.find((s) => s.id === 'sale-1')!;
  const s2 = sales.find((s) => s.id === 'sale-2')!;
  const s3 = sales.find((s) => s.id === 'sale-3')!;

  const partialPay = 50000;
  const credits = [
    {
      id: 'cred-1',
      saleId: s1.id,
      receiptNumber: s1.receiptNumber,
      customerId: s1.customerId,
      customerName: s1.customerName,
      saleDate: s1.saleDate,
      creditDays: s1.creditDays!,
      dueDate: s1.dueDate!,
      totalAmount: s1.totalAmount,
      paidAmount: partialPay,
      remainingBalance: s1.totalAmount - partialPay,
      payments: [
        {
          id: 'pay-1',
          creditRecordId: 'cred-1',
          customerId: s1.customerId,
          paymentDate: d(-9),
          amount: partialPay,
          method: 'kbzpay' as const,
          reference: 'KBZ-982411',
          notes: 'Partial installment received',
          recordedAt: `${d(-9)}T14:20:00Z`,
          recordedBy: 'owner' as const,
        },
      ],
    },
    {
      id: 'cred-2',
      saleId: s2.id,
      receiptNumber: s2.receiptNumber,
      customerId: s2.customerId,
      customerName: s2.customerName,
      saleDate: s2.saleDate,
      creditDays: s2.creditDays!,
      dueDate: s2.dueDate!,
      totalAmount: s2.totalAmount,
      paidAmount: 0,
      remainingBalance: s2.totalAmount,
      payments: [],
    },
    {
      id: 'cred-3',
      saleId: s3.id,
      receiptNumber: s3.receiptNumber,
      customerId: s3.customerId,
      customerName: s3.customerName,
      saleDate: s3.saleDate,
      creditDays: s3.creditDays!,
      dueDate: s3.dueDate!,
      totalAmount: s3.totalAmount,
      paidAmount: 0,
      remainingBalance: s3.totalAmount,
      payments: [],
    },
  ];

  // Reflect partial payment on sale-1 snapshot
  s1.amountPaidNow = partialPay;
  s1.remainingBalance = s1.totalAmount - partialPay;

  const expenses = [
    {
      id: 'exp-1',
      date: d(-10),
      category: 'Delivery & Logistics',
      description: 'Highway bus gate cargo fees',
      amount: 6000,
      createdAt: `${d(-10)}T16:00:00Z`,
    },
    {
      id: 'exp-2',
      date: d(-3),
      category: 'Utilities',
      description: 'Electricity share (POS & lighting)',
      amount: 5500,
      createdAt: `${d(-3)}T09:00:00Z`,
    },
    {
      id: 'exp-3',
      date: today,
      category: 'Packaging',
      description: 'Thermal receipt rolls & medicine bags',
      amount: 3000,
      createdAt: `${today}T08:30:00Z`,
    },
  ];

  return {
    version: 1,
    storeProfile: {
      name: 'Yoon Pharmacy',
      subtitle: 'Wholesale & Retail Pharmacy',
      phone: '09-440012345',
      address: 'No. 108, Bogyoke Aung San Rd, Yangon',
      receiptFooter: 'Thank you for trusting Yoon Pharmacy. Check batch & expiry before use.',
      isDemoData: true,
    },
    settings: {
      upcomingDueDays: 3,
      reminderFrequency: 'daily',
      expiryWarningMonths: 6,
      enableOverdueBanner: true,
      defaultMarkupPercent: 3,
    },
    products,
    suppliers,
    purchases,
    adjustments: [],
    customers,
    sales,
    credits,
    expenses,
  };
}
