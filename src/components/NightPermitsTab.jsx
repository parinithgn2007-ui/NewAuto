import React, { useMemo, useState, useEffect } from 'react';
import {
  MoonStar,
  UserPlus,
  Search,
  CheckCircle2,
  Ban,
  QrCode,
  Lock,
  X,
} from 'lucide-react';
import { AUTO_STANDS } from '../data/mockData';
import StatusBadge from './StatusBadge';
import { formatDate, isPermitExpired } from '../utils/formatters';

export default function NightPermitsTab({
  drivers,
  role,
  initialStandFilter,
  onClearStandFilter,
  onApprovePermit,
  onRevokePermit,
  onRegisterDriver,
  onVerifyVehicle,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [standFilter, setStandFilter] = useState(initialStandFilter || 'All');
  const [showRegisterForm, setShowRegisterForm] = useState(false);

  // Registration form fields
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [phone, setPhone] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [stand, setStand] = useState(AUTO_STANDS[0].name);
  const [requestNight, setRequestNight] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const isOfficer = role === 'police' || role === 'admin';

  useEffect(() => {
    if (initialStandFilter) {
      setStandFilter(initialStandFilter);
    }
  }, [initialStandFilter]);

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers.filter((d) => {
      if (standFilter !== 'All' && d.stand !== standFilter) return false;
      if (statusFilter === 'Night Active') {
        if (!(d.permit_status === 'Active' && d.night_permit && !isPermitExpired(d))) {
          return false;
        }
      } else if (statusFilter !== 'All' && d.permit_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.vehicle_number.toLowerCase().includes(q) ||
        d.driver_name.toLowerCase().includes(q) ||
        d.stand.toLowerCase().includes(q) ||
        (isOfficer && d.license_number.toLowerCase().includes(q))
      );
    });
  }, [drivers, searchQuery, statusFilter, standFilter, isOfficer]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const normalizedVehicle = vehicleNumber.trim().toUpperCase();
    if (!normalizedVehicle || !driverName.trim() || !phone.trim() || !licenseNumber.trim()) {
      setFormError('Please fill in vehicle number, driver name, phone, and licence number.');
      return;
    }
    if (drivers.some((d) => d.vehicle_number.toUpperCase() === normalizedVehicle)) {
      setFormError(`Vehicle ${normalizedVehicle} is already registered.`);
      return;
    }

    const validUntilDate = new Date();
    validUntilDate.setFullYear(validUntilDate.getFullYear() + 1);
    const validUntil = validUntilDate.toISOString().split('T')[0];

    const newDriver = {
      id: `drv-${Date.now()}`,
      vehicle_number: normalizedVehicle,
      driver_name: driverName.trim(),
      phone: phone.trim(),
      license_number: licenseNumber.trim().toUpperCase(),
      stand,
      permit_status: isOfficer ? 'Active' : 'Pending',
      night_permit: requestNight && isOfficer,
      permit_valid_until: validUntil,
      badge_number: `SMG-${requestNight ? 'N' : 'D'}-${Math.floor(400 + Math.random() * 599)}`,
      fitness_valid_until: validUntil,
      insurance_valid_until: validUntil,
    };

    setSaving(true);
    try {
      await onRegisterDriver(newDriver);
      setVehicleNumber('');
      setDriverName('');
      setPhone('');
      setLicenseNumber('');
      setStand(AUTO_STANDS[0].name);
      setRequestNight(true);
      setShowRegisterForm(false);
    } finally {
      setSaving(false);
    }
  };

  const statusChips = ['All', 'Night Active', 'Active', 'Pending', 'Expired', 'Revoked'];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-autoamber-600">
            10:00 PM – 05:00 AM Safe Transit Authorization
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-800 tracking-tight mt-0.5 flex items-center gap-2">
            Night-Duty Permits Registry
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Track KA-14 driver verification, approve or revoke night permits, and register new auto-rickshaws.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRegisterForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700 transition-colors shadow-sm self-start sm:self-auto"
        >
          {showRegisterForm ? (
            <>
              <X className="w-4 h-4 text-autoamber-400" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4 text-autoamber-400" />
              <span>Register New Driver</span>
            </>
          )}
        </button>
      </div>

      {/* Role Context Banner */}
      {!isOfficer && (
        <div className="rounded-xl bg-navy-50 border border-navy-100 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-navy-800">
          <Lock className="w-4 h-4 text-navy-600 shrink-0" />
          <span>
            Viewing in <strong>Citizen / Passenger</strong> mode: private driver phone and licence numbers are masked, and Approve / Revoke actions require{' '}
            <strong>Traffic Police Officer</strong> or <strong>Admin</strong> access.
          </span>
        </div>
      )}

      {/* Register New Driver Form */}
      {showRegisterForm && (
        <form
          onSubmit={handleRegisterSubmit}
          className="bg-white rounded-xl border-2 border-navy-800/15 p-5 sm:p-6 shadow-card space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-navy-800 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-autoamber-500" />
                Register New KA-14 Auto Driver
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOfficer
                  ? 'Registered directly as Active under your officer authority.'
                  : 'Submitted applications enter Pending status for Traffic Police verification.'}
              </p>
            </div>
          </div>

          {formError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Vehicle Number *
              </label>
              <input
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="e.g., KA-14-E-4820"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase text-navy-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Driver Full Name *
              </label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="e.g., Santosh Kumar B."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Mobile Number *
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98450 XXXXX"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Driving Licence No. *
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="KA14-2023-0049120"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase text-navy-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Assigned Prepaid Stand *
              </label>
              <select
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

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2.5 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 w-full hover:bg-autoamber-50/50 transition-colors">
                <input
                  type="checkbox"
                  checked={requestNight}
                  onChange={(e) => setRequestNight(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-700"
                />
                <span className="text-xs font-semibold text-navy-800 flex items-center gap-1.5">
                  <MoonStar className="w-3.5 h-3.5 text-autoamber-600" />
                  Include Night-Duty Permit
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowRegisterForm(false)}
              className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-autoamber-500 px-5 py-2.5 text-sm font-bold text-navy-900 hover:bg-autoamber-400 disabled:opacity-60 transition-colors shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Registering...' : 'Save Driver Record'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters & Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isOfficer
                  ? 'Search vehicle, driver name, licence, or stand...'
                  : 'Search vehicle number, driver name, or stand...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
            />
          </div>

          <select
            value={standFilter}
            onChange={(e) => {
              setStandFilter(e.target.value);
              if (e.target.value === 'All' && onClearStandFilter) onClearStandFilter();
            }}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-navy-900 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15 md:w-60"
          >
            <option value="All">All Prepaid Stands</option>
            {AUTO_STANDS.map((st) => (
              <option key={st.id} value={st.name}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {statusChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setStatusFilter(chip)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === chip
                  ? 'bg-navy-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Drivers Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4 sm:px-5 whitespace-nowrap">Vehicle</th>
                <th className="py-3 px-4 whitespace-nowrap">Driver</th>
                {isOfficer && (
                  <th className="py-3 px-4 whitespace-nowrap">Licence / Phone</th>
                )}
                <th className="py-3 px-4 whitespace-nowrap">Stand</th>
                <th className="py-3 px-4 whitespace-nowrap">Permit Status</th>
                <th className="py-3 px-4 whitespace-nowrap">Valid Until</th>
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                  {isOfficer ? 'Actions' : 'QR Card'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {filteredDrivers.map((drv) => {
                const expired = isPermitExpired(drv);
                const isNightActive =
                  drv.permit_status === 'Active' && drv.night_permit && !expired;

                return (
                  <tr key={drv.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 sm:px-5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onVerifyVehicle(drv.vehicle_number)}
                        className="font-mono text-xs font-bold text-navy-800 bg-autoamber-100/70 hover:bg-autoamber-200 px-2.5 py-1 rounded-md ring-1 ring-autoamber-300/70 transition-colors"
                      >
                        {drv.vehicle_number}
                      </button>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-navy-900">{drv.driver_name}</p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {drv.badge_number || '—'}
                      </p>
                    </td>
                    {isOfficer && (
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs text-slate-700">
                          {drv.license_number}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {drv.phone}
                        </p>
                      </td>
                    )}
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {drv.stand}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge status={drv.permit_status} />
                        {isNightActive && (
                          <StatusBadge status="Night Permit" label="Night" />
                        )}
                      </div>
                    </td>
                    <td
                      className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${
                        expired ? 'text-rose-600' : 'text-slate-600'
                      }`}
                    >
                      {formatDate(drv.permit_valid_until)}
                    </td>
                    <td className="py-3 px-4 sm:px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onVerifyVehicle(drv.vehicle_number)}
                          title="View QR Pass"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-100 transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">QR</span>
                        </button>

                        {isOfficer && (
                          <>
                            <button
                              type="button"
                              disabled={isNightActive}
                              onClick={() => onApprovePermit(drv)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={drv.permit_status === 'Revoked'}
                              onClick={() => onRevokePermit(drv)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Revoke</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredDrivers.length === 0 && (
                <tr>
                  <td
                    colSpan={isOfficer ? 7 : 6}
                    className="py-10 text-center text-sm text-slate-500"
                  >
                    No drivers match your current search or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
