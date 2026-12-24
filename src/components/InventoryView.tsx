import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Edit3,
  Layers,
  Scale,
  X,
  Lock,
} from 'lucide-react';
import type { PricingMode, Product, StockAdjustment, Supplier } from '../types/pharmacy';
import {
  calculateAutoSellingPrice,
  calculateWeightedAverageCost,
  classifyExpiryStatus,
  formatMMK,
  getEarliestBatchExpiry,
  getTodayISO,
  isValidMMKPrice,
  roundUpToNext5,
} from '../utils/calculations';

interface InventoryViewProps {
  products: Product[];
  suppliers: Supplier[];
  adjustments: StockAdjustment[];
  defaultMarkupPercent: number;
  canEdit: boolean;
  canAdjust: boolean;
  onSaveProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  onDeleteProduct: (productId: string) => void;
  onRecordAdjustment: (input: {
    productId: string;
    type: StockAdjustment['type'];
    quantity: number;
    unitCost: number;
    reason: string;
    batchNumber?: string;
    expiryDate?: string;
  }) => void;
}

export function InventoryView({
  products,
  suppliers,
  adjustments,
  defaultMarkupPercent,
  canEdit,
  canAdjust,
  onSaveProduct,
  onDeleteProduct,
  onRecordAdjustment,
}: InventoryViewProps) {
  const today = getTodayISO();
  const [search, setSearch] = useState('');
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expired' | '3m' | '6m'>('all');
  const [editingProduct, setEditingProduct] = useState<Product | 'new' | null>(null);
  const [selectedBatchProduct, setSelectedBatchProduct] = useState<Product | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.genericName.toLowerCase().includes(q) ||
          p.brandName.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (expiryFilter !== 'all') {
        const hasMatch = p.batches.some((b) => {
          if (b.quantity <= 0 || !b.expiryDate) return false;
          const status = classifyExpiryStatus(b.expiryDate, today);
          if (expiryFilter === 'expired') return status === 'expired';
          if (expiryFilter === '3m') return status === 'expired' || status === 'critical_3m';
          return status === 'expired' || status === 'critical_3m' || status === 'warning_6m';
        });
        if (!hasMatch) return false;
      }
      return true;
    });
  }, [products, search, expiryFilter, today]);

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6A837A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search inventory"
              placeholder="Search name, generic, brand, or barcode..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#CBD5D0] text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]/30"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#F1F5F3] p-1 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All Stock' },
                { id: 'expired', label: 'Expired' },
                { id: '3m', label: '≤ 3 Months' },
                { id: '6m', label: '≤ 6 Months' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setExpiryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  expiryFilter === tab.id
                    ? 'bg-white text-[#0B2A21] shadow-xs'
                    : 'text-[#4C665C] hover:text-[#0B2A21]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={() => setEditingProduct('new')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#6A837A]">
            <Lock className="w-3.5 h-3.5" /> Read-only for Cashier role
          </span>
        )}
      </div>

      {/* Main Inventory Table */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold text-[#4C665C]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Package / Unit</th>
                <th className="py-3 px-4 text-right">In Stock</th>
                <th className="py-3 px-4 text-right">Last Purchase</th>
                <th className="py-3 px-4 text-right">Updated Avg Cost</th>
                <th className="py-3 px-4 text-right">Selling Price</th>
                <th className="py-3 px-4">Earliest Expiry</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#6A837A]">
                    No products match your search criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const earliest = getEarliestBatchExpiry(p.batches, true);
                  const expiryStatus = earliest ? classifyExpiryStatus(earliest, today) : 'none';
                  const expiryClass =
                    expiryStatus === 'expired'
                      ? 'text-[#B91C1C] font-semibold'
                      : expiryStatus === 'critical_3m'
                      ? 'text-[#B45309] font-semibold'
                      : expiryStatus === 'warning_6m'
                      ? 'text-[#9E771E]'
                      : 'text-[#4C665C]';

                  return (
                    <tr key={p.id} className="hover:bg-[#FAFBFB] transition-colors">
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-semibold text-[#0B2A21]">{p.name}</div>
                        <div className="text-xs text-[#6A837A]">
                          {p.genericName}
                          {p.brandName ? ` · ${p.brandName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4C665C] whitespace-nowrap">
                        <div>{p.packageSpec}</div>
                        <div className="text-[#6A837A]">
                          {p.unit}
                          {p.subUnit && p.unitsPerPackage > 1
                            ? ` = ${p.unitsPerPackage} ${p.subUnit}s`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {p.trackStock ? (
                          <span className={p.inStock <= 5 ? 'text-[#B91C1C] font-semibold' : 'text-[#0B2A21]'}>
                            {p.inStock} {p.unit}
                          </span>
                        ) : (
                          <span className="text-xs text-[#6A837A]">Untracked</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums text-[#4C665C]">
                          {formatMMK(p.lastPurchaseCost)}
                        </div>
                        <div className="font-mono text-[10px] text-[#6A837A]">
                          {p.lastPurchaseDate || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums font-semibold text-[#062C22]">
                          {formatMMK(p.updatedAverageCost)}
                        </div>
                        <div className="text-[10px] text-[#6A837A]">
                          {p.pricingMode === 'auto' ? `Auto +${p.markupPercent}%` : 'Manual price'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#047857] whitespace-nowrap">
                        {formatMMK(p.sellingPrice)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs whitespace-nowrap">
                        {earliest ? (
                          <span className={expiryClass}>
                            {earliest}
                            {expiryStatus === 'expired' ? ' (Expired)' : ''}
                          </span>
                        ) : (
                          <span className="text-[#6A837A]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedBatchProduct(p)}
                            title="View batches"
                            aria-label={`View batches for ${p.name}`}
                            className="p-2 rounded-md hover:bg-[#E5ECE9] text-[#355147]"
                          >
                            <Layers className="w-4 h-4" />
                          </button>
                          {canAdjust && (
                            <button
                              type="button"
                              onClick={() => setAdjustingProduct(p)}
                              title="Adjust stock"
                              aria-label={`Adjust stock for ${p.name}`}
                              className="p-2 rounded-md hover:bg-[#E5ECE9] text-[#9E771E]"
                            >
                              <Scale className="w-4 h-4" />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setEditingProduct(p)}
                              title="Edit product"
                              aria-label={`Edit ${p.name}`}
                              className="p-2 rounded-md hover:bg-[#E5ECE9] text-[#047857]"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Stock Adjustments Log */}
      {adjustments.length > 0 && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <h3 className="font-display font-bold text-sm text-[#0B2A21] mb-3">
            Recent Stock Adjustments (Weighted Average Recalculated)
          </h3>
          <div className="divide-y divide-[#EEF2F0] text-xs">
            {adjustments.slice(0, 8).map((adj) => (
              <div key={adj.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[#11241E]">{adj.productName}</span>
                  <span className="text-[#6A837A]"> · {adj.reason} · {adj.date}</span>
                </div>
                <div className="font-mono tabular-nums text-[#355147]">
                  {adj.quantityChange > 0 ? `+${adj.quantityChange}` : adj.quantityChange} units · Avg Cost:{' '}
                  {formatMMK(adj.previousAvgCost)} → <strong>{formatMMK(adj.newAvgCost)}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Batch Detail Modal */}
      {selectedBatchProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
              <div>
                <h2 className="font-display font-bold text-base text-[#0B2A21]">
                  {selectedBatchProduct.name} — Batches
                </h2>
                <p className="text-xs text-[#6A837A]">
                  Supplier: {supplierMap.get(selectedBatchProduct.supplierId) || 'Unassigned'} · FEFO issuing order
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBatchProduct(null)}
                aria-label="Close batches modal"
                className="p-2 rounded-lg hover:bg-[#E5ECE9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto divide-y divide-[#EEF2F0]">
              {selectedBatchProduct.batches.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#6A837A]">
                  No batch records for this product.
                </div>
              ) : (
                [...selectedBatchProduct.batches]
                  .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'))
                  .map((batch) => {
                    const st = batch.expiryDate ? classifyExpiryStatus(batch.expiryDate, today) : 'none';
                    return (
                      <div key={batch.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-sm font-semibold text-[#0B2A21]">
                            {batch.batchNumber}
                          </div>
                          <div className="text-xs text-[#6A837A]">
                            Received {batch.receivedDate} · Cost {formatMMK(batch.purchaseCost)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono tabular-nums text-sm font-bold">
                            {batch.quantity} {selectedBatchProduct.unit}
                          </div>
                          <div
                            className={`font-mono text-xs ${
                              st === 'expired'
                                ? 'text-[#B91C1C] font-semibold'
                                : st === 'critical_3m'
                                ? 'text-[#B45309] font-semibold'
                                : 'text-[#5A7269]'
                            }`}
                          >
                            {batch.expiryDate ? `Exp: ${batch.expiryDate}` : 'No expiry'}
                            {st === 'expired' ? ' · BLOCKED' : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustingProduct && (
        <StockAdjustmentModal
          product={adjustingProduct}
          onClose={() => setAdjustingProduct(null)}
          onSubmit={(payload) => {
            onRecordAdjustment(payload);
            setAdjustingProduct(null);
          }}
        />
      )}

      {/* Add / Edit Product Modal */}
      {editingProduct && (
        <ProductFormModal
          product={editingProduct === 'new' ? null : editingProduct}
          suppliers={suppliers}
          defaultMarkupPercent={defaultMarkupPercent}
          onClose={() => setEditingProduct(null)}
          onSave={(payload) => {
            onSaveProduct(payload);
            setEditingProduct(null);
          }}
          onDelete={(id) => {
            onDeleteProduct(id);
            setEditingProduct(null);
          }}
        />
      )}
    </div>
  );
}

function StockAdjustmentModal({
  product,
  onClose,
  onSubmit,
}: {
  product: Product;
  onClose: () => void;
  onSubmit: (input: {
    productId: string;
    type: StockAdjustment['type'];
    quantity: number;
    unitCost: number;
    reason: string;
    batchNumber?: string;
    expiryDate?: string;
  }) => void;
}) {
  const [type, setType] = useState<StockAdjustment['type']>('addition');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState(String(product.lastPurchaseCost || product.updatedAverageCost));
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [reason, setReason] = useState('');

  const qtyNum = Math.max(0, Number(quantity) || 0);
  const costNum = Math.max(0, Number(unitCost) || 0);
  const previewNewAvg =
    type === 'addition'
      ? calculateWeightedAverageCost(product.inStock, product.updatedAverageCost, qtyNum, costNum)
      : product.updatedAverageCost;
  const previewAutoPrice =
    product.pricingMode === 'auto'
      ? calculateAutoSellingPrice(previewNewAvg, product.markupPercent).finalPrice
      : product.sellingPrice;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0) return;
    onSubmit({
      productId: product.id,
      type,
      quantity: qtyNum,
      unitCost: costNum,
      reason: reason || (type === 'addition' ? 'Opening / stock addition' : type.replace('_', ' ')),
      batchNumber: batchNumber || undefined,
      expiryDate: expiryDate || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
          <h2 className="font-display font-bold text-base text-[#0B2A21]">
            Adjust Stock — {product.name}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close adjustment modal" className="p-1.5 rounded hover:bg-[#E5ECE9]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div>
            <label htmlFor="adj-type" className="block text-xs font-medium text-[#4C665C] mb-1">
              Adjustment Type
            </label>
            <select
              id="adj-type"
              value={type}
              onChange={(e) => setType(e.target.value as StockAdjustment['type'])}
              className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white"
            >
              <option value="addition">Stock Addition (Recalculates WAC)</option>
              <option value="deduction">Manual Count Deduction</option>
              <option value="damage">Damaged Write-Off</option>
              <option value="expiry_writeoff">Expired Stock Write-Off</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="adj-qty" className="block text-xs font-medium text-[#4C665C] mb-1">
                Quantity ({product.unit})
              </label>
              <input
                id="adj-qty"
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="adj-cost" className="block text-xs font-medium text-[#4C665C] mb-1">
                Unit Cost (MMK)
              </label>
              <input
                id="adj-cost"
                type="number"
                min={0}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                disabled={type !== 'addition'}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums disabled:bg-[#F1F5F3]"
              />
            </div>
          </div>

          {type === 'addition' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adj-batch" className="block text-xs font-medium text-[#4C665C] mb-1">
                  Batch Number
                </label>
                <input
                  id="adj-batch"
                  type="text"
                  placeholder="Optional"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="adj-expiry" className="block text-xs font-medium text-[#4C665C] mb-1">
                  Expiry Date
                </label>
                <input
                  id="adj-expiry"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="adj-reason" className="block text-xs font-medium text-[#4C665C] mb-1">
              Reason / Note
            </label>
            <input
              id="adj-reason"
              type="text"
              placeholder="e.g. Stock take count correction"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]"
            />
          </div>

          <div className="bg-[#F1F5F3] rounded-lg p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#4C665C]">Current Avg Cost</span>
              <span className="font-mono tabular-nums">{formatMMK(product.updatedAverageCost)}</span>
            </div>
            <div className="flex justify-between font-semibold text-[#062C22]">
              <span>New Updated Avg Cost</span>
              <span className="font-mono tabular-nums">{formatMMK(previewNewAvg)}</span>
            </div>
            <div className="flex justify-between font-semibold text-[#047857]">
              <span>Resulting Selling Price</span>
              <span className="font-mono tabular-nums">{formatMMK(previewAutoPrice)}</span>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E2E8E5] flex justify-end gap-2 bg-[#FAFBFB]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold"
          >
            Save Adjustment
          </button>
        </div>
      </form>
    </div>
  );
}

function ProductFormModal({
  product,
  suppliers,
  defaultMarkupPercent,
  onClose,
  onSave,
  onDelete,
}: {
  product: Product | null;
  suppliers: Supplier[];
  defaultMarkupPercent: number;
  onClose: () => void;
  onSave: (payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  onDelete: (id: string) => void;
}) {
  const today = getTodayISO();
  const [name, setName] = useState(product?.name ?? '');
  const [genericName, setGenericName] = useState(product?.genericName ?? '');
  const [brandName, setBrandName] = useState(product?.brandName ?? '');
  const [category, setCategory] = useState(product?.category ?? 'Analgesic');
  const [packageSpec, setPackageSpec] = useState(product?.packageSpec ?? '10x10');
  const [unit, setUnit] = useState(product?.unit ?? 'Box');
  const [subUnit, setSubUnit] = useState(product?.subUnit ?? 'Strip');
  const [unitsPerPackage, setUnitsPerPackage] = useState(String(product?.unitsPerPackage ?? 10));
  const [barcode, setBarcode] = useState(product?.barcode ?? '');
  const [supplierId, setSupplierId] = useState(product?.supplierId ?? suppliers[0]?.id ?? '');
  const [trackStock, setTrackStock] = useState(product?.trackStock ?? true);
  const [initialStock, setInitialStock] = useState(String(product?.inStock ?? 0));
  const [initialBatch, setInitialBatch] = useState('');
  const [initialExpiry, setInitialExpiry] = useState('');
  const [avgCost, setAvgCost] = useState(String(product?.updatedAverageCost ?? 0));
  const [pricingMode, setPricingMode] = useState<PricingMode>(product?.pricingMode ?? 'auto');
  const [markupPercent, setMarkupPercent] = useState(String(product?.markupPercent ?? defaultMarkupPercent));
  const [manualPrice, setManualPrice] = useState(String(product?.sellingPrice ?? 0));

  const costNum = Math.max(0, Number(avgCost) || 0);
  const markupNum = Math.max(0, Number(markupPercent) || 0);
  const autoCalc = calculateAutoSellingPrice(costNum, markupNum);
  const manualNum = Math.max(0, Number(manualPrice) || 0);
  const finalPrice = pricingMode === 'auto' ? autoCalc.finalPrice : roundUpToNext5(manualNum);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !unit.trim()) return;

    const existingBatches = product?.batches ?? [];
    const qtyNum = Math.max(0, Number(initialStock) || 0);
    const batches = product
      ? existingBatches
      : trackStock && qtyNum > 0
      ? [
          {
            id: `b-${Date.now()}`,
            batchNumber: initialBatch.trim() || `OPEN-${today.slice(2).replace(/-/g, '')}`,
            expiryDate: initialExpiry,
            quantity: qtyNum,
            purchaseCost: costNum,
            receivedDate: today,
            supplierId,
          },
        ]
      : [];

    onSave({
      id: product?.id,
      name: name.trim(),
      genericName: genericName.trim() || name.trim(),
      brandName: brandName.trim(),
      category: category.trim() || 'General',
      packageSpec: packageSpec.trim() || '1',
      unit: unit.trim(),
      subUnit: subUnit.trim() || undefined,
      unitsPerPackage: Math.max(1, Number(unitsPerPackage) || 1),
      barcode: barcode.trim(),
      trackStock,
      inStock: product ? product.inStock : qtyNum,
      supplierId,
      lastPurchaseCost: product ? product.lastPurchaseCost : costNum,
      lastPurchaseDate: product ? product.lastPurchaseDate : today,
      updatedAverageCost: costNum,
      pricingMode,
      markupPercent: markupNum,
      sellingPrice: finalPrice,
      batches,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
          <h2 className="font-display font-bold text-base text-[#0B2A21]">
            {product ? `Edit Product — ${product.name}` : 'Add New Product'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close product form" className="p-1.5 rounded hover:bg-[#E5ECE9]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label htmlFor="pf-name" className="block text-xs font-medium text-[#4C665C] mb-1">Product Name *</label>
            <input id="pf-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="pf-generic" className="block text-xs font-medium text-[#4C665C] mb-1">Generic Name</label>
            <input id="pf-generic" value={genericName} onChange={(e) => setGenericName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="pf-brand" className="block text-xs font-medium text-[#4C665C] mb-1">Brand Name</label>
            <input id="pf-brand" value={brandName} onChange={(e) => setBrandName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="pf-category" className="block text-xs font-medium text-[#4C665C] mb-1">Category</label>
            <input id="pf-category" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="pf-pkg" className="block text-xs font-medium text-[#4C665C] mb-1">Package (e.g. 10x10)</label>
            <input id="pf-pkg" value={packageSpec} onChange={(e) => setPackageSpec(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="pf-barcode" className="block text-xs font-medium text-[#4C665C] mb-1">Barcode</label>
            <input id="pf-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono" />
          </div>
          <div>
            <label htmlFor="pf-unit" className="block text-xs font-medium text-[#4C665C] mb-1">Primary Unit *</label>
            <select id="pf-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white">
              <option>Box</option>
              <option>Bottle</option>
              <option>Strip</option>
              <option>Tablet</option>
              <option>Vial</option>
              <option>Carton</option>
              <option>Sachet</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="pf-sub" className="block text-xs font-medium text-[#4C665C] mb-1">Sub-unit</label>
              <input id="pf-sub" value={subUnit} onChange={(e) => setSubUnit(e.target.value)} placeholder="Strip" className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
            </div>
            <div>
              <label htmlFor="pf-ratio" className="block text-xs font-medium text-[#4C665C] mb-1">Per Pkg</label>
              <input id="pf-ratio" type="number" min={1} value={unitsPerPackage} onChange={(e) => setUnitsPerPackage(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono" />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="pf-supplier" className="block text-xs font-medium text-[#4C665C] mb-1">Default Supplier</label>
            <select id="pf-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white">
              <option value="">Unassigned</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* Pricing Engine Section */}
          <div className="sm:col-span-2 bg-[#F6F8F7] border border-[#E2E8E5] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#062C22]">Weighted Average Cost & Auto Pricing</span>
              <div className="flex gap-1 bg-white border border-[#D4DFDA] p-0.5 rounded-md">
                <button type="button" onClick={() => setPricingMode('auto')} className={`px-2.5 py-1 rounded text-xs font-semibold ${pricingMode === 'auto' ? 'bg-[#047857] text-white' : 'text-[#4C665C]'}`}>
                  Auto
                </button>
                <button type="button" onClick={() => setPricingMode('manual')} className={`px-2.5 py-1 rounded text-xs font-semibold ${pricingMode === 'manual' ? 'bg-[#062C22] text-white' : 'text-[#4C665C]'}`}>
                  Manual
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="pf-cost" className="block text-[11px] text-[#4C665C] mb-1">
                  Avg Cost (MMK)
                </label>
                <input id="pf-cost" type="number" min={0} value={avgCost} onChange={(e) => setAvgCost(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums bg-white" />
              </div>

              {pricingMode === 'auto' ? (
                <div>
                  <label htmlFor="pf-markup" className="block text-[11px] text-[#4C665C] mb-1">
                    Markup % (Default 3%)
                  </label>
                  <input id="pf-markup" type="number" min={0} step="0.5" value={markupPercent} onChange={(e) => setMarkupPercent(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums bg-white" />
                </div>
              ) : (
                <div>
                  <label htmlFor="pf-manual" className="block text-[11px] text-[#4C665C] mb-1">
                    Manual Price (0 or 5)
                  </label>
                  <input id="pf-manual" type="number" min={0} step="5" value={manualPrice} onChange={(e) => setManualPrice(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums bg-white" />
                </div>
              )}

              <div className="flex flex-col justify-center">
                <div className="text-[11px] text-[#5A7269]">
                  {pricingMode === 'auto' ? `Raw: ${autoCalc.rawPrice.toLocaleString('en-US')} MMK` : isValidMMKPrice(manualNum) ? 'Ends in 0 or 5' : 'Auto-rounds up to 5'}
                </div>
                <div className="font-mono tabular-nums text-lg font-bold text-[#047857]">
                  {formatMMK(finalPrice)}
                </div>
              </div>
            </div>
          </div>

          {/* Initial Stock (New Product only) */}
          {!product && (
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <label className="flex items-center gap-2 text-xs font-medium text-[#0B2A21] pb-2">
                <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} className="rounded accent-[#047857]" />
                Track Stock
              </label>
              <div>
                <label htmlFor="pf-init-qty" className="block text-[11px] text-[#4C665C] mb-1">Opening Qty</label>
                <input id="pf-init-qty" type="number" min={0} disabled={!trackStock} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono disabled:bg-[#F1F5F3]" />
              </div>
              <div>
                <label htmlFor="pf-init-batch" className="block text-[11px] text-[#4C665C] mb-1">Batch No</label>
                <input id="pf-init-batch" disabled={!trackStock} value={initialBatch} onChange={(e) => setInitialBatch(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono disabled:bg-[#F1F5F3]" />
              </div>
              <div>
                <label htmlFor="pf-init-exp" className="block text-[11px] text-[#4C665C] mb-1">Expiry Date</label>
                <input id="pf-init-exp" type="date" disabled={!trackStock} value={initialExpiry} onChange={(e) => setInitialExpiry(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono disabled:bg-[#F1F5F3]" />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#E2E8E5] flex items-center justify-between gap-2 bg-[#FAFBFB]">
          {product ? (
            <button
              type="button"
              onClick={() => onDelete(product.id)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
            >
              Delete Product
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold">
              {product ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
