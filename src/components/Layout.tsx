import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Truck,
  Users,
  AlertCircle,
  BarChart3,
  Settings,
  ShieldCheck,
  Cross,
  Menu,
  X,
} from 'lucide-react';
import type { AppSection, UserRole } from '../types/pharmacy';

interface LayoutProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  storeName: string;
  role: UserRole;
  onRoleChange: (role: UserRole) => void;
  overdueCount: number;
  expiryAlertCount: number;
  isDemoData: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  mobilePrimary?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, mobilePrimary: true },
  { id: 'pos', label: 'POS Terminal', shortLabel: 'POS', icon: ShoppingCart, mobilePrimary: true },
  { id: 'inventory', label: 'Inventory', shortLabel: 'Stock', icon: Package, mobilePrimary: true },
  { id: 'purchases', label: 'Purchases', shortLabel: 'Buy', icon: Truck },
  { id: 'customers', label: 'Customers', shortLabel: 'Clients', icon: Users },
  { id: 'credits', label: 'Credits & Alerts', shortLabel: 'Credits', icon: AlertCircle, mobilePrimary: true },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3, mobilePrimary: true },
  { id: 'settings', label: 'Settings & CSV', shortLabel: 'Settings', icon: Settings },
];

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  pharmacist: 'Pharmacist',
  cashier: 'Cashier',
};

export function Layout({
  activeSection,
  onNavigate,
  storeName,
  role,
  onRoleChange,
  overdueCount,
  expiryAlertCount,
  isDemoData,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeMeta = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];
  const mobileTabs = NAV_ITEMS.filter((n) => n.mobilePrimary);

  const handleNavigate = (section: AppSection) => {
    onNavigate(section);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F6F8F7] text-[#11241E]">
      {/* Desktop & Tablet Landscape Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#062C22] text-white border-r border-[#0D4637] z-30">
        {/* Brand Block */}
        <div className="px-6 py-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#C99A2E]/15 border border-[#C99A2E]/50 flex items-center justify-center shrink-0">
              <Cross className="w-5 h-5 text-[#D9B450]" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-base tracking-tight text-white truncate">
                {storeName}
              </div>
              <div className="text-[11px] text-[#A9C4B9] tracking-wide">
                Wholesale & POS
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const badgeCount =
              item.id === 'credits'
                ? overdueCount
                : item.id === 'inventory'
                ? expiryAlertCount
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0E4A3A] text-[#F5DE93]'
                    : 'text-[#C8DCD4] hover:bg-white/5 hover:text-white'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D9B450]' : 'text-[#89B0A1]'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                      item.id === 'credits'
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#C99A2E]/25 text-[#F5DE93]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Role & Local Storage Panel */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div>
            <label
              htmlFor="sidebar-role-select"
              className="flex items-center gap-1.5 text-[11px] text-[#9BBAB0] mb-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#D9B450]" />
              Active Staff Role
            </label>
            <select
              id="sidebar-role-select"
              value={role}
              onChange={(e) => onRoleChange(e.target.value as UserRole)}
              className="w-full bg-[#0A3C2F] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#D9B450]/50"
            >
              <option value="owner">Owner (Full Access)</option>
              <option value="pharmacist">Pharmacist</option>
              <option value="cashier">Cashier (POS & Credit)</option>
            </select>
          </div>
          <div className="text-[11px] text-[#84A79B] leading-snug">
            Offline-first local mode{isDemoData ? ' · Test dataset' : ' · Live records'}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Clean Top Bar (Compact on Mobile to stay <= 15% sticky height with bottom bar) */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-[#E2E8E5] px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-lg border border-[#E2E8E5] bg-[#FAFBFB] flex items-center justify-center shrink-0 text-[#0B2A21]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display font-bold text-base lg:text-lg text-[#0B2A21] truncate whitespace-nowrap">
              {activeMeta.label}
            </h1>
            {isDemoData && (
              <span className="hidden sm:inline text-xs text-[#9E771E] font-medium whitespace-nowrap shrink-0">
                · Sample Data
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline text-xs text-[#4C665C] whitespace-nowrap">
              Role: <strong className="font-semibold text-[#0B2A21]">{ROLE_LABELS[role]}</strong>
            </span>

            {activeSection !== 'pos' && (
              <button
                type="button"
                onClick={() => handleNavigate('pos')}
                className="px-3.5 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                Open POS
              </button>
            )}
          </div>
        </header>

        {/* Mobile Slide-Over Navigation Drawer (Full access to all 8 modules & Role switcher) */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Full navigation menu">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[82vw] bg-[#062C22] text-white flex flex-col h-full shadow-2xl z-10">
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#C99A2E]/15 border border-[#C99A2E]/50 flex items-center justify-center shrink-0">
                    <Cross className="w-4 h-4 text-[#D9B450]" />
                  </div>
                  <span className="font-display font-bold text-sm truncate">{storeName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  const badgeCount =
                    item.id === 'credits'
                      ? overdueCount
                      : item.id === 'inventory'
                      ? expiryAlertCount
                      : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap min-h-[44px] ${
                        isActive
                          ? 'bg-[#0E4A3A] text-[#F5DE93]'
                          : 'text-[#C8DCD4] hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className={`w-4 h-4 ${isActive ? 'text-[#D9B450]' : 'text-[#89B0A1]'}`} />
                        {item.label}
                      </span>
                      {badgeCount > 0 && (
                        <span
                          className={`font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                            item.id === 'credits'
                              ? 'bg-[#B91C1C] text-white'
                              : 'bg-[#C99A2E]/25 text-[#F5DE93]'
                          }`}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/10 space-y-2">
                <label htmlFor="drawer-role-select" className="block text-[11px] text-[#9BBAB0]">
                  Active Staff Role
                </label>
                <select
                  id="drawer-role-select"
                  value={role}
                  onChange={(e) => onRoleChange(e.target.value as UserRole)}
                  className="w-full bg-[#0A3C2F] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  <option value="owner">Owner (Full Access)</option>
                  <option value="pharmacist">Pharmacist</option>
                  <option value="cashier">Cashier (POS & Credit)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Tab Bar (56px height -> with 56px header = 112px / 844px = 13.2% <= 15% cap!) */}
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-white/95 backdrop-blur-md border-t border-[#E2E8E5] grid grid-cols-5 z-30"
          aria-label="Mobile navigation"
        >
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const badge = item.id === 'credits' ? overdueCount : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#047857]' : 'text-[#5A7269]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-[#047857]' : 'text-[#6A837A]'}`} />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
                {badge > 0 && (
                  <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded bg-[#B91C1C] text-white font-mono text-[9px] font-bold flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
