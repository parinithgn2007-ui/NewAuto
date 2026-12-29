import React from 'react';
import { CarFront, UserRound, ShieldCheck, Building2, ClipboardCheck, MoonStar, MessageSquareWarning, Calculator, QrCode, FileCheck2, Activity } from 'lucide-react';

const PORTALS = {
  driver: {
    eyebrow: 'Driver workspace',
    title: 'Your vehicle & ride operations',
    intro: 'Register your auto, track police verification and permits, manage ride requests, and review trip or complaint activity.',
    actions: [
      ['rides', 'Ride requests & trip lifecycle', 'View ride offers, accept a request, and follow the trip through completion.', CarFront],
      ['permits', 'Registration & permits', 'Submit driver and vehicle details and monitor verification or permit status.', FileCheck2],
      ['grievances', 'Complaint follow-up', 'Review grievances connected to your vehicle and available responses.', MessageSquareWarning],
    ],
  },
  citizen: {
    eyebrow: 'Citizen / passenger workspace',
    title: 'Plan, verify, and report your auto trip',
    intro: 'Check a vehicle before travelling, calculate the prepaid fare, request a ride, and submit a grievance when needed.',
    actions: [
      ['rides', 'Book or manage a ride', 'Create a ride request and follow driver acceptance and passenger confirmation.', CarFront],
      ['fare', 'Prepaid fare & receipt', 'Calculate the fare using the portal tariff and prepare a trip receipt.', Calculator],
      ['verify', 'Verify an auto', 'Check a vehicle registration or QR-linked record before your trip.', QrCode],
      ['grievances', 'Report a grievance', 'Submit an overcharging, safety, refusal, or other complaint with evidence.', MessageSquareWarning],
    ],
  },
  police: {
    eyebrow: 'Traffic police workspace',
    title: 'Verification, inspection & grievance desk',
    intro: 'Process driver and vehicle checks, review permit applications, record field inspections, and investigate citizen grievances.',
    actions: [
      ['permits', 'Driver verification & permits', 'Review submitted driver records and process night-duty permit decisions.', FileCheck2],
      ['verify', 'Vehicle inspection & compliance', 'Search vehicle records and log inspection findings or violations.', ClipboardCheck],
      ['grievances', 'Grievance investigation', 'Review complaint details and evidence, then record a resolution.', MessageSquareWarning],
    ],
  },
  admin: {
    eyebrow: 'Senior officer / administration workspace',
    title: 'District oversight & operational control',
    intro: 'Monitor shared records across driver onboarding, compliance, permits, fare operations, and grievance handling.',
    actions: [
      ['permits', 'Fleet & permit oversight', 'Review driver status, pending approvals, and night-duty permit records.', Building2],
      ['verify', 'Compliance records', 'Review vehicle compliance and inspection history.', ShieldCheck],
      ['fare', 'Fare rules & receipts', 'Access fare calculation and receipt workflow.', Calculator],
      ['grievances', 'Grievance oversight', 'Monitor complaint status and resolution records.', Activity],
    ],
  },
};

export default function RoleDashboard({ role, drivers = [], inspections = [], grievances = [], onNavigate }) {
  const config = PORTALS[role] || PORTALS.citizen;
  const metrics = [
    { label: 'Driver records', value: drivers.length },
    { label: 'Inspection records', value: inspections.length },
    { label: 'Open grievances', value: grievances.filter((item) => item.status === 'Open').length },
  ];
  return <div className="space-y-6">
    <section className="rounded-2xl bg-gradient-to-r from-navy-900 to-navy-700 p-6 sm:p-8 text-white shadow-card">
      <p className="text-xs uppercase tracking-widest font-bold text-autoamber-300">{config.eyebrow}</p>
      <h2 className="mt-2 text-2xl sm:text-3xl font-bold">{config.title}</h2>
      <p className="mt-3 max-w-3xl text-sm sm:text-base text-navy-100">{config.intro}</p>
      <p className="mt-4 text-xs text-navy-200">Shared system records • Role-specific tools • No sample transactions shown</p>
    </section>
    {(role === 'police' || role === 'admin') && <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {metrics.map((metric) => <div key={metric.label} className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
        <p className="text-xs text-slate-500">{metric.label}</p><p className="mt-1 text-2xl font-bold text-navy-800">{metric.value}</p>
      </div>)}
    </section>}
    <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {config.actions.map(([tab, title, description, Icon]) => <button key={title} type="button" onClick={() => onNavigate(tab)} className="text-left rounded-xl bg-white border border-slate-200 p-5 shadow-sm hover:border-autoamber-400 hover:shadow-card-hover transition-all">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-autoamber-50 text-autoamber-700 p-3"><Icon className="w-5 h-5"/></span><div><h3 className="font-bold text-navy-800">{title}</h3><p className="mt-1 text-sm text-slate-600">{description}</p></div></div>
        <span className="mt-4 inline-block text-xs font-semibold text-navy-700">Open workflow →</span>
      </button>)}
    </section>
  </div>;
}
