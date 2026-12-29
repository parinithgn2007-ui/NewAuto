import { isSupabaseConfigured, supabase } from './supabaseClient';
// Production-facing portal starts with real records only; demo seed data is not loaded automatically.

const STORAGE_KEYS = {
  drivers: 'smg_ps05_drivers_v1',
  inspections: 'smg_ps05_inspections_v1',
  grievances: 'smg_ps05_grievances_v1',
};

const clone = (data) => JSON.parse(JSON.stringify(data));

function readLocal(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return clone(fallback);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : clone(fallback);
  } catch {
    return clone(fallback);
  }
}

function readRidePortalDrivers() {
  try {
    const portal = JSON.parse(window.localStorage.getItem('smg_ps05_ride_portal_v1') || 'null');
    if (!Array.isArray(portal?.drivers)) return [];
    return portal.drivers.map((d) => ({
      id: d.id, driver_name: d.driver_name, phone: d.phone, address: d.address,
      vehicle_number: d.vehicle_number, vehicle_type: d.vehicle_type,
      license_number: d.license_number, license_valid_until: d.license_valid_until,
      rc_number: d.rc_number, insurance_valid_until: d.insurance_valid_until,
      photo_name: d.photo_name || '', photo_data: d.photo_data || '',
      document_names: d.document_names || [],
      verification_status: d.verification_status, vehicle_status: d.vehicle_status,
      license_status: d.license_status || 'Pending',
      night_permit_status: d.night_permit_status || 'Not Applied',
      night_permit_valid_until: d.night_permit_valid_until || null,
      police_review_status: d.police_review_status || d.verification_status,
      police_remarks: d.police_remarks || '',
      police_reviewed_at: d.police_reviewed_at || null,
      police_reviewed_by: d.police_reviewed_by || '',
      online: Boolean(d.online), available: Boolean(d.available),
      created_at: d.created_at, source: 'ride-portal',
    }));
  } catch { return []; }
}

function mergeRidePortalDrivers(drivers) {
  const portalDrivers = readRidePortalDrivers();
  // Ride Portal is the authoritative demo source for driver verification decisions.
  // Match by ID OR vehicle registration to avoid stale duplicate records from the
  // legacy dashboard driver's table showing old "Pending" status after police review.
  const portalIds = new Set(portalDrivers.map((d) => String(d.id)));
  const portalVehicles = new Set(
    portalDrivers.map((d) => String(d.vehicle_number || '').trim().toUpperCase()).filter(Boolean)
  );
  const legacyUnique = drivers.filter((d) => {
    const id = String(d.id);
    const vehicle = String(d.vehicle_number || '').trim().toUpperCase();
    return !portalIds.has(id) && (!vehicle || !portalVehicles.has(vehicle));
  });
  return [...portalDrivers, ...legacyUnique];
}

function writeLocal(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export function resetLocalDemoData() {
  // Clear browser records rather than restoring fabricated sample people, vehicles or cases.
  writeLocal(STORAGE_KEYS.drivers, []);
  writeLocal(STORAGE_KEYS.inspections, []);
  writeLocal(STORAGE_KEYS.grievances, []);
  return { drivers: [], inspections: [], grievances: [] };
}

/**
 * Auto-categorizes a complaint description using required civic keywords.
 * - "extra" / "overcharge" -> "Overcharging"
 * - "rash" / "unsafe" -> "Unsafe Driving"
 */
export function categorizeGrievance(description = '') {
  const lower = description.toLowerCase();
  if (
    lower.includes('extra') ||
    lower.includes('overcharge') ||
    lower.includes('overcharg') ||
    lower.includes('double') ||
    lower.includes('meter tamper')
  ) {
    return 'Overcharging';
  }
  if (
    lower.includes('rash') ||
    lower.includes('unsafe') ||
    lower.includes('speeding') ||
    lower.includes('drunk') ||
    lower.includes('signal jump')
  ) {
    return 'Unsafe Driving';
  }
  if (
    lower.includes('refus') ||
    lower.includes('declin') ||
    lower.includes('denied') ||
    lower.includes('no ride')
  ) {
    return 'Refusal of Ride';
  }
  if (
    lower.includes('rude') ||
    lower.includes('abus') ||
    lower.includes('misbehav') ||
    lower.includes('harass')
  ) {
    return 'Misbehavior';
  }
  return 'General Complaint';
}

export async function loadAllData() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      drivers: mergeRidePortalDrivers(readLocal(STORAGE_KEYS.drivers, [])),
      inspections: readLocal(STORAGE_KEYS.inspections, []),
      grievances: readLocal(STORAGE_KEYS.grievances, []),
      source: 'local',
      note: 'Local storage mode — records entered in this portal are saved on this browser.',
    };
  }

  try {
    const [driversRes, inspectionsRes, grievancesRes] = await Promise.all([
      supabase.from('drivers').select('*').order('vehicle_number', { ascending: true }),
      supabase.from('inspections').select('*').order('inspected_at', { ascending: false }),
      supabase.from('grievances').select('*').order('created_at', { ascending: false }),
    ]);

    if (driversRes.error || inspectionsRes.error || grievancesRes.error) {
      throw new Error(
        driversRes.error?.message ||
          inspectionsRes.error?.message ||
          grievancesRes.error?.message ||
          'Supabase query failed'
      );
    }

    const hasDrivers = Array.isArray(driversRes.data) && driversRes.data.length > 0;
    const hasInspections =
      Array.isArray(inspectionsRes.data) && inspectionsRes.data.length > 0;
    const hasGrievances =
      Array.isArray(grievancesRes.data) && grievancesRes.data.length > 0;

    if (!hasDrivers && !hasInspections && !hasGrievances) {
      return {
        drivers: mergeRidePortalDrivers(readLocal(STORAGE_KEYS.drivers, [])),
        inspections: readLocal(STORAGE_KEYS.inspections, []),
        grievances: readLocal(STORAGE_KEYS.grievances, []),
        source: 'fallback-empty',
        note: 'Supabase connected. No records have been created yet.',
      };
    }

    const drivers = hasDrivers
      ? driversRes.data
      : readLocal(STORAGE_KEYS.drivers, []);
    const inspections = hasInspections
      ? inspectionsRes.data
      : readLocal(STORAGE_KEYS.inspections, []);
    const grievances = hasGrievances
      ? grievancesRes.data
      : readLocal(STORAGE_KEYS.grievances, []);

    writeLocal(STORAGE_KEYS.drivers, drivers);
    writeLocal(STORAGE_KEYS.inspections, inspections);
    writeLocal(STORAGE_KEYS.grievances, grievances);

    return {
      drivers,
      inspections,
      grievances,
      source: 'supabase',
      note: 'Connected live to Supabase.',
    };
  } catch (err) {
    console.warn('[PS-05] Supabase unreachable; loading browser-local records:', err);
    return {
      drivers: mergeRidePortalDrivers(readLocal(STORAGE_KEYS.drivers, [])),
      inspections: readLocal(STORAGE_KEYS.inspections, []),
      grievances: readLocal(STORAGE_KEYS.grievances, []),
      source: 'fallback-error',
      note: 'Supabase unavailable — using browser-local records.',
    };
  }
}

