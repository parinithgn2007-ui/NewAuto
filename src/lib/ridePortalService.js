import { isSupabaseConfigured, supabase } from './supabaseClient';

const KEY = 'smg_ps05_ride_portal_v1';
const NOW = () => new Date().toISOString();
const makeId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const FARE_CONFIG = {
  daytime: { baseFare: 10, baseKm: 1.5, perKmRate: 10, label: 'Daytime' },
  nighttime: { baseFare: 20, baseKm: 1.5, perKmRate: 12, label: 'Nighttime' },
  maxDistanceKm: 10,
  nightStartHour: 22,
  nightEndHour: 6,
};

export function calculateRideFare(distanceKm, at = new Date()) {
  const km = Number(distanceKm);
  if (!Number.isFinite(km) || km <= 0 || km > FARE_CONFIG.maxDistanceKm) {
    throw new Error('Ride distance must be greater than 0 and no more than 10 km.');
  }
  const night = at.getHours() >= FARE_CONFIG.nightStartHour || at.getHours() < FARE_CONFIG.nightEndHour;
  const rates = night ? FARE_CONFIG.nighttime : FARE_CONFIG.daytime;
  const additionalKm = Math.max(0, km - rates.baseKm);
  const extraFare = Math.ceil(additionalKm * rates.perKmRate);
  return {
    distanceKm: Number(km.toFixed(2)),
    isNight: night,
    farePeriod: rates.label,
    baseFare: rates.baseFare,
    includedKm: rates.baseKm,
    extraKm: Number(additionalKm.toFixed(2)),
    extraFare,
    totalFare: rates.baseFare + extraFare,
    currency: 'INR',
  };
}

function seededState() {
  // Clean first-run state: no invented driver identities or passenger ride requests.
  return { drivers: [], rides: [], permits: [] };
}

function normalizeStatus(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z]/g, '');
}

// The legacy permits registry and Ride Portal originally kept separate driver arrays.
// Hydrate missing registry drivers into the Ride Portal queue so police sees every
// application regardless of which registration entry point created it.
function mergeLegacyRegistry(state) {
  let changed = false;
  try {
    const legacy = JSON.parse(localStorage.getItem('smg_ps05_drivers_v1') || '[]');
    if (!Array.isArray(legacy)) return changed;

    for (const row of legacy) {
      const vehicle = String(row.vehicle_number || '').trim().toUpperCase();
      if (!vehicle) continue;
      let driver = state.drivers.find(d =>
        String(d.id) === String(row.id) ||
        String(d.vehicle_number || '').trim().toUpperCase() === vehicle
      );

      if (!driver) {
        driver = {
          ...row,
          id: row.id || makeId('drv'),
          vehicle_number: vehicle,
          verification_status: row.verification_status ||
            (normalizeStatus(row.driver_verification_status) === 'verified' ? 'Verified' : 'Pending Verification'),
          vehicle_status: row.vehicle_status ||
            (normalizeStatus(row.permit_status) === 'active' ? 'Approved' : 'Pending'),
          license_valid_until: row.license_valid_until || row.dl_expiry || null,
          insurance_valid_until: row.insurance_valid_until || null,
          night_permit_status: row.night_permit_status ||
            (row.night_permit ? (normalizeStatus(row.permit_status) === 'active' ? 'Approved' : 'Pending') : 'Not Applied'),
          night_permit_valid_until: row.night_permit_valid_until || row.permit_valid_until || null,
          created_at: row.created_at || NOW(),
        };
        state.drivers.push(driver);
        changed = true;
      } else {
        // Fill in profile fields from the registry without overwriting newer police decisions.
        for (const key of ['driver_name','phone','address','vehicle_type','license_number','license_valid_until','rc_number','insurance_valid_until','photo_name','photo_data','document_names']) {
          if ((driver[key] === undefined || driver[key] === null || driver[key] === '') && row[key] !== undefined) {
            driver[key] = row[key];
            changed = true;
          }
        }
      }

      const hasPermit = state.permits.some(p =>
        String(p.driver_id) === String(driver.id) ||
        String(p.vehicle_number || '').trim().toUpperCase() === vehicle
      );
      const hasPendingPermit = ['pending','pendingreview','submitted'].includes(normalizeStatus(driver.night_permit_status)) ||
        (row.night_permit === true && normalizeStatus(row.permit_status) === 'pending');
      if (!hasPermit && hasPendingPermit) {
        state.permits.unshift({
          id: makeId('permit'),
          driver_id: driver.id,
          vehicle_number: vehicle,
          requested_until: driver.night_permit_valid_until || row.permit_valid_until || null,
          status: 'Pending',
          remarks: '',
          created_at: row.created_at || NOW(),
          source: 'legacy-registry',
        });
        driver.night_permit_status = 'Pending';
        changed = true;
      }
    }
  } catch { /* Keep the Ride Portal usable if legacy local storage is invalid. */ }
  return changed;
}

