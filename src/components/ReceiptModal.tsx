import { Printer, X, CheckCircle2 } from 'lucide-react';
import type { SaleRecord, StoreProfile } from '../types/pharmacy';
import { formatMMK } from '../utils/calculations';

interface ReceiptModalProps {
  sale: SaleRecord;
  storeProfile: StoreProfile;
  onClose: () => void;
}

export function ReceiptModal({ sale, storeProfile, onClose }: ReceiptModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#F6F8F7]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#047857]" />
            <h2 id="receipt-modal-title" className="font-display font-bold text-base text-[#0B2A21]">
              Sale Receipt
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="w-9 h-9 rounded-lg hover:bg-[#E5ECE9] flex items-center justify-center text-[#4C665C]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#FAFBFB]">
          <div
            id="printable-receipt"
            className="bg-white border border-[#E2E8E5] rounded-xl p-5 text-[#11241E] space-y-4"
          >
            <div className="text-center border-b border-dashed border-[#CBD5D0] pb-4">
              <div className="font-display font-extrabold text-lg text-[#062C22]">
                {storeProfile.name}
              </div>
              <div className="text-xs text-[#4C665C]">{storeProfile.subtitle}</div>
              {storeProfile.address && (
                <div className="text-xs text-[#5A7269] mt-1">{storeProfile.address}</div>
              )}
              {storeProfile.phone && (
                <div className="font-mono text-xs text-[#5A7269] mt-0.5">
                  Tel: {storeProfile.phone}
                </div>
              )}
            </div>

            <div className="text-xs space-y-1.5 border-b border-dashed border-[#CBD5D0] pb-3">
              <div className="flex justify-between gap-2">
                <span className="text-[#5A7269]">Receipt No</span>
                <span className="font-mono font-semibold">{sale.receiptNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5A7269]">Date</span>
                <span className="font-mono">{sale.saleDate}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5A7269]">Customer</span>
                <span className="font-medium text-right">{sale.customerName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5A7269]">Payment</span>
                <span className="font-semibold uppercase">
                  {sale.paymentMethod === 'kbzpay' ? 'KBZPay' : sale.paymentMethod}
                </span>
              </div>
              {sale.paymentMethod === 'credit' && sale.dueDate && (
                <div className="flex justify-between gap-2 text-[#B45309]">
                  <span>Due Date ({sale.creditDays} days)</span>
                  <span className="font-mono font-semibold">{sale.dueDate}</span>
                </div>
              )}
            </div>

            {/* Line Items */}
            <div className="space-y-2.5 border-b border-dashed border-[#CBD5D0] pb-3">
              {sale.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="text-xs">
                  <div className="flex justify-between gap-2 font-medium">
                    <span className="truncate">{item.productName}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatMMK(item.lineTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#5A7269] mt-0.5">
                    <span className="font-mono tabular-nums">
                      {item.quantity} {item.unitLabel} × {formatMMK(item.unitPrice)}
                    </span>
                    {item.lineDiscount > 0 && (
                      <span className="font-mono">-{formatMMK(item.lineDiscount)}</span>
                    )}
                  </div>
                  {item.batchAllocations.length > 0 && (
                    <div className="text-[10px] text-[#6A837A] font-mono mt-0.5">
                      FEFO: {item.batchAllocations.map((b) => `${b.batchNumber}${b.expiryDate ? ` (${b.expiryDate})` : ''}`).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="text-xs space-y-1.5">
              <div className="flex justify-between text-[#4C665C]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatMMK(sale.subtotal)}</span>
              </div>
              {sale.invoiceDiscount > 0 && (
                <div className="flex justify-between text-[#B45309]">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">-{formatMMK(sale.invoiceDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[#062C22] pt-1 border-t border-[#E2E8E5]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatMMK(sale.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[#4C665C] pt-1">
                <span>Paid Now</span>
                <span className="font-mono tabular-nums">{formatMMK(sale.amountPaidNow)}</span>
              </div>
              {sale.remainingBalance > 0 && (
                <div className="flex justify-between font-semibold text-[#B91C1C]">
                  <span>Credit Balance</span>
                  <span className="font-mono tabular-nums">{formatMMK(sale.remainingBalance)}</span>
                </div>
              )}
            </div>

            <div className="pt-3 text-center text-[11px] text-[#6A837A] border-t border-dashed border-[#CBD5D0]">
              {storeProfile.receiptFooter}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-[#E2E8E5] bg-white flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold transition-colors min-h-[44px]"
          >
            <Printer className="w-4 h-4" />
            Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-[#CBD5D0] hover:bg-[#F1F5F3] text-[#11241E] text-sm font-medium transition-colors min-h-[44px]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
