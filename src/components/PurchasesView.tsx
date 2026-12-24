import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Building2, Calculator, X, Lock, CheckCircle2 } from 'lucide-react';
import type { Product, PurchaseInvoice, Supplier } from '../types/pharmacy';
import type { NewPurchaseLineInput } from '../store/usePharmacyStore';
import {
  calculateAutoSellingPrice,
  calculateWeightedAverageCost,
  formatMMK,
  getTodayISO,
} from '../utils/calculations';

interface PurchasesViewProps {
  products: Product[];
  suppliers: Supplier[];
  purchases: PurchaseInvoice[];
  canRecord: boolean;
  onRecordPurchase: (input: {
    invoiceNumber: string;
    supplierId: string;
    purchaseDate: string;
    notes?: string;
    lines: NewPurchaseLineInput[];
  }) => PurchaseInvoice | null;
  onSaveSupplier: (supplier: Omit<Supplier, 'id' | 'createdAt'> & { id?: string }) => void;
}

export function PurchasesView({
  products,
  suppliers,
  purchases,
  canRecord,
  onRecordPurchase,
  onSaveSupplier,
}: PurchasesViewProps) {
  const today = getTodayISO();
  const [tab, setTab] = useState<'record' | 'history' | 'suppliers'>('record');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<NewPurchaseLineInput[]>([
    {
      productId: products[0]?.id ?? '',
      batchNumber: '',
      expiryDate: '',
      quantity: 1,
      unitCost: products[0]?.lastPurchaseCost ?? 0,
    },
  ]);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [supplierModal, setSupplierModal] = useState<Supplier | 'new' | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const updateLine = (idx: number, patch: Partial<NewPurchaseLineInput>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    const first = products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: first?.id ?? '',
        batchNumber: '',
        expiryDate: '',
        quantity: 1,
        unitCost: first?.lastPurchaseCost ?? 0,
      },
    ]);
  };

  const removeLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const computedLines = useMemo(() => {
    return lines.map((line) => {
      const prod = productMap.get(line.productId);
      const qty = Math.max(0, Number(line.quantity) || 0);
      const cost = Math.max(0, Number(line.unitCost) || 0);
      const prevStock = prod ? Math.max(0, prod.inStock) : 0;
      const prevAvg = prod ? Math.max(0, prod.updatedAverageCost) : 0;
      const newAvg = calculateWeightedAverageCost(prevStock, prevAvg, qty, cost);
      const newAuto = prod
        ? calculateAutoSellingPrice(newAvg, prod.markupPercent)
        : { rawPrice: 0, finalPrice: 0 };
      const newPrice = prod && prod.pricingMode === 'manual' ? prod.sellingPrice : newAuto.finalPrice;
      return {
        ...line,
        prod,
        prevStock,
        prevAvg,
        newAvg,
        newAutoRaw: newAuto.rawPrice,
        newPrice,
        lineTotal: Math.round(qty * cost),
      };
    });
  }, [lines, productMap]);

  const invoiceTotal = computedLines.reduce((s, l) => s + l.lineTotal, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = lines.filter((l) => l.productId && l.quantity > 0);
    if (valid.length === 0) return;

    const created = onRecordPurchase({
      invoiceNumber,
      supplierId,
      purchaseDate,
      notes,
      lines: valid,
    });

    if (created) {
      setSavedBanner(
        `Saved ${created.invoiceNumber}: stock, last purchase cost, weighted average cost, and auto selling prices updated.`
      );
      setInvoiceNumber('');
      setNotes('');
      setLines([
        {
          productId: products[0]?.id ?? '',
          batchNumber: '',
          expiryDate: '',
          quantity: 1,
          unitCost: products[0]?.lastPurchaseCost ?? 0,
        },
      ]);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-white border border-[#E2E8E5] p-1 rounded-lg">
          {(
            [
              { id: 'record', label: 'New Purchase' },
              { id: 'history', label: `History (${purchases.length})` },
              { id: 'suppliers', label: `Suppliers (${suppliers.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#062C22] text-[#F5DE93]'
                  : 'text-[#4C665C] hover:text-[#0B2A21]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'suppliers' && canRecord && (
          <button
            type="button"
            onClick={() => setSupplierModal('new')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Supplier
          </button>
        )}
      </div>

      {savedBanner && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedBanner}
          </span>
          <button type="button" onClick={() => setSavedBanner(null)} aria-label="Dismiss message" className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: RECORD NEW PURCHASE WITH LIVE WAC CALCULATOR */}
      {tab === 'record' && (
        canRecord ? (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
              <div>
                <label htmlFor="po-number" className="block text-xs font-medium text-[#4C665C] mb-1">
                  Supplier Invoice No
                </label>
                <input
                  id="po-number"
                  type="text"
                  placeholder="Auto if blank"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono"
                />
              </div>
              <div>
                <label htmlFor="po-supplier" className="block text-xs font-medium text-[#4C665C] mb-1">
                  Supplier
                </label>
                <select
                  id="po-supplier"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white"
                >
                  <option value="">Select Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="po-date" className="block text-xs font-medium text-[#4C665C] mb-1">
                  Purchase Date
                </label>
                <input
                  id="po-date"
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono"
                />
              </div>
              <div>
                <label htmlFor="po-notes" className="block text-xs font-medium text-[#4C665C] mb-1">
                  Notes
                </label>
                <input
                  id="po-notes"
                  type="text"
                  placeholder="Optional reference"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]"
                />
              </div>
            </div>

            {/* Line Items + Live WAC Preview */}
            <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8E5] bg-[#FAFBFB] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0B2A21]">
                  <Calculator className="w-4 h-4 text-[#047857]" />
                  Purchase Items & Live Weighted Average Preview
                </div>
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#062C22] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              </div>

              <div className="divide-y divide-[#EEF2F0]">
                {computedLines.map((line, idx) => (
                  <div key={idx} className="p-5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-sm">
                      <div className="sm:col-span-4">
                        <label htmlFor={`po-prod-${idx}`} className="block text-[11px] font-medium text-[#4C665C] mb-1">
                          Product
                        </label>
                        <select
                          id={`po-prod-${idx}`}
                          value={line.productId}
                          onChange={(e) => {
                            const nextProd = productMap.get(e.target.value);
                            updateLine(idx, {
                              productId: e.target.value,
                              unitCost: nextProd?.lastPurchaseCost ?? 0,
                            });
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.unit})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor={`po-batch-${idx}`} className="block text-[11px] font-medium text-[#4C665C] mb-1">
                          Batch No
                        </label>
                        <input
                          id={`po-batch-${idx}`}
                          type="text"
                          placeholder="e.g. AB-2612"
                          value={line.batchNumber}
                          onChange={(e) => updateLine(idx, { batchNumber: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor={`po-exp-${idx}`} className="block text-[11px] font-medium text-[#4C665C] mb-1">
                          Expiry Date
                        </label>
                        <input
                          id={`po-exp-${idx}`}
                          type="date"
                          value={line.expiryDate}
                          onChange={(e) => updateLine(idx, { expiryDate: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono text-xs"
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <label htmlFor={`po-qty-${idx}`} className="block text-[11px] font-medium text-[#4C665C] mb-1">
                          Qty
                        </label>
                        <input
                          id={`po-qty-${idx}`}
                          type="number"
                          min={1}
                          required
                          value={line.quantity}
                          onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) || 0 })}
                          className="w-full px-2.5 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor={`po-cost-${idx}`} className="block text-[11px] font-medium text-[#4C665C] mb-1">
                          Unit Cost (MMK)
                        </label>
                        <input
                          id={`po-cost-${idx}`}
                          type="number"
                          min={0}
                          required
                          value={line.unitCost}
                          onChange={(e) => updateLine(idx, { unitCost: Number(e.target.value) || 0 })}
                          className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums"
                        />
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            aria-label="Remove purchase line"
                            className="p-2.5 rounded-lg hover:bg-[#FEE2E2] text-[#B91C1C]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Transparent WAC Formula Preview Strip */}
                    {line.prod && (
                      <div className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg px-4 py-2.5 text-xs grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                          <div className="text-[#6A837A]">Existing Stock & Avg</div>
                          <div className="font-mono tabular-nums font-medium text-[#11241E]">
                            {line.prevStock} {line.prod.unit} × {formatMMK(line.prevAvg)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#6A837A]">Last Purchase Cost (Saved)</div>
                          <div className="font-mono tabular-nums font-medium text-[#11241E]">
                            {formatMMK(line.unitCost)} ({purchaseDate})
                          </div>
                        </div>
                        <div>
                          <div className="text-[#6A837A]">Updated Weighted Avg Cost</div>
                          <div className="font-mono tabular-nums font-bold text-[#062C22]">
                            {formatMMK(line.newAvg)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#6A837A]">
                            {line.prod.pricingMode === 'auto'
                              ? `Auto Price (+${line.prod.markupPercent}%, round 5)`
                              : 'Manual Price (Kept)'}
                          </div>
                          <div className="font-mono tabular-nums font-bold text-[#047857]">
                            {formatMMK(line.newPrice)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="px-5 py-4 border-t border-[#E2E8E5] bg-[#FAFBFB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm text-[#4C665C]">
                  Total Invoice:{' '}
                  <strong className="font-mono tabular-nums text-lg text-[#062C22]">
                    {formatMMK(invoiceTotal)}
                  </strong>
                </div>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold transition-colors min-h-[44px]"
                >
                  Save Purchase & Recalculate Costs
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-10 text-center text-sm text-[#6A837A] flex flex-col items-center gap-2">
            <Lock className="w-5 h-5" />
            Recording purchases is restricted to Owner and Pharmacist roles.
          </div>
        )
      )}

      {/* TAB 2: PURCHASE HISTORY */}
      {tab === 'history' && (
        <div className="space-y-3">
          {purchases.length === 0 ? (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-12 text-center text-sm text-[#6A837A]">
              No purchase invoices recorded yet.
            </div>
          ) : (
            purchases.map((po) => (
              <div key={po.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF2F0]">
                  <div>
                    <div className="font-mono font-bold text-sm text-[#062C22]">
                      {po.invoiceNumber}
                    </div>
                    <div className="text-xs text-[#6A837A]">
                      {po.supplierName} · Purchased {po.purchaseDate}
                      {po.notes ? ` · ${po.notes}` : ''}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-base font-bold text-[#062C22]">
                    {formatMMK(po.totalAmount)}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="text-[#6A837A] border-b border-[#EEF2F0]">
                        <th className="py-1.5 pr-3">Product</th>
                        <th className="py-1.5 pr-3">Batch / Expiry</th>
                        <th className="py-1.5 pr-3 text-right">Qty</th>
                        <th className="py-1.5 pr-3 text-right">Purchase Cost</th>
                        <th className="py-1.5 pr-3 text-right">Avg Cost Change</th>
                        <th className="py-1.5 text-right">New Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F4F7F5]">
                      {po.items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2 pr-3 font-medium text-[#11241E]">{it.productName}</td>
                          <td className="py-2 pr-3 font-mono text-[#5A7269]">
                            {it.batchNumber}{it.expiryDate ? ` · ${it.expiryDate}` : ''}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">{it.quantity}</td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums">
                            {formatMMK(it.unitCost)}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-[#4C665C]">
                            {formatMMK(it.previousAvgCost)} → <strong>{formatMMK(it.newAvgCost)}</strong>
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums font-semibold text-[#047857]">
                            {formatMMK(it.newSellingPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: SUPPLIERS */}
      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-[#E2E8E5] rounded-xl p-12 text-center text-sm text-[#6A837A]">
              No suppliers added yet.
            </div>
          ) : (
            suppliers.map((sup) => (
              <div key={sup.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-display font-bold text-sm text-[#0B2A21]">
                    <Building2 className="w-4 h-4 text-[#047857] shrink-0" />
                    <span>{sup.name}</span>
                  </div>
                  {canRecord && (
                    <button
                      type="button"
                      onClick={() => setSupplierModal(sup)}
                      className="text-xs font-medium text-[#047857] hover:underline shrink-0"
                    >
                      Edit
                    </button>
                  )}
                </div>
                <div className="font-mono text-xs text-[#4C665C]">{sup.phone}</div>
                <div className="text-xs text-[#6A837A]">{sup.address}</div>
                {sup.contactPerson && (
                  <div className="text-xs text-[#5A7269] pt-1">Contact: {sup.contactPerson}</div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Supplier Add/Edit Modal */}
      {supplierModal && (
        <SupplierModal
          supplier={supplierModal === 'new' ? null : supplierModal}
          onClose={() => setSupplierModal(null)}
          onSave={(payload) => {
            onSaveSupplier(payload);
            setSupplierModal(null);
          }}
        />
      )}
    </div>
  );
}

function SupplierModal({
  supplier,
  onClose,
  onSave,
}: {
  supplier: Supplier | null;
  onClose: () => void;
  onSave: (payload: Omit<Supplier, 'id' | 'createdAt'> & { id?: string }) => void;
}) {
  const [name, setName] = useState(supplier?.name ?? '');
  const [phone, setPhone] = useState(supplier?.phone ?? '');
  const [address, setAddress] = useState(supplier?.address ?? '');
  const [contactPerson, setContactPerson] = useState(supplier?.contactPerson ?? '');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSave({ id: supplier?.id, name: name.trim(), phone: phone.trim(), address: address.trim(), contactPerson: contactPerson.trim() });
        }}
        className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
          <h2 className="font-display font-bold text-base text-[#0B2A21]">
            {supplier ? 'Edit Supplier' : 'Add Supplier'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close supplier modal" className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <div>
            <label htmlFor="sup-name" className="block text-xs font-medium text-[#4C665C] mb-1">Supplier Name *</label>
            <input id="sup-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="sup-phone" className="block text-xs font-medium text-[#4C665C] mb-1">Phone</label>
            <input id="sup-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono" />
          </div>
          <div>
            <label htmlFor="sup-contact" className="block text-xs font-medium text-[#4C665C] mb-1">Contact Person</label>
            <input id="sup-contact" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="sup-addr" className="block text-xs font-medium text-[#4C665C] mb-1">Address</label>
            <input id="sup-addr" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
        </div>
        <div className="px-5 py-4 border-t border-[#E2E8E5] flex justify-end gap-2 bg-[#FAFBFB]">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium">Cancel</button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold">Save Supplier</button>
        </div>
      </form>
    </div>
  );
}
