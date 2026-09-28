#!/usr/bin/env node
/**
 * ALONA LABEL — Fix: Create storage bucket + admin user
 * Uses the correct Supabase Management API endpoints
 */

const https = require('https');

const PROJECT_REF = 'hzdolmodoleemiluxtmf';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!ACCESS_TOKEN) {
  console.error('❌  SUPABASE_ACCESS_TOKEN is not set.');
  process.exit(1);
}

// ── Execute SQL via Management API ────────────────────────────────────────
function execSQL(sql) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query: sql });
    const options = {
      hostname: 'api.supabase.com',
      port: 443,
      path: `/v1/projects/${PROJECT_REF}/database/query`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(JSON.parse(data || '{}'));
        else {
          try { reject(new Error(JSON.parse(data).message || data)); }
          catch { reject(new Error(`HTTP ${res.statusCode}: ${data}`)); }
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Management API call (generic) ─────────────────────────────────────────
function mgmtAPI(method, path, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : '';
    const options = {
      hostname: 'api.supabase.com',
      port: 443,
      path,
      method,
      headers: {
        'Authorization': `Bearer ${ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {}),
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data || '{}');
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data: {} });
        }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function run() {
  console.log('\n🔧  ALONA LABEL — Bucket + Admin Fix\n');

  // ── 1. Get service role key ─────────────────────────────────────────────
  process.stdout.write('  [1/4] Fetching project API keys... ');
  let serviceRoleKey = null;
  try {
    const res = await mgmtAPI('GET', `/v1/projects/${PROJECT_REF}/api-keys`);
    if (res.status === 200) {
      const keys = res.data;
      const sr = (Array.isArray(keys) ? keys : []).find(k => k.name === 'service_role');
      serviceRoleKey = sr?.api_key;
      console.log(serviceRoleKey ? '✅' : '⚠️  service_role key not found in response');
    } else {
      console.log('⚠️  HTTP ' + res.status);
    }
  } catch (err) {
    console.log('⚠️  ' + err.message);
  }

  // ── 2. Create storage bucket using service-role key ─────────────────────
  process.stdout.write('  [2/4] Creating "media" storage bucket... ');
  if (serviceRoleKey) {
    try {
      const body = JSON.stringify({ id: 'media', name: 'media', public: true });
      const created = await new Promise((resolve, reject) => {
        const options = {
          hostname: `${PROJECT_REF}.supabase.co`,
          port: 443,
          path: '/storage/v1/bucket',
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${serviceRoleKey}`,
            'apikey': serviceRoleKey,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
        };
        const req = https.request(options, (res) => {
          let data = '';
          res.on('data', c => data += c);
          res.on('end', () => resolve({ status: res.status || res.statusCode, data: JSON.parse(data || '{}') }));
        });
        req.on('error', reject);
        req.write(body);
        req.end();
      });

      if (created.status === 409 || created.data?.name === 'media') console.log('✅ (already exists)');
      else if (created.status === 200 || created.status === 201) console.log('✅');
      else console.log(`⚠️  Status ${created.status}: ${JSON.stringify(created.data)}`);
    } catch (err) {
      console.log('⚠️  ' + err.message);
    }
  } else {
    // Fallback: create bucket via SQL
    try {
      await execSQL(`
        INSERT INTO storage.buckets (id, name, public)
        VALUES ('media', 'media', true)
        ON CONFLICT (id) DO UPDATE SET public = true;
      `);
      console.log('✅ (via SQL)');
    } catch (err) {
      console.log('⚠️  ' + err.message);
    }
  }

  // ── 3. Create admin user ────────────────────────────────────────────────
  process.stdout.write('  [3/4] Creating admin user (shoukathdiyan@gmail.com)... ');
  let adminUserId = null;
  try {
    // Use the correct v2 Management API endpoint
    const res = await mgmtAPI('POST', `/v1/projects/${PROJECT_REF}/auth/users`, {
      email: 'shoukathdiyan@gmail.com',
      password: 'cmrit@123',
      email_confirm: true,
      user_metadata: { role: 'admin' },
    });

    if (res.status === 200 || res.status === 201) {
      adminUserId = res.data.id;
      console.log('✅  (ID: ' + adminUserId + ')');
    } else if (res.status === 409 || res.status === 422 || 
               (res.data?.message || '').toLowerCase().includes('already')) {
      console.log('✅ (already exists — fetching ID)');
      // List users to find existing
      const listRes = await mgmtAPI('GET', `/v1/projects/${PROJECT_REF}/auth/users?page=1&per_page=50`);
      if (listRes.status === 200) {
        const users = listRes.data.users || listRes.data || [];
        const found = (Array.isArray(users) ? users : []).find(u => u.email === 'shoukathdiyan@gmail.com');
        adminUserId = found?.id;
      }
    } else {
      console.log(`⚠️  HTTP ${res.status}: ${JSON.stringify(res.data).substring(0, 100)}`);
    }
  } catch (err) {
    console.log('⚠️  ' + err.message);
  }

  // ── 4. Upsert admin profile ─────────────────────────────────────────────
  process.stdout.write('  [4/4] Setting admin role in profiles table... ');
  if (adminUserId) {
    try {
      await execSQL(`
        INSERT INTO public.profiles (id, email, role, created_at, updated_at)
        VALUES (
          '${adminUserId}',
          'shoukathdiyan@gmail.com',
          'admin',
          now(),
          now()
        )
        ON CONFLICT (id) DO UPDATE
          SET role = 'admin', updated_at = now();
      `);
      console.log('✅');
    } catch (err) {
      console.log('⚠️  ' + err.message);
    }
  } else {
    // Try to still find the user via different approach
    try {
      const listRes = await mgmtAPI('GET', `/v1/projects/${PROJECT_REF}/auth/users?page=1&per_page=100`);
      const users = listRes.data.users || listRes.data || [];
      const found = (Array.isArray(users) ? users : []).find(u => u.email === 'shoukathdiyan@gmail.com');
      if (found?.id) {
        await execSQL(`
          INSERT INTO public.profiles (id, email, role, created_at, updated_at)
          VALUES ('${found.id}', 'shoukathdiyan@gmail.com', 'admin', now(), now())
          ON CONFLICT (id) DO UPDATE SET role = 'admin', updated_at = now();
        `);
        console.log('✅  (found existing user)');
      } else {
        console.log('⚠️  User not found — please create admin manually in Supabase Auth dashboard');
        console.log('\n     Manual steps:');
        console.log('     1. Go to: https://supabase.com/dashboard/project/hzdolmodoleemiluxtmf/auth/users');
        console.log('     2. Click "Add user" → "Create new user"');
        console.log('     3. Email: shoukathdiyan@gmail.com');
        console.log('     4. Password: cmrit@123');
        console.log('     5. Check "Auto Confirm User"');
        console.log('     6. Then re-run: node scripts/db-fix-profile.js YOUR_USER_ID\n');
      }
    } catch (err) {
      console.log('⚠️  ' + err.message);
    }
  }

  // ── Verify bucket ─────────────────────────────────────────────────────
  console.log('\n─── Final Verification ────────────────────────────────────\n');
  try {
    const result = await execSQL(`SELECT id, name, public FROM storage.buckets WHERE id = 'media';`);
    if (result && result.length > 0) console.log('  ✅  storage bucket "media" exists (public: ' + result[0].public + ')');
    else console.log('  ⚠️  storage bucket "media" not found in DB');
  } catch (err) {
    console.log('  ⚠️  Bucket check: ' + err.message);
  }

  try {
    const result = await execSQL(`SELECT id, email, role FROM public.profiles WHERE email = 'shoukathdiyan@gmail.com';`);
    if (result && result.length > 0) console.log('  ✅  Admin profile: ' + result[0].email + ' / role: ' + result[0].role);
    else console.log('  ⚠️  Admin profile not yet created');
  } catch (err) {
    console.log('  ⚠️  Profile check: ' + err.message);
  }

  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  Login: http://localhost:3000/admin/login');
  console.log('  Email: shoukathdiyan@gmail.com | Password: cmrit@123');
  console.log('══════════════════════════════════════════════════════════\n');
}

run().catch(err => {
  console.error('❌  Fatal:', err.message);
  process.exit(1);
});
