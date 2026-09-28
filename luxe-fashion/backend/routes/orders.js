// ============================================
// ORDER ROUTES
// ============================================
const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');
const { sendOrderConfirmation, sendAdminOrderAlert } = require('../utils/email');

// ─── Create Order ─────────────────────────────
router.post('/', protect, async (req, res) => {
  try {
    const { items, shippingAddress, paymentMethod, shippingCharge = 0, discount = 0, couponCode, customerNote } = req.body;
    const codAdvanceAmount = Math.max(Number(process.env.COD_ADVANCE_AMOUNT || 100), 0);

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'No items in order' });
    }

    // Fetch product details and verify prices (NEVER trust client-side prices)
    const orderItems = [];
    let subtotal = 0;

    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) return res.status(400).json({ success: false, message: `Product not found: ${item.productId}` });

      const price = product.salePrice || product.price;
      orderItems.push({
        product: product._id,
        name: product.name,
        image: product.images[0]?.url || '',
        price,
        quantity: item.quantity,
        size: item.size,
        color: item.color,
      });
      subtotal += price * item.quantity;
    }

    const totalAmount = subtotal + shippingCharge - discount;
    const normalizedAdvanceAmount = paymentMethod === 'cod'
      ? Math.min(codAdvanceAmount, totalAmount)
      : 0;

    const order = new Order({
      user: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userPhone: req.user.phone || shippingAddress.phone,
      items: orderItems,
      shippingAddress,
      paymentMethod,
      subtotal,
      discount,
      couponCode,
      shippingCharge,
      totalAmount,
      advancePaidAmount: 0,
      codDueAmount: paymentMethod === 'cod' ? totalAmount - normalizedAdvanceAmount : 0,
      customerNote,
      statusHistory: [{ status: 'pending', note: 'Order placed', updatedBy: 'system' }]
    });

    await order.save();

    // Update sold counts
    for (const item of orderItems) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { soldCount: item.quantity }
      });
    }

    // Send emails (non-blocking)
    sendOrderConfirmation(order).catch(console.error);
    sendAdminOrderAlert(order).catch(console.error);

    res.status(201).json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Get User's Orders ─────────────────────────
router.get('/my-orders', protect, async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Get Single Order ──────────────────────────
router.get('/:orderId', protect, async (req, res) => {
  try {
    const order = await Order.findOne({
      orderId: req.params.orderId,
      ...(req.user.role !== 'admin' && { user: req.user._id })
    }).populate('items.product', 'name images slug');

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Confirm UPI Payment ──────────────────────
router.patch('/:orderId/confirm-payment', protect, async (req, res) => {
  try {
    const { upiTransactionId, paidAmount } = req.body;
    const order = await Order.findOne({ orderId: req.params.orderId, user: req.user._id });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.paymentStatus === 'paid') return res.status(400).json({ success: false, message: 'Already paid' });

    const normalizedPaidAmount = Math.max(Number(paidAmount || 0), 0);
    order.paidAt = new Date();
    order.upiTransactionId = upiTransactionId;
    order.orderStatus = 'processing';

    if (order.paymentMethod === 'cod') {
      order.advancePaidAmount = normalizedPaidAmount;
      order.codDueAmount = Math.max(order.totalAmount - normalizedPaidAmount, 0);
      order.paymentStatus = order.codDueAmount > 0 ? 'partial' : 'paid';
      order.statusHistory.push({
        status: 'processing',
        note: order.codDueAmount > 0
          ? `COD advance paid: Rs.${normalizedPaidAmount}. Remaining due on delivery: Rs.${order.codDueAmount}`
          : 'COD order fully paid in advance',
        updatedBy: 'user'
      });
    } else {
      order.advancePaidAmount = order.totalAmount;
      order.codDueAmount = 0;
      order.paymentStatus = 'paid';
      order.statusHistory.push({ status: 'processing', note: 'UPI payment confirmed', updatedBy: 'user' });
    }

    await order.save();

    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Admin: Get All Orders ─────────────────────
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const { status, page = 1, limit = 20, search } = req.query;
    const filter = {};
    if (status) filter.orderStatus = status;
    if (search) {
      filter.$or = [
        { orderId: new RegExp(search, 'i') },
        { userName: new RegExp(search, 'i') },
        { userEmail: new RegExp(search, 'i') },
        { userPhone: new RegExp(search, 'i') },
      ];
    }
    const skip = (Number(page) - 1) * Number(limit);
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean(),
      Order.countDocuments(filter)
    ]);
    res.json({ success: true, orders, total, totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Admin: Update Order Status ────────────────
router.patch('/:id/status', protect, adminOnly, async (req, res) => {
  try {
    const { orderStatus, note, trackingNumber, carrier } = req.body;
    const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (!validStatuses.includes(orderStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    order.orderStatus = orderStatus;
    if (trackingNumber) order.trackingNumber = trackingNumber;
    if (carrier) order.carrier = carrier;
    if (orderStatus === 'delivered') order.deliveredAt = new Date();
    if (orderStatus === 'cancelled') order.cancelledAt = new Date();

    order.statusHistory.push({
      status: orderStatus,
      note: note || `Status updated to ${orderStatus}`,
      updatedBy: 'admin'
    });
    await order.save();

    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
