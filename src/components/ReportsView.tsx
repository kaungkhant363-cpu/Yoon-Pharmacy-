import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2, Lock } from 'lucide-react';
import type { ExpenseRecord, PharmacyState, ReportPeriod } from '../types/pharmacy';
import {
  buildTopSellingReport,
  classifyExpiryStatus,
  computeFinancialSummary,
  diffDaysISO,
  formatMMK,
  getDateRangeForPeriod,
  getTodayISO,
} from '../utils/calculations';

interface ReportsViewProps {
  state: PharmacyState;
  canViewProfit: boolean;
  onAddExpense: (expense: Omit<ExpenseRecord, 'id' | 'createdAt'>) => void;
  onDeleteExpense: (expenseId: string) => void;
}

export function ReportsView({
  state,
  canViewProfit,
  onAddExpense,
  onDeleteExpense,
}: ReportsViewProps) {
  const today = getTodayISO();
  const [subTab, setSubTab] = useState<'top_selling' | 'financial' | 'valuation' | 'expiry'>('top_selling');
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [customStart, setCustomStart] = useState(getDateRangeForPeriod('monthly', today).start);
  const [customEnd, setCustomEnd] = useState(today);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  // Expense quick form
  const [expCategory, setExpCategory] = useState('Utilities');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const range = useMemo(
    () => getDateRangeForPeriod(period, today, customStart, customEnd),
    [period, today, customStart, customEnd]
  );

  const topSelling = useMemo(
    () => buildTopSellingReport(state.sales, state.products, range, 20),
    [state.sales, state.products, range]
  );

  const financial = useMemo(
    () => computeFinancialSummary(state.sales, state.products, state.expenses, state.credits, range),
    [state.sales, state.products, state.expenses, state.credits, range]
  );

  const periodExpenses = useMemo(
    () => state.expenses.filter((e) => e.date >= range.start && e.date <= range.end),
    [state.expenses, range]
  );

  const expiryRows = useMemo(() => {
    return state.products
      .flatMap((p) =>
        p.batches
          .filter((b) => b.quantity > 0 && b.expiryDate)
          .map((b) => ({
            id: `${p.id}-${b.id}`,
            productName: p.name,
            genericName: p.genericName,
            batchNumber: b.batchNumber,
            expiryDate: b.expiryDate,
            daysLeft: diffDaysISO(b.expiryDate, today),
            quantity: b.quantity,
            unit: p.unit,
            valuation: Math.round(b.quantity * p.updatedAverageCost),
            status: classifyExpiryStatus(b.expiryDate, today),
          }))
      )
      .filter((r) => r.status !== 'healthy' && r.status !== 'none')
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [state.products, today]);

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(expAmount) || 0);
    if (amt <= 0 || !expDesc.trim()) return;
    onAddExpense({
      date: today,
      category: expCategory,
      description: expDesc.trim(),
      amount: amt,
    });
    setExpDesc('');
    setExpAmount('');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Date Filter */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-1 bg-[#F1F5F3] p-1 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'top_selling', label: 'Top 20 Medicines' },
              { id: 'financial', label: 'Profit & Sales' },
              { id: 'valuation', label: 'Stock Valuation' },
              { id: 'expiry', label: `Expiry Alerts (${expiryRows.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? 'bg-white text-[#0B2A21] shadow-xs'
                  : 'text-[#4C665C] hover:text-[#0B2A21]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(subTab === 'top_selling' || subTab === 'financial') && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(['daily', 'weekly', 'monthly', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg border font-medium capitalize transition-colors ${
                  period === p
                    ? 'bg-[#062C22] text-[#F5DE93] border-[#062C22]'
                    : 'bg-white text-[#4C665C] border-[#CBD5D0] hover:bg-[#F1F5F3]'
                }`}
              >
                {p}
              </button>
            ))}

            {period === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Start date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2 py-1 rounded border border-[#CBD5D0] font-mono text-xs"
                />
                <span className="text-[#6A837A]">to</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2 py-1 rounded border border-[#CBD5D0] font-mono text-xs"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* TOP 1-20 SELLING MEDICINES */}
      {subTab === 'top_selling' && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8E5] bg-[#FAFBFB] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-[#0B2A21]">
              Top Selling Medicines (1–20)
            </h2>
            <span className="font-mono text-xs text-[#6A837A]">
              {range.start} → {range.end}
            </span>
          </div>

          {topSelling.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6A837A]">
              No sales recorded during this date range.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {topSelling.map((entry, idx) => {
                const isOpen = expandedProductId === entry.productId;
                return (
                  <div key={entry.productId}>
                    <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFBFB]">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-xs font-bold text-[#9E771E] w-6 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[#0B2A21] truncate">
                            {entry.productName}
                          </div>
                          <div className="text-xs text-[#6A837A]">
                            {entry.genericName} · {entry.quantitySold} {entry.unit} sold · {entry.customerCount} customer{entry.customerCount === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <div className="text-right">
                          <div className="font-mono tabular-nums text-sm font-bold text-[#062C22]">
                            {formatMMK(entry.totalSales)}
                          </div>
                          {canViewProfit && (
                            <div className="font-mono tabular-nums text-[11px] text-[#047857]">
                              Profit: {formatMMK(entry.totalProfit)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProductId(isOpen ? null : entry.productId)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1F5F3] hover:bg-[#E5ECE9] text-xs font-medium text-[#0B2A21]"
                        >
                          Buyers
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 bg-[#FAFBFB] pl-14 text-xs">
                        <div className="divide-y divide-[#E5ECE9] border border-[#E2E8E5] rounded-lg bg-white overflow-hidden">
                          {entry.customers.map((cust) => (
                            <div
                              key={cust.customerId || cust.customerName}
                              className="px-4 py-2 flex items-center justify-between gap-2"
                            >
                              <span className="font-medium text-[#11241E]">
                                {cust.customerName}
                              </span>
                              <span className="font-mono tabular-nums text-[#4C665C]">
                                {cust.quantityPrimary} {entry.unit} · {formatMMK(cust.totalSales)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FINANCIAL SUMMARY & EXPENSES */}
      {subTab === 'financial' && (
        canViewProfit ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <div className="text-xs text-[#5A7269]">Total Sales ({financial.invoiceCount} inv)</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#062C22] mt-1">
                  {formatMMK(financial.totalSales)}
                </div>
                <div className="text-[11px] text-[#6A837A] mt-1">
                  Cash {formatMMK(financial.cashSales)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <div className="text-xs text-[#5A7269]">Gross Profit (vs Avg Cost)</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#047857] mt-1">
                  {formatMMK(financial.grossProfit)}
                </div>
                <div className="text-[11px] text-[#6A837A] mt-1">
                  COGS {formatMMK(financial.totalCogs)}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <div className="text-xs text-[#5A7269]">Operating Expenses</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#B45309] mt-1">
                  {formatMMK(financial.totalExpenses)}
                </div>
                <div className="text-[11px] text-[#6A837A] mt-1">
                  {periodExpenses.length} recorded entr{periodExpenses.length === 1 ? 'y' : 'ies'}
                </div>
              </div>
              <div className="bg-[#062C22] text-white rounded-xl p-5">
                <div className="text-xs text-[#A9C4B9]">Net Profit</div>
                <div
                  className={`font-mono tabular-nums text-xl font-bold mt-1 ${
                    financial.netProfit < 0 ? 'text-[#FCA5A5]' : 'text-[#F5DE93]'
                  }`}
                >
                  {formatMMK(financial.netProfit)}
                </div>
                <div className="text-[11px] text-[#A9C4B9] mt-1">
                  KBZPay {formatMMK(financial.kbzPaySales)} · Credit {formatMMK(financial.creditSales)}
                </div>
              </div>
            </div>

            {/* Record Operating Expense */}
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-4">
              <h3 className="font-display font-bold text-sm text-[#0B2A21]">
                Operating Expenses ({range.start} → {range.end})
              </h3>
              <form onSubmit={handleExpenseSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-sm">
                <select
                  aria-label="Expense category"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="sm:col-span-3 px-3 py-2 rounded-lg border border-[#CBD5D0] bg-white"
                >
                  <option>Utilities</option>
                  <option>Delivery & Logistics</option>
                  <option>Rent</option>
                  <option>Salaries</option>
                  <option>Packaging</option>
                  <option>Other</option>
                </select>
                <input
                  type="text"
                  aria-label="Expense description"
                  placeholder="Expense description"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  required
                  className="sm:col-span-5 px-3 py-2 rounded-lg border border-[#CBD5D0]"
                />
                <input
                  type="number"
                  aria-label="Expense amount"
                  placeholder="Amount (MMK)"
                  min={1}
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  required
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </form>

              <div className="divide-y divide-[#EEF2F0] text-xs">
                {periodExpenses.length === 0 ? (
                  <div className="py-4 text-[#6A837A]">No expenses in this date range.</div>
                ) : (
                  periodExpenses.map((ex) => (
                    <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#11241E]">{ex.description}</span>
                        <span className="text-[#6A837A]"> · {ex.category} · {ex.date}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums font-semibold text-[#B45309]">
                          {formatMMK(ex.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(ex.id)}
                          aria-label={`Delete expense ${ex.description}`}
                          className="p-1 text-[#6A837A] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-12 text-center text-sm text-[#6A837A] flex flex-col items-center gap-2">
            <Lock className="w-5 h-5" />
            Profit & Net Margin reports are restricted to Owner and Pharmacist roles.
          </div>
        )
      )}

      {/* STOCK VALUATION AT WEIGHTED AVERAGE COST */}
      {subTab === 'valuation' && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8E5] bg-[#FAFBFB] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-[#0B2A21]">
                Inventory Valuation (Weighted Average Cost)
              </h2>
              <p className="text-xs text-[#6A837A]">
                All stock valued strictly using Updated Average Cost, never last purchase price.
              </p>
            </div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#062C22]">
              {formatMMK(financial.stockValuation)}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E2E8E5] text-xs font-semibold text-[#4C665C]">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Stock Qty</th>
                  <th className="py-3 px-4 text-right">Updated Avg Cost</th>
                  <th className="py-3 px-4 text-right">Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {state.products
                  .filter((p) => p.trackStock)
                  .map((p) => {
                    const val = Math.round(p.inStock * p.updatedAverageCost);
                    return (
                      <tr key={p.id} className="hover:bg-[#FAFBFB]">
                        <td className="py-2.5 px-4 font-medium text-[#0B2A21]">
                          {p.name} <span className="text-xs text-[#6A837A]">· {p.packageSpec}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {p.inStock} {p.unit}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4C665C]">
                          {formatMMK(p.updatedAverageCost)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#062C22]">
                          {formatMMK(val)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EXPIRY REPORT */}
      {subTab === 'expiry' && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8E5] bg-[#FAFBFB]">
            <h2 className="font-display font-bold text-base text-[#0B2A21]">
              Batch-Wise Expiry Report (Expired, 3-Month, 6-Month)
            </h2>
          </div>
          {expiryRows.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6A837A]">
              No batches are expired or approaching expiry within 6 months.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#E2E8E5] text-xs font-semibold text-[#4C665C]">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Batch</th>
                    <th className="py-3 px-4">Expiry Date</th>
                    <th className="py-3 px-4">Alert Window</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Stock Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {expiryRows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-3 px-4 font-medium text-[#0B2A21]">{row.productName}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#4C665C]">{row.batchNumber}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs">{row.expiryDate}</td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            row.status === 'expired'
                              ? 'text-[#B91C1C]'
                              : row.status === 'critical_3m'
                              ? 'text-[#B45309]'
                              : 'text-[#9E771E]'
                          }
                        >
                          {row.status === 'expired'
                            ? 'Expired · Sales Blocked'
                            : row.status === 'critical_3m'
                            ? `≤ 3 Months (${row.daysLeft}d)`
                            : `≤ 6 Months (${row.daysLeft}d)`}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.quantity} {row.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatMMK(row.valuation)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
