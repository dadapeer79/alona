// ============================================
// POST /api/enquiries — Save Marketplace Customer Enquiry + Prepare Customer WhatsApp Link
// Persists retail, wholesale, customization & support enquiries to customer_enquiries FIRST,
// then prepares a pre-filled https://wa.me/... link for customer manual submission.
// ============================================
import { supabaseAdmin, getAuthenticatedUser, getActiveStores, generateReferenceCode } from '../../../lib/supabaseAdmin';
import { prepareEnquiryWhatsAppLink } from '../../../lib/whatsappCloud';
import { resolvePublicProductImageUrl } from '../../../lib/whatsappMessages';

const VALID_TYPES = new Set(['retail', 'wholesale', 'customization', 'support', 'general']);
const VALID_CHANNELS = new Set(['whatsapp', 'web', 'api']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    const body = req.body || {};

    const customer_name = typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
    const customer_phone = typeof body.customer_phone === 'string' ? body.customer_phone.trim() : '';
    const customer_email = typeof body.customer_email === 'string' && body.customer_email.trim()
      ? body.customer_email.trim().toLowerCase()
      : (user?.email || null);

    if (!customer_name || customer_name.length < 2) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }
    const phoneDigits = customer_phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      return res.status(400).json({ error: 'Please provide a valid phone / WhatsApp number.' });
    }

    const enquiry_type = VALID_TYPES.has(body.enquiry_type) ? body.enquiry_type : 'general';
    const channel = VALID_CHANNELS.has(body.channel) ? body.channel : 'web';

    // Validate store_id strictly against active approved stores if provided
    let resolvedStoreId = null;
    if (body.store_id) {
      const candidate = String(body.store_id).trim();
      if (!UUID_RE.test(candidate)) {
        return res.status(400).json({ error: 'Invalid store identifier.' });
      }
      const { storeMap, error: activeErr } = await getActiveStores();
      if (activeErr || !storeMap.has(candidate)) {
        return res.status(400).json({ error: 'Selected store is currently unavailable.' });
      }
      resolvedStoreId = candidate;
    }

    const product_id = body.product_id && UUID_RE.test(String(body.product_id)) ? String(body.product_id) : null;
    const wholesale_product_id = body.wholesale_product_id && UUID_RE.test(String(body.wholesale_product_id)) ? String(body.wholesale_product_id) : null;
    const customization_product_id = body.customization_product_id && UUID_RE.test(String(body.customization_product_id)) ? String(body.customization_product_id) : null;

    const quantityNum = body.quantity !== undefined && body.quantity !== null && body.quantity !== ''
      ? Number(body.quantity)
      : null;
    const quantity = quantityNum !== null && Number.isInteger(quantityNum) && quantityNum > 0 ? quantityNum : null;

    const specifications = body.specifications && typeof body.specifications === 'object' && !Array.isArray(body.specifications)
      ? body.specifications
      : {};

    const message = typeof body.message === 'string' && body.message.trim() ? body.message.trim() : null;
    const enquiry_ref = generateReferenceCode('AL-ENQ');

    const { data, error } = await supabaseAdmin
      .from('customer_enquiries')
      .insert({
        enquiry_ref,
        user_id: user?.id || null,
        store_id: resolvedStoreId,
        enquiry_type,
        product_id,
        wholesale_product_id,
        customization_product_id,
        customer_name,
        customer_phone,
        customer_email,
        quantity,
        specifications,
        message,
        channel,
        status: 'new',
      })
      .select('id, enquiry_ref, enquiry_type, status, created_at, store_id, product_id, wholesale_product_id, customization_product_id, customer_name, customer_phone, customer_email, quantity, specifications, message, channel, user_id')
      .single();

    if (error) {
      return res.status(500).json({ error: error.message || 'Unable to save enquiry.' });
    }

    // Resolve item title, product page URL, and public image URL cleanly from DB
    let itemTitle = typeof specifications?.item_title === 'string' ? specifications.item_title : '';
    let itemUrl = '';
    let itemImageUrl = typeof specifications?.reference_image_url === 'string' ? specifications.reference_image_url : '';

    if (product_id) {
      const { data: prod } = await supabaseAdmin.from('products').select('name, slug, images').eq('id', product_id).maybeSingle();
      if (prod) {
        if (!itemTitle) itemTitle = prod.name || '';
        if (prod.slug) itemUrl = `/product/${encodeURIComponent(prod.slug)}`;
        if (!itemImageUrl && Array.isArray(prod.images) && prod.images[0]) {
          itemImageUrl = resolvePublicProductImageUrl(prod.images[0]);
        }
      }
    } else if (wholesale_product_id) {
      const { data: wp } = await supabaseAdmin.from('wholesale_products').select('name, images').eq('id', wholesale_product_id).maybeSingle();
      if (wp) {
        if (!itemTitle) itemTitle = wp.name || '';
        if (!itemImageUrl && Array.isArray(wp.images) && wp.images[0]) {
          itemImageUrl = resolvePublicProductImageUrl(wp.images[0]);
        }
      }
    } else if (customization_product_id) {
      const { data: cp } = await supabaseAdmin.from('customization_products').select('name, images').eq('id', customization_product_id).maybeSingle();
      if (cp) {
        if (!itemTitle) itemTitle = cp.name || '';
        if (!itemImageUrl && Array.isArray(cp.images) && cp.images[0]) {
          itemImageUrl = resolvePublicProductImageUrl(cp.images[0]);
        }
      }
    }

    let whatsappPrepared = null;
    try {
      whatsappPrepared = await prepareEnquiryWhatsAppLink(
        {
          ...data,
          company_name: specifications?.company || specifications?.company_name || null,
          subject: specifications?.subject || null,
        },
        {
          req,
          itemTitle,
          itemUrl,
          itemImageUrl,
          conversationEnquiryId: data.id,
        }
      );
    } catch (waErr) {
      console.error('Enquiry WhatsApp link preparation error:', waErr);
      whatsappPrepared = {
        state: 'error',
        mode: 'customer_initiated',
        requiresManualSend: true,
        whatsappUrl: null,
        messageText: '',
        error: waErr?.message || 'Could not prepare WhatsApp message.',
      };
    }

    return res.status(201).json({
      success: true,
      message: 'Enquiry saved successfully.',
      enquiry: {
        enquiry_ref: data.enquiry_ref,
        enquiry_type: data.enquiry_type,
        status: data.status,
        created_at: data.created_at,
      },
      whatsapp: whatsappPrepared,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
