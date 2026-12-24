import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Wallet, X } from 'lucide-react';
import type { CreditRecord, NotificationSettings } from '../types/pharmacy';
import {
  calculateCreditStatus,
  diffDaysISO,
  formatMMK,
  getTodayISO,
} from '../utils/calculations';

interface CreditsViewProps {
  credits: CreditRecord[];
  settings: NotificationSettings;
  onRecordPayment: (input: {
    creditRecordId: string;
    amount: number;
    method: 'cash' | 'kbzpay';
    paymentDate: string;
    reference?: string;
    notes?: string;
  }) => void;
  onUpdateSettings: (patch: Partial<NotificationSettings>) => void;
}

export function CreditsView({
  credits,
  settings,
  onRecordPayment,
  onUpdateSettings,
}: CreditsViewProps) {
  const today = getTodayISO();
  const [filter, setFilter] = useState<'all_open' | 'overdue' | 'due_soon' | 'settled'>('all_open');
  const [payingCredit, setPayingCredit] = useState<CreditRecord | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const annotated = useMemo(() => {
    return credits
      .map((c) => ({
        credit: c,
        status: calculateCreditStatus(c, today, settings.upcomingDueDays),
        daysDelta: diffDaysISO(c.dueDate, today),
      }))
      .sort((a, b) => {
        const order = { overdue: 0, due_soon: 1, active: 2, settled: 3 };
        return order[a.status] - order[b.status] || a.credit.dueDate.localeCompare(b.credit.dueDate);
      });
  }, [credits, today, settings.upcomingDueDays]);

  const overdueItems = annotated.filter((a) => a.status === 'overdue');
  const dueSoonItems = annotated.filter((a) => a.status === 'due_soon');
  const openItems = annotated.filter((a) => a.status !== 'settled');

  const totalOutstanding = openItems.reduce((s, a) => s + a.credit.remainingBalance, 0);
  const totalOverdue = overdueItems.reduce((s, a) => s + a.credit.remainingBalance, 0);
  const totalCollected = credits.reduce((s, c) => s + c.paidAmount, 0);

  const visibleList = annotated.filter((item) => {
    if (filter === 'all_open') return item.status !== 'settled';
    return item.status === filter;
  });

  return (
    <div className="space-y-5">
      {/* Outstanding Balance Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <div className="text-xs font-medium text-[#5A7269]">Total Outstanding Balance</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#062C22] mt-2">
            {formatMMK(totalOutstanding)}
          </div>
          <div className="text-xs text-[#6A837A] mt-1">{openItems.length} open credit invoices</div>
        </div>

        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-5">
          <div className="text-xs font-medium text-[#991B1B] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            Persistent Overdue Debt
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#B91C1C] mt-2">
            {formatMMK(totalOverdue)}
          </div>
          <div className="text-xs text-[#991B1B] mt-1">
            {overdueItems.length} overdue · Cannot dismiss until paid in full
          </div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <div className="text-xs font-medium text-[#5A7269]">Collected Payments</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#047857] mt-2">
            {formatMMK(totalCollected)}
          </div>
          <div className="text-xs text-[#6A837A] mt-1">
            {dueSoonItems.length} due within {settings.upcomingDueDays} day{settings.upcomingDueDays === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Filter Bar + Reminder Preferences */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 bg-[#F1F5F3] p-1 rounded-lg">
          {(
            [
              { id: 'all_open', label: `All Open (${openItems.length})` },
              { id: 'overdue', label: `Overdue (${overdueItems.length})` },
              { id: 'due_soon', label: `Due Soon (${dueSoonItems.length})` },
              { id: 'settled', label: 'Settled' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === t.id
                  ? 'bg-white text-[#0B2A21] shadow-xs'
                  : 'text-[#4C665C] hover:text-[#0B2A21]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4C665C]">
          <label className="inline-flex items-center gap-1.5">
            Remind
            <select
              value={settings.upcomingDueDays}
              onChange={(e) => onUpdateSettings({ upcomingDueDays: Number(e.target.value) })}
              className="px-2 py-1 rounded border border-[#CBD5D0] bg-white font-mono"
            >
              <option value={1}>1d</option>
              <option value={3}>3d</option>
              <option value={5}>5d</option>
              <option value={7}>7d</option>
            </select>
            before due
          </label>

          <label className="inline-flex items-center gap-1.5">
            Frequency
            <select
              value={settings.reminderFrequency}
              onChange={(e) =>
                onUpdateSettings({
                  reminderFrequency: e.target.value as NotificationSettings['reminderFrequency'],
                })
              }
              className="px-2 py-1 rounded border border-[#CBD5D0] bg-white"
            >
              <option value="daily">Daily</option>
              <option value="every_2_days">Every 2 days</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        </div>
      </div>

      {/* Credit Customer Ledger */}
      <div className="space-y-3">
        {visibleList.length === 0 ? (
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-12 text-center text-sm text-[#6A837A]">
            No credit records in this view.
          </div>
        ) : (
          visibleList.map(({ credit, status, daysDelta }) => {
            const isOpen = expandedId === credit.id;
            const statusText =
              status === 'overdue'
                ? `Overdue by ${Math.abs(daysDelta)} day${Math.abs(daysDelta) === 1 ? '' : 's'}`
                : status === 'due_soon'
                ? `Due in ${daysDelta} day${daysDelta === 1 ? '' : 's'}`
                : status === 'settled'
                ? 'Settled in full'
                : `Due in ${daysDelta} days`;

            return (
              <div
                key={credit.id}
                className={`bg-white border rounded-xl overflow-hidden ${
                  status === 'overdue' ? 'border-[#FECACA]' : 'border-[#E2E8E5]'
                }`}
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-base text-[#0B2A21]">
                        {credit.customerName}
                      </h3>
                      <span className="font-mono text-xs text-[#6A837A]">
                        · {credit.receiptNumber}
                      </span>
                    </div>
                    <div className="text-xs text-[#5A7269] flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span>Sale {credit.saleDate} ({credit.creditDays}d terms)</span>
                      <span className="font-mono">Due {credit.dueDate}</span>
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${
                          status === 'overdue'
                            ? 'text-[#B91C1C]'
                            : status === 'due_soon'
                            ? 'text-[#B45309]'
                            : status === 'settled'
                            ? 'text-[#047857]'
                            : 'text-[#4C665C]'
                        }`}
                      >
                        {status === 'settled' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : status === 'overdue' ? (
                          <AlertCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {statusText}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 shrink-0">
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-[#6A837A]">Total / Paid</div>
                      <div className="font-mono tabular-nums text-xs text-[#4C665C]">
                        {formatMMK(credit.totalAmount)} / {formatMMK(credit.paidAmount)}
                      </div>
                    </div>
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-[#6A837A]">Remaining</div>
                      <div
                        className={`font-mono tabular-nums text-base font-bold ${
                          credit.remainingBalance > 0 ? 'text-[#B91C1C]' : 'text-[#047857]'
                        }`}
                      >
                        {formatMMK(credit.remainingBalance)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {credit.payments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : credit.id)}
                          className="px-3 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium hover:bg-[#F1F5F3]"
                        >
                          {isOpen ? 'Hide Log' : `Payments (${credit.payments.length})`}
                        </button>
                      )}
                      {credit.remainingBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => setPayingCredit(credit)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold min-h-[38px]"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          Record Payment
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {isOpen && credit.payments.length > 0 && (
                  <div className="border-t border-[#E2E8E5] bg-[#FAFBFB] px-5 py-3 divide-y divide-[#E5ECE9] text-xs">
                    {credit.payments.map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-medium">{p.paymentDate}</span>
                          <span className="text-[#6A837A]">
                            {' '}· {p.method === 'kbzpay' ? 'KBZPay' : 'Cash'}
                            {p.reference ? ` · Ref: ${p.reference}` : ''}
                            {p.notes ? ` · ${p.notes}` : ''}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[#047857]">
                          +{formatMMK(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Partial / Full Payment Modal */}
      {payingCredit && (
        <PaymentModal
          credit={payingCredit}
          onClose={() => setPayingCredit(null)}
          onConfirm={(payload) => {
            onRecordPayment(payload);
            setPayingCredit(null);
          }}
        />
      )}
    </div>
  );
}

function PaymentModal({
  credit,
  onClose,
  onConfirm,
}: {
  credit: CreditRecord;
  onClose: () => void;
  onConfirm: (input: {
    creditRecordId: string;
    amount: number;
    method: 'cash' | 'kbzpay';
    paymentDate: string;
    reference?: string;
    notes?: string;
  }) => void;
}) {
  const [amount, setAmount] = useState(String(credit.remainingBalance));
  const [method, setMethod] = useState<'cash' | 'kbzpay'>('cash');
  const [paymentDate, setPaymentDate] = useState(getTodayISO());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const numericAmount = Math.min(credit.remainingBalance, Math.max(0, Number(amount) || 0));
  const projectedBalance = Math.max(0, credit.remainingBalance - numericAmount);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (numericAmount <= 0) return;
          onConfirm({
            creditRecordId: credit.id,
            amount: numericAmount,
            method,
            paymentDate,
            reference,
            notes,
          });
        }}
        className="bg-white rounded-2xl border border-[#D9E2DE] w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between bg-[#FAFBFB]">
          <h2 className="font-display font-bold text-base text-[#0B2A21]">
            Settle Credit — {credit.receiptNumber}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close payment modal" className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="bg-[#F6F8F7] rounded-lg p-3 flex justify-between items-center text-xs">
            <span className="text-[#4C665C]">{credit.customerName}</span>
            <span className="font-mono font-bold text-[#B91C1C]">
              Balance: {formatMMK(credit.remainingBalance)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pay-amount" className="block text-xs font-medium text-[#4C665C] mb-1">
                Payment Amount (MMK)
              </label>
              <input
                id="pay-amount"
                type="number"
                min={1}
                max={credit.remainingBalance}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="pay-method" className="block text-xs font-medium text-[#4C665C] mb-1">
                Method
              </label>
              <select
                id="pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as 'cash' | 'kbzpay')}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white"
              >
                <option value="cash">Cash</option>
                <option value="kbzpay">KBZPay</option>
              </select>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAmount(String(Math.round(credit.remainingBalance / 2)))}
              className="px-2.5 py-1 rounded border border-[#CBD5D0] text-[11px] font-medium hover:bg-[#F1F5F3]"
            >
              50% Partial
            </button>
            <button
              type="button"
              onClick={() => setAmount(String(credit.remainingBalance))}
              className="px-2.5 py-1 rounded border border-[#CBD5D0] text-[11px] font-medium hover:bg-[#F1F5F3]"
            >
              Pay Full Balance
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pay-date" className="block text-xs font-medium text-[#4C665C] mb-1">
                Payment Date
              </label>
              <input
                id="pay-date"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="pay-ref" className="block text-xs font-medium text-[#4C665C] mb-1">
                KBZPay / Ref No
              </label>
              <input
                id="pay-ref"
                type="text"
                placeholder="Optional"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pay-notes" className="block text-xs font-medium text-[#4C665C] mb-1">Note</label>
            <input id="pay-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional payment note" className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0]" />
          </div>

          <div className="text-xs flex justify-between pt-2 border-t border-[#E2E8E5]">
            <span className="text-[#5A7269]">After Payment</span>
            <span
              className={`font-mono font-bold ${
                projectedBalance === 0 ? 'text-[#047857]' : 'text-[#B45309]'
              }`}
            >
              {projectedBalance === 0
                ? 'Fully Settled (Debt Cleared)'
                : `Remaining: ${formatMMK(projectedBalance)}`}
            </span>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E2E8E5] flex justify-end gap-2 bg-[#FAFBFB]">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium">Cancel</button>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold">
            Confirm Payment
          </button>
        </div>
      </form>
    </div>
  );
}
