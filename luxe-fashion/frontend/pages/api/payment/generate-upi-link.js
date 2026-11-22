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

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const user = await getUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const { orderId, amount } = req.body;
  if (!orderId || !amount) {
    return res.status(400).json({ error: 'orderId and amount are required' });
  }

  const upiId = process.env.UPI_ID || 'alona@upi';
  const upiName = encodeURIComponent(process.env.UPI_NAME || 'ALONA');
  const amountStr = Number(amount).toFixed(2);
  const tn = encodeURIComponent(`ALONA Order ${orderId}`);
  const pa = encodeURIComponent(upiId);

  // Standard UPI deep link
  const upiBaseLink = `upi://pay?pa=${pa}&pn=${upiName}&am=${amountStr}&tn=${tn}&cu=INR`;

  // GPay
  const gpayLink = `tez://upi/pay?pa=${pa}&pn=${upiName}&am=${amountStr}&tn=${tn}&cu=INR`;

  // PhonePe
  const phonePeLink = `phonepe://pay?pa=${pa}&pn=${upiName}&am=${amountStr}&tn=${tn}&cu=INR`;

  // Paytm
  const paytmLink = `paytmmp://pay?pa=${pa}&pn=${upiName}&am=${amountStr}&tn=${tn}&cu=INR`;

  return res.status(200).json({
    success: true,
    upiId,
    amount: Number(amountStr),
    links: {
      upi: upiBaseLink,
      gpay: gpayLink,
      phonePe: phonePeLink,
      paytm: paytmLink,
    },
  });
}
