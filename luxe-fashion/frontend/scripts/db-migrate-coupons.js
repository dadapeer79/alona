#!/usr/bin/env node
// Applies coupons table migration to Supabase
const https = require('https');
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = 'hzdolmodoleemiluxtmf';

function sql(query) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query });
    const opts = {
      hostname: 'api.supabase.com', port: 443,
      path: `/v1/projects/${REF}/database/query`,
      method: 'POST',
      headers: { 'Authorization': `Bearer ${TOKEN}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
    };
    const req = https.request(opts, res => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(true);
        else reject(new Error(JSON.parse(d).message || d));
      });
    });
    req.on('error', reject);
    req.write(body); req.end();
  });
}

async function run() {
  console.log('\n📦  Creating coupons table...');

  const steps = [
    [`CREATE TABLE IF NOT EXISTS public.coupons (
      id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
      code text UNIQUE NOT NULL,
      discount_type text NOT NULL DEFAULT 'percentage',
      discount_value numeric NOT NULL,
      min_order_amount numeric DEFAULT 0,
      is_active boolean DEFAULT true,
      expires_at timestamptz,
      usage_limit integer,
      usage_count integer DEFAULT 0,
      created_at timestamptz DEFAULT now(),
      updated_at timestamptz DEFAULT now()
    )`, 'Create coupons table'],
    [`ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY`, 'Enable RLS'],
    [`DROP POLICY IF EXISTS coupons_select_active ON public.coupons`, 'Drop old select policy'],
    [`DROP POLICY IF EXISTS coupons_admin_all ON public.coupons`, 'Drop old admin policy'],
    [`CREATE POLICY coupons_select_active ON public.coupons FOR SELECT USING (is_active = true OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'))`, 'Create select policy'],
    [`CREATE POLICY coupons_admin_all ON public.coupons FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'))`, 'Create admin policy'],
    [`CREATE INDEX IF NOT EXISTS idx_coupons_code ON public.coupons (code)`, 'Create code index'],
    [`CREATE INDEX IF NOT EXISTS idx_coupons_is_active ON public.coupons (is_active)`, 'Create active index'],
  ];

  for (const [query, name] of steps) {
    process.stdout.write(`  ${name}... `);
    try { await sql(query); console.log('✅'); }
    catch (err) { 
      if (err.message.includes('already exists')) console.log('✅ (already exists)');
      else console.log('⚠️  ' + err.message.substring(0, 80));
    }
  }

  console.log('\n✅  Coupons migration complete!\n');
}

run().catch(e => { console.error('❌', e.message); process.exit(1); });
