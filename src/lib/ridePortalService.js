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
  const now = NOW();
  return {
    drivers: [{
      id: 'drv-demo-01', driver_name: 'Manjunath K. S.', phone: '9845122410',
      vehicle_number: 'KA-14-A-1042', vehicle_type: 'Auto Rickshaw',
      license_number: 'KA14-2016-0048219', license_valid_until: '2027-08-15',
      rc_number: 'KA14-A-1042', insurance_valid_until: '2027-05-20',
      fitness_valid_until: '2027-08-15', verification_status: 'Verified',
      vehicle_status: 'Approved', online: true, available: true,
      night_permit_status: 'Approved', night_permit_valid_until: '2027-06-30',
      lat: 13.9299, lng: 75.5681, created_at: now,
    }],
    rides: [{
      id: 'ride-demo-01', passenger_name: 'Demo Passenger', passenger_phone: '9000000000',
      pickup: 'KSRTC Bus Stand, Shivamogga', destination: 'Gopi Circle, Shivamogga',
      distance_km: 2.4, fare: calculateRideFare(2.4), status: 'OFFERED_TO_DRIVER',
      driver_id: 'drv-demo-01', created_at: now, expires_at: new Date(Date.now()+120000).toISOString(),
      driver_response: null, passenger_response: null,
    }],
    permits: [],
  };
}

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && Array.isArray(saved.drivers) && Array.isArray(saved.rides)) return saved;
  } catch { /* seed demo below */ }
  const seed = seededState();
  writeState(seed);
  return seed;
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
