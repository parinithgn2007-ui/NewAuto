import React from 'react';
import {
  Users,
  MoonStar,
  AlertCircle,
  MessageSquareWarning,
  MapPin,
  Clock,
  ShieldCheck,
  Calculator,
  QrCode,
  ArrowUpRight,
  ClipboardCheck,
} from 'lucide-react';
import { AUTO_STANDS } from '../data/mockData';
import StatusBadge from './StatusBadge';
import { formatCurrency, formatDateTime, isPermitExpired } from '../utils/formatters';

export default function DashboardTab({
  drivers,
  inspections,
  grievances,
  role,
  onNavigate,
  onSelectStandForFare,
  onSelectStandForPermits,
  onVerifyVehicle,
}) {
  const registeredDrivers = drivers.length;
  const activeNightPermits = drivers.filter(
    (d) => d.permit_status === 'Active' && d.night_permit && !isPermitExpired(d)
  ).length;
  const pendingOrExpired = drivers.filter(
    (d) =>
      d.permit_status === 'Pending' ||
      d.permit_status === 'Expired' ||
      d.permit_status === 'Revoked' ||
      isPermitExpired(d)
  ).length;
  const openGrievances = grievances.filter((g) => g.status === 'Open').length;

  const isOfficer = role === 'police' || role === 'admin';

  const kpis = [
    {
      label: 'Registered Drivers',
      value: registeredDrivers,
      sub: 'KA-14 verified fleet',
      icon: Users,
      accent: 'text-navy-800 bg-navy-50 ring-navy-100',
      border: 'border-t-navy-800',
      targetTab: 'permits',
    },
    {
      label: 'Active Night Permits',
      value: activeNightPermits,
      sub: 'Cleared for 10 PM – 5 AM',
      icon: MoonStar,
      accent: 'text-autoamber-700 bg-autoamber-50 ring-autoamber-200',
      border: 'border-t-autoamber-500',
      targetTab: 'permits',
    },
    {
      label: 'Pending / Expired',
      value: pendingOrExpired,
      sub: 'Renewal or review needed',
      icon: AlertCircle,
      accent: 'text-rose-700 bg-rose-50 ring-rose-200',
      border: 'border-t-rose-500',
      targetTab: 'permits',
    },
    {
      label: 'Open Grievances',
      value: openGrievances,
      sub: 'Awaiting traffic desk action',
      icon: MessageSquareWarning,
      accent: 'text-orange-700 bg-orange-50 ring-orange-200',
      border: 'border-t-orange-500',
      targetTab: 'grievances',
    },
  ];

  const recentInspections = [...inspections]
    .sort((a, b) => new Date(b.inspected_at) - new Date(a.inspected_at))
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {/* Civic Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-autoamber-600">
            Shivamogga City Traffic Police • Command Overview
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-800 tracking-tight mt-0.5">
            Prepaid Auto Operations Dashboard
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Live stand readiness, night-duty permit compliance, and enforcement log across 5 designated booths.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('fare')}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-navy-800 ring-1 ring-slate-200 hover:ring-navy-300 hover:bg-navy-50 transition-all shadow-sm"
          >
            <Calculator className="w-4 h-4 text-autoamber-600" />
            <span>Fare Receipt</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('verify')}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-navy-700 transition-colors shadow-sm"
          >
            <QrCode className="w-4 h-4 text-autoamber-400" />
            <span>Scan / Verify Auto</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <section aria-label="Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.targetTab)}
              className={`group text-left bg-white rounded-xl border border-slate-200 border-t-4 ${kpi.border} p-5 shadow-card hover:shadow-card-hover transition-all`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {kpi.label}
                  </p>
                  <p className="text-3xl font-extrabold text-navy-800 mt-1.5 tabular-nums">
                    {kpi.value}
                  </p>
                </div>
                <div className={`p-2.5 rounded-xl ring-1 ${kpi.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>{kpi.sub}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-navy-800 transition-colors" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Shivamogga Prepaid Auto Stands */}
      <section aria-label="Shivamogga Prepaid Auto Stands" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-navy-800 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-autoamber-500" />
              Shivamogga Prepaid Auto Stands
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Authorized prepaid booths managed under RTO KA-14 tariff schedule
            </p>
          </div>
          <span className="hidden sm:inline-flex items-center rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-800 ring-1 ring-navy-100">
            5 Official Booths
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {AUTO_STANDS.map((stand) => {
            const standDrivers = drivers.filter((d) => d.stand === stand.name);
            const standNightActive = standDrivers.filter(
              (d) => d.permit_status === 'Active' && d.night_permit && !isPermitExpired(d)
            ).length;

            return (
              <div
                key={stand.id}
                className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-navy-800">
                        {stand.boothCode}
                      </span>
                      <h4 className="text-base font-bold text-navy-800 mt-1.5">
                        {stand.name}
                      </h4>
                      <p className="kannada-text text-xs text-slate-500 mt-0.5">
                        {stand.kannadaName}
                      </p>
                    </div>
                    <span className="rounded-lg bg-autoamber-50 px-2.5 py-1 text-xs font-bold text-autoamber-700 ring-1 ring-autoamber-200 whitespace-nowrap">
                      Base {formatCurrency(stand.baseFare)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                    {stand.landmark}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {stand.hours}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-navy-500" />
                      {stand.policeBeat}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-navy-800">
                      {standDrivers.length}{' '}
                      <span className="font-normal text-slate-500">Autos</span>
                    </span>
                    <span className="h-3 w-px bg-slate-200" />
                    <span className="font-semibold text-autoamber-700">
                      {standNightActive}{' '}
                      <span className="font-normal text-slate-500">Night</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectStandForPermits(stand.name)}
                      className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      Drivers
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectStandForFare(stand.id)}
                      className="rounded-lg bg-navy-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-700 transition-colors"
                    >
                      Calc Fare
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Inspections Table */}
      <section
        aria-label="Recent Inspections"
        className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="text-base font-bold text-navy-800 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-autoamber-600" />
              Recent Field Inspections
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isOfficer
                ? 'Click any vehicle number to open full record and log a follow-up check.'
                : 'Summary of recent compliance checks conducted by Shivamogga Traffic Police.'}
            </p>
          </div>
          <span className="inline-flex items-center self-start sm:self-auto rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
            Showing {recentInspections.length} of {inspections.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4 sm:px-5 whitespace-nowrap">Vehicle</th>
                <th className="py-3 px-4 whitespace-nowrap">Driver</th>
                <th className="py-3 px-4 whitespace-nowrap">Stand</th>
                <th className="py-3 px-4 whitespace-nowrap">Result</th>
                <th className="py-3 px-4 whitespace-nowrap">Officer</th>
                <th className="py-3 px-4 min-w-[200px]">Observation / Violation</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Fine</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {recentInspections.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 sm:px-5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onVerifyVehicle(item.vehicle_number)}
                      className="font-mono text-xs font-semibold text-navy-800 bg-navy-50 hover:bg-autoamber-100 hover:text-navy-900 px-2 py-1 rounded-md transition-colors"
                    >
                      {item.vehicle_number}
                    </button>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                    {item.driver_name}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {item.stand}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusBadge status={item.result} />
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {item.officer_name}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                    {item.violation_type && item.violation_type !== 'None' && (
                      <span className="font-semibold text-navy-800 block">
                        {item.violation_type}
                      </span>
                    )}
                    <span className="line-clamp-2">{item.notes}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                    {Number(item.fine_amount) > 0 ? (
                      <span className="text-rose-700">{formatCurrency(item.fine_amount)}</span>
                    ) : (
                      <span className="text-slate-400">₹0</span>
                    )}
                  </td>
                  <td className="py-3 px-4 sm:px-5 text-right text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(item.inspected_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
