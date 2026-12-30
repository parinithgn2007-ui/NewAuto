import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import AuthPanel from './components/AuthPanel';
import SecureEnforcementPanel from './components/SecureEnforcementPanel';
import SecureLiveToolsPanel from './components/SecureLiveToolsPanel';
import useAuthSession from './hooks/useAuthSession';
import RoleDashboard from './components/RoleDashboard';
import FareCalculatorTab from './components/FareCalculatorTab';
import QrVerificationTab from './components/QrVerificationTab';
import NightPermitsTab from './components/NightPermitsTab';
import GrievancesTab from './components/GrievancesTab';
import ToastContainer from './components/ToastContainer';
import RidePortalTab from './components/RidePortalTab';
import {
  loadAllData,
  resetLocalDemoData,
  updateDriverPermit,
  registerDriverRecord,
  logInspectionRecord,
  submitGrievanceRecord,
  resolveGrievanceRecord,
} from './lib/dataService';
import { DEMO_ROLES } from './data/mockData';
import { formatDateTime } from './utils/formatters';
import { Database, HardDrive, ShieldCheck } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const authState = useAuthSession();
  const [role, setRole] = useState('citizen');

  const [drivers, setDrivers] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [dataSource, setDataSource] = useState('local');
  const [sourceNote, setSourceNote] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [fareStandId, setFareStandId] = useState('ksrtc');
  const [permitStandFilter, setPermitStandFilter] = useState('All');
  const [grievancePrefill, setGrievancePrefill] = useState(null);

  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((toast) => {
    const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next = { id, type: 'info', ...toast };
    setToasts((prev) => [...prev.slice(-3), next]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Support deep-linking from scanned QR code (?tab=verify&vehicle=KA-14-...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const vehicleParam = params.get('vehicle');
    if (vehicleParam) {
      setSelectedVehicle(vehicleParam.toUpperCase());
      setActiveTab('verify');
    } else if (
      tabParam &&
      ['dashboard', 'fare', 'verify', 'permits', 'grievances', 'rides', 'secure-account', 'secure-enforcement', 'secure-live-tools'].includes(tabParam)
    ) {
      setActiveTab(tabParam);
    }
  }, []);

  // Load initial records from Supabase with automatic fallback to mockData.js
  useEffect(() => {
    let mounted = true;
    (async () => {
      const result = await loadAllData();
      if (!mounted) return;
      setDrivers(result.drivers);
      setInspections(result.inspections);
      setGrievances(result.grievances);
      setDataSource(result.source);
      setSourceNote(result.note);
      if (result.drivers.length > 0) {
        setSelectedVehicle((prev) =>
          result.drivers.some((d) => d.vehicle_number === prev)
            ? prev
            : result.drivers[0].vehicle_number
        );
      }
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleRoleChange = (nextRole) => {
    setRole(nextRole);
    // Each role opens its own landing workflow instead of retaining another portal's tab.
    setActiveTab(nextRole === 'driver' ? 'rides' : 'dashboard');
    const meta = DEMO_ROLES.find((r) => r.id === nextRole);
    addToast({
      type: 'info',
      title: `Switched to ${meta?.label}`,
      message: meta?.description || 'Role permissions updated.',
    });
  };

  const handleResetDemo = () => {
    const fresh = resetLocalDemoData();
    setDrivers(fresh.drivers);
    setInspections(fresh.inspections);
    setGrievances(fresh.grievances);
    setSelectedVehicle(fresh.drivers[0].vehicle_number);
    setPermitStandFilter('All');
    setRole('citizen');
    addToast({
      type: 'info',
      title: 'Demo Data Reset',
      message: 'Restored Shivamogga KA-14 seed drivers, inspections, and grievances.',
    });
  };

  const handleApprovePermit = async (driver) => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const validUntil = nextYear.toISOString().split('T')[0];

    const { drivers: updated, synced } = await updateDriverPermit(
      driver.id,
      {
        permit_status: 'Active',
        night_permit: true,
        permit_valid_until: validUntil,
      },
      drivers
    );
    setDrivers(updated);
    addToast({
      type: 'success',
      title: 'Night-Duty Permit Approved',
      message: `${driver.vehicle_number} (${driver.driver_name}) authorized until ${validUntil}${
        synced ? ' • Synced to Supabase' : ''
      }.`,
    });
  };

  const handleRevokePermit = async (driver) => {
    const { drivers: updated, synced } = await updateDriverPermit(
      driver.id,
      {
        permit_status: 'Revoked',
        night_permit: false,
      },
      drivers
    );
    setDrivers(updated);
    addToast({
      type: 'warning',
      title: 'Permit Revoked',
      message: `Night-duty access revoked for ${driver.vehicle_number} (${driver.driver_name})${
        synced ? ' • Synced to Supabase' : ''
      }.`,
    });
  };

  const handleRegisterDriver = async (newDriver) => {
    const { drivers: updated, synced } = await registerDriverRecord(newDriver, drivers);
    setDrivers(updated);
    setSelectedVehicle(newDriver.vehicle_number);
    addToast({
      type: 'success',
      title: 'Driver Registered',
      message: `${newDriver.vehicle_number} (${newDriver.driver_name}) added as ${newDriver.permit_status}${
        synced ? ' • Synced to Supabase' : ''
      }.`,
    });
  };

  const handleLogInspection = async (newInspection) => {
    const { inspections: updated, synced } = await logInspectionRecord(
      newInspection,
      inspections
    );
    setInspections(updated);
    addToast({
      type: newInspection.result === 'Violation' ? 'warning' : 'success',
      title: `Inspection Logged (${newInspection.result})`,
      message: `Recorded for ${newInspection.vehicle_number} by ${newInspection.officer_name}${
        synced ? ' • Synced to Supabase' : ''
      }.`,
    });
  };

  const handleSubmitGrievance = async (newGrievance) => {
    const { grievances: updated, synced } = await submitGrievanceRecord(
      newGrievance,
      grievances
    );
    setGrievances(updated);
    addToast({
      type: 'success',
      title: 'Grievance Submitted',
      message: `Auto-categorized as "${newGrievance.category}" for ${newGrievance.vehicle_number}${
        synced ? ' • Synced to Supabase' : ''
      }.`,
    });
  };

  const handleResolveGrievance = async (grievance, note) => {
    const { grievances: updated, synced } = await resolveGrievanceRecord(
      grievance.id,
      note,
      grievances
    );
    setGrievances(updated);
    addToast({
      type: 'success',
      title: 'Grievance Marked Resolved',
      message: `Case for ${grievance.vehicle_number} (${grievance.category}) closed${
        synced ? ' • Synced to Supabase' : ''
      }.`,
    });
  };

  const handleVerifyVehicle = (vehicleNumber) => {
    setSelectedVehicle(vehicleNumber);
    setActiveTab('verify');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSafetyAlert = useCallback(
    (driver) => {
      addToast({
        type: 'warning',
        title: `Safety Reminder • ${driver.vehicle_number}`,
        message:
          'Safety Reminder: Consider recording a short video or audio clip of the auto number plate and ride start for your safety.',
      });
    },
    [addToast]
  );

  const handleRideStarted = useCallback(
    (ride) => {
      addToast({
        type: 'success',
        title: `Ride Started • ${ride.vehicleNumber}`,
        message: `Started at ${formatDateTime(
          ride.startedAt
        )}. Simulated emergency contact alert preview is ready. Keep audio/video recording handy.`,
      });
    },
    [addToast]
  );

  const handleRideEnded = useCallback(
    (ride) => {
      addToast({
        type: 'info',
        title: `Ride Ended • ${ride.vehicleNumber}`,
        message: 'Active safety mode closed. Stay safe and file a grievance if needed.',
      });
    },
    [addToast]
  );

  const handleForwardEvidenceToGrievance = useCallback(
    (payload) => {
      setGrievancePrefill(payload);
      setActiveTab('grievances');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      addToast({
        type: 'info',
        title: 'Ride Details Attached',
        message: payload.evidence
          ? `Forwarded ${payload.vehicleNumber} and hashed evidence to Grievances form.`
          : `Pre-filled ${payload.vehicleNumber} in the Grievances form.`,
      });
    },
    [addToast]
  );

  const handleSelectStandForFare = (standId) => {
    setFareStandId(standId);
    setActiveTab('fare');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectStandForPermits = (standName) => {
    setPermitStandFilter(standName);
    setActiveTab('permits');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openGrievancesCount = grievances.filter((g) => g.status === 'Open').length;
  const pendingCount = drivers.filter((d) => d.permit_status === 'Pending').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-900">
      <Navbar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        role={role}
        onRoleChange={handleRoleChange}
        onResetDemo={handleResetDemo}
        dataSource={dataSource}
        openGrievancesCount={openGrievancesCount}
        pendingCount={pendingCount}
      />

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center shadow-card">
            <div className="mx-auto h-8 w-8 rounded-full border-4 border-navy-100 border-t-navy-800 animate-spin" />
            <p className="text-sm font-medium text-slate-600 mt-3">
              Loading Shivamogga Prepaid Auto records...
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'secure-enforcement' && <SecureEnforcementPanel session={authState.session} />}
            {activeTab === 'secure-live-tools' && <SecureLiveToolsPanel session={authState.session} />}
            {activeTab === 'secure-account' && (
              <div className="space-y-4">
                <div className="mx-auto max-w-xl rounded-xl border border-autoamber-200 bg-autoamber-50 p-4 text-sm text-autoamber-950">
                  <strong>Secure account mode</strong> uses Supabase Auth and database-backed identity. Demo role switching below remains a local preview only and does not grant real police/admin access.
                  {authState.error && <p className="mt-2 text-rose-700">Auth status: {authState.error}</p>}
                  {authState.loading && <p className="mt-2">Restoring secure session…</p>}
                </div>
                <AuthPanel session={authState.session} onAuthenticated={() => {}} onSignedOut={() => {}} />
              </div>
            )}
            {activeTab === 'rides' && <RidePortalTab role={role} onToast={addToast} />}
            {activeTab === 'dashboard' && (
              <RoleDashboard
                drivers={drivers}
                inspections={inspections}
                grievances={grievances}
                role={role}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'fare' && (
              <FareCalculatorTab
                initialStandId={fareStandId}
                onReceiptGenerated={(rcp) =>
                  addToast({
                    type: 'success',
                    title: 'Digital Trip Receipt Ready',
                    message: `${rcp.receiptNo} issued for ${rcp.stand.name} → ${rcp.destination} (₹${rcp.total}).`,
                  })
                }
              />
            )}

            {activeTab === 'verify' && (
              <QrVerificationTab
                drivers={drivers}
                inspections={inspections}
                grievances={grievances}
                role={role}
                selectedVehicle={selectedVehicle}
                onSelectVehicle={setSelectedVehicle}
                onLogInspection={handleLogInspection}
                onSafetyAlert={handleSafetyAlert}
                onRideStarted={handleRideStarted}
                onRideEnded={handleRideEnded}
                onForwardEvidenceToGrievance={handleForwardEvidenceToGrievance}
              />
            )}

            {activeTab === 'permits' && (
              <NightPermitsTab
                drivers={drivers}
                role={role}
                initialStandFilter={permitStandFilter}
                onClearStandFilter={() => setPermitStandFilter('All')}
                onApprovePermit={handleApprovePermit}
                onRevokePermit={handleRevokePermit}
                onRegisterDriver={handleRegisterDriver}
                onVerifyVehicle={handleVerifyVehicle}
              />
            )}

            {activeTab === 'grievances' && (
              <GrievancesTab
                drivers={drivers}
                grievances={grievances}
                role={role}
                prefill={grievancePrefill}
                onClearPrefill={() => setGrievancePrefill(null)}
                onSubmitGrievance={handleSubmitGrievance}
                onResolveGrievance={handleResolveGrievance}
                onVerifyVehicle={handleVerifyVehicle}
              />
            )}
          </>
        )}
      </main>

      {/* Civic Footer */}
      <footer className="no-print border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-navy-800 shrink-0" />
            <span>
              <strong className="text-navy-800">
                Shivamogga Prepaid Auto &amp; Traffic Police Portal (PS-05)
              </strong>{' '}
              • Emergency Helpline: <strong className="text-navy-800">112</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            {dataSource === 'supabase' ? (
              <Database className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <HardDrive className="w-3.5 h-3.5 text-autoamber-600" />
            )}
            <span>{sourceNote || 'Local demo mode'}</span>
          </div>
        </div>
      </footer>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
