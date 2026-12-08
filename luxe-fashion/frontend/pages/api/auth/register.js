import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getUser(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return null;
  const { data: { user } } = await supabaseAdmin.auth.getUser(token);
  return user;
}

async function isAdmin(user) {
  if (!user) return false;
  const { data } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).single();
  return data?.role === 'admin';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { name, email, phone, password } = req.body || {};

  // Validation
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: 'Name is required' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({ success: false, message: 'Valid email is required' });
  }

  const phoneRegex = /^[6-9]\d{9}$/;
  if (!phone || !phoneRegex.test(phone)) {
    return res.status(400).json({ success: false, message: 'Valid Indian phone number is required' });
  }

  if (!password || password.length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
  }

  // Create user in Supabase Auth
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authError) {
    if (authError.message?.includes('already')) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }
    return res.status(500).json({ success: false, message: authError.message });
  }

  const userId = authData.user.id;

  // Create or sync profile (compatible with auth.users on_auth_user_created trigger)
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .upsert({
      id: userId,
      email,
      name: name.trim(),
      phone,
      role: 'customer',
      login_method: 'email',
      email_verified: true,
    }, { onConflict: 'id' })
    .select()
    .single();

  if (profileError) {
    // Attempt to clean up orphaned auth user
    await supabaseAdmin.auth.admin.deleteUser(userId);
    return res.status(500).json({ success: false, message: 'Failed to create profile' });
  }

  // Sign in to get session token
  const { data: sessionData, error: signInError } = await supabaseAdmin.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    return res.status(500).json({ success: false, message: 'Registration succeeded but login failed' });
  }

  return res.status(201).json({
    success: true,
    token: sessionData.session.access_token,
    refresh_token: sessionData.session.refresh_token,
    user: { ...profile, email },
  });
}
