import { isSupabaseConfigured, supabase } from './supabaseClient';
import { getCurrentUserRoles } from './authService';

/**
 * Stage 9 secure ride frontend adapter.
 * Deliberately separate from the localStorage/demo Ride Portal until auth,
 * migration order, profile UUID mapping and backend RPCs have been validated.
 */
function requireBackend() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Secure ride backend is not configured. Add Supabase URL and publishable key.');
  }
  return supabase;
}

async function requireRole(role) {
  const client = requireBackend();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error('Sign in with your Supabase account first.');
  const roles = await getCurrentUserRoles();
  if (!roles.includes(role)) throw new Error(`This action requires the ${role} account role.`);
  return client;
}

export async function createSecureRideRequest(input) {
  const client = await requireRole('passenger');
  const payload = {
    p_passenger_name: String(input.passengerName || '').trim(),
    p_passenger_phone: String(input.passengerPhone || '').trim() || null,
    p_pickup_label: String(input.pickupLabel || '').trim(),
    p_destination_label: String(input.destinationLabel || '').trim(),
    p_distance_km: Number(input.distanceKm),
    p_pickup_lat: input.pickupLat == null ? null : Number(input.pickupLat),
    p_pickup_lng: input.pickupLng == null ? null : Number(input.pickupLng),
    p_destination_lat: input.destinationLat == null ? null : Number(input.destinationLat),
    p_destination_lng: input.destinationLng == null ? null : Number(input.destinationLng),
  };
  if (!payload.p_passenger_name || !payload.p_pickup_label || !payload.p_destination_label) {
    throw new Error('Passenger name, pickup and destination are required.');
  }
  if (!Number.isFinite(payload.p_distance_km)) throw new Error('Enter a valid ride distance.');
  const { data, error } = await client.rpc('ps05_create_ride_request', payload);
  if (error) throw error;
  return data;
}

export async function createSecureRideOffer(rideId) {
  const client = await requireRole('driver');
  if (!rideId) throw new Error('Ride ID is required.');
  const { data, error } = await client.rpc('ps05_create_ride_offer', { p_ride_id: rideId });
  if (error) throw error;
  return data;
}

export async function respondSecureRideOffer(offerId, decision) {
  const client = await requireRole('driver');
  const normalized = String(decision || '').toUpperCase();
  if (!offerId || !['ACCEPTED', 'REJECTED'].includes(normalized)) {
    throw new Error('Offer ID and ACCEPTED/REJECTED decision are required.');
  }
  const { data, error } = await client.rpc('ps05_respond_ride_offer', {
    p_offer_id: offerId,
    p_decision: normalized,
  });
  if (error) throw error;
  return data;
}

export async function confirmSecureRide(rideId, confirm) {
  const client = await requireRole('passenger');
  if (!rideId || typeof confirm !== 'boolean') throw new Error('Ride ID and confirmation choice are required.');
  const { data, error } = await client.rpc('ps05_confirm_ride', {
    p_ride_id: rideId,
    p_confirm: confirm,
  });
  if (error) throw error;
  return data;
}

export async function updateSecureRideProgress(rideId, nextStatus) {
  const client = await requireRole('driver');
  const allowed = ['DRIVER_ARRIVING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED_BY_DRIVER'];
  const normalized = String(nextStatus || '').toUpperCase();
  if (!rideId || !allowed.includes(normalized)) throw new Error('Ride ID and supported next status are required.');
  const { data, error } = await client.rpc('ps05_update_ride_progress', {
    p_ride_id: rideId,
    p_next_status: normalized,
  });
  if (error) throw error;
  return data;
}
