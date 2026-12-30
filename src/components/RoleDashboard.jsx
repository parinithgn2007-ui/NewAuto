import React from 'react';
import { CarFront, UserRound, ShieldCheck, Building2, ClipboardCheck, MoonStar, MessageSquareWarning, Calculator, QrCode, FileCheck2, Activity, BellRing } from 'lucide-react';

const PORTALS = {
  driver: {
    eyebrow: 'Driver workspace', title: 'Your vehicle & ride operations',
    intro: 'Register your auto, track police verification and permits, manage ride requests, and review trip or complaint activity.',
    actions: [['rides', 'Ride requests & trip lifecycle', 'View ride offers, accept a request, and follow the trip through completion.', CarFront], ['permits', 'Registration & permits', 'Submit driver and vehicle details and monitor verification or permit status.', FileCheck2], ['grievances', 'Complaint follow-up', 'Review grievances connected to your vehicle and available responses.', MessageSquareWarning]],
  },
  citizen: {
    eyebrow: 'Citizen / passenger workspace', title: 'Plan, verify, and report your auto trip',
    intro: 'Check a vehicle before travelling, calculate the prepaid fare, request a ride, and submit a grievance when needed.',
    actions: [['rides', 'Book or manage a ride', 'Create a ride request and follow driver acceptance and passenger confirmation.', CarFront], ['fare', 'Prepaid fare & receipt', 'Calculate the fare using the portal tariff and prepare a trip receipt.', Calculator], ['verify', 'Verify an auto', 'Check a vehicle registration or QR-linked record before your trip.', QrCode], ['grievances', 'Report a grievance', 'Submit an overcharging, safety, refusal, or other complaint with evidence.', MessageSquareWarning]],
  },
  police: {
    eyebrow: 'Traffic police workspace', title: 'Verification, inspection & grievance desk',
    intro: 'Review driver applications and night-duty permit requests in separate approval workflows, inspect vehicle compliance, and investigate passenger grievances.',
    actions: [['permits', 'New Driver Verification', 'Inspect driver information, photo and submitted document details before approving or rejecting the application.', FileCheck2], ['rides', 'Night Duty Permit Approval', 'Review the driver profile, verification status and requested permit dates. Approve or reject with police remarks.', MoonStar], ['verify', 'Vehicle inspection & compliance', 'Search vehicle records and log inspection findings or violations.', ClipboardCheck], ['grievances', 'Grievance investigation', 'Review complaint details and evidence, then record a resolution.', MessageSquareWarning]],
  },
  admin: {
    eyebrow: 'Senior officer / administration workspace', title: 'District oversight & operational control',
    intro: 'Monitor shared records across driver onboarding, compliance, permits, fare operations, and grievance handling.',
    actions: [['permits', 'Fleet & permit oversight', 'Review driver status, pending approvals, and night-duty permit records.', Building2], ['verify', 'Compliance records', 'Review vehicle compliance and inspection history.', ShieldCheck], ['fare', 'Fare rules & receipts', 'Access fare calculation and receipt workflow.', Calculator], ['grievances', 'Grievance oversight', 'Monitor complaint status and resolution records.', Activity]],
  },
};

