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

const VALID_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

export default async function handler(req, res) {
  const { orderId } = req.query;

  if (!orderId) {
    return res.status(400).json({ error: 'Order ID is required.' });
  }

  if (req.method === 'GET') {
    return handleGetOrder(req, res, orderId);
  }
  if (req.method === 'PATCH') {
    return handlePatchOrder(req, res, orderId);
  }
  return res.status(405).json({ error: 'Method not allowed' });
}

// GET /api/orders/[orderId]
async function handleGetOrder(req, res, orderId) {
  const user = await getUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }

  const admin = await isAdmin(user);

  let query = supabaseAdmin.from('orders').select('*').eq('order_id', orderId);

  // Non-admins can only see their own orders
  if (!admin) {
    query = query.eq('user_id', user.id);
  }

  const { data: order, error } = await query.single();

  if (error || !order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  return res.status(200).json({ success: true, order });
}

// PATCH /api/orders/[orderId]
async function handlePatchOrder(req, res, orderId) {
  const user = await getUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }

  const body = req.body || {};

  // --- Confirm Payment (upiTransactionId present) ---
  if ('upiTransactionId' in body) {
    return handleConfirmPayment(req, res, orderId, user, body);
  }

  // --- Admin Status Update (orderStatus present) ---
  if ('orderStatus' in body) {
    return handleStatusUpdate(req, res, orderId, user, body);
  }

  return res.status(400).json({ error: 'No valid action provided. Send upiTransactionId or orderStatus.' });
}

// PATCH — Confirm payment
async function handleConfirmPayment(req, res, orderId, user, body) {
  const { upiTransactionId } = body;

  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('order_id', orderId)
    .single();

  if (fetchError || !order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  // Only the order owner or an admin may confirm payment
  const admin = await isAdmin(user);
  if (order.user_id !== user.id && !admin) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  if (order.payment_status === 'paid') {
    return res.status(400).json({ error: 'Payment has already been confirmed for this order.' });
  }

  const now = new Date().toISOString();
  let updateFields = {
    upi_transaction_id: upiTransactionId || null,
    order_status: 'processing',
    paid_at: now,
  };

  const paymentMethod = order.payment_method;

  if (paymentMethod === 'cod') {
    // COD advance payment
    const codAdvance = Math.max(Number(process.env.COD_ADVANCE_AMOUNT || 100), 0);
    const advancePaid = Math.min(codAdvance, order.total_amount);
    const codDue = order.total_amount - advancePaid;

    updateFields.advance_paid_amount = advancePaid;
    updateFields.cod_due_amount = codDue;
    updateFields.payment_status = codDue > 0 ? 'partial' : 'paid';
  } else {
    // UPI / full payment
    updateFields.payment_status = 'paid';
    updateFields.advance_paid_amount = order.total_amount;
    updateFields.cod_due_amount = 0;
  }

  // Append to status_history
  const newHistoryEntry = {
    status: 'processing',
    timestamp: now,
    note: paymentMethod === 'cod'
      ? `Advance payment confirmed via UPI (txn: ${upiTransactionId})`
      : `Payment confirmed via UPI (txn: ${upiTransactionId})`,
  };

  const updatedHistory = Array.isArray(order.status_history)
    ? [...order.status_history, newHistoryEntry]
    : [newHistoryEntry];

  updateFields.status_history = updatedHistory;

  const { data: updatedOrder, error: updateError } = await supabaseAdmin
    .from('orders')
    .update(updateFields)
    .eq('order_id', orderId)
    .select()
    .single();

  if (updateError) {
    console.error('Payment confirm error:', updateError);
    return res.status(500).json({ error: 'Failed to confirm payment.' });
  }

  return res.status(200).json({ success: true, order: updatedOrder });
}

// PATCH — Admin status update
async function handleStatusUpdate(req, res, orderId, user, body) {
  const admin = await isAdmin(user);
  if (!admin) {
    return res.status(403).json({ error: 'Forbidden. Admin access required.' });
  }

  const { orderStatus, tracking_number, carrier, admin_note } = body;

  if (!VALID_STATUSES.includes(orderStatus)) {
    return res.status(400).json({
      error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`,
    });
  }

  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('order_id', orderId)
    .single();

  if (fetchError || !order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const now = new Date().toISOString();

  const updateFields = {
    order_status: orderStatus,
  };

  if (tracking_number !== undefined) updateFields.tracking_number = tracking_number;
  if (carrier !== undefined) updateFields.carrier = carrier;
  if (admin_note !== undefined) updateFields.admin_note = admin_note;

  if (orderStatus === 'delivered') {
    updateFields.delivered_at = now;
    if (!order.payment_status || order.payment_status !== 'paid') {
      updateFields.payment_status = 'paid';
      updateFields.advance_paid_amount = order.total_amount;
      updateFields.cod_due_amount = 0;
    }
  }

  if (orderStatus === 'cancelled') {
    updateFields.cancelled_at = now;
  }

  // Append to status_history
  const newHistoryEntry = {
    status: orderStatus,
    timestamp: now,
    note: admin_note || `Status updated to ${orderStatus}`,
    updated_by: user.id,
    ...(tracking_number ? { tracking_number } : {}),
    ...(carrier ? { carrier } : {}),
  };

  const updatedHistory = Array.isArray(order.status_history)
    ? [...order.status_history, newHistoryEntry]
    : [newHistoryEntry];

  updateFields.status_history = updatedHistory;

  const { data: updatedOrder, error: updateError } = await supabaseAdmin
    .from('orders')
    .update(updateFields)
    .eq('order_id', orderId)
    .select()
    .single();

  if (updateError) {
    console.error('Status update error:', updateError);
    return res.status(500).json({ error: 'Failed to update order status.' });
  }

  return res.status(200).json({ success: true, order: updatedOrder });
}
