import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';

let cachedClient = null;

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Signs in using Student ID (or email) + password.
 * Verifies that the account has been approved by an admin.
 */
export async function signInWithStudentId(studentId, password) {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured yet. Update js/config.js first.');
  }

  const cleanId = String(studentId || '').trim();
  if (!cleanId || !password) {
    throw new Error('Enter both Student ID and Password.');
  }

  let email = cleanId;
  if (!cleanId.includes('@')) {
    const { data: resolvedEmail, error: rpcError } = await client.rpc(
      'resolve_login_email',
      { p_student_id: cleanId }
    );
    if (rpcError) {
      throw rpcError;
    }
    if (!resolvedEmail) {
      throw new Error('Invalid Student ID or account not approved yet.');
    }
    email = resolvedEmail;
  }

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    throw error;
  }

  const { data: profile, error: profError } = await client
    .from('profiles')
    .select('id, student_id, full_name, email, program_code, program, role, approved')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profError) {
    throw profError;
  }

  if (!profile || (!profile.approved && profile.role !== 'admin')) {
    await client.auth.signOut();
    throw new Error('Your application is still pending admin approval.');
  }

  return { user: data.user, profile };
}

export async function getSupabaseSessionAndProfile() {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null, profile: null };
  }

  const { data, error } = await client.auth.getSession();
  if (error || !data?.session?.user) {
    return { user: null, profile: null };
  }

  const user = data.session.user;
  const { data: profile } = await client
    .from('profiles')
    .select('id, student_id, full_name, email, program_code, program, role, approved')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || (!profile.approved && profile.role !== 'admin')) {
    return { user: null, profile: null };
  }

  return { user, profile };
}

export async function signOutSupabase() {
  const client = getSupabaseClient();
  if (client) {
    await client.auth.signOut();
  }
}