export default function RoleDashboard({ role, drivers = [], inspections = [], grievances = [], onNavigate }) {
  const config = PORTALS[role] || PORTALS.citizen;
  const normalizeStatus = value => String(value || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  const isPendingDriver = driver => !['verified','approved','rejected'].includes(normalizeStatus(driver.verification_status));
  const isPendingPermit = permit => ['pending','pendingreview','submitted'].includes(normalizeStatus(permit.status));
  // Build one de-duplicated driver view. The Ride Portal copy wins over the
  // legacy registry copy so an old "Pending" value cannot resurrect a reviewed case.
  let effectiveDrivers = [...drivers];
  let portalPermits = [];
  try {
    const portal = JSON.parse(window.localStorage.getItem('smg_ps05_ride_portal_v1') || 'null');
    const portalDrivers = Array.isArray(portal?.drivers) ? portal.drivers : [];
    portalPermits = Array.isArray(portal?.permits) ? portal.permits : [];
    const byVehicle = new Map();
    for (const driver of effectiveDrivers) {
      const key = String(driver.vehicle_number || '').trim().toUpperCase();
      byVehicle.set(key || String(driver.id), driver);
    }
    for (const driver of portalDrivers) {
      const key = String(driver.vehicle_number || '').trim().toUpperCase();
      byVehicle.set(key || String(driver.id), { ...(byVehicle.get(key || String(driver.id)) || {}), ...driver });
    }
    effectiveDrivers = [...byVehicle.values()];
  } catch { /* Use the main registry when local portal storage is unavailable. */ }
  const pendingVerification = effectiveDrivers.filter(isPendingDriver).length;
  const pendingPermitRecords = portalPermits.filter(isPendingPermit);
  const pendingPermitVehicles = new Set(pendingPermitRecords.map(p => String(p.vehicle_number || '').trim().toUpperCase()));
  const legacyPendingPermitDrivers = effectiveDrivers.filter(d =>
    ['pending','pendingreview','submitted'].includes(normalizeStatus(d.night_permit_status)) &&
    !pendingPermitVehicles.has(String(d.vehicle_number || '').trim().toUpperCase())
  );
  const pendingNightPermits = pendingPermitRecords.length + legacyPendingPermitDrivers.length;
  const metrics = [{ label: 'Driver records', value: drivers.length }, { label: 'Inspection records', value: inspections.length }, { label: 'Open grievances', value: grievances.filter(item => item.status === 'Open').length }];
  return <div className="space-y-6">
    <section className="rounded-2xl bg-gradient-to-r from-navy-900 to-navy-700 p-6 sm:p-8 text-white shadow-card">
      <p className="text-xs uppercase tracking-widest font-bold text-autoamber-300">{config.eyebrow}</p>
      <h2 className="mt-2 text-2xl sm:text-3xl font-bold">{config.title}</h2>
      <p className="mt-3 max-w-3xl text-sm sm:text-base text-navy-100">{config.intro}</p>
      <p className="mt-4 text-xs text-navy-200">Shared system records • Role-specific tools • No sample transactions shown</p>
    </section>
    {(role === 'police' || role === 'admin') && <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {metrics.map(metric => <div key={metric.label} className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm"><p className="text-xs text-slate-500">{metric.label}</p><p className="mt-1 text-2xl font-bold text-navy-800">{metric.value}</p></div>)}
    </section>}
    {role === 'police' ? <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <button type="button" onClick={() => onNavigate('permits')} className="text-left rounded-xl bg-white border-2 border-amber-200 p-5 shadow-sm hover:border-autoamber-500 hover:shadow-card-hover transition-all">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-autoamber-50 text-autoamber-700 p-3"><FileCheck2 className="w-5 h-5"/></span><div className="flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-navy-800">New Driver Verification</h3><span className="rounded-full bg-rose-100 text-rose-700 px-2.5 py-1 text-xs font-bold"><BellRing className="inline w-3 h-3 mr-1"/>{pendingVerification} pending</span></div><p className="mt-1 text-sm text-slate-600">Inspect registration details, driver photo and document info, add police remarks, then approve or reject.</p></div></div><span className="mt-4 inline-block text-xs font-semibold text-navy-700">Open verification review →</span>
      </button>
      <button type="button" onClick={() => onNavigate('rides')} className="text-left rounded-xl bg-white border-2 border-indigo-200 p-5 shadow-sm hover:border-indigo-400 hover:shadow-card-hover transition-all">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-indigo-50 text-indigo-700 p-3"><MoonStar className="w-5 h-5"/></span><div className="flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-navy-800">Night Duty Permit Approval</h3><span className="rounded-full bg-rose-100 text-rose-700 px-2.5 py-1 text-xs font-bold"><BellRing className="inline w-3 h-3 mr-1"/>{pendingNightPermits} pending</span></div><p className="mt-1 text-sm text-slate-600">Inspect driver profile, verification status and permit dates separately. Record remarks and approve or reject.</p></div></div><span className="mt-4 inline-block text-xs font-semibold text-navy-700">Open night permit review →</span>
      </button>
      {config.actions.slice(2).map(([tab,title,description,Icon]) => <button key={title} type="button" onClick={() => onNavigate(tab)} className="text-left rounded-xl bg-white border border-slate-200 p-5 shadow-sm hover:border-autoamber-400 hover:shadow-card-hover transition-all"><div className="flex items-start gap-3"><span className="rounded-xl bg-autoamber-50 text-autoamber-700 p-3"><Icon className="w-5 h-5"/></span><div><h3 className="font-bold text-navy-800">{title}</h3><p className="mt-1 text-sm text-slate-600">{description}</p></div></div><span className="mt-4 inline-block text-xs font-semibold text-navy-700">Open workflow →</span></button>)}
    </section> : <section className="grid grid-cols-1 md:grid-cols-2 gap-4">{config.actions.map(([tab,title,description,Icon]) => <button key={title} type="button" onClick={() => onNavigate(tab)} className="text-left rounded-xl bg-white border border-slate-200 p-5 shadow-sm hover:border-autoamber-400 hover:shadow-card-hover transition-all"><div className="flex items-start gap-3"><span className="rounded-xl bg-autoamber-50 text-autoamber-700 p-3"><Icon className="w-5 h-5"/></span><div><h3 className="font-bold text-navy-800">{title}</h3><p className="mt-1 text-sm text-slate-600">{description}</p></div></div><span className="mt-4 inline-block text-xs font-semibold text-navy-700">Open workflow →</span></button>)}</section>}
  </div>;
}
