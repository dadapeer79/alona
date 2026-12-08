// ============================================
// META WHATSAPP CLOUD API WEBHOOK
// GET  /api/webhooks/whatsapp — Meta webhook verification challenge
// POST /api/webhooks/whatsapp — Delivery status updates & inbound customer replies
// ============================================
import crypto from 'crypto';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function verifyMetaSignature(rawBody, signatureHeader) {
  const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!appSecret) return false;
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;

  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  const actualBuf = Buffer.from(signatureHeader);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export default async function handler(req, res) {
  const verifyToken = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();

  // ── GET: Meta Webhook Verification ─────────────────────────────
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (!verifyToken) {
      return res.status(503).json({ error: 'WHATSAPP_VERIFY_TOKEN is not configured' });
    }

    if (mode === 'subscribe' && token === verifyToken && typeof challenge === 'string') {
      return res.status(200).send(challenge);
    }

    return res.status(403).json({ error: 'Webhook verification failed' });
  }

  // ── POST: Webhook Events (Statuses & Inbound Messages) ─────────
  if (req.method === 'POST') {
    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
    if (!appSecret) {
      return res.status(503).json({ error: 'WHATSAPP_APP_SECRET is not configured' });
    }

    const rawBody = await readRawBody(req);
    const sigHeader = req.headers['x-hub-signature-256'];

    if (!verifyMetaSignature(rawBody, sigHeader)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }

    const entries = Array.isArray(payload?.entry) ? payload.entry : [];

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value || {};

        // 1. Handle delivery status callbacks (sent, delivered, read, failed)
        const statuses = Array.isArray(value.statuses) ? value.statuses : [];
        for (const st of statuses) {
          const waMessageId = st?.id;
          const statusValue = st?.status;
          if (!waMessageId || !['sent', 'delivered', 'read', 'failed'].includes(statusValue)) continue;

          const eventId = `status:${waMessageId}:${statusValue}`;
          await supabaseAdmin
            .from('whatsapp_webhook_events')
            .upsert(
              {
                event_id: eventId,
                event_type: `message_${statusValue}`,
                payload: st,
                processed: true,
              },
              { onConflict: 'event_id', ignoreDuplicates: true }
            );

          const tsMs = st?.timestamp ? Number(st.timestamp) * 1000 : Date.now();
          const tsIso = Number.isFinite(tsMs) ? new Date(tsMs).toISOString() : new Date().toISOString();

          const updatePatch = {
            delivery_status: statusValue,
          };
          if (statusValue === 'sent') updatePatch.sent_at = tsIso;
          if (statusValue === 'delivered') updatePatch.delivered_at = tsIso;
          if (statusValue === 'read') updatePatch.read_at = tsIso;
          if (statusValue === 'failed') {
            updatePatch.error_code = st?.errors?.[0]?.code ? String(st.errors[0].code) : 'WEBHOOK_DELIVERY_FAILED';
            updatePatch.error_message = st?.errors?.[0]?.title || st?.errors?.[0]?.message || 'WhatsApp delivery failed';
          }

          await supabaseAdmin
            .from('whatsapp_messages')
            .update(updatePatch)
            .eq('wa_message_id', waMessageId);
        }

        // 2. Handle inbound WhatsApp messages
        const inboundMessages = Array.isArray(value.messages) ? value.messages : [];
        const contacts = Array.isArray(value.contacts) ? value.contacts : [];
        for (const msg of inboundMessages) {
          const waId = msg?.id;
          if (!waId) continue;

          const eventId = `inbound:${waId}`;
          await supabaseAdmin
            .from('whatsapp_webhook_events')
            .upsert(
              {
                event_id: eventId,
                event_type: 'inbound_message',
                payload: msg,
                processed: true,
              },
              { onConflict: 'event_id', ignoreDuplicates: true }
            );

          const fromPhone = msg.from || 'unknown';
          const contactName = contacts.find((c) => c.wa_id === fromPhone)?.profile?.name || null;

          const { data: existingConv } = await supabaseAdmin
            .from('whatsapp_conversations')
            .select('id')
            .eq('customer_phone', fromPhone)
            .order('last_message_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          let conversationId = existingConv?.id;
          if (!conversationId) {
            const { data: createdConv } = await supabaseAdmin
              .from('whatsapp_conversations')
              .insert({
                customer_phone: fromPhone,
                customer_name: contactName,
                status: 'open',
                last_message_at: new Date().toISOString(),
              })
              .select('id')
              .single();
            conversationId = createdConv?.id;
          } else {
            await supabaseAdmin
              .from('whatsapp_conversations')
              .update({ last_message_at: new Date().toISOString() })
              .eq('id', conversationId);
          }

          const inboundTsMs = msg?.timestamp ? Number(msg.timestamp) * 1000 : Date.now();
          const inboundSentAt = Number.isFinite(inboundTsMs) ? new Date(inboundTsMs).toISOString() : new Date().toISOString();

          if (conversationId) {
            await supabaseAdmin
              .from('whatsapp_messages')
              .upsert(
                {
                  conversation_id: conversationId,
                  wa_message_id: waId,
                  direction: 'inbound',
                  message_type: msg.type || 'text',
                  body_text: msg?.text?.body || msg?.button?.text || `[${msg.type || 'media'}]`,
                  delivery_status: 'received',
                  sent_at: inboundSentAt,
                },
                { onConflict: 'wa_message_id', ignoreDuplicates: true }
              );
          }
        }
      }
    }

    return res.status(200).json({ received: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
