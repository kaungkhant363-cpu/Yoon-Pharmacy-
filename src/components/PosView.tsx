import React, { useMemo, useState } from 'react';
import {
  Search,
  Barcode,
  Plus,
  Minus,
  Trash2,
  AlertTriangle,
  ShoppingCart,
  CreditCard,
  Banknote,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  Customer,
  PaymentMethod,
  Product,
  SaleRecord,
  StoreProfile,
} from '../types/pharmacy';
import type { CommitSaleInput } from '../store/usePharmacyStore';
import {
  calculateDueDate,
  calculateSubUnitPrice,
  classifyExpiryStatus,
  formatMMK,
  getEarliestBatchExpiry,
  getSellableStock,
  getTodayISO,
} from '../utils/calculations';
import { ReceiptModal } from './ReceiptModal';

interface CartLine {
  key: string;
  productId: string;
  isSubUnit: boolean;
  quantity: number;
  lineDiscount: number;
}

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  storeProfile: StoreProfile;
  onCommitSale: (input: CommitSaleInput) => { sale?: SaleRecord; error?: string };
}

export function PosView({ products, customers, storeProfile, onCommitSale }: PosViewProps) {
  const today = getTodayISO();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id ?? 'walk-in');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [creditDays, setCreditDays] = useState<number>(7);
  const [downPayment, setDownPayment] = useState<string>('0');
  const [invoiceDiscount, setInvoiceDiscount] = useState<string>('0');
  const [posMessage, setPosMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.genericName.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, categoryFilter]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const addProductToCart = (product: Product, isSubUnit = false) => {
    setPosMessage(null);
    const sellable = getSellableStock(product, today);
    const hasExpiredBatches = product.batches.some(
      (b) => b.quantity > 0 && b.expiryDate && classifyExpiryStatus(b.expiryDate, today) === 'expired'
    );

    if (product.trackStock && sellable <= 0) {
      setPosMessage({
        type: 'error',
        text: hasExpiredBatches
          ? `Blocked: "${product.name}" only has expired stock remaining and cannot be sold.`
          : `Out of stock: "${product.name}" has 0 sellable units available.`,
      });
      return;
    }

    const key = `${product.id}::${isSubUnit ? 'sub' : 'primary'}`;
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { key, productId: product.id, isSubUnit, quantity: 1, lineDiscount: 0 }];
    });
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const match = products.find(
      (p) => p.barcode.toLowerCase() === code || p.name.toLowerCase() === code
    );
    if (!match) {
      setPosMessage({ type: 'error', text: `No product matched barcode "${barcodeInput.trim()}".` });
    } else {
      addProductToCart(match, false);
      setBarcodeInput('');
    }
  };

  const updateCartLine = (key: string, patch: Partial<CartLine>) => {
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const removeCartLine = (key: string) => {
    setCart((prev) => prev.filter((l) => l.key !== key));
  };

  const switchCartLineUnit = (key: string, nextIsSubUnit: boolean) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        return { ...l, isSubUnit: nextIsSubUnit, key: `${l.productId}::${nextIsSubUnit ? 'sub' : 'primary'}` };
      })
    );
  };

  const cartDetails = useMemo(() => {
    return cart
      .map((line) => {
        const product = productMap.get(line.productId);
        if (!product) return null;
        const unitPrice = line.isSubUnit
          ? calculateSubUnitPrice(product.sellingPrice, product.unitsPerPackage)
          : product.sellingPrice;
        const unitLabel = line.isSubUnit && product.subUnit ? product.subUnit : product.unit;
        const rawLine = unitPrice * line.quantity;
        const lineTotal = Math.max(0, rawLine - line.lineDiscount);
        return { ...line, product, unitPrice, unitLabel, lineTotal };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, productMap]);

  const subtotal = cartDetails.reduce((s, d) => s + d.lineTotal, 0);
  const parsedInvoiceDiscount = Math.max(0, Number(invoiceDiscount) || 0);
  const totalAmount = Math.max(0, subtotal - parsedInvoiceDiscount);
  const parsedDownPayment = Math.min(totalAmount, Math.max(0, Number(downPayment) || 0));
  const calculatedDueDate = calculateDueDate(today, creditDays);
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const handleCheckout = () => {
    if (cartDetails.length === 0) {
      setPosMessage({ type: 'error', text: 'Add at least one medicine to the cart before checkout.' });
      return;
    }

    if (paymentMethod === 'credit' && (!selectedCustomer || selectedCustomerId === 'walk-in')) {
      setPosMessage({
        type: 'error',
        text: 'Select a registered customer profile for Credit sales.',
      });
      return;
    }

    const res = onCommitSale({
      customerId: selectedCustomer?.id ?? 'walk-in',
      customerName: selectedCustomer?.name ?? 'Walk-in Customer',
      paymentMethod,
      creditDays: paymentMethod === 'credit' ? creditDays : undefined,
      invoiceDiscount: parsedInvoiceDiscount,
      amountPaidNow: paymentMethod === 'credit' ? parsedDownPayment : totalAmount,
      items: cartDetails.map((d) => ({
        productId: d.productId,
        isSubUnit: d.isSubUnit,
        quantity: d.quantity,
        unitPrice: d.unitPrice,
        lineDiscount: d.lineDiscount,
      })),
    });

    if (res.error) {
      setPosMessage({ type: 'error', text: res.error });
      return;
    }

    if (res.sale) {
      setCompletedSale(res.sale);
      setCart([]);
      setInvoiceDiscount('0');
      setDownPayment('0');
      setPosMessage(null);
      setMobileCartOpen(false);
    }
  };

  const cartPanel = (
    <div className="flex flex-col h-full bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
      {/* Cart Header */}
      <div className="px-4 py-3.5 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-[#047857]" />
          <h2 className="font-display font-bold text-sm text-[#0B2A21]">
            Current Order ({cartDetails.reduce((s, d) => s + d.quantity, 0)})
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {cartDetails.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs text-[#B91C1C] hover:underline font-medium"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileCartOpen(false)}
            aria-label="Close cart drawer"
            className="lg:hidden w-8 h-8 rounded-md hover:bg-[#E5ECE9] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Customer Picker */}
      <div className="px-4 py-3 border-b border-[#EEF2F0]">
        <label htmlFor="pos-customer-select" className="block text-[11px] font-medium text-[#5A7269] mb-1">
          Customer
        </label>
        <select
          id="pos-customer-select"
          value={selectedCustomerId}
          onChange={(e) => setSelectedCustomerId(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#047857]/30"
        >
          <option value="walk-in">Walk-in Customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.deliveryMethod})
            </option>
          ))}
        </select>
      </div>

      {/* Cart Items */}
      <div className="flex-1 overflow-y-auto px-4 divide-y divide-[#EEF2F0] min-h-[180px]">
        {cartDetails.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6A837A]">
            Tap a medicine or scan a barcode to start billing.
          </div>
        ) : (
          cartDetails.map((item) => (
            <div key={item.key} className="py-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0B2A21] truncate">
                    {item.product.name}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-[#5A7269]">
                    {formatMMK(item.unitPrice)} / {item.unitLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeCartLine(item.key)}
                  aria-label={`Remove ${item.product.name}`}
                  className="w-8 h-8 rounded-md hover:bg-[#FEE2E2] text-[#6A837A] hover:text-[#B91C1C] flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      item.quantity > 1
                        ? updateCartLine(item.key, { quantity: item.quantity - 1 })
                        : removeCartLine(item.key)
                    }
                    aria-label={`Decrease quantity for ${item.product.name}`}
                    className="w-8 h-8 rounded-md border border-[#CBD5D0] hover:bg-[#F1F5F3] flex items-center justify-center"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono tabular-nums text-sm font-semibold w-8 text-center">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCartLine(item.key, { quantity: item.quantity + 1 })}
                    aria-label={`Increase quantity for ${item.product.name}`}
                    className="w-8 h-8 rounded-md border border-[#CBD5D0] hover:bg-[#F1F5F3] flex items-center justify-center"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>

                  {item.product.subUnit && item.product.unitsPerPackage > 1 && (
                    <select
                      aria-label={`Unit for ${item.product.name}`}
                      value={item.isSubUnit ? 'sub' : 'primary'}
                      onChange={(e) => switchCartLineUnit(item.key, e.target.value === 'sub')}
                      className="ml-1 px-2 py-1 rounded-md border border-[#CBD5D0] text-xs bg-[#FAFBFB]"
                    >
                      <option value="primary">{item.product.unit}</option>
                      <option value="sub">{item.product.subUnit}</option>
                    </select>
                  )}
                </div>

                <div className="font-mono tabular-nums text-sm font-bold text-[#062C22]">
                  {formatMMK(item.lineTotal)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Payment & Totals */}
      <div className="p-4 border-t border-[#E2E8E5] bg-[#FAFBFB] space-y-3">
        {/* Payment Method Segmented Control */}
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Payment method">
          {(
            [
              { id: 'cash', label: 'Cash', icon: Banknote },
              { id: 'kbzpay', label: 'KBZPay', icon: Smartphone },
              { id: 'credit', label: 'Credit', icon: CreditCard },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = paymentMethod === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaymentMethod(opt.id)}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold border transition-colors min-h-[40px] whitespace-nowrap ${
                  active
                    ? 'bg-[#062C22] text-[#F5DE93] border-[#062C22]'
                    : 'bg-white text-[#355147] border-[#D4DFDA] hover:bg-[#F1F5F3]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Credit Period Config (1 to 30 days) */}
        {paymentMethod === 'credit' && (
          <div className="bg-white border border-[#E6D5A9] rounded-lg p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="pos-credit-days" className="block text-[11px] font-medium text-[#5A7269] mb-1">
                  Credit Days (1–30)
                </label>
                <input
                  id="pos-credit-days"
                  type="number"
                  min={1}
                  max={30}
                  value={creditDays}
                  onChange={(e) =>
                    setCreditDays(Math.min(30, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#CBD5D0] font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pos-down-payment" className="block text-[11px] font-medium text-[#5A7269] mb-1">
                  Paid Now (MMK)
                </label>
                <input
                  id="pos-down-payment"
                  type="number"
                  min={0}
                  value={downPayment}
                  onChange={(e) => setDownPayment(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#CBD5D0] font-mono text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#7D5E13]">
              <span>Calculated Due Date</span>
              <span className="font-mono font-semibold">{calculatedDueDate}</span>
            </div>
          </div>
        )}

        {/* Discount & Summary */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-[#4C665C]">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums font-medium">{formatMMK(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#4C665C]">
            <label htmlFor="pos-invoice-discount">Invoice Discount (MMK)</label>
            <input
              id="pos-invoice-discount"
              type="number"
              min={0}
              value={invoiceDiscount}
              onChange={(e) => setInvoiceDiscount(e.target.value)}
              className="w-24 text-right px-2 py-1 rounded-md border border-[#CBD5D0] font-mono tabular-nums text-xs bg-white"
            />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#E2E8E5] text-base font-bold text-[#062C22]">
            <span>Total</span>
            <span className="font-mono tabular-nums">{formatMMK(totalAmount)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckout}
          className="w-full py-3 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white font-semibold text-sm transition-colors min-h-[46px]"
        >
          Complete {paymentMethod === 'kbzpay' ? 'KBZPay' : paymentMethod === 'credit' ? 'Credit' : 'Cash'} Sale
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {posMessage && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
            posMessage.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
          }`}
          role="alert"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {posMessage.text}
          </span>
          <button
            type="button"
            onClick={() => setPosMessage(null)}
            aria-label="Dismiss alert"
            className="p-1 rounded hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Catalog Pane */}
        <div className="lg:col-span-8 space-y-4">
          {/* Search & Barcode Bar */}
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6A837A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  aria-label="Search medicines"
                  placeholder="Search name, generic, or brand..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#CBD5D0] text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]/30"
                />
              </div>

              <form onSubmit={handleBarcodeSubmit} className="relative flex gap-2">
                <div className="relative flex-1">
                  <Barcode className="w-4 h-4 text-[#6A837A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Scan barcode"
                    placeholder="Scan barcode & press Enter"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#CBD5D0] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]/30"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#062C22] text-white text-xs font-semibold hover:bg-[#0A3C2F] whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </form>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#047857] text-white'
                      : 'bg-[#F1F5F3] text-[#355147] hover:bg-[#E5ECE9]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-12 text-center text-sm text-[#6A837A]">
              No medicines match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredProducts.map((product) => {
                const sellable = getSellableStock(product, today);
                const earliestValidExpiry = getEarliestBatchExpiry(product.batches, false);
                const hasExpired = product.batches.some(
                  (b) =>
                    b.quantity > 0 &&
                    b.expiryDate &&
                    classifyExpiryStatus(b.expiryDate, today) === 'expired'
                );
                const isBlocked = product.trackStock && sellable <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProductToCart(product, false)}
                    className={`text-left bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors min-h-[126px] ${
                      isBlocked
                        ? 'border-[#FECACA] bg-[#FFFBFB] hover:bg-[#FEF2F2]'
                        : 'border-[#E2E8E5] hover:border-[#047857]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-sm text-[#0B2A21] leading-snug">
                        {product.name}
                      </div>
                      <div className="text-xs text-[#6A837A] truncate">
                        {product.genericName} · {product.packageSpec}
                      </div>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-2 border-t border-[#F1F5F3]">
                      <div>
                        <div className="font-mono tabular-nums text-sm font-bold text-[#062C22]">
                          {formatMMK(product.sellingPrice)}
                        </div>
                        <div className="text-[11px] text-[#6A837A] whitespace-nowrap">
                          per {product.unit}
                          {product.subUnit && product.unitsPerPackage > 1
                            ? ` · ${product.unitsPerPackage}s`
                            : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono tabular-nums text-xs font-semibold ${
                            isBlocked
                              ? 'text-[#B91C1C]'
                              : product.trackStock && sellable <= 10
                              ? 'text-[#B45309]'
                              : 'text-[#047857]'
                          }`}
                        >
                          {!product.trackStock
                            ? 'Open stock'
                            : isBlocked
                            ? hasExpired
                              ? 'Expired'
                              : '0 left'
                            : `${sellable} ${product.unit}`}
                        </div>
                        {earliestValidExpiry && (
                          <div className="font-mono text-[10px] text-[#6A837A]">
                            FEFO {earliestValidExpiry}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sticky Desktop Cart Pane */}
        <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20 lg:h-[calc(100vh-7rem)]">
          {cartPanel}
        </div>
      </div>

      {/* Mobile Floating Cart Trigger (compact, above 56px bottom nav) */}
      <button
        type="button"
        onClick={() => setMobileCartOpen(true)}
        className="lg:hidden fixed bottom-16 right-4 z-20 px-4 py-3 rounded-xl bg-[#062C22] text-white shadow-lg flex items-center gap-2.5 text-sm font-semibold min-h-[46px]"
      >
        <ShoppingCart className="w-4 h-4 text-[#D9B450]" />
        <span>Cart ({cartDetails.reduce((s, d) => s + d.quantity, 0)})</span>
        <span className="font-mono tabular-nums text-[#F5DE93]">{formatMMK(totalAmount)}</span>
      </button>

      {/* Mobile Cart Sheet Overlay */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex flex-col justify-end">
          <div className="h-[85vh] bg-white rounded-t-2xl overflow-hidden">{cartPanel}</div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {completedSale && (
        <ReceiptModal
          sale={completedSale}
          storeProfile={storeProfile}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
}
