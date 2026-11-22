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

export default async function handler(req, res) {
  if (req.method === 'POST') {
    return handleCreateOrder(req, res);
  }
  if (req.method === 'GET') {
    return handleListOrders(req, res);
  }
  return res.status(405).json({ error: 'Method not allowed' });
}

// POST /api/orders — Create a new order
async function handleCreateOrder(req, res) {
  const user = await getUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }

  const {
    items,
    shipping_address,
    payment_method,
    discount = 0,
    coupon_code,
    shipping_charge = 0,
    customer_note,
    user_name,
    user_email,
    user_phone,
  } = req.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must contain at least one item.' });
  }
  if (!shipping_address) {
    return res.status(400).json({ error: 'Shipping address is required.' });
  }
  if (!payment_method) {
    return res.status(400).json({ error: 'Payment method is required.' });
  }

  // Verify products exist and fetch server-side prices
  const productIds = [...new Set(items.map((i) => i.productId || i.product_id))];
  const { data: products, error: prodError } = await supabaseAdmin
    .from('products')
    .select('id, name, price, images, is_active')
    .in('id', productIds);

  if (prodError) {
    return res.status(500).json({ error: 'Failed to verify products.' });
  }

  const productMap = {};
  for (const p of products) {
    productMap[p.id] = p;
  }

  // Validate all items have matching products
  for (const item of items) {
    const pid = item.productId || item.product_id;
    if (!productMap[pid]) {
      return res.status(400).json({ error: `Product not found: ${pid}` });
    }
    if (!productMap[pid].is_active) {
      return res.status(400).json({ error: `Product is no longer available: ${productMap[pid].name}` });
    }
  }

  // Build enriched items with server-side prices
  const enrichedItems = items.map((item) => {
    const pid = item.productId || item.product_id;
    const product = productMap[pid];
    return {
      product_id: pid,
      name: product.name,
      image: product.images?.[0] || '',
      price: product.price,
      quantity: item.quantity || 1,
      size: item.size || null,
      color: item.color || null,
      subtotal: product.price * (item.quantity || 1),
    };
  });

  // Calculate subtotal server-side
  const subtotal = enrichedItems.reduce((sum, i) => sum + i.subtotal, 0);
  const total_amount = Math.max(subtotal - discount + shipping_charge, 0);

  // Payment logic
  let advance_paid_amount = 0;
  let cod_due_amount = 0;

  if (payment_method === 'cod') {
    const codAdvance = Math.max(Number(process.env.COD_ADVANCE_AMOUNT || 100), 0);
    advance_paid_amount = Math.min(codAdvance, total_amount);
    cod_due_amount = total_amount - advance_paid_amount;
  }

  // Generate unique order ID
  const order_id = 'ALN' + Date.now().toString(36).toUpperCase();

  const initialStatusEntry = {
    status: 'pending',
    timestamp: new Date().toISOString(),
    note: 'Order placed',
  };

  const { data: order, error: insertError } = await supabaseAdmin
    .from('orders')
    .insert({
      order_id,
      user_id: user.id,
      user_name: user_name || user.user_metadata?.full_name || '',
      user_email: user_email || user.email || '',
      user_phone: user_phone || user.user_metadata?.phone || '',
      items: enrichedItems,
      shipping_address,
      payment_method,
      subtotal,
      discount,
      coupon_code: coupon_code || null,
      shipping_charge,
      total_amount,
      advance_paid_amount,
      cod_due_amount,
      customer_note: customer_note || null,
      order_status: 'pending',
      payment_status: 'pending',
      status_history: [initialStatusEntry],
    })
    .select()
    .single();

  if (insertError) {
    console.error('Order insert error:', insertError);
    return res.status(500).json({ error: 'Failed to create order.' });
  }

  // Increment sold_count for each product (fire and forget — do not block response)
  const updatePromises = enrichedItems.map(async (item) => {
    // Use rpc or manual fetch-then-update since Supabase doesn't support atomic increment directly
    const { data: prod } = await supabaseAdmin
      .from('products')
      .select('sold_count')
      .eq('id', item.product_id)
      .single();
    if (prod) {
      await supabaseAdmin
        .from('products')
        .update({ sold_count: (prod.sold_count || 0) + item.quantity })
        .eq('id', item.product_id);
    }
  });
  Promise.all(updatePromises).catch((err) => console.error('sold_count update error:', err));

  return res.status(201).json({ success: true, order });
}

// GET /api/orders — Admin: list all orders with filters
async function handleListOrders(req, res) {
  const user = await getUser(req);
  const admin = await isAdmin(user);
  if (!admin) {
    return res.status(403).json({ error: 'Forbidden. Admin access required.' });
  }

  const {
    status,
    page = '1',
    limit = '20',
    search,
  } = req.query;

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(parseInt(limit, 10) || 20, 100);
  const offset = (pageNum - 1) * limitNum;

  let query = supabaseAdmin.from('orders').select('*', { count: 'exact' });

  if (status) {
    query = query.eq('order_status', status);
  }

  if (search) {
    const term = `%${search}%`;
    query = query.or(
      `user_name.ilike.${term},user_email.ilike.${term},user_phone.ilike.${term},order_id.ilike.${term}`
    );
  }

  query = query.order('created_at', { ascending: false }).range(offset, offset + limitNum - 1);

  const { data: orders, error, count } = await query;

  if (error) {
    console.error('List orders error:', error);
    return res.status(500).json({ error: 'Failed to fetch orders.' });
  }

  return res.status(200).json({
    success: true,
    orders,
    pagination: {
      total: count,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(count / limitNum),
    },
  });
}