function readState() {
  let state;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Array.isArray(saved.drivers) && Array.isArray(saved.rides)) {
      state = { ...saved, permits: Array.isArray(saved.permits) ? saved.permits : [] };
    }
  } catch { /* seed demo below */ }
  if (!state) state = seededState();
  if (mergeLegacyRegistry(state)) writeState(state);
  else if (!localStorage.getItem(KEY)) writeState(state);
  return state;
}
function writeState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage may be unavailable */ }
  return state;
}
export function getRidePortalState() { return readState(); }

export function registerPortalDriver(input) {
  const state = readState();
  const normalized = input.vehicle_number.trim().toUpperCase();
  if (state.drivers.some((d) => d.vehicle_number === normalized)) throw new Error('This auto registration number already exists.');
  const driver = {
    ...input, id: makeId('drv'), vehicle_number: normalized,
    verification_status: 'Pending Verification', vehicle_status: 'Pending',
    online: false, available: false, night_permit_status: 'Not Applied',
    created_at: NOW(),
  };
  state.drivers.unshift(driver);
  writeState(state);
  return driver;
}

export function setDriverAvailability(driverId, online) {
  const state = readState();
  const driver = state.drivers.find((d) => d.id === driverId);
  if (!driver) throw new Error('Driver record not found.');
  if (online && (driver.verification_status !== 'Verified' || driver.vehicle_status !== 'Approved')) {
    throw new Error('Only police-verified drivers with approved vehicles can go online.');
  }
  if (online && state.rides.some((r) => r.driver_id === driverId && ['CONFIRMED','DRIVER_ARRIVING','IN_PROGRESS'].includes(r.status))) {
    throw new Error('You have an active ride and cannot accept new requests.');
  }
  driver.online = Boolean(online);
  driver.available = Boolean(online);
  writeState(state);
  return driver;
}

export function respondToRide(rideId, driverId, accepted) {
  const state = readState();
  const ride = state.rides.find((r) => r.id === rideId);
  const driver = state.drivers.find((d) => d.id === driverId);
  if (!ride || !driver) throw new Error('Ride or driver not found.');
  if (ride.status !== 'OFFERED_TO_DRIVER' || new Date(ride.expires_at) < new Date()) {
    ride.status = 'EXPIRED';
    writeState(state);
    throw new Error('This ride request has expired.');
  }
  if (driver.verification_status !== 'Verified' || driver.vehicle_status !== 'Approved') throw new Error('Driver or vehicle verification is not approved.');
  if (!driver.online || !driver.available) throw new Error('Driver is offline or busy.');
  if (ride.distance_km > FARE_CONFIG.maxDistanceKm) throw new Error('Ride is outside the 10 km demo limit.');
  const night = new Date(ride.created_at).getHours() >= 22 || new Date(ride.created_at).getHours() < 6;
  if (night && (driver.night_permit_status !== 'Approved' || !driver.night_permit_valid_until || driver.night_permit_valid_until < new Date().toISOString().slice(0,10))) {
    throw new Error('Valid police-approved night permit is required after 10 PM.');
  }
  if (accepted) {
    ride.status = 'DRIVER_ACCEPTED';
    ride.driver_response = 'Accepted';
    ride.driver_id = driverId;
    ride.driver_snapshot = {
      driver_name: driver.driver_name, vehicle_number: driver.vehicle_number,
      vehicle_type: driver.vehicle_type, verification_status: driver.verification_status,
      vehicle_status: driver.vehicle_status, license_status: 'Verified',
      night_permit_status: driver.night_permit_status,
    };
    driver.available = false;
  } else {
    ride.status = 'REJECTED';
    ride.driver_response = 'Rejected';
  }
  ride.updated_at = NOW();
  writeState(state);
  return ride;
}

export function passengerRespondToRide(rideId, confirm) {
  const state = readState();
  const ride = state.rides.find((r) => r.id === rideId);
  if (!ride || ride.status !== 'DRIVER_ACCEPTED') throw new Error('No driver offer is waiting for passenger confirmation.');
  ride.passenger_response = confirm ? 'Confirmed' : 'Rejected';
  ride.status = confirm ? 'CONFIRMED' : 'REJECTED';
  ride.updated_at = NOW();
  if (!confirm) {
    const driver = state.drivers.find((d) => d.id === ride.driver_id);
    if (driver) driver.available = driver.online;
    ride.driver_id = null;
    ride.driver_snapshot = null;
  }
  writeState(state);
  return ride;
}

export function createDemoRide({ passengerName, passengerPhone, pickup, destination, distanceKm }) {
  const state = readState();
  const fare = calculateRideFare(distanceKm);
  const ride = {
    id: makeId('ride'), passenger_name: passengerName, passenger_phone: passengerPhone,
    pickup, destination, distance_km: fare.distanceKm, fare, status: 'OFFERED_TO_DRIVER',
    driver_id: null, created_at: NOW(), expires_at: new Date(Date.now()+120000).toISOString(),
    driver_response: null, passenger_response: null,
  };
  // Hackathon demonstration: offers are broadcast to the demo fleet; production should use
  // a server-side geo query and authenticated driver-specific offer rows.
  state.rides.unshift(ride);
  writeState(state);
  return ride;
}

