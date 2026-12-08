import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { SETTINGS_ROW_ID, validateAndNormalizeWhatsAppNumber } from '../../../lib/whatsappValidation';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const { data, error } = await supabaseAdmin
    .from('settings')
    .select('whatsapp_number, shipping_flat_rate, free_shipping_threshold')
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
    shipping_flat_rate: Math.max(Number(data?.shipping_flat_rate || 0), 0),
    free_shipping_threshold: Math.max(Number(data?.free_shipping_threshold || 0), 0),
  });
}
