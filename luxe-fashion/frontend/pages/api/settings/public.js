import { createClient } from '@supabase/supabase-js';
import { SETTINGS_ROW_ID, validateAndNormalizeWhatsAppNumber } from '../../../lib/whatsappValidation';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const { data, error } = await supabaseAdmin
    .from('settings')
    .select('whatsapp_number')
    .eq('id', SETTINGS_ROW_ID)
    .single();

  if (error) {
    const status = error.code === 'PGRST116' ? 404 : 500;
    return res.status(status).json({ error: 'WhatsApp settings unavailable' });
  }

  const validation = validateAndNormalizeWhatsAppNumber(data?.whatsapp_number);
  if (!validation.valid) {
    return res.status(404).json({ error: 'WhatsApp settings unavailable' });
  }

  return res.status(200).json({
    whatsapp_number: validation.number,
  });
}
