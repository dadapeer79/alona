export default function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();

  const codAdvanceAmount = Math.max(Number(process.env.COD_ADVANCE_AMOUNT || 100), 0);

  res.json({
    success: true,
    upiId: process.env.UPI_ID || 'alona@upi',
    upiName: process.env.UPI_NAME || 'ALONA',
    qrImageUrl: process.env.UPI_QR_IMAGE_URL || '',
    codAdvanceAmount,
  });
}
