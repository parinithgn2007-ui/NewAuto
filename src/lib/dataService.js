import { isSupabaseConfigured, supabase } from './supabaseClient';
import {
  SEED_DRIVERS,
  SEED_GRIEVANCES,
  SEED_INSPECTIONS,
} from '../data/mockData';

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
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : clone(fallback);
  } catch {
    return clone(fallback);
  }
}

function writeLocal(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export function resetLocalDemoData() {
  writeLocal(STORAGE_KEYS.drivers, SEED_DRIVERS);
  writeLocal(STORAGE_KEYS.inspections, SEED_INSPECTIONS);
  writeLocal(STORAGE_KEYS.grievances, SEED_GRIEVANCES);
  return {
    drivers: clone(SEED_DRIVERS),
    inspections: clone(SEED_INSPECTIONS),
    grievances: clone(SEED_GRIEVANCES),
  };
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
      drivers: readLocal(STORAGE_KEYS.drivers, SEED_DRIVERS),
      inspections: readLocal(STORAGE_KEYS.inspections, SEED_INSPECTIONS),
      grievances: readLocal(STORAGE_KEYS.grievances, SEED_GRIEVANCES),
      source: 'local',
      note: 'Running on local mockData.js (add .env.local keys to connect Supabase).',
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
        drivers: readLocal(STORAGE_KEYS.drivers, SEED_DRIVERS),
        inspections: readLocal(STORAGE_KEYS.inspections, SEED_INSPECTIONS),
        grievances: readLocal(STORAGE_KEYS.grievances, SEED_GRIEVANCES),
        source: 'fallback-empty',
        note: 'Supabase connected, but tables are empty — showing mockData.js seed records.',
      };
    }

    const drivers = hasDrivers
      ? driversRes.data
      : readLocal(STORAGE_KEYS.drivers, SEED_DRIVERS);
    const inspections = hasInspections
      ? inspectionsRes.data
      : readLocal(STORAGE_KEYS.inspections, SEED_INSPECTIONS);
    const grievances = hasGrievances
      ? grievancesRes.data
      : readLocal(STORAGE_KEYS.grievances, SEED_GRIEVANCES);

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
    console.warn('[PS-05] Supabase unreachable, falling back to mockData.js:', err);
    return {
      drivers: readLocal(STORAGE_KEYS.drivers, SEED_DRIVERS),
      inspections: readLocal(STORAGE_KEYS.inspections, SEED_INSPECTIONS),
      grievances: readLocal(STORAGE_KEYS.grievances, SEED_GRIEVANCES),
      source: 'fallback-error',
      note: 'Supabase unreachable — automatically switched to local mockData.js.',
    };
  }
}

export async function updateDriverPermit(driverId, updates, currentDrivers) {
  const nextDrivers = currentDrivers.map((d) =>
    d.id === driverId ? { ...d, ...updates } : d
  );
  writeLocal(STORAGE_KEYS.drivers, nextDrivers);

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
