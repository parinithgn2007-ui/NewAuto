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
  const row = Array.isArray(data) ? (data[0] || null) : data || null;
  if (!row) return null;
  return { ...row, qr_valid: row.qr_status === 'VALID', driver_status: row.driver_verification_status, vehicle_status: row.vehicle_approval_status };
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


/** Authenticated driver reads their own profile (RLS remains authoritative). */
export async function loadMySecureDriverProfile() {
  const client = requireBackend();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('Sign in to view your driver profile.');
  const { data, error } = await client.from('driver_profiles')
    .select('id,user_id,full_name,mobile,vehicle_number,vehicle_type,verification_status,vehicle_status,created_at')
    .eq('user_id', auth.user.id).maybeSingle();
  if (error) throw error;
  return data;
}

/** Driver-owned profile upsert; server RLS and unique auth user link enforce ownership. */
export async function saveMySecureDriverProfile({ fullName, phone }) {
  const client = requireBackend();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('Sign in before submitting a driver profile.');
  if (!String(fullName || '').trim()) throw new Error('Full name is required.');
  const { data, error } = await client.from('driver_profiles')
    .upsert({ user_id: auth.user.id, full_name: String(fullName).trim(), mobile: String(phone || '').trim() }, { onConflict: 'user_id' })
    .select('id,user_id,full_name,mobile,verification_status,created_at').single();
  if (error) throw error;
  return data;
}

/** Driver-owned private document upload, path starts with authenticated user UUID. */
export async function uploadMyDriverDocument(file, documentType) {
  const client = requireBackend();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('Sign in before uploading documents.');
  if (!file) throw new Error('Choose a document file first.');
  if (!['license','registration','insurance','photo','other'].includes(documentType)) throw new Error('Unsupported document type.');
  if (file.size > 10 * 1024 * 1024) throw new Error('File exceeds the 10 MB upload limit.');
  if (!['image/jpeg','image/png','application/pdf'].includes(file.type)) throw new Error('Upload a JPEG, PNG, or PDF file.');
  const safeName = String(file.name || 'upload').replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = auth.user.id + '/' + documentType + '/' + crypto.randomUUID() + '-' + safeName;
  const { data, error } = await client.storage.from('ps05-driver-documents').upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  const profile = await loadMySecureDriverProfile();
  if (!profile) throw new Error('Complete your driver profile before uploading documents.');
  const { data: vehicle } = await client.from('vehicles').select('id').eq('driver_profile_id', profile.id).maybeSingle();
  const documentTypes = { license: 'DRIVING_LICENSE', registration: 'RC', insurance: 'INSURANCE', photo: 'DRIVER_PHOTO', other: 'FITNESS' };
  const { error: metadataError } = await client.from('driver_documents').insert({
    driver_profile_id: profile.id, vehicle_id: vehicle?.id || null,
    document_type: documentTypes[documentType], storage_path: data.path, status: 'PENDING',
  });
  if (metadataError) throw metadataError;
  return data;
}


/** Secure driver registration using the validated PS-05 server RPC adapter. */
export async function registerSecureDriver(input) {
  const client = requireBackend();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('Sign in with your driver account before registering.');
  const roles = await getCurrentUserRoles();
  if (!roles.includes('driver')) throw new Error('This account does not have the driver role.');
  const profile = await loadMySecureDriverProfile();
  if (!profile) throw new Error('Save your driver profile before vehicle registration.');
  const vehicleNumber = String(input.vehicle_number || '').trim().toUpperCase();
  if (!vehicleNumber) throw new Error('Vehicle registration number is required.');
  const { data: driver, error: driverError } = await client.from('driver_profiles').update({
    address: String(input.address || '').trim(),
    license_number: String(input.license_number || '').trim(),
    license_valid_until: input.license_valid_until,
    vehicle_number: vehicleNumber,
    vehicle_type: input.vehicle_type || 'Auto Rickshaw',
    rc_number: String(input.rc_number || '').trim(),
    insurance_valid_until: input.insurance_valid_until,
    verification_status: 'PENDING_VERIFICATION',
    vehicle_status: 'PENDING',
    online: false,
    available: false,
  }).eq('user_id', auth.user.id).select('id').single();
  if (driverError) throw driverError;
  const { error: vehicleError } = await client.from('vehicles').upsert({
    driver_profile_id: driver.id,
    vehicle_number: vehicleNumber,
    vehicle_type: input.vehicle_type || 'Auto Rickshaw',
    rc_number: String(input.rc_number || '').trim(),
    status: 'PENDING',
  }, { onConflict: 'driver_profile_id' });
  if (vehicleError) throw vehicleError;
  return driver;
}

/** Driver-only secure night permit application. */
export async function applySecureNightPermit(validUntil) {
  const client = requireBackend();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error('Sign in before applying for a night permit.');
  const roles = await getCurrentUserRoles();
  if (!roles.includes('driver')) throw new Error('Only driver accounts may apply for a night permit.');
  if (!validUntil || !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) throw new Error('Enter a valid permit expiry date.');
  const profile = await loadMySecureDriverProfile();
  if (!profile) throw new Error('Complete driver registration before applying for a night permit.');
  const { data, error } = await client.from('night_permits').insert({
    driver_id: profile.id,
    vehicle_number: profile.vehicle_number,
    requested_valid_until: validUntil,
    status: 'PENDING',
  }).select('id,status,requested_valid_until').single();
  if (error) throw error;
  return data;
}

/** Police/admin-only secure night permit review. */
export async function reviewSecureNightPermit({ permitId, approved, validUntil, remarks }) {
  const client = await requireEnforcementRole();
  if (!permitId) throw new Error('Permit ID is required.');
  const { data, error } = await client.rpc('ps05_review_night_permit', {
    p_permit_id: permitId, p_decision: approved ? 'APPROVED' : 'REJECTED', p_remarks: remarks || null,
  });
  if (error) throw error;
  return data;
}