export function updateRideStatus(rideId, nextStatus) {
  const allowed = {
    CONFIRMED: ['DRIVER_ARRIVING','CANCELLED_BY_PASSENGER','CANCELLED_BY_DRIVER'],
    DRIVER_ARRIVING: ['IN_PROGRESS','CANCELLED_BY_DRIVER','CANCELLED_BY_PASSENGER'],
    IN_PROGRESS: ['COMPLETED'],
  };
  const state = readState();
  const ride = state.rides.find((r) => r.id === rideId);
  if (!ride || !(allowed[ride.status] || []).includes(nextStatus)) throw new Error('Invalid ride status transition.');
  ride.status = nextStatus;
  ride.updated_at = NOW();
  if (['COMPLETED','CANCELLED_BY_DRIVER','CANCELLED_BY_PASSENGER'].includes(nextStatus)) {
    const driver = state.drivers.find((d) => d.id === ride.driver_id);
    if (driver) driver.available = driver.online;
  }
  writeState(state);
  return ride;
}

export async function saveRideToSupabase(ride) {
  if (!isSupabaseConfigured || !supabase) return { synced: false, reason: 'Supabase is not configured; demo data stays in this browser.' };
  const { error } = await supabase.from('rides').insert([{
    id: ride.id, passenger_name: ride.passenger_name, passenger_phone: ride.passenger_phone,
    pickup: ride.pickup, destination: ride.destination, distance_km: ride.distance_km,
    fare_amount: ride.fare.totalFare, fare_breakdown: ride.fare, status: ride.status,
    driver_id: ride.driver_id, created_at: ride.created_at, expires_at: ride.expires_at,
  }]);
  if (error) return { synced: false, reason: error.message };
  return { synced: true };
}


// Authenticated Supabase RPC bridge for the secure database workflow.
// Kept separate from the browser-local demo methods until real sign-in is enabled.
async function callSecureRideRpc(name, args) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Connect the project before using live ride operations.');
  }
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData?.session?.user) {
    throw new Error('Please sign in with a passenger, driver, or police account to use live backend operations.');
  }
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message || 'Ride portal backend operation failed.');
  return data;
}

export const calculateRideFareLive = (distanceKm, at = new Date()) =>
  callSecureRideRpc('ps05_calculate_fare', { p_distance_km: Number(distanceKm), p_at: at.toISOString() });

export const setDriverAvailabilityLive = (online) =>
  callSecureRideRpc('ps05_set_driver_availability', { p_online: Boolean(online) });

export const createRideLive = (rideInput) =>
  callSecureRideRpc('ps05_create_ride_request', {
    p_passenger_name: rideInput.passengerName,
    p_passenger_phone: rideInput.passengerPhone || null,
    p_pickup_label: rideInput.pickup,
    p_destination_label: rideInput.destination,
    p_distance_km: Number(rideInput.distanceKm),
    p_pickup_lat: rideInput.pickupLat == null ? null : Number(rideInput.pickupLat),
    p_pickup_lng: rideInput.pickupLng == null ? null : Number(rideInput.pickupLng),
    p_destination_lat: rideInput.destinationLat == null ? null : Number(rideInput.destinationLat),
    p_destination_lng: rideInput.destinationLng == null ? null : Number(rideInput.destinationLng),
  });

export const respondToRideLive = (rideId, accepted) =>
  callSecureRideRpc('ps05_respond_ride_offer', { p_offer_id: rideId, p_decision: accepted ? 'ACCEPTED' : 'REJECTED' });

export const passengerRespondToRideLive = (rideId, confirm) =>
  callSecureRideRpc('ps05_confirm_ride', { p_ride_id: rideId, p_confirm: Boolean(confirm) });

export const updateRideStatusLive = (rideId, nextStatus) =>
  callSecureRideRpc('ps05_update_ride_progress', { p_ride_id: rideId, p_next_status: nextStatus });

export const applyNightPermitLive = (validUntil) =>
  callSecureRideRpc('ps05_create_night_permit_request', { p_requested_valid_until: validUntil });

export const reviewNightPermitLive = (permitId, approved, validUntil, remarks) =>
  callSecureRideRpc('ps05_review_night_permit', {
    p_permit_id: permitId,
    p_decision: approved ? 'APPROVED' : 'REJECTED',
    p_remarks: remarks || null,
  });

export const registerPortalDriverLive = (input) =>
  callSecureRideRpc('ps05_submit_driver_registration', {
    p_full_name: input.driver_name,
    p_mobile: input.phone,
    p_address: input.address,
    p_photo_path: input.photo_path || null,
    p_license_number: input.license_number,
    p_license_valid_until: input.license_valid_until,
    p_vehicle_number: input.vehicle_number,
    p_vehicle_type: input.vehicle_type || 'Auto Rickshaw',
    p_rc_number: input.rc_number,
    p_rc_document_path: input.rc_document_path || null,
    p_insurance_document_path: input.insurance_document_path || null,
    p_insurance_valid_until: input.insurance_valid_until,
    p_fitness_document_path: input.fitness_document_path || null,
    p_fitness_valid_until: input.fitness_valid_until || null,
  });
