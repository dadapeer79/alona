#!/usr/bin/env node
/**
 * Creates the admin user using Supabase Auth Admin API (service role key)
 * then upserts the profile row with role='admin'
 */

const https = require('https');

const PROJECT_REF = 'hzdolmodoleemiluxtmf';
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;

if (!ACCESS_TOKEN) { console.error('❌  SUPABASE_ACCESS_TOKEN not set'); process.exit(1); }

function mgmtAPI(method, path, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : '';
    const options = {
      hostname: 'api.supabase.com',
      port: 443, path, method,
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
        try { resolve({ status: res.statusCode, data: JSON.parse(data || '{}') }); }
        catch { resolve({ status: res.statusCode, data: {} }); }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

function execSQL(sql) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query: sql });
    const options = {
      hostname: 'api.supabase.com', port: 443,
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
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(JSON.parse(data || '[]'));
        else {
          try { reject(new Error(JSON.parse(data).message || data)); }
          catch { reject(new Error(`HTTP ${res.statusCode}: ${data}`)); }
        }
      });
    });
    req.on('error', reject);
    req.write(body); req.end();
  });
}

async function run() {
  console.log('\n🔑  Creating ALONA LABEL admin account\n');

  // Step 1: Get service role key
  process.stdout.write('  [1/3] Fetching service_role key... ');
  const keysRes = await mgmtAPI('GET', `/v1/projects/${PROJECT_REF}/api-keys`);
  const keys = Array.isArray(keysRes.data) ? keysRes.data : [];
  const serviceRoleKey = keys.find(k => k.name === 'service_role')?.api_key;
  if (!serviceRoleKey) { console.log('❌  Could not get service role key'); process.exit(1); }
  console.log('✅');

  // Step 2: Create user via Supabase Auth Admin API (correct endpoint)
  process.stdout.write('  [2/3] Creating admin user via Auth Admin API... ');
  let userId = null;

  const createBody = JSON.stringify({
    email: 'shoukathdiyan@gmail.com',
    password: 'cmrit@123',
    email_confirm: true,
  });

  userId = await new Promise((resolve) => {
    const options = {
      hostname: `${PROJECT_REF}.supabase.co`,
      port: 443,
      path: '/auth/v1/admin/users',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${serviceRoleKey}`,
        'apikey': serviceRoleKey,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(createBody),
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode === 200 || res.statusCode === 201) {
            console.log('✅  (ID: ' + parsed.id + ')');
            resolve(parsed.id);
          } else if (res.statusCode === 422 || res.statusCode === 409) {
            console.log('✅  (user already exists — fetching ID)');
            resolve('FIND');
          } else {
            console.log(`⚠️  HTTP ${res.statusCode}: ${data.substring(0, 120)}`);
            resolve('FIND');
          }
        } catch { console.log('⚠️  parse error'); resolve('FIND'); }
      });
    });
    req.on('error', (e) => { console.log('⚠️  ' + e.message); resolve('FIND'); });
    req.write(createBody);
    req.end();
  });

  // If user exists, list users to find ID
  if (userId === 'FIND') {
    userId = await new Promise((resolve) => {
      const options = {
        hostname: `${PROJECT_REF}.supabase.co`,
        port: 443,
        path: '/auth/v1/admin/users?page=1&per_page=50',
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${serviceRoleKey}`,
          'apikey': serviceRoleKey,
        },
      };
      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            const users = parsed.users || [];
            const found = users.find(u => u.email === 'shoukathdiyan@gmail.com');
            if (found) { console.log('   Found: ' + found.id); resolve(found.id); }
            else { resolve(null); }
          } catch { resolve(null); }
        });
      });
      req.on('error', () => resolve(null));
      req.end();
    });
  }

  // Step 3: Upsert profile row
  process.stdout.write('  [3/3] Setting admin role in profiles... ');
  if (userId) {
    try {
      await execSQL(`
        INSERT INTO public.profiles (id, email, role, created_at, updated_at)
        VALUES ('${userId}', 'shoukathdiyan@gmail.com', 'admin', now(), now())
        ON CONFLICT (id) DO UPDATE SET role = 'admin', email = 'shoukathdiyan@gmail.com', updated_at = now();
      `);
      console.log('✅');

      // Verify
      const check = await execSQL(`SELECT id, email, role FROM public.profiles WHERE email = 'shoukathdiyan@gmail.com';`);
      if (check && check.length > 0) {
        console.log('\n  ✅  Verified: ' + check[0].email + ' → role: ' + check[0].role);
      }
    } catch (err) {
      console.log('⚠️  ' + err.message);
    }
  } else {
    console.log('❌  Could not find/create user.');
  }

  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  ✅  SETUP COMPLETE');
  console.log('  Open: http://localhost:3000/admin/login');
  console.log('  Email:    shoukathdiyan@gmail.com');
  console.log('  Password: cmrit@123');
  console.log('══════════════════════════════════════════════════════════\n');
}

run().catch(err => { console.error('❌', err.message); process.exit(1); });
