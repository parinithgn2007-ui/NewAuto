import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Moon,
  ShieldAlert,
} from 'lucide-react';

const STATUS_STYLES = {
  Active: {
    bg: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    icon: CheckCircle2,
  },
  Valid: {
    bg: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    icon: CheckCircle2,
  },
  Passed: {
    bg: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    icon: CheckCircle2,
  },
  Resolved: {
    bg: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    icon: CheckCircle2,
  },
  Pending: {
    bg: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    icon: Clock,
  },
  Warning: {
    bg: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    icon: AlertTriangle,
  },
  Open: {
    bg: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    icon: ShieldAlert,
  },
  Expired: {
    bg: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    icon: XCircle,
  },
  Revoked: {
    bg: 'bg-slate-100 text-slate-700 ring-1 ring-slate-300',
    icon: XCircle,
  },
  Violation: {
    bg: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    icon: XCircle,
  },
  'Night Permit': {
    bg: 'bg-navy-800 text-autoamber-300 ring-1 ring-navy-700',
    icon: Moon,
  },
  Overcharging: {
    bg: 'bg-orange-50 text-orange-800 ring-1 ring-orange-200',
    icon: null,
  },
  'Unsafe Driving': {
    bg: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
    icon: null,
  },
  'Refusal of Ride': {
    bg: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    icon: null,
  },
  Misbehavior: {
    bg: 'bg-purple-50 text-purple-800 ring-1 ring-purple-200',
    icon: null,
  },
  'General Complaint': {
    bg: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    icon: null,
  },
};

export default function StatusBadge({ status, label, size = 'sm' }) {
  const config = STATUS_STYLES[status] || {
    bg: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    icon: null,
  };
  const Icon = config.icon;
  const sizeClass =
    size === 'md' ? 'px-3 py-1 text-xs font-semibold gap-1.5' : 'px-2.5 py-0.5 text-[11px] font-semibold gap-1';

  return (
    <span
      className={`inline-flex items-center rounded-full whitespace-nowrap ${sizeClass} ${config.bg}`}
    >
      {Icon && <Icon className={size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3'} />}
      <span>{label || status}</span>
    </span>
  );
}
