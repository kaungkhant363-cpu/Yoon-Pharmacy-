import { useMemo, useState } from 'react';
import type { AppSection } from './types/pharmacy';
import { usePharmacyStore } from './store/usePharmacyStore';
import {
  calculateCreditStatus,
  classifyExpiryStatus,
  getTodayISO,
} from './utils/calculations';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { InventoryView } from './components/InventoryView';
import { PurchasesView } from './components/PurchasesView';
import { CustomersView } from './components/CustomersView';
import { CreditsView } from './components/CreditsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const store = usePharmacyStore();
  const today = getTodayISO();

  const overdueCount = useMemo(
    () =>
      store.state.credits.filter(
        (c) =>
          calculateCreditStatus(c, today, store.state.settings.upcomingDueDays) === 'overdue'
      ).length,
    [store.state.credits, store.state.settings.upcomingDueDays, today]
  );

  const expiryAlertCount = useMemo(
    () =>
      store.state.products.reduce((count, p) => {
        const hasAlert = p.batches.some((b) => {
          if (b.quantity <= 0 || !b.expiryDate) return false;
          const st = classifyExpiryStatus(b.expiryDate, today);
          return st === 'expired' || st === 'critical_3m';
        });
        return count + (hasAlert ? 1 : 0);
      }, 0),
    [store.state.products, today]
  );

  return (
    <Layout
      activeSection={activeSection}
      onNavigate={setActiveSection}
      storeName={store.state.storeProfile.name}
      role={store.role}
      onRoleChange={store.setRole}
      overdueCount={overdueCount}
      expiryAlertCount={expiryAlertCount}
      isDemoData={store.state.storeProfile.isDemoData}
    >
      {activeSection === 'dashboard' && (
        <DashboardView
          state={store.state}
          canViewProfit={store.permissions.canViewProfitReports}
          onNavigate={setActiveSection}
        />
      )}

      {activeSection === 'pos' && (
        <PosView
          products={store.state.products}
          customers={store.state.customers}
          storeProfile={store.state.storeProfile}
          onCommitSale={store.commitSale}
        />
      )}

      {activeSection === 'inventory' && (
        <InventoryView
          products={store.state.products}
          suppliers={store.state.suppliers}
          adjustments={store.state.adjustments}
          defaultMarkupPercent={store.state.settings.defaultMarkupPercent}
          canEdit={store.permissions.canEditProducts}
          canAdjust={store.permissions.canAdjustStock}
          onSaveProduct={store.saveProduct}
          onDeleteProduct={store.deleteProduct}
          onRecordAdjustment={store.recordStockAdjustment}
        />
      )}

      {activeSection === 'purchases' && (
        <PurchasesView
          products={store.state.products}
          suppliers={store.state.suppliers}
          purchases={store.state.purchases}
          canRecord={store.permissions.canRecordPurchases}
          onRecordPurchase={store.recordPurchaseInvoice}
          onSaveSupplier={store.saveSupplier}
        />
      )}

      {activeSection === 'customers' && (
        <CustomersView
          customers={store.state.customers}
          sales={store.state.sales}
          credits={store.state.credits}
          onSaveCustomer={store.saveCustomer}
        />
      )}

      {activeSection === 'credits' && (
        <CreditsView
          credits={store.state.credits}
          settings={store.state.settings}
          onRecordPayment={store.recordCreditPayment}
          onUpdateSettings={store.updateSettings}
        />
      )}

      {activeSection === 'reports' && (
        <ReportsView
          state={store.state}
          canViewProfit={store.permissions.canViewProfitReports}
          onAddExpense={store.addExpense}
          onDeleteExpense={store.deleteExpense}
        />
      )}

      {activeSection === 'settings' && (
        <SettingsView
          state={store.state}
          role={store.role}
          canImportCsv={store.permissions.canImportCsv}
          canManageSettings={store.permissions.canManageSettings}
          onApplyCsvImport={store.applyCsvImport}
          onUpdateSettings={store.updateSettings}
          onUpdateStoreProfile={store.updateStoreProfile}
          onMarkBackupCreated={store.markBackupCreated}
          onRestoreBackup={store.restoreFromBackup}
          onResetDemo={store.resetToDemoData}
          onStartFresh={store.startFreshBusiness}
        />
      )}
    </Layout>
  );
}
