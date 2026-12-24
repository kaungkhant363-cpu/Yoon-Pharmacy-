import React, { useMemo, useState } from 'react';
import { Plus, Search, Truck, Phone, MapPin, X, ChevronDown, ChevronUp } from 'lucide-react';
import type { CreditRecord, Customer, DeliveryMethod, SaleRecord } from '../types/pharmacy';
import { formatMMK } from '../utils/calculations';

interface CustomersViewProps {
  customers: Customer[];
  sales: SaleRecord[];
  credits: CreditRecord[];
  onSaveCustomer: (customer: Omit<Customer, 'id' | 'createdAt'> & { id?: string }) => void;
}

export function CustomersView({ customers, sales, credits, onSaveCustomer }: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);

  const enriched = useMemo(() => {
    return customers.map((c) => {
      const custSales = sales.filter((s) => s.customerId === c.id);
      const custCredits = credits.filter((cr) => cr.customerId === c.id);
      const totalPurchases = custSales.reduce((s, r) => s + r.totalAmount, 0);
      const totalCredit = custCredits.reduce((s, r) => s + r.totalAmount, 0);
      const outstandingBalance = custCredits.reduce((s, r) => s + r.remainingBalance, 0);
      const payments = custCredits.flatMap((cr) => cr.payments).sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
      return {
        customer: c,
        sales: custSales,
        payments,
        totalPurchases,
        totalCredit,
        outstandingBalance,
      };
    });
  }, [customers, sales, credits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ customer }) => {
      if (deliveryFilter !== 'All' && customer.deliveryMethod !== deliveryFilter) return false;
      if (!q) return true;
      return (
        customer.name.toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q) ||
        customer.deliveryAddress.toLowerCase().includes(q)
      );
    });
  }, [enriched, search, deliveryFilter]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6A837A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search customers"
              placeholder="Search customer name, phone, or delivery..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#CBD5D0] text-sm focus:outline-none focus:ring-2 focus:ring-[#047857]/30"
            />
          </div>

          <select
            aria-label="Filter by delivery method"
            value={deliveryFilter}
            onChange={(e) => setDeliveryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium bg-white"
          >
            <option value="All">All Delivery Methods</option>
            <option value="Bus Gate">Bus Gate</option>
            <option value="Ninja Van">Ninja Van</option>
            <option value="Royal Express">Royal Express</option>
            <option value="Other">Other / Custom</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setEditing('new')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold whitespace-nowrap min-h-[40px]"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Customer Profile List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-12 text-center text-sm text-[#6A837A]">
            No customer profiles match your filter.
          </div>
        ) : (
          filtered.map(({ customer, sales: custSales, payments, totalPurchases, totalCredit, outstandingBalance }) => {
            const isOpen = expandedId === customer.id;
            const deliveryText =
              customer.deliveryMethod === 'Other' && customer.deliveryCustom
                ? customer.deliveryCustom
                : customer.deliveryMethod;

            return (
              <div key={customer.id} className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h2 className="font-display font-bold text-base text-[#0B2A21]">
                        {customer.name}
                      </h2>
                      <span className="text-xs text-[#6A837A] font-mono inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {customer.phone || 'No phone'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A7269]">
                      <span className="inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-[#047857]" />
                        {deliveryText}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#9E771E]" />
                        {customer.deliveryAddress || customer.address || 'No delivery address'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 shrink-0">
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-[#6A837A]">Total Purchases</div>
                      <div className="font-mono tabular-nums text-sm font-bold text-[#062C22]">
                        {formatMMK(totalPurchases)}
                      </div>
                    </div>
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-[#6A837A]">Total Credit</div>
                      <div className="font-mono tabular-nums text-sm font-semibold text-[#4C665C]">
                        {formatMMK(totalCredit)}
                      </div>
                    </div>
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-[#6A837A]">Outstanding</div>
                      <div
                        className={`font-mono tabular-nums text-sm font-bold ${
                          outstandingBalance > 0 ? 'text-[#B91C1C]' : 'text-[#047857]'
                        }`}
                      >
                        {formatMMK(outstandingBalance)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(customer)}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5D0] text-xs font-medium hover:bg-[#F1F5F3]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : customer.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F1F5F3] hover:bg-[#E5ECE9] text-xs font-semibold text-[#0B2A21]"
                      >
                        History
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-[#E2E8E5] bg-[#FAFBFB] p-5 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                    <div>
                      <h3 className="font-semibold text-[#0B2A21] mb-2">
                        Purchase History ({custSales.length})
                      </h3>
                      {custSales.length === 0 ? (
                        <div className="text-[#6A837A]">No purchases recorded yet.</div>
                      ) : (
                        <div className="divide-y divide-[#E5ECE9]">
                          {custSales.map((s) => (
                            <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-mono font-semibold text-[#11241E]">{s.receiptNumber}</div>
                                <div className="text-[#6A837A]">
                                  {s.saleDate} · {s.paymentMethod === 'kbzpay' ? 'KBZPay' : s.paymentMethod}
                                </div>
                              </div>
                              <div className="text-right font-mono tabular-nums">
                                <div className="font-semibold">{formatMMK(s.totalAmount)}</div>
                                {s.remainingBalance > 0 && (
                                  <div className="text-[#B91C1C]">Due: {formatMMK(s.remainingBalance)}</div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="font-semibold text-[#0B2A21] mb-2">
                        Payment History ({payments.length})
                      </h3>
                      {payments.length === 0 ? (
                        <div className="text-[#6A837A]">No credit installment payments yet.</div>
                      ) : (
                        <div className="divide-y divide-[#E5ECE9]">
                          {payments.map((p) => (
                            <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-mono text-[#11241E]">{p.paymentDate}</div>
                                <div className="text-[#6A837A]">
                                  {p.method === 'kbzpay' ? 'KBZPay' : 'Cash'}
                                  {p.reference ? ` · ${p.reference}` : ''}
                                </div>
                              </div>
                              <div className="font-mono tabular-nums font-semibold text-[#047857]">
                                {formatMMK(p.amount)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add/Edit Customer Modal */}
      {editing && (
        <CustomerModal
          customer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(payload) => {
            onSaveCustomer(payload);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function CustomerModal({
  customer,
  onClose,
  onSave,
}: {
  customer: Customer | null;
  onClose: () => void;
  onSave: (payload: Omit<Customer, 'id' | 'createdAt'> & { id?: string }) => void;
}) {
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [address, setAddress] = useState(customer?.address ?? '');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(customer?.deliveryMethod ?? 'Bus Gate');
  const [deliveryCustom, setDeliveryCustom] = useState(customer?.deliveryCustom ?? '');
  const [deliveryAddress, setDeliveryAddress] = useState(customer?.deliveryAddress ?? '');
  const [notes, setNotes] = useState(customer?.notes ?? '');

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSave({
            id: customer?.id,
            name: name.trim(),
            phone: phone.trim(),
            address: address.trim(),
            deliveryMethod,
            deliveryCustom: deliveryMethod === 'Other' ? deliveryCustom.trim() : undefined,
            deliveryAddress: deliveryAddress.trim(),
            notes: notes.trim(),
          });
        }}
        className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-lg overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
          <h2 className="font-display font-bold text-base text-[#0B2A21]">
            {customer ? 'Edit Customer Profile' : 'Add Customer Profile'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close customer modal" className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          <div>
            <label htmlFor="cu-name" className="block text-xs font-medium text-[#4C665C] mb-1">Customer / Clinic Name *</label>
            <input id="cu-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="cu-phone" className="block text-xs font-medium text-[#4C665C] mb-1">Phone Number</label>
            <input id="cu-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cu-addr" className="block text-xs font-medium text-[#4C665C] mb-1">Customer Address</label>
            <input id="cu-addr" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div>
            <label htmlFor="cu-method" className="block text-xs font-medium text-[#4C665C] mb-1">Delivery Method</label>
            <select
              id="cu-method"
              value={deliveryMethod}
              onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
              className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white"
            >
              <option value="Bus Gate">Bus Gate</option>
              <option value="Ninja Van">Ninja Van</option>
              <option value="Royal Express">Royal Express</option>
              <option value="Other">Other / Custom</option>
            </select>
          </div>
          {deliveryMethod === 'Other' ? (
            <div>
              <label htmlFor="cu-custom" className="block text-xs font-medium text-[#4C665C] mb-1">Custom Carrier</label>
              <input id="cu-custom" value={deliveryCustom} onChange={(e) => setDeliveryCustom(e.target.value)} placeholder="e.g. Store Rider" className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
            </div>
          ) : (
            <div />
          )}
          <div className="sm:col-span-2">
            <label htmlFor="cu-deliv-addr" className="block text-xs font-medium text-[#4C665C] mb-1">Delivery Address / Gate</label>
            <input id="cu-deliv-addr" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cu-notes" className="block text-xs font-medium text-[#4C665C] mb-1">Notes</label>
            <input id="cu-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E2E8E5] flex justify-end gap-2 bg-[#FAFBFB]">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium">Cancel</button>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold">Save Customer</button>
        </div>
      </form>
    </div>
  );
}
