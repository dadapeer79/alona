import { supabaseAdmin } from '../../lib/supabaseAdmin';
import { prepareEnquiryWhatsAppLink } from '../../lib/whatsappCloud';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, email, phone, subject, message } = req.body || {};

  // Validate required fields
  if (!name || !email || !subject || !message) {
    return res.status(400).json({ error: 'name, email, subject, and message are required' });
  }

  // Validate email format
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }

  const trimmedPhone = typeof phone === 'string' ? phone.trim() : '';
  const storedMessage = trimmedPhone
    ? `${message.trim()}\n\n[Phone / WhatsApp: ${trimmedPhone}]`
    : message.trim();

  const { data: savedContact, error } = await supabaseAdmin
    .from('contact_messages')
    .insert({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      subject: subject.trim(),
      message: storedMessage,
      created_at: new Date().toISOString(),
    })
    .select('id, name, email, subject, created_at')
    .single();

  if (error) return res.status(500).json({ error: error.message });

  const contactRef = `CONTACT-${String(savedContact?.id || '').slice(0, 8).toUpperCase() || Date.now()}`;
  let whatsappPrepared = null;
  try {
    whatsappPrepared = await prepareEnquiryWhatsAppLink(
      {
        enquiry_ref: contactRef,
        enquiry_type: 'contact',
        customer_name: name.trim(),
        customer_phone: trimmedPhone || null,
        customer_email: email.toLowerCase().trim(),
        subject: subject.trim(),
        message: message.trim(),
        created_at: savedContact?.created_at,
        channel: 'web',
      },
      { req }
    );
  } catch (waErr) {
    console.error('Contact WhatsApp link prep error:', waErr);
    whatsappPrepared = {
      state: 'error',
      mode: 'customer_initiated',
      requiresManualSend: true,
      whatsappUrl: null,
      messageText: '',
      error: waErr?.message || 'Unable to prepare WhatsApp message.',
    };
  }

  return res.status(201).json({
    success: true,
    message: 'Your message has been saved. You can open WhatsApp to send it directly to ALONA support.',
    contact: { ...savedContact, ref: contactRef },
    whatsapp: whatsappPrepared,
  });
}