export async function updateDriverPermit(driverId, updates, currentDrivers) {
  const nextDrivers = currentDrivers.map((d) =>
    d.id === driverId ? { ...d, ...updates } : d
  );
  writeLocal(STORAGE_KEYS.drivers, nextDrivers);

  // Keep matching Ride Portal demo records in sync with police/admin decisions.
  try {
    const portal = JSON.parse(window.localStorage.getItem('smg_ps05_ride_portal_v1') || 'null');
    if (Array.isArray(portal?.drivers)) {
      portal.drivers = portal.drivers.map((d) => {
        if (String(d.id) !== String(driverId)) return d;
        const next = { ...d, ...updates };
        if (updates.permit_status === 'Active' && updates.night_permit === true) {
          next.night_permit_status = 'Approved';
          next.night_permit_valid_until = updates.permit_valid_until || next.night_permit_valid_until;
        }
        if (updates.permit_status === 'Revoked' || updates.night_permit === false) {
          next.night_permit_status = 'Rejected';
          next.night_permit_valid_until = null;
        }
        return next;
      });
      window.localStorage.setItem('smg_ps05_ride_portal_v1', JSON.stringify(portal));
    }
  } catch { /* Main dashboard updates remain saved. */ }

  let synced = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase
        .from('drivers')
        .update(updates)
        .eq('id', driverId);
      if (!error) synced = true;
    } catch (err) {
      console.warn('[PS-05] Failed to update driver in Supabase:', err);
    }
  }
  return { drivers: nextDrivers, synced };
}

export async function registerDriverRecord(newDriver, currentDrivers) {
  const nextDrivers = [newDriver, ...currentDrivers];
  writeLocal(STORAGE_KEYS.drivers, nextDrivers);

  let synced = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('drivers').insert([newDriver]);
      if (!error) synced = true;
    } catch (err) {
      console.warn('[PS-05] Failed to insert driver in Supabase:', err);
    }
  }
  return { drivers: nextDrivers, synced };
}

export async function logInspectionRecord(newInspection, currentInspections) {
  const nextInspections = [newInspection, ...currentInspections];
  writeLocal(STORAGE_KEYS.inspections, nextInspections);

  let synced = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('inspections').insert([newInspection]);
      if (!error) synced = true;
    } catch (err) {
      console.warn('[PS-05] Failed to insert inspection in Supabase:', err);
    }
  }
  return { inspections: nextInspections, synced };
}

export async function submitGrievanceRecord(newGrievance, currentGrievances) {
  const nextGrievances = [newGrievance, ...currentGrievances];
  writeLocal(STORAGE_KEYS.grievances, nextGrievances);

  let synced = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('grievances').insert([newGrievance]);
      if (!error) {
        synced = true;
      } else if (error.message?.toLowerCase().includes('column')) {
        // Fallback insert if an older Supabase table does not yet have evidence_* columns
        const {
          evidence_filename,
          evidence_size,
          evidence_mime,
          evidence_hash,
          evidence_timestamp,
          evidence_source,
          evidence_status,
          ...coreGrievance
        } = newGrievance;
        const retry = await supabase.from('grievances').insert([coreGrievance]);
        if (!retry.error) synced = true;
      }
    } catch (err) {
      console.warn('[PS-05] Failed to insert grievance in Supabase:', err);
    }
  }
  return { grievances: nextGrievances, synced };
}

export async function resolveGrievanceRecord(
  grievanceId,
  resolutionNote,
  currentGrievances
) {
  const resolvedAt = new Date().toISOString();
  const nextGrievances = currentGrievances.map((g) =>
    g.id === grievanceId
      ? {
          ...g,
          status: 'Resolved',
          resolution_note: resolutionNote || 'Reviewed and closed by traffic control desk.',
          resolved_at: resolvedAt,
        }
      : g
  );
  writeLocal(STORAGE_KEYS.grievances, nextGrievances);

  let synced = false;
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase
        .from('grievances')
        .update({
          status: 'Resolved',
          resolution_note: resolutionNote || 'Reviewed and closed by traffic control desk.',
          resolved_at: resolvedAt,
        })
        .eq('id', grievanceId);
      if (!error) synced = true;
    } catch (err) {
      console.warn('[PS-05] Failed to resolve grievance in Supabase:', err);
    }
  }
  return { grievances: nextGrievances, synced };
}
