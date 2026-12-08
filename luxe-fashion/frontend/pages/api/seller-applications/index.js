// ============================================
// POST /api/seller-applications — Public Store Onboarding Application
// Uses service_role exclusively; direct client inserts to seller_applications are revoked.
// ============================================
import { supabaseAdmin, generateReferenceCode } from '../../../lib/supabaseAdmin';
import { prepareSellerApplicationWhatsAppLink } from '../../../lib/whatsappCloud';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = req.body || {};
    const owner_name = typeof body.owner_name === 'string' ? body.owner_name.trim() : '';
    const mobile = typeof body.mobile === 'string' ? body.mobile.replace(/[\s()-]/g, '').trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const store_name = typeof body.store_name === 'string' ? body.store_name.trim() : '';
    const business_address = typeof body.business_address === 'string' ? body.business_address.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const products_services = typeof body.products_services === 'string' ? body.products_services.trim() : null;
    const description = typeof body.description === 'string' ? body.description.trim() : null;
    const gstinRaw = typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase() : '';
    const logo_url = typeof body.logo_url === 'string' && body.logo_url.trim() ? body.logo_url.trim() : null;

    if (!owner_name || owner_name.length < 2) {
      return res.status(400).json({ error: 'Owner / founder full name is required.' });
    }
    const mobileDigits = mobile.replace(/\D/g, '');
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid business email address.' });
    }
    if (!store_name || store_name.length < 2) {
      return res.status(400).json({ error: 'Store / brand name is required.' });
    }
    if (!business_address || business_address.length < 5) {
      return res.status(400).json({ error: 'Complete business address is required.' });
    }
    if (!city || !state) {
      return res.status(400).json({ error: 'City and state are required.' });
    }
    if (gstinRaw && !GSTIN_RE.test(gstinRaw)) {
      return res.status(400).json({ error: 'GSTIN must be a valid 15-character GST number (or leave blank).' });
    }

    const categories = Array.isArray(body.categories)
      ? body.categories.map((c) => String(c).trim()).filter(Boolean).slice(0, 12)
      : typeof body.categories === 'string'
        ? body.categories.split(',').map((c) => c.trim()).filter(Boolean).slice(0, 12)
        : [];

    const rawLinks = [
      ...(Array.isArray(body.catalogue_urls) ? body.catalogue_urls : []),
      ...(typeof body.website_url === 'string' ? [body.website_url] : []),
      ...(typeof body.instagram_url === 'string' ? [body.instagram_url] : []),
    ];
    const catalogue_urls = Array.from(
      new Set(rawLinks.map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u)))
    ).slice(0, 5);

    const application_ref = generateReferenceCode('AL-APP');

    const { data, error } = await supabaseAdmin
      .from('seller_applications')
      .insert({
        application_ref,
        owner_name,
        mobile,
        email,
        store_name,
        business_address,
        city,
        state,
        categories,
        products_services,
        description,
        gstin: gstinRaw || null,
        logo_url,
        catalogue_urls,
        status: 'pending_verification',
      })
      .select('id, application_ref, store_name, owner_name, mobile, email, city, state, categories, products_services, description, catalogue_urls, status, created_at')
      .single();

    if (error) {
      return res.status(500).json({ error: error.message || 'Unable to submit application.' });
    }

    let whatsappPrepared = null;
    try {
      whatsappPrepared = await prepareSellerApplicationWhatsAppLink(data, { req, recordLog: false });
    } catch (waErr) {
      console.error('Seller application WhatsApp link prep error:', waErr);
      whatsappPrepared = {
        state: 'error',
        mode: 'customer_initiated',
        whatsappUrl: null,
        messageText: '',
        recipient: null,
      };
    }

    return res.status(201).json({
      success: true,
      message: 'Seller application submitted! Our ALONA onboarding team will verify and reach out shortly.',
      application: {
        application_ref: data.application_ref,
        store_name: data.store_name,
        city: data.city,
        state: data.state,
        status: data.status,
        created_at: data.created_at,
      },
      whatsapp: whatsappPrepared,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
