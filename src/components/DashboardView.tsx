import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ShoppingCart,
  Truck,
  Users,
  FileSpreadsheet,
} from 'lucide-react';
import type { AppSection, PharmacyState } from '../types/pharmacy';
import {
  buildTopSellingReport,
  calculateCreditStatus,
  classifyExpiryStatus,
  computeFinancialSummary,
  diffDaysISO,
  formatMMK,
  getDateRangeForPeriod,
  getTodayISO,
} from '../utils/calculations';

interface DashboardViewProps {
  state: PharmacyState;
  canViewProfit: boolean;
  onNavigate: (section: AppSection) => void;
}

export function DashboardView({ state, canViewProfit, onNavigate }: DashboardViewProps) {
  const today = getTodayISO();
  const todayRange = getDateRangeForPeriod('daily', today);
  const monthRange = getDateRangeForPeriod('monthly', today);

  const todayStats = computeFinancialSummary(
    state.sales,
    state.products,
    state.expenses,
    state.credits,
    todayRange
  );
  const monthStats = computeFinancialSummary(
    state.sales,
    state.products,
    state.expenses,
    state.credits,
    monthRange
  );

  // Persistent overdue & upcoming credit alerts
  const overdueCredits = state.credits
    .filter((c) => calculateCreditStatus(c, today, state.settings.upcomingDueDays) === 'overdue')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const dueSoonCredits = state.credits.filter(
    (c) => calculateCreditStatus(c, today, state.settings.upcomingDueDays) === 'due_soon'
  );

  const overdueTotal = overdueCredits.reduce((s, c) => s + c.remainingBalance, 0);

  // Batch-wise expiry alerts
  const expiryItems = state.products.flatMap((p) =>
    p.batches
      .filter((b) => b.quantity > 0 && b.expiryDate)
      .map((b) => ({
        productId: p.id,
        productName: p.name,
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate,
        quantity: b.quantity,
        unit: p.unit,
        status: classifyExpiryStatus(b.expiryDate, today),
      }))
      .filter((it) => it.status === 'expired' || it.status === 'critical_3m' || it.status === 'warning_6m')
  );
  expiryItems.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const expiredCount = expiryItems.filter((i) => i.status === 'expired').length;
  const critical3mCount = expiryItems.filter((i) => i.status === 'critical_3m').length;
  const warning6mCount = expiryItems.filter((i) => i.status === 'warning_6m').length;

  // Last 7 days bar chart data
  const chartDays = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(`${today}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - (6 - i));
    const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    const label = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const daySales = state.sales
      .filter((s) => s.saleDate === iso)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    return { iso, label, daySales };
  });
  const maxDaySales = Math.max(10000, ...chartDays.map((d) => d.daySales));

  const top5 = buildTopSellingReport(state.sales, state.products, monthRange, 5);

  return (
    <div className="space-y-6">
      {/* Persistent Overdue Credit Alert Strip (Cannot be dismissed while balance > 0) */}
      {state.settings.enableOverdueBanner && overdueCredits.length > 0 && (
        <div
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-sm text-[#7F1D1D]">
                {overdueCredits.length} overdue credit invoice{overdueCredits.length > 1 ? 's' : ''} require settlement
              </div>
              <div className="text-xs text-[#991B1B] mt-0.5">
                Total overdue balance:{' '}
                <span className="font-mono tabular-nums font-semibold">{formatMMK(overdueTotal)}</span>
                {' · '}Overdue records stay active until paid in full.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('credits')}
            className="px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Settle Credits
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section aria-label="Key business metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="text-xs font-medium text-[#5A7269]">Today's Sales</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#062C22]">
            {formatMMK(todayStats.totalSales)}
          </div>
          <div className="text-xs text-[#6A837A]">
            {todayStats.invoiceCount} invoice{todayStats.invoiceCount === 1 ? '' : 's'}
            {' · '}Month: <span className="font-mono tabular-nums">{formatMMK(monthStats.totalSales)}</span>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="text-xs font-medium text-[#5A7269]">
            {canViewProfit ? 'Monthly Net Profit' : 'Monthly Cash & KBZPay'}
          </div>
          <div
            className={`font-mono tabular-nums text-2xl font-bold ${
              canViewProfit && monthStats.netProfit < 0 ? 'text-[#B91C1C]' : 'text-[#047857]'
            }`}
          >
            {canViewProfit
              ? formatMMK(monthStats.netProfit)
              : formatMMK(monthStats.cashSales + monthStats.kbzPaySales)}
          </div>
          <div className="text-xs text-[#6A837A]">
            {canViewProfit ? (
              <>
                Gross: <span className="font-mono tabular-nums">{formatMMK(monthStats.grossProfit)}</span>
                {' · '}Exp: <span className="font-mono tabular-nums">{formatMMK(monthStats.totalExpenses)}</span>
              </>
            ) : (
              'Profit figures restricted to Owner / Pharmacist'
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="text-xs font-medium text-[#5A7269]">Stock Valuation (Avg Cost)</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#0B2A21]">
            {formatMMK(monthStats.stockValuation)}
          </div>
          <div className="text-xs text-[#6A837A]">
            {state.products.length} products
            {' · '}{expiredCount > 0 ? `${expiredCount} expired ${expiredCount === 1 ? 'batch' : 'batches'}` : 'No expired stock'}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="text-xs font-medium text-[#5A7269]">Outstanding Credit</div>
          <div
            className={`font-mono tabular-nums text-2xl font-bold ${
              overdueCredits.length > 0 ? 'text-[#B91C1C]' : 'text-[#9E771E]'
            }`}
          >
            {formatMMK(monthStats.totalOutstandingCredit)}
          </div>
          <div className="text-xs text-[#6A837A]">
            {overdueCredits.length} overdue · {dueSoonCredits.length} due within {state.settings.upcomingDueDays}d
          </div>
        </div>
      </section>

      {/* Quick Action Bar */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Quick actions">
        <button
          type="button"
          onClick={() => onNavigate('pos')}
          className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-[#062C22] hover:bg-[#0A3C2F] text-white text-sm font-semibold transition-colors min-h-[52px]"
        >
          <span className="flex items-center gap-2.5 truncate">
            <ShoppingCart className="w-4 h-4 text-[#D9B450] shrink-0" />
            <span className="truncate">New POS Sale</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[#A9C4B9] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('purchases')}
          className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-white hover:bg-[#F1F5F3] border border-[#E2E8E5] text-[#0B2A21] text-sm font-semibold transition-colors min-h-[52px]"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Truck className="w-4 h-4 text-[#047857] shrink-0" />
            <span className="truncate">Receive Purchase</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[#84A79B] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-white hover:bg-[#F1F5F3] border border-[#E2E8E5] text-[#0B2A21] text-sm font-semibold transition-colors min-h-[52px]"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Users className="w-4 h-4 text-[#047857] shrink-0" />
            <span className="truncate">Customers</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[#84A79B] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-white hover:bg-[#F1F5F3] border border-[#E2E8E5] text-[#0B2A21] text-sm font-semibold transition-colors min-h-[52px]"
        >
          <span className="flex items-center gap-2.5 truncate">
            <FileSpreadsheet className="w-4 h-4 text-[#9E771E] shrink-0" />
            <span className="truncate">CSV & Backup</span>
          </span>
          <ArrowRight className="w-4 h-4 text-[#84A79B] shrink-0" />
        </button>
      </section>

      {/* Main 2-Column Analytical Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 7-Day Sales Revenue Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-baseline justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display font-bold text-base text-[#0B2A21]">
                7-Day Sales Trend
              </h2>
              <p className="text-xs text-[#6A837A] mt-0.5">
                Daily wholesale & retail turnover in MMK
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0"
            >
              View Reports
            </button>
          </div>

          <div className="flex items-end justify-between gap-2 sm:gap-4 h-48 pt-6">
            {chartDays.map((day) => {
              const heightPct = day.daySales > 0 ? Math.max(8, Math.round((day.daySales / maxDaySales) * 100)) : 3;
              const isToday = day.iso === today;
              return (
                <div key={day.iso} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="font-mono tabular-nums text-[10px] text-[#5A7269] truncate max-w-full">
                    {day.daySales > 0 ? `${Math.round(day.daySales / 1000)}k` : '0'}
                  </div>
                  <div className="w-full max-w-[44px] h-full flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        isToday ? 'bg-[#047857]' : day.daySales > 0 ? 'bg-[#0D4A3A]/75' : 'bg-[#E5ECE9]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                      title={`${day.iso}: ${formatMMK(day.daySales)}`}
                    />
                  </div>
                  <div
                    className={`text-[11px] font-medium ${
                      isToday ? 'text-[#047857] font-semibold' : 'text-[#6A837A]'
                    }`}
                  >
                    {day.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Expiry Alert Watchlist */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-[#0B2A21] flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#9E771E]" />
                Batch Expiry Watch
              </h2>
              <p className="text-xs text-[#6A837A] mt-0.5">
                {expiredCount} expired · {critical3mCount} within 3 mo · {warning6mCount} within 6 mo
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0"
            >
              Manage
            </button>
          </div>

          {expiryItems.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[#6A837A] py-8">
              All active batches expire beyond 6 months.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {expiryItems.slice(0, 5).map((item) => {
                const daysLeft = diffDaysISO(item.expiryDate, today);
                const statusLabel =
                  item.status === 'expired'
                    ? 'Expired (Blocked)'
                    : item.status === 'critical_3m'
                    ? `${daysLeft}d left`
                    : `${daysLeft}d left`;
                const statusColor =
                  item.status === 'expired'
                    ? 'text-[#B91C1C]'
                    : item.status === 'critical_3m'
                    ? 'text-[#B45309]'
                    : 'text-[#6A837A]';

                return (
                  <div
                    key={`${item.productId}-${item.batchNumber}`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#11241E] truncate">
                        {item.productName}
                      </div>
                      <div className="text-xs text-[#6A837A] font-mono">
                        {item.batchNumber} · {item.quantity} {item.unit}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-xs font-semibold text-[#11241E]">
                        {item.expiryDate}
                      </div>
                      <div className={`text-[11px] font-medium ${statusColor}`}>{statusLabel}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Split: Overdue Ledger + Top 5 Medicines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="font-display font-bold text-base text-[#0B2A21]">
              Overdue & Upcoming Credits
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('credits')}
              className="text-xs font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0"
            >
              Open Ledger
            </button>
          </div>

          {overdueCredits.length + dueSoonCredits.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#6A837A]">
              No overdue or upcoming credit balances right now.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {[...overdueCredits, ...dueSoonCredits].slice(0, 5).map((credit) => {
                const daysDelta = diffDaysISO(credit.dueDate, today);
                const isOverdue = daysDelta < 0;
                return (
                  <div key={credit.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#11241E] truncate">
                        {credit.customerName}
                      </div>
                      <div className="text-xs text-[#6A837A] font-mono">
                        {credit.receiptNumber} · Due {credit.dueDate}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono tabular-nums text-sm font-semibold text-[#11241E]">
                        {formatMMK(credit.remainingBalance)}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          isOverdue ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      >
                        {isOverdue ? `${Math.abs(daysDelta)}d overdue` : `Due in ${daysDelta}d`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="font-display font-bold text-base text-[#0B2A21]">
              Top Selling This Month
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0"
            >
              Top 20 Report
            </button>
          </div>

          {top5.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#6A837A]">
              No sales recorded yet this month.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {top5.map((entry, idx) => (
                <div key={entry.productId} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-bold text-[#9E771E] w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#11241E] truncate">
                        {entry.productName}
                      </div>
                      <div className="text-xs text-[#6A837A]">
                        {entry.quantitySold} {entry.unit} · {entry.customerCount} customer{entry.customerCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#062C22]">
                      {formatMMK(entry.totalSales)}
                    </div>
                    {canViewProfit && (
                      <div className="font-mono tabular-nums text-[11px] text-[#047857]">
                        +{formatMMK(entry.totalProfit)} profit
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
