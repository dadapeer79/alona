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

  const { identifier, password } = req.body || {};

  if (!identifier || !password) {
    return res.status(400).json({ success: false, message: 'Identifier and password are required' });
  }

  let email = identifier;

  // If identifier looks like a phone number, look up the email from profiles
  const phoneRegex = /^[6-9]\d{9}$/;
  if (phoneRegex.test(identifier.replace(/\s+/g, ''))) {
    const { data: profileData, error: profileLookupError } = await supabaseAdmin
      .from('profiles')
      .select('email')
      .eq('phone', identifier.replace(/\s+/g, ''))
      .single();

    if (profileLookupError || !profileData) {
      return res.status(401).json({ success: false, message: 'No account found with this phone number' });
    }
    email = profileData.email;
  }

  // Authenticate with Supabase
  const { data: sessionData, error: signInError } = await supabaseAdmin.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  const userId = sessionData.user.id;

  // Fetch profile
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (profileError || !profile) {
    return res.status(404).json({ success: false, message: 'Profile not found' });
  }

  if (profile.is_active === false) {
    return res.status(403).json({ success: false, message: 'Account is suspended' });
  }

  return res.json({
    success: true,
    token: sessionData.session.access_token,
    refresh_token: sessionData.session.refresh_token,
    user: { ...profile, email: sessionData.user.email },
  });
}
