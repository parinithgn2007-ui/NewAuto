import { isSupabaseConfigured, supabase } from './supabaseClient';

/**
 * Auth service for the Stage 1 identity rollout.
 * This module is intentionally not wired into the existing demo role selector yet:
 * database migration and role provisioning must be validated before changing app navigation.
 */
function requireAuthBackend() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Add the public project URL and publishable key to your local environment.');
  }
  return supabase;
}

export async function signUpAccount({ email, password, fullName, phone, role }) {
  const client = requireAuthBackend();
  const normalizedRole = String(role || '').trim().toLowerCase();

  if (!['driver', 'passenger'].includes(normalizedRole)) {
    throw new Error('Public registration is allowed only for driver or passenger accounts.');
  }
  if (!String(fullName || '').trim()) throw new Error('Full name is required.');
  if (!String(email || '').trim()) throw new Error('Email is required.');
  if (!password || password.length < 8) throw new Error('Password must be at least 8 characters.');

  const { data, error } = await client.auth.signUp({
    email: String(email).trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name: String(fullName).trim(),
        phone: String(phone || '').trim(),
        // Supabase user metadata is only a signup intent; the database RPC
        // independently allow-lists driver/passenger and never grants police/admin.
        requested_role: normalizedRole,
      },
    },
  });
  if (error) throw error;

  // Role is assigned by a database RPC with its own allow-list.
  // If email confirmation is enabled, the user may need to confirm and sign in first.
  if (data.user && data.session) {
    const { error: roleError } = await client.rpc('ps05_assign_public_role', {
      p_role: normalizedRole,
    });
    if (roleError) throw roleError;
  }

  return data;
}

export async function signInAccount({ email, password }) {
  const client = requireAuthBackend();
  const { data, error } = await client.auth.signInWithPassword({
    email: String(email || '').trim().toLowerCase(),
    password,
  });
  if (error) throw error;

  // Email-confirmation projects return no session at signup. Complete the
  // whitelisted public role assignment after the first confirmed sign-in.
  // Existing privileged roles are never overwritten or inferred from metadata.
  const requestedRole = String(data.user?.user_metadata?.requested_role || '').toLowerCase();
  if (['driver', 'passenger'].includes(requestedRole)) {
    const { data: roleRows, error: rolesError } = await client
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id);
    if (rolesError) throw rolesError;
    if (!(roleRows || []).some(row => ['driver', 'passenger', 'police', 'admin'].includes(row.role))) {
      const { error: roleError } = await client.rpc('ps05_assign_public_role', {
        p_role: requestedRole,
      });
      if (roleError) throw roleError;
    }
  }
  return data;
}

export async function signOutAccount() {
  const client = requireAuthBackend();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function getCurrentAuthSession() {
  const client = requireAuthBackend();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function subscribeToAuthChanges(callback) {
  const client = requireAuthBackend();
  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback?.(event, session);
  });
  return () => data.subscription.unsubscribe();
}

export async function getCurrentUserRoles() {
  const client = requireAuthBackend();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) return [];
  const { data, error } = await client
    .from('user_roles')
    .select('role')
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map((row) => row.role);
}
