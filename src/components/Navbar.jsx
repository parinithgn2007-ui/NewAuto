import React from 'react';
import {
  LayoutDashboard,
  Calculator,
  QrCode,
  MoonStar,
  MessageSquareWarning,
  RotateCcw,
  ShieldCheck,
  User,
  Database,
  HardDrive,
  CarFront,
} from 'lucide-react';
import { DEMO_ROLES } from '../data/mockData';

const ROLE_TABS = {
  driver: [NAV_TABS[0], NAV_TABS[1], NAV_TABS[4], NAV_TABS[5]],
  citizen: [NAV_TABS[0], NAV_TABS[2], NAV_TABS[3], NAV_TABS[5]],
  police: [NAV_TABS[0], NAV_TABS[3], NAV_TABS[4], NAV_TABS[5]],
  admin: NAV_TABS,
};

export const NAV_TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'rides', label: 'Driver / Ride Portal', icon: CarFront },
  { id: 'fare', label: 'Prepaid Fare', icon: Calculator },
  { id: 'verify', label: 'QR Verification', icon: QrCode },
  { id: 'permits', label: 'Night-Duty Permits', icon: MoonStar },
  { id: 'grievances', label: 'Grievances', icon: MessageSquareWarning },
];

export default function Navbar({
  activeTab,
  onTabChange,
  role,
  onRoleChange,
  onResetDemo,
  dataSource,
  openGrievancesCount,
  pendingCount,
}) {
  const isLive = dataSource === 'supabase';
  const visibleTabs = ROLE_TABS[role] || ROLE_TABS.citizen;

  return (
    <header className="no-print sticky top-0 z-40 bg-navy-800 text-white shadow-md border-b border-navy-900/60">
      {/* Top Authority Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          {/* Crest + Title */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-autoamber-500 text-navy-900 shadow-sm ring-2 ring-autoamber-300/40">
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 17h14v-5l-2-5H7l-2 5v5z" />
                <path d="M7 12h10" />
                <circle cx="7.5" cy="17.5" r="1.5" fill="currentColor" />
                <circle cx="16.5" cy="17.5" r="1.5" fill="currentColor" />
                <path d="M12 7V4" />
              </svg>
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-navy-900 ring-2 ring-navy-800">
                <ShieldCheck className="h-2.5 w-2.5 text-autoamber-400" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                  Shivamogga Prepaid Auto Portal
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-md bg-autoamber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-autoamber-300 ring-1 ring-autoamber-400/30">
                  PS-05
                </span>
              </div>
              <p className="text-[11px] text-navy-200 truncate">
                Traffic Police Management System • KA-14 District Division
              </p>
            </div>
          </div>

          {/* Right Controls: Role Switcher + Data Source + Reset */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
            {/* Portal Selection */}
            <div
              className="flex items-center rounded-lg bg-navy-900/75 p-1 ring-1 ring-white/10"
              role="group"
              aria-label="Portal role preview"
            >
              {DEMO_ROLES.map((r) => {
                const active = role === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onRoleChange(r.id)}
                    title={r.label}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-autoamber-500 text-navy-900 shadow-sm'
                        : 'text-navy-100 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {r.id === 'driver' ? (
                      <CarFront className="w-3.5 h-3.5 hidden sm:inline" />
                    ) : r.id === 'citizen' ? (
                      <User className="w-3.5 h-3.5 hidden sm:inline" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 hidden sm:inline" />
                    )}
                    <span className="sm:hidden">{r.shortLabel}</span>
                    <span className="hidden sm:inline">{r.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span
                title={
                  isLive
                    ? 'Connected live to Supabase'
                    : 'Using local mockData.js fallback'
                }
                className={`hidden xl:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ring-1 ${
                  isLive
                    ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/30'
                    : 'bg-white/5 text-navy-200 ring-white/15'
                }`}
              >
                {isLive ? (
                  <Database className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5 text-autoamber-300" />
                )}
                {isLive ? 'Supabase Live' : 'Demo Store'}
              </span>

              <button
                type="button"
                onClick={onResetDemo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 ring-1 ring-white/15 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Role-specific workflow navigation */}
      <nav
        className="bg-navy-900/50 border-t border-white/10"
        aria-label="Primary Navigation"
      >
        <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const badgeCount =
                tab.id === 'grievances'
                  ? openGrievancesCount
                  : tab.id === 'permits'
                  ? pendingCount
                  : 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`relative flex items-center gap-2 px-3.5 sm:px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors border-b-2 ${
                    isActive
                      ? 'border-autoamber-400 text-autoamber-300 bg-white/5'
                      : 'border-transparent text-navy-100 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`ml-0.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        isActive
                          ? 'bg-autoamber-500 text-navy-900'
                          : tab.id === 'grievances'
                          ? 'bg-rose-500 text-white'
                          : 'bg-autoamber-500/80 text-navy-900'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </header>
  );
}
