import React, { useMemo, useState, useEffect } from 'react';
import {
  MessageSquareWarning,
  Send,
  Sparkles,
  CheckCircle2,
  MapPin,
  Clock,
  Lock,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  FileAudio,
  FileVideo,
} from 'lucide-react';
import { AUTO_STANDS } from '../data/mockData';
import { categorizeGrievance } from '../lib/dataService';
import StatusBadge from './StatusBadge';
import EvidenceUploader from './EvidenceUploader';
import {
  extractPersistedEvidence,
  formatFileSize,
  shortHash,
} from '../utils/evidenceIntegrity';
import { formatDateTime } from '../utils/formatters';

export default function GrievancesTab({
  drivers,
  grievances,
  role,
  prefill,
  onClearPrefill,
  onSubmitGrievance,
  onResolveGrievance,
  onVerifyVehicle,
}) {
  const [vehicleNumber, setVehicleNumber] = useState(
    drivers[0]?.vehicle_number || 'KA-14-A-1042'
  );
  const [stand, setStand] = useState(AUTO_STANDS[0].name);
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [evidence, setEvidence] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [statusFilter, setStatusFilter] = useState('All');
  const [resolvingId, setResolvingId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const isOfficer = role === 'police' || role === 'admin';

  // Accept ride-safety prefill (vehicle, stand, attached evidence) from QR Verification tab
  useEffect(() => {
    if (!prefill) return;
    if (prefill.vehicleNumber) setVehicleNumber(prefill.vehicleNumber);
    if (prefill.stand) setStand(prefill.stand);
    if (prefill.evidence) setEvidence(prefill.evidence);
    if (onClearPrefill) onClearPrefill();
  }, [prefill, onClearPrefill]);

  const detectedCategory = useMemo(
    () => (description.trim() ? categorizeGrievance(description) : null),
    [description]
  );

  const filteredGrievances = useMemo(() => {
    const list = [...grievances].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
    if (statusFilter === 'All') return list;
    return list.filter((g) => g.status === statusFilter);
  }, [grievances, statusFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim()) return;

    const category = categorizeGrievance(description);
    const persistedEvidence = extractPersistedEvidence(evidence);

    const newGrievance = {
      id: `grv-${Date.now()}`,
      vehicle_number: vehicleNumber.trim().toUpperCase() || 'UNKNOWN',
      stand,
      category,
      description: description.trim(),
      reporter_name: reporterName.trim() || 'Anonymous Citizen',
      reporter_phone: reporterPhone.trim() || 'Not provided',
      status: 'Open',
      resolution_note: '',
      ...(persistedEvidence || {}),
      created_at: new Date().toISOString(),
      resolved_at: null,
    };

    setSubmitting(true);
    try {
      await onSubmitGrievance(newGrievance);
      setDescription('');
      setReporterName('');
      setReporterPhone('');
      setEvidence(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResolve = async (grievance) => {
    await onResolveGrievance(grievance, resolutionNote.trim());
    setResolvingId(null);
    setResolutionNote('');
  };

  const handleCopyHash = async (id, hash) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-autoamber-600">
          Public Redressal &amp; Enforcement Desk
        </p>
        <h2 className="text-xl sm:text-2xl font-bold text-navy-800 tracking-tight mt-0.5">
          Citizen Grievances Portal
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Report fare overcharging, rash driving, or prepaid refusal with optional SHA-256 hashed video/audio evidence.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Public Complaint Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-navy-800 flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-autoamber-500" />
              File a Public Complaint
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Open to all passengers • No login required
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="grv-vehicle"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Auto Vehicle No.
              </label>
              <input
                id="grv-vehicle"
                list="ka14-vehicles"
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="KA-14-A-XXXX"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase text-navy-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              />
              <datalist id="ka14-vehicles">
                {drivers.map((d) => (
                  <option key={d.id} value={d.vehicle_number}>
                    {d.driver_name} — {d.stand}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="grv-stand"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Stand / Area
              </label>
              <select
                id="grv-stand"
                value={stand}
                onChange={(e) => setStand(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              >
                {AUTO_STANDS.map((st) => (
                  <option key={st.id} value={st.name}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <label
                htmlFor="grv-desc"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Complaint Description *
              </label>
              {detectedCategory && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy-800">
                  <Sparkles className="w-3 h-3 text-autoamber-500" />
                  Auto-tagged:
                  <StatusBadge status={detectedCategory} />
                </span>
              )}
            </div>
            <textarea
              id="grv-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder='Describe what happened (e.g., "Driver asked extra ₹50 / tried to overcharge" or "Very rash and unsafe driving near signal")'
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
            />
            <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
              Keywords <code className="bg-slate-100 px-1 rounded text-navy-700">extra</code> /{' '}
              <code className="bg-slate-100 px-1 rounded text-navy-700">overcharge</code> →{' '}
              <strong className="text-slate-600">Overcharging</strong> •{' '}
              <code className="bg-slate-100 px-1 rounded text-navy-700">rash</code> /{' '}
              <code className="bg-slate-100 px-1 rounded text-navy-700">unsafe</code> →{' '}
              <strong className="text-slate-600">Unsafe Driving</strong>
            </p>
          </div>

          {/* Evidence Upload & Anti-Tamper Verification */}
          <EvidenceUploader
            evidence={evidence}
            onEvidenceChange={setEvidence}
            title="Video / Audio Evidence (Optional)"
            subtitle="Record live via browser MediaRecorder or upload a clip. SHA-256 hash & integrity badge are saved with the report."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="grv-name"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Your Name (Optional)
              </label>
              <input
                id="grv-name"
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Anonymous if blank"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              />
            </div>

            <div>
              <label
                htmlFor="grv-phone"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Contact Phone (Optional)
              </label>
              <input
                id="grv-phone"
                type="tel"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                placeholder="+91 XXXXX XXXXX"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60 transition-colors shadow-sm"
          >
            <Send className="w-4 h-4 text-autoamber-400" />
            <span>{submitting ? 'Submitting...' : 'Submit Grievance'}</span>
          </button>
        </form>

        {/* Complaints List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-card">
            <div className="flex items-center gap-1.5">
              {['All', 'Open', 'Resolved'].map((chip) => {
                const count =
                  chip === 'All'
                    ? grievances.length
                    : grievances.filter((g) => g.status === chip).length;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setStatusFilter(chip)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      statusFilter === chip
                        ? 'bg-navy-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {chip} ({count})
                  </button>
                );
              })}
            </div>

            {!isOfficer && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Lock className="w-3 h-3" />
                Resolution is Officer/Admin only
              </span>
            )}
          </div>

          <div className="space-y-3">
            {filteredGrievances.map((grv) => {
              const isResolving = resolvingId === grv.id;
              const hasEvidence = Boolean(grv.evidence_hash || grv.evidence_filename);
              const isLiveVerified =
                grv.evidence_status === 'Verified Live Capture' ||
                grv.evidence_source === 'Live In-App Capture';

              return (
                <article
                  key={grv.id}
                  className={`bg-white rounded-xl border p-4 sm:p-5 shadow-card transition-all ${
                    grv.status === 'Open'
                      ? 'border-slate-200 border-l-4 border-l-rose-500'
                      : 'border-slate-200 border-l-4 border-l-emerald-500'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onVerifyVehicle(grv.vehicle_number)}
                        className="font-mono text-xs font-bold text-navy-800 bg-autoamber-100/70 hover:bg-autoamber-200 px-2 py-0.5 rounded ring-1 ring-autoamber-300/70 transition-colors"
                      >
                        {grv.vehicle_number}
                      </button>
                      <StatusBadge status={grv.category} />
                      <StatusBadge status={grv.status} />
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="w-3 h-3" />
                      {formatDateTime(grv.created_at)}
                    </span>
                  </div>

                  <p className="text-sm text-slate-800 mt-3 leading-relaxed">
                    {grv.description}
                  </p>

                  {/* Anti-Tamper Evidence Integrity Block */}
                  {hasEvidence && (
                    <div
                      className={`mt-3 rounded-xl border p-3 space-y-2 ${
                        isLiveVerified
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-amber-50/70 border-amber-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                            isLiveVerified
                              ? 'bg-white text-emerald-800 ring-emerald-300'
                              : 'bg-white text-amber-900 ring-amber-300'
                          }`}
                        >
                          {isLiveVerified ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          {grv.evidence_status ||
                            (isLiveVerified
                              ? 'Verified Live Capture'
                              : 'Manual Review — External Upload')}
                        </span>

                        <span className="text-[11px] font-medium text-slate-600">
                          {grv.evidence_source || 'Device Upload'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-700">
                        <span className="inline-flex items-center gap-1.5 font-medium min-w-0">
                          {grv.evidence_mime?.startsWith('video/') ? (
                            <FileVideo className="w-3.5 h-3.5 text-navy-700 shrink-0" />
                          ) : (
                            <FileAudio className="w-3.5 h-3.5 text-navy-700 shrink-0" />
                          )}
                          <span className="truncate max-w-[200px]" title={grv.evidence_filename}>
                            {grv.evidence_filename || 'evidence-file'}
                          </span>
                          {grv.evidence_size ? (
                            <span className="text-slate-500 shrink-0">
                              ({formatFileSize(grv.evidence_size)})
                            </span>
                          ) : null}
                        </span>

                        {grv.evidence_timestamp && (
                          <span className="text-slate-500">
                            Hashed: {formatDateTime(grv.evidence_timestamp)}
                          </span>
                        )}
                      </div>

                      {grv.evidence_hash && (
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-black/10">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
                              SHA-256:
                            </span>
                            <code
                              className="font-mono text-[10.5px] text-navy-900 bg-white/90 border border-slate-200 rounded px-1.5 py-0.5 truncate"
                              title={grv.evidence_hash}
                            >
                              {isOfficer ? grv.evidence_hash : shortHash(grv.evidence_hash)}
                            </code>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyHash(grv.id, grv.evidence_hash)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-navy-800 hover:bg-white transition-colors shrink-0"
                            title="Copy full SHA-256 hash"
                          >
                            {copiedId === grv.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {grv.stand}
                      </span>
                      <span>
                        Reporter: <strong className="text-slate-700">{grv.reporter_name || 'Anonymous'}</strong>
                        {isOfficer && grv.reporter_phone && grv.reporter_phone !== 'Not provided'
                          ? ` • ${grv.reporter_phone}`
                          : ''}
                      </span>
                    </div>

                    {isOfficer && grv.status === 'Open' && !isResolving && (
                      <button
                        type="button"
                        onClick={() => {
                          setResolvingId(grv.id);
                          setResolutionNote('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Resolved</span>
                      </button>
                    )}
                  </div>

                  {/* Resolution Note Drawer for Officers */}
                  {isOfficer && isResolving && (
                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={resolutionNote}
                        onChange={(e) => setResolutionNote(e.target.value)}
                        placeholder="Optional action taken (e.g., warning issued, fine levied)"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmResolve(grv)}
                          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setResolvingId(null)}
                          className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Completed Resolution Display */}
                  {grv.status === 'Resolved' && (
                    <div className="mt-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                      <span className="font-semibold">Action Taken: </span>
                      {grv.resolution_note || 'Closed by Shivamogga Traffic Police.'}
                      {grv.resolved_at && (
                        <span className="block text-[10px] text-emerald-700 mt-0.5">
                          Resolved on {formatDateTime(grv.resolved_at)}
                        </span>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {filteredGrievances.length === 0 && (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                No grievances in this view.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
