import React, { useMemo, useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Search,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Phone,
  CreditCard,
  MapPin,
  Calendar,
  Moon,
  ClipboardPlus,
  ClipboardCheck,
  AlertTriangle,
  UserCheck,
  BadgeCheck,
  Play,
  Square,
  MessageCircle,
  Smartphone,
  Copy,
  Check,
  Video,
  MessageSquareWarning,
  Radio,
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import EvidenceUploader from './EvidenceUploader';
import {
  buildVehicleVerifyUrl,
  formatCurrency,
  formatDate,
  formatDateTime,
  isPermitExpired,
} from '../utils/formatters';
import { DEMO_ROLES } from '../data/mockData';

const VIOLATION_OPTIONS = [
  'None',
  'Overcharging / Extra Fare Demand',
  'Expired Night Permit',
  'Faded or Missing QR Sticker',
  'Meter Tampering / Not Working',
  'Rash or Unsafe Driving',
  'Insurance / Fitness Renewal Due',
  'Refusal of Prepaid Trip',
];

export default function QrVerificationTab({
  drivers,
  inspections,
  grievances = [],
  role,
  selectedVehicle,
  onSelectVehicle,
  onLogInspection,
  onSafetyAlert,
  onRideStarted,
  onRideEnded,
  onForwardEvidenceToGrievance,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [scanMessage, setScanMessage] = useState(null);
  const [result, setResult] = useState('Passed');
  const [violationType, setViolationType] = useState('None');
  const [fineAmount, setFineAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Passenger active ride & safety evidence state
  const [activeRide, setActiveRide] = useState(null);
  const [emergencyContact, setEmergencyContact] = useState('+91 98450 11223');
  const [alertChannel, setAlertChannel] = useState('whatsapp'); // 'whatsapp' | 'sms'
  const [copiedAlert, setCopiedAlert] = useState(false);
  const [rideEvidence, setRideEvidence] = useState(null);

  const lastSafetyToastKeyRef = useRef('');

  const isOfficer = role === 'police' || role === 'admin';
  const roleMeta = DEMO_ROLES.find((r) => r.id === role);

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter(
      (d) =>
        d.vehicle_number.toLowerCase().includes(q) ||
        d.driver_name.toLowerCase().includes(q) ||
        d.stand.toLowerCase().includes(q)
    );
  }, [drivers, searchQuery]);

  const activeDriver = useMemo(() => {
    if (selectedVehicle) {
      // A QR deep-link must never silently fall back to another vehicle.
      return drivers.find((d) => d.vehicle_number === selectedVehicle) || null;
    }
    return filteredDrivers[0] || drivers[0] || null;
  }, [drivers, filteredDrivers, selectedVehicle]);

  const handleScanLookup = (e) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) {
      setScanMessage({ type: 'error', text: 'Enter a vehicle number or paste the QR verification link.' });
      return;
    }

    let vehicleNumber = raw;
    try {
      const url = new URL(raw);
      vehicleNumber = url.searchParams.get('vehicle') || raw;
    } catch {
      // Plain vehicle number entered; continue with normalized lookup.
    }
    vehicleNumber = decodeURIComponent(vehicleNumber).replace(/[^a-z0-9]/gi, '').toUpperCase();
    const found = drivers.find(
      (d) => d.vehicle_number.replace(/[^a-z0-9]/gi, '').toUpperCase() === vehicleNumber
    );
    if (!found) {
      setScanMessage({ type: 'error', text: 'No registered vehicle matches this QR/link or number. Do not assume the vehicle is verified.' });
      return;
    }
    onSelectVehicle(found.vehicle_number);
    setSearchQuery('');
    setScanMessage({ type: 'success', text: `Record found: ${found.vehicle_number}. Check permit status and validity below.` });
  };

  // Trigger citizen safety toast once per opened vehicle in Citizen mode
  useEffect(() => {
    if (!activeDriver || isOfficer) return;
    const key = `${role}:${activeDriver.vehicle_number}`;
    if (lastSafetyToastKeyRef.current !== key) {
      lastSafetyToastKeyRef.current = key;
      if (onSafetyAlert) {
        onSafetyAlert(activeDriver);
      }
    }
  }, [activeDriver, isOfficer, role, onSafetyAlert]);

  useEffect(() => {
    if (result === 'Passed') {
      setViolationType('None');
      setFineAmount('0');
    } else if (result === 'Warning' && violationType === 'None') {
      setViolationType('Faded or Missing QR Sticker');
    } else if (result === 'Violation' && violationType === 'None') {
      setViolationType('Overcharging / Extra Fare Demand');
      setFineAmount('500');
    }
  }, [result]);

  const expired = isPermitExpired(activeDriver);
  const isValidActive =
    activeDriver && activeDriver.permit_status === 'Active' && !expired;

  const vehicleInspections = useMemo(() => {
    if (!activeDriver) return [];
    return inspections
      .filter((i) => i.vehicle_number === activeDriver.vehicle_number)
      .sort((a, b) => new Date(b.inspected_at) - new Date(a.inspected_at));
  }, [inspections, activeDriver]);

  const portalReview = useMemo(() => {
    try {
      const portal = JSON.parse(window.localStorage.getItem('smg_ps05_ride_portal_v1') || '{}');
      const norm = value => (value || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
      return (portal.drivers || []).find(d => norm(d.vehicle_number) === norm(activeDriver?.vehicle_number)) || null;
    } catch { return null; }
  }, [activeDriver]);
  const driverComplaintCount = useMemo(() => {
    const norm = value => (value || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
    return grievances.filter(g => norm(g.vehicle_number) === norm(activeDriver?.vehicle_number)).length;
  }, [grievances, activeDriver]);

  const verifyUrl = activeDriver
    ? buildVehicleVerifyUrl(activeDriver.vehicle_number)
    : '';

  const isRideActiveForCurrentVehicle =
    activeRide && activeDriver && activeRide.vehicleNumber === activeDriver.vehicle_number;

  const emergencyAlertText = activeRide
    ? `SAFETY ALERT (Shivamogga Prepaid Auto PS-05): I have started a ride in Auto ${
        activeRide.vehicleNumber
      } (Driver: ${activeRide.driverName}) from ${activeRide.stand} at ${formatDateTime(
        activeRide.startedAt
      )}. Live verification: ${activeRide.verifyUrl}${
        rideEvidence ? ` | Evidence SHA-256: ${rideEvidence.sha256.slice(0, 16)}...` : ''
      }`
    : '';

  const handleStartRide = () => {
    if (!activeDriver) return;
    const ride = {
      vehicleNumber: activeDriver.vehicle_number,
      driverName: activeDriver.driver_name,
      stand: activeDriver.stand,
      startedAt: new Date().toISOString(),
      verifyUrl,
    };
    setActiveRide(ride);
    setRideEvidence(null);
    if (onRideStarted) {
      onRideStarted(ride);
    }
  };

  const handleEndRide = () => {
    if (!activeRide) return;
    const ended = activeRide;
    setActiveRide(null);
    setRideEvidence(null);
    if (onRideEnded) {
      onRideEnded(ended);
    }
  };

  const handleCopyAlert = async () => {
    if (!emergencyAlertText) return;
    try {
      await navigator.clipboard.writeText(emergencyAlertText);
      setCopiedAlert(true);
      setTimeout(() => setCopiedAlert(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmitInspection = async (e) => {
    e.preventDefault();
    if (!activeDriver || !isOfficer) return;
    setSubmitting(true);
    try {
      await onLogInspection({
        id: `ins-${Date.now()}`,
        vehicle_number: activeDriver.vehicle_number,
        driver_name: activeDriver.driver_name,
        stand: activeDriver.stand,
        officer_name: roleMeta?.officerName || 'PSI Harish Gowda',
        result,
        violation_type: result === 'Passed' ? 'None' : violationType,
        notes:
          notes.trim() ||
          (result === 'Passed'
            ? 'Vehicle documents, fare meter, and QR placard verified compliant.'
            : 'Inspection observation recorded during field verification.'),
        fine_amount: result === 'Passed' ? 0 : Math.max(0, Number(fineAmount) || 0),
        inspected_at: new Date().toISOString(),
      });
      setNotes('');
      setResult('Passed');
      setFineAmount('0');
      setViolationType('None');
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeDriver) {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-600">
          {selectedVehicle
            ? <>No registered vehicle matches <strong className="font-mono">{selectedVehicle}</strong>. This QR/link is not verified against the current registry.</>
            : 'No registered vehicles available to verify.'}
        </div>
        <button type="button" onClick={() => onSelectVehicle('')} className="rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white">
          Return to vehicle registry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Search Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-autoamber-600">
            Instant Field &amp; Passenger Scan
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-800 tracking-tight mt-0.5">
            Vehicle QR Verification
          </h2>
          <p className="kannada-text text-sm font-medium text-slate-600 mt-0.5">
            ಪ್ರೀಪೇಯ್ಡ್ ಆಟೋ ಪರಿಶೀಲನೆ
            <span className="font-sans font-normal text-slate-500">
              {' '}
              — Privacy-aware view for Citizens; full enforcement view for Officers
            </span>
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search KA-14 number, driver, stand..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15 shadow-sm"
          />
        </div>
      </div>

      {/* QR scan result lookup: accepts a scanned URL or manually entered plate */ }
      <form onSubmit={handleScanLookup} className="rounded-xl border border-navy-200 bg-navy-50/60 p-4">
        <label htmlFor="qr-lookup" className="block text-sm font-bold text-navy-800">
          Verify a scanned QR link or vehicle number
        </label>
        <div className="mt-2 flex flex-col sm:flex-row gap-2">
          <input
            id="qr-lookup"
            value={scanInput}
            onChange={(e) => { setScanInput(e.target.value); setScanMessage(null); }}
            placeholder="Paste QR link or enter KA-14-A-1042"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
          />
          <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-navy-900">
            <ShieldCheck className="h-4 w-4" /> Check Registry
          </button>
        </div>
        {scanMessage && (
          <p role="status" className={`mt-2 text-xs font-semibold ${scanMessage.type === 'success' ? 'text-emerald-700' : 'text-rose-700'}`}>
            {scanMessage.text}
          </p>
        )}
        <p className="mt-1.5 text-[11px] text-slate-500">
          Demo registry lookup only. This checks the records loaded in this app; it is not a live government verification service.
        </p>
      </form>

      {/* Prominent Passenger Safety Reminder Banner (Citizen Mode) */}
      {!isOfficer && (
        <div
          role="alert"
          className="rounded-xl border border-autoamber-300 bg-autoamber-50 px-4 py-3.5 shadow-card flex items-start gap-3"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-autoamber-500 text-navy-900 shadow-sm">
            <Video className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-autoamber-800">
              Passenger Safety Reminder
            </p>
            <p className="text-sm font-semibold text-navy-900 mt-0.5 leading-snug">
              Safety Reminder: Consider recording a short video or audio clip of the auto number plate and ride start for your safety.
            </p>
          </div>
        </div>
      )}

      {/* Horizontal Mobile-Friendly Vehicle Picker */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {filteredDrivers.map((drv) => {
          const isSelected = drv.vehicle_number === activeDriver.vehicle_number;
          const drvExpired = isPermitExpired(drv);
          const dotColor =
            drv.permit_status === 'Active' && !drvExpired
              ? 'bg-emerald-500'
              : drv.permit_status === 'Pending'
              ? 'bg-autoamber-500'
              : 'bg-rose-500';

          return (
            <button
              key={drv.id}
              type="button"
              onClick={() => onSelectVehicle(drv.vehicle_number)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-all ${
                isSelected
                  ? 'bg-navy-800 text-white border-navy-800 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-navy-300 hover:bg-navy-50'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${dotColor}`} />
              <span className="font-mono">{drv.vehicle_number}</span>
            </button>
          );
        })}
        {filteredDrivers.length === 0 && (
          <p className="text-xs text-slate-500 py-2">
            No vehicles match “{searchQuery}”.
          </p>
        )}
      </div>

      {/* Main Responsive Verification Grid */}
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          isOfficer || isRideActiveForCurrentVehicle
            ? 'lg:grid-cols-12'
            : 'max-w-lg mx-auto'
        }`}
      >
        {/* Crisp Mobile-First QR Verification Card */}
        <div
          className={`${
            isOfficer || isRideActiveForCurrentVehicle ? 'lg:col-span-5' : 'w-full'
          } bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden`}
        >
          {/* Card Authority Header */}
          <div className="bg-navy-800 text-white px-5 py-4 text-center relative">
            <div className="flex items-center justify-center gap-1.5 text-autoamber-300 text-[11px] font-bold uppercase tracking-widest">
              {isValidActive ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-rose-300" />
              )}
              <span>
                {isOfficer
                  ? 'Officer Verification Pass'
                  : 'Shivamogga Traffic Police'}
              </span>
            </div>
            <p className="kannada-text text-sm font-medium text-white/95 mt-1">
              ಪ್ರೀಪೇಯ್ಡ್ ಆಟೋ ಪರಿಶೀಲನೆ
            </p>
          </div>
          <div
            className={`h-1.5 ${
              isValidActive
                ? 'bg-emerald-500'
                : activeDriver.permit_status === 'Pending'
                ? 'bg-autoamber-500'
                : 'bg-rose-500'
            }`}
          />

          <div className="p-5 sm:p-6 flex flex-col items-center text-center">
            {/* Real Scannable QR Code */}
            <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm">
              <QRCodeSVG
                value={verifyUrl}
                size={184}
                level="M"
                fgColor="#0f2b46"
                bgColor="#ffffff"
              />
            </div>

            <p className="text-[11px] text-slate-400 mt-2.5 max-w-[240px]">
              Scan with any phone camera to open verification for{' '}
              <span className="font-mono font-semibold text-navy-700">
                {activeDriver.vehicle_number}
              </span>
            </p>

            {/* Vehicle Number Plate Style */}
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-autoamber-400 px-4 py-2 ring-2 ring-navy-900 shadow-sm">
              <span className="font-mono text-lg sm:text-xl font-extrabold tracking-wider text-navy-900">
                {activeDriver.vehicle_number}
              </span>
            </div>

            {/* Driver profile photograph submitted during onboarding */}
            {portalReview?.photo_data && <img src={portalReview.photo_data} alt={`${activeDriver.driver_name} profile photograph`} className="mx-auto mt-4 h-24 w-24 rounded-full object-cover border-4 border-white shadow-md" />}

            {/* Driver Name */}
            <h3 className="text-xl font-bold text-navy-800 mt-4">
              {activeDriver.driver_name}
            </h3>

            {/* Valid / Expired & Night Permit Badges */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {isValidActive ? (
                <StatusBadge status="Valid" label="Valid Permit" size="md" />
              ) : activeDriver.permit_status === 'Pending' ? (
                <StatusBadge status="Pending" label="Verification Pending" size="md" />
              ) : activeDriver.permit_status === 'Revoked' ? (
                <StatusBadge status="Revoked" label="Permit Revoked" size="md" />
              ) : (
                <StatusBadge status="Expired" label="Permit Expired" size="md" />
              )}

              {activeDriver.night_permit && isValidActive && (
                <StatusBadge status="Night Permit" label="Night Authorized" size="md" />
              )}
            </div>

            {/* Driver verification notes and public complaint count */}
            <div className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-left space-y-2">
              <h4 className="font-bold text-navy-800">Driver identity & verification profile</h4>
              <div className="grid grid-cols-2 gap-2 text-xs"><span className="text-slate-500">Mobile</span><strong>{portalReview?.phone || activeDriver.phone || '—'}</strong><span className="text-slate-500">Address</span><strong>{portalReview?.address || activeDriver.address || '—'}</strong><span className="text-slate-500">Driving licence</span><strong>{portalReview?.license_number || activeDriver.license_number || '—'}</strong><span className="text-slate-500">DL valid until</span><strong>{formatDate(portalReview?.license_valid_until || activeDriver.license_valid_until)}</strong><span className="text-slate-500">RC number</span><strong>{portalReview?.rc_number || activeDriver.rc_number || '—'}</strong><span className="text-slate-500">Insurance valid until</span><strong>{formatDate(portalReview?.insurance_valid_until || activeDriver.insurance_valid_until)}</strong><span className="text-slate-500">Night permit</span><strong>{portalReview?.night_permit_status || activeDriver.night_permit_status || 'Not Applied'} • {formatDate(portalReview?.night_permit_valid_until || activeDriver.night_permit_valid_until)}</strong></div>
              <div className="flex items-center justify-between gap-3 text-xs border-t pt-2"><span className="text-slate-500">Police driver verification</span><strong className={portalReview?.police_review_status === 'Rejected' || activeDriver.verification_status === 'Rejected' ? 'text-rose-700' : portalReview?.police_review_status === 'Approved' || activeDriver.verification_status === 'Verified' ? 'text-emerald-700' : 'text-amber-700'}>{portalReview?.police_review_status || activeDriver.verification_status || 'Pending'}</strong></div>
              <div className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-500">Passenger complaints</span><strong className={driverComplaintCount ? 'text-rose-700' : 'text-emerald-700'}>{driverComplaintCount}</strong></div>
              <div className="text-xs"><span className="text-slate-500">Police remarks</span><p className="mt-1 font-medium text-navy-800">{portalReview?.police_remarks || activeDriver.police_remarks || 'No remarks recorded.'}</p></div>
            </div>

            {/* Start Ride Button (Citizen Mode) */}
            {!isOfficer && (
              <div className="mt-5 w-full">
                {isRideActiveForCurrentVehicle ? (
                  <button
                    type="button"
                    onClick={handleEndRide}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700 transition-colors shadow-sm"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span>End Ride</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartRide}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 transition-colors shadow-sm"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Ride</span>
                  </button>
                )}
                {!isRideActiveForCurrentVehicle && (
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Logs your ride-start timestamp, previews an emergency SMS/WhatsApp alert, and unlocks live evidence capture.
                  </p>
                )}
              </div>
            )}

            {/* Citizen Privacy Notice vs Officer Details */}
            {!isOfficer ? (
              <div className="mt-5 w-full rounded-xl bg-slate-50 border border-slate-200 p-4 text-left space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Assigned Stand</span>
                  <span className="font-semibold text-navy-800">
                    {activeDriver.stand}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Permit Validity</span>
                  <span
                    className={`font-semibold ${
                      expired ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {expired ? 'Expired / Invalid' : 'Active'}
                  </span>
                </div>
                <div className="pt-2.5 mt-1 border-t border-slate-200 flex items-start gap-2 text-[11px] text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-navy-600 shrink-0 mt-0.5" />
                  <span>
                    For driver privacy, phone number, licence number, and inspection history are hidden in Citizen mode. Switch to{' '}
                    <strong className="text-navy-800">Traffic Police Officer</strong> or{' '}
                    <strong className="text-navy-800">Admin</strong> above to inspect full records.
                  </span>
                </div>
                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-left space-y-3">
                  <h4 className="text-sm font-bold text-navy-800">Public Driver Record</h4>
                  <div className="flex items-center justify-between text-xs"><span className="text-slate-500">Police inspection records</span><strong className="text-navy-800">{vehicleInspections.length}</strong></div>
                  <div className="flex items-center justify-between text-xs"><span className="text-slate-500">Complaints filed</span><strong className="text-rose-700">{grievances.filter((g) => (g.vehicle_number || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === activeDriver.vehicle_number.replace(/[^a-z0-9]/gi, '').toUpperCase()).length}</strong></div>
                  <div className="border-t border-slate-100 pt-2"><p className="text-xs font-semibold text-slate-600 mb-2">Police remarks / inspection findings</p>{vehicleInspections.length ? vehicleInspections.slice(0,5).map((ins) => <div key={ins.id} className="border-b last:border-0 border-slate-100 py-2 text-xs"><div className="flex justify-between gap-2"><strong>{ins.result}{ins.violation_type && ins.violation_type !== 'None' ? ` — ${ins.violation_type}` : ''}</strong><span className="text-slate-400">{formatDateTime(ins.inspected_at)}</span></div><p className="mt-1 text-slate-600">{ins.notes || 'No remarks recorded.'}</p></div>) : <p className="text-xs text-slate-500">No police inspection remarks recorded yet.</p>}</div>
                  <div className="border-t border-slate-100 pt-2"><p className="text-xs font-semibold text-slate-600 mb-2">Complaint status</p>{grievances.filter((g) => (g.vehicle_number || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === activeDriver.vehicle_number.replace(/[^a-z0-9]/gi, '').toUpperCase()).slice(0,5).map((g) => <div key={g.id} className="py-1.5 text-xs"><div className="flex justify-between gap-2"><strong>{g.category || 'Complaint'}</strong><StatusBadge status={g.status} /></div><p className="text-slate-600 mt-1">{g.description}</p>{g.resolution_note && <p className="text-emerald-700 mt-1">Police action: {g.resolution_note}</p>}</div>)}{!grievances.some((g) => (g.vehicle_number || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === activeDriver.vehicle_number.replace(/[^a-z0-9]/gi, '').toUpperCase()) && <p className="text-xs text-slate-500">No complaints recorded.</p>}</div>
                  <p className="text-[10px] text-slate-400">Public view shows reports in this app's registry, not a live government database.</p>
                </div>
              </div>
            ) : (
              <div className="mt-5 w-full rounded-xl bg-navy-50/70 border border-navy-100 p-4 text-left space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-navy-700 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-autoamber-600" />
                  Authorized Officer Details
                </p>
                <div className="grid grid-cols-1 gap-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <CreditCard className="w-3.5 h-3.5" /> Licence No.
                    </span>
                    <span className="font-mono font-semibold text-navy-900">
                      {activeDriver.license_number}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Phone className="w-3.5 h-3.5" /> Phone
                    </span>
                    <span className="font-mono font-semibold text-navy-900">
                      {activeDriver.phone}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <BadgeCheck className="w-3.5 h-3.5" /> Badge ID
                    </span>
                    <span className="font-mono font-semibold text-navy-900">
                      {activeDriver.badge_number || '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <MapPin className="w-3.5 h-3.5" /> Assigned Stand
                    </span>
                    <span className="font-semibold text-navy-900">
                      {activeDriver.stand}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Moon className="w-3.5 h-3.5" /> Night Duty
                    </span>
                    <span className="font-semibold text-navy-900">
                      {activeDriver.night_permit ? 'Authorized' : 'Day Only / Suspended'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Calendar className="w-3.5 h-3.5" /> Permit Valid Until
                    </span>
                    <span
                      className={`font-semibold ${
                        expired ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatDate(activeDriver.permit_valid_until)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Fitness / Insurance</span>
                    <span className="font-medium text-slate-700 text-[11px]">
                      {formatDate(activeDriver.fitness_valid_until)} •{' '}
                      {formatDate(activeDriver.insurance_valid_until)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Citizen Active Ride Panel with Emergency Contact Alert & Evidence Upload */}
        {!isOfficer && isRideActiveForCurrentVehicle && (
          <div className="lg:col-span-7 space-y-5">
            {/* Live Ride Status & Simulated SMS/WhatsApp Alert */}
            <div className="bg-white rounded-xl border-2 border-emerald-500/70 shadow-card overflow-hidden">
              <div className="bg-emerald-600 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 animate-pulse" />
                  <span className="text-sm font-bold tracking-tight">
                    Ride Started — Active Safety Mode
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold bg-white/20 px-2.5 py-0.5 rounded-full">
                  {activeRide.vehicleNumber}
                </span>
              </div>

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Started At
                    </span>
                    <span className="font-semibold text-navy-900 mt-0.5 block">
                      {formatDateTime(activeRide.startedAt)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Vehicle / Driver
                    </span>
                    <span className="font-semibold text-navy-900 mt-0.5 block truncate">
                      {activeRide.driverName}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Boarding Stand
                    </span>
                    <span className="font-semibold text-navy-900 mt-0.5 block truncate">
                      {activeRide.stand}
                    </span>
                  </div>
                </div>

                {/* Quick Safety Reminder */}
                <div className="rounded-lg bg-autoamber-50 border border-autoamber-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-navy-900">
                  <Video className="w-4 h-4 text-autoamber-600 shrink-0 mt-0.5" />
                  <span>
                    Keep audio or video recording handy during the trip. You can capture or upload a clip below for tamper-evident SHA-256 hashing.
                  </span>
                </div>

                {/* Simulated SMS / WhatsApp Emergency Contact Alert Preview */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-navy-800 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                      Simulated Emergency Contact Alert
                    </p>
                    <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-slate-200 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setAlertChannel('whatsapp')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                          alertChannel === 'whatsapp'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertChannel('sms')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                          alertChannel === 'sms'
                            ? 'bg-navy-800 text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Smartphone className="w-3 h-3" />
                        SMS
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label
                      htmlFor="emergency-contact-input"
                      className="text-[11px] font-semibold text-slate-600 shrink-0"
                    >
                      Emergency Contact:
                    </label>
                    <input
                      id="emergency-contact-input"
                      type="tel"
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-navy-900 focus:border-navy-700 focus:outline-none"
                    />
                  </div>

                  <div
                    className={`rounded-xl p-3.5 text-xs leading-relaxed border ${
                      alertChannel === 'whatsapp'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider mb-1 opacity-75">
                      <span>
                        {alertChannel === 'whatsapp'
                          ? `WhatsApp Preview → ${emergencyContact || 'Contact'}`
                          : `SMS Preview → ${emergencyContact || 'Contact'}`}
                      </span>
                      <span>Demo Preview (not actually sent)</span>
                    </div>
                    <p>{emergencyAlertText}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleCopyAlert}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 transition-colors"
                    >
                      {copiedAlert ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Alert Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Alert Text</span>
                        </>
                      )}
                    </button>
                    <span className="text-[11px] text-slate-500">
                      Police Helpline: <strong className="text-navy-800">112</strong>
                    </span>
                  </div>
                </div>

                {/* Evidence Upload & Anti-Tamper Verification inside Active Ride */}
                <EvidenceUploader
                  evidence={rideEvidence}
                  onEvidenceChange={setRideEvidence}
                  compact
                  title="Ride Safety Evidence (Video / Audio)"
                  subtitle="Record a live clip of the number plate or trip audio, or upload a file to compute an instant SHA-256 anti-tamper hash."
                />

                {/* Shortcut to forward evidence to Grievances form */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (onForwardEvidenceToGrievance) {
                        onForwardEvidenceToGrievance({
                          vehicleNumber: activeRide.vehicleNumber,
                          stand: activeRide.stand,
                          evidence: rideEvidence,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-navy-800 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-700 transition-colors"
                  >
                    <MessageSquareWarning className="w-3.5 h-3.5 text-autoamber-400" />
                    <span>
                      {rideEvidence
                        ? 'File Grievance with Attached Evidence'
                        : 'Report an Issue with This Ride'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Police / Admin Enforcement Panel */}
        {isOfficer && (
          <div className="lg:col-span-7 space-y-5">
            {/* Log Inspection or Violation Form */}
            <form
              onSubmit={handleSubmitInspection}
              className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-navy-800 flex items-center gap-2">
                    <ClipboardPlus className="w-4 h-4 text-autoamber-500" />
                    Log Inspection / Violation
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Recording as{' '}
                    <span className="font-semibold text-navy-700">
                      {roleMeta?.officerName}
                    </span>{' '}
                    for{' '}
                    <span className="font-mono font-semibold text-navy-800">
                      {activeDriver.vehicle_number}
                    </span>
                  </p>
                </div>
              </div>

              {/* Result Selector Buttons */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                  Inspection Result
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['Passed', 'Warning', 'Violation'].map((opt) => {
                    const active = result === opt;
                    const styles = {
                      Passed: active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50',
                      Warning: active
                        ? 'bg-autoamber-500 text-navy-900 border-autoamber-500 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50',
                      Violation: active
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50',
                    };
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setResult(opt)}
                        className={`rounded-xl border py-2.5 px-3 text-xs sm:text-sm font-semibold transition-all ${styles[opt]}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Violation Type + Fine */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="ins-violation"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Violation / Finding Category
                  </label>
                  <select
                    id="ins-violation"
                    value={violationType}
                    onChange={(e) => setViolationType(e.target.value)}
                    disabled={result === 'Passed'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  >
                    {VIOLATION_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ins-fine"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Fine Amount (₹)
                  </label>
                  <input
                    id="ins-fine"
                    type="number"
                    min="0"
                    step="50"
                    value={fineAmount}
                    onChange={(e) => setFineAmount(e.target.value)}
                    disabled={result === 'Passed'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-navy-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  />
                </div>
              </div>

              {/* Field Notes */}
              <div>
                <label
                  htmlFor="ins-notes"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Officer Field Remarks
                </label>
                <textarea
                  id="ins-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter meter seal status, QR visibility, uniform check, or violation notes..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60 transition-colors shadow-sm"
              >
                <ClipboardCheck className="w-4 h-4 text-autoamber-400" />
                <span>{submitting ? 'Saving...' : 'Log Inspection Record'}</span>
              </button>
            </form>

            {/* Vehicle Inspection History */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <h3 className="text-sm font-bold text-navy-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-navy-600" />
                  Inspection History ({activeDriver.vehicle_number})
                </h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                  {vehicleInspections.length} records
                </span>
              </div>

              {vehicleInspections.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  No field inspections recorded yet for this vehicle.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {vehicleInspections.map((ins) => (
                    <li key={ins.id} className="p-4 hover:bg-slate-50/70 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={ins.result} />
                          {ins.violation_type && ins.violation_type !== 'None' && (
                            <span className="text-xs font-semibold text-navy-800">
                              {ins.violation_type}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          {Number(ins.fine_amount) > 0 && (
                            <span className="font-bold text-rose-700 tabular-nums">
                              Fine: {formatCurrency(ins.fine_amount)}
                            </span>
                          )}
                          <span className="text-slate-400">
                            {formatDateTime(ins.inspected_at)}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {ins.notes}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Logged by {ins.officer_name} • {ins.stand}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
