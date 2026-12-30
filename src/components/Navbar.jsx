import React from 'react';
import {
  LayoutDashboard, Calculator, QrCode, MoonStar, MessageSquareWarning,
  ShieldCheck, User, Database, HardDrive, CarFront, ClipboardCheck,
  FileCheck2, Users, MapPin, Activity,
} from 'lucide-react';
import { DEMO_ROLES } from '../data/mockData';

const ROLE_TABS = {
  driver: [
    { id: 'dashboard', label: 'My Dashboard', icon: LayoutDashboard },
    { id: 'rides', label: 'Ride Requests & Trips', icon: CarFront },
    { id: 'permits', label: 'My Permits', icon: MoonStar },
    { id: 'grievances', label: 'My Complaints', icon: MessageSquareWarning },
  ],
  citizen: [
    { id: 'dashboard', label: 'Passenger Home', icon: LayoutDashboard },
    { id: 'rides', label: 'Book / Manage Ride', icon: CarFront },
    { id: 'fare', label: 'Fare & Receipt', icon: Calculator },
    { id: 'verify', label: 'Verify Auto QR', icon: QrCode },
    { id: 'grievances', label: 'Report a Grievance', icon: MessageSquareWarning },
  ],
  police: [
    { id: 'dashboard', label: 'Police Dashboard', icon: LayoutDashboard },
    { id: 'verify', label: 'Vehicle Checks & Inspections', icon: ClipboardCheck },
    { id: 'permits', label: 'Driver Verification & Permits', icon: FileCheck2 },
    { id: 'grievances', label: 'Grievance Desk', icon: MessageSquareWarning },
  ],
  admin: [
    { id: 'dashboard', label: 'District Overview', icon: Activity },
    { id: 'permits', label: 'Driver & Permit Oversight', icon: Users },
    { id: 'verify', label: 'Vehicle Compliance', icon: ClipboardCheck },
    { id: 'fare', label: 'Fare Rules & Receipts', icon: Calculator },
    { id: 'grievances', label: 'Grievance Oversight', icon: MessageSquareWarning },
  ],
};

export const NAV_TABS = ROLE_TABS.citizen;

export default function Navbar({
  activeTab, onTabChange, role, onRoleChange, onResetDemo,
  dataSource, openGrievancesCount, pendingCount,
}) {
  const isLive = dataSource === 'supabase';
  const tabs = ROLE_TABS[role] || ROLE_TABS.citizen;
  const roleMeta = DEMO_ROLES.find((item) => item.id === role);

  return (
    <header className="no-print sticky top-0 z-40 bg-navy-800 text-white shadow-md border-b border-navy-900/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-autoamber-500 text-navy-900 shadow-sm ring-2 ring-autoamber-300/40">
              <CarFront className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">Shivamogga Prepaid Auto Portal</h1>
                <span className="hidden sm:inline-flex rounded-md bg-autoamber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-autoamber-300 ring-1 ring-autoamber-400/30">PS-05</span>
              </div>
              <p className="text-[11px] text-navy-200 truncate">Traffic Police Management System • KA-14 District Division</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex items-center rounded-lg bg-navy-900/75 p-1 ring-1 ring-white/10" role="group" aria-label="Portal preview selector">
              {DEMO_ROLES.map((item) => {
                const active = role === item.id;
                return <button key={item.id} type="button" onClick={() => onRoleChange(item.id)} title={item.description}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${active ? 'bg-autoamber-500 text-navy-900 shadow-sm' : 'text-navy-100 hover:text-white hover:bg-white/10'}`}>
                  {item.id === 'driver' ? <CarFront className="w-3.5 h-3.5 hidden sm:inline" /> : item.id === 'citizen' ? <User className="w-3.5 h-3.5 hidden sm:inline" /> : <ShieldCheck className="w-3.5 h-3.5 hidden sm:inline" />}
                  <span className="sm:hidden">{item.shortLabel}</span><span className="hidden sm:inline">{item.label}</span>
                </button>;
              })}
            </div>
            <span title={isLive ? 'Connected to Supabase' : 'Browser-local records'} className={`hidden xl:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ring-1 ${isLive ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/30' : 'bg-white/5 text-navy-200 ring-white/15'}`}>
              {isLive ? <Database className="w-3.5 h-3.5 text-emerald-300" /> : <HardDrive className="w-3.5 h-3.5 text-autoamber-300" />}
              {isLive ? 'Supabase Live' : 'Local Records'}
            </span>
          </div>
        </div>
        <div className="text-xs text-autoamber-200 pb-2 pl-1">Current workspace: {roleMeta?.label || 'Portal'} • Role-specific tools and tasks</div>
      </div>
      <nav className="bg-navy-900/50 border-t border-white/10" aria-label="Portal Navigation">
        <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[...tabs, { id: 'secure-account', label: 'Secure Account', icon: ShieldCheck }, { id: 'secure-live-tools', label: 'Secure Live Tools', icon: QrCode }, { id: 'secure-enforcement', label: 'Secure Police Review', icon: FileCheck2 }].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const badgeCount = tab.id === 'grievances' ? openGrievancesCount : tab.id === 'permits' ? pendingCount : 0;
              return <button key={tab.id} type="button" onClick={() => onTabChange(tab.id)}
                className={`relative flex items-center gap-2 px-3.5 sm:px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors border-b-2 ${isActive ? 'border-autoamber-400 text-autoamber-300 bg-white/5' : 'border-transparent text-navy-100 hover:text-white hover:bg-white/5'}`}>
                <Icon className="w-4 h-4 shrink-0" /><span>{tab.label}</span>
                {badgeCount > 0 && <span className="ml-0.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none bg-autoamber-500 text-navy-900">{badgeCount}</span>}
              </button>;
            })}
          </div>
        </div>
      </nav>
    </header>
  );
}
