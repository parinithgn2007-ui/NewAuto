import { isSupabaseConfigured, supabase } from './supabaseClient';
import { getCurrentUserRoles } from './authService';

/**
 * Stage 5 adapter for the secure Stage 1–4 backend.
 * Existing demo/localStorage services are intentionally left intact.
 * These functions require applied migrations and a real Supabase session.
 */
function requireBackend() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Secure PS-05 backend is not configured. Set Supabase URL and publishable key.');
  }
  return supabase;
}

async function requireEnforcementRole() {
  const client = requireBackend();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) throw new Error('Sign in with your Supabase account first.');
  const roles = await getCurrentUserRoles();
  if (!roles.some(role => ['police', 'admin'].includes(role))) {
    throw new Error('This operation is restricted to authorized police/admin accounts.');
  }
  return client;
}

export function extractQrToken(input) {
  const value = String(input || '').trim();
  if (!value) throw new Error('QR content is empty.');
  let token = value;
  try {
    const url = new URL(value);
    token = url.searchParams.get('token') || url.searchParams.get('qr') || value;
  } catch {
    // The scanner may supply the raw opaque token.
  }
  const normalized = String(token).trim().replace(/^urn:uuid:/i, '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)) {
    throw new Error('QR does not contain a valid secure vehicle token. Legacy plate-number QR is demo-only.');
  }
  return normalized;
}

/** Public-safe verification. Unknown/revoked token returns an empty result. */
export async function verifySecureVehicleQr(qrContent) {
  const client = requireBackend();
  const token = extractQrToken(qrContent);
  const { data, error } = await client.rpc('ps05_verify_vehicle_qr', { p_token: token });
  if (error) throw error;
  return Array.isArray(data) ? (data[0] || null) : data || null;
}

/** Police/admin only. The database RPC is the final authorization boundary. */
export async function issueOrRotateVehicleQr(vehicleId) {
  const client = await requireEnforcementRole();
  if (!vehicleId) throw new Error('Vehicle ID is required.');
  const { data, error } = await client.rpc('ps05_issue_vehicle_qr', { p_vehicle_id: vehicleId });
  if (error) throw error;
  return data;
}

/** Police/admin only. Officer identity is derived server-side from auth.uid(). */
export async function recordSecureInspection({
  vehicleId, result, violationType = null, notes = null, fineAmount = 0,
}) {
  const client = await requireEnforcementRole();
  if (!vehicleId) throw new Error('Vehicle ID is required.');
  const { data, error } = await client.rpc('ps05_record_vehicle_inspection', {
    p_vehicle_id: vehicleId,
    p_result: String(result || '').toUpperCase(),
    p_violation_type: violationType,
    p_notes: notes,
    p_fine_amount: Number(fineAmount),
  });
  if (error) throw error;
  return data;
}

/** Secure police/admin inspection history; RLS independently enforces access. */
export async function loadSecureInspectionHistory(vehicleId = null) {
  const client = await requireEnforcementRole();
  let query = client.from('police_inspection_records')
    .select('id,vehicle_id,driver_profile_id,officer_user_id,inspection_result,violation_type,notes,fine_amount,inspected_at')
    .order('inspected_at', { ascending: false })
    .limit(100);
  if (vehicleId) query = query.eq('vehicle_id', vehicleId);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}
