import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

// ============================================
// INVOICE GENERATOR - Editable print window
// ============================================

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatCurrency(value) {
  return toNumber(value).toLocaleString('en-IN');
}

export async function downloadInvoicePDF(order) {
  // Direct PDF export without popup
  const addr = order.shippingAddress || {};
  const date = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric'
  });

  const subtotal = (order.items || []).reduce((sum, item) => sum + (toNumber(item.price) * toNumber(item.quantity)), 0);
  const shipping = toNumber(order.shippingCost, 0);
  const discount = toNumber(order.discountAmount, 0);
  const total = subtotal + shipping - discount;

  const itemsHtml = (order.items || [])
    .map(item => `
      <tr>
        <td>${escapeHtml(item.name || '')}</td>
        <td style="text-align: center;">${toNumber(item.quantity)}</td>
        <td style="text-align: right;">₹${formatCurrency(item.price || 0)}</td>
        <td style="text-align: right;">₹${formatCurrency(toNumber(item.price) * toNumber(item.quantity))}</td>
      </tr>
    `)
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Invoice-${escapeHtml(order.orderId || '')}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #333; margin: 0; padding: 20px; background: white; }
    .invoice { max-width: 900px; background: white; }
    .header { display: flex; justify-content: space-between; margin-bottom: 30px; border-bottom: 3px solid #000; padding-bottom: 20px; }
    .brand { font-size: 28px; font-weight: bold; }
    .invoice-info { text-align: right; }
    .invoice-info h2 { margin: 0; font-size: 20px; }
    .order-id { background: #000; color: #c8ff00; padding: 4px 12px; border-radius: 4px; display: inline-block; font-weight: bold; margin-top: 5px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 30px; }
    .info-box h3 { font-size: 11px; font-weight: bold; color: #666; text-transform: uppercase; margin-bottom: 8px; letter-spacing: 1px; }
    .info-box p { font-size: 13px; margin: 4px 0; line-height: 1.6; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    thead { background: #000; color: #c8ff00; }
    thead th { padding: 12px 8px; text-align: left; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; }
    thead th:nth-child(2), thead th:nth-child(3), thead th:nth-child(4) { text-align: right; }
    tbody tr { border-bottom: 1px solid #eee; }
    tbody td { padding: 10px 8px; font-size: 13px; }
    tbody tr:last-child { border-bottom: none; }
    .totals { width: 300px; margin-left: auto; margin-top: 20px; }
    .totals-row { display: grid; grid-template-columns: 1fr 1fr; padding: 8px 0; font-size: 13px; }
    .totals-row.total { font-size: 16px; font-weight: bold; border-top: 2px solid #000; padding-top: 12px; }
    .totals-row span:first-child { text-align: left; }
    .totals-row span:last-child { text-align: right; }
    .status-badges { margin: 20px 0; }
    .badge { display: inline-block; padding: 6px 12px; margin-right: 8px; border-radius: 20px; font-size: 11px; font-weight: bold; text-transform: capitalize; }
    .badge-paid { background: #dcfce7; color: #15803d; }
    .badge-pending { background: #fef9c3; color: #a16207; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #eee; font-size: 11px; color: #999; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="invoice">
    <div class="header">
      <div class="brand">ALONA</div>
      <div class="invoice-info">
        <h2>INVOICE</h2>
        <p>Date: ${escapeHtml(date)}</p>
        <div class="order-id">${escapeHtml(order.orderId || '')}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-box">
        <h3>Bill To</h3>
        <p><strong>${escapeHtml(order.userName || addr.fullName || '—')}</strong></p>
        <p>${escapeHtml(order.userPhone || addr.phone || '')}</p>
        <p>${escapeHtml(order.userEmail || '')}</p>
      </div>
      <div class="info-box">
        <h3>Ship To</h3>
        <p><strong>${escapeHtml(addr.fullName || '—')}</strong></p>
        <p>${escapeHtml(addr.line1 || '')}</p>
        <p>${escapeHtml(addr.line2 || '')}, ${escapeHtml(addr.city || '')}</p>
        <p>${escapeHtml(addr.state || '')}, ${escapeHtml(addr.postalCode || '')}</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th>Qty</th>
          <th>Price</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row">
        <span>Subtotal:</span>
        <span>₹${formatCurrency(subtotal)}</span>
      </div>
      <div class="totals-row">
        <span>Shipping:</span>
        <span>₹${formatCurrency(shipping)}</span>
      </div>
      ${discount > 0 ? `<div class="totals-row"><span>Discount:</span><span style="color: #16a34a;">-₹${formatCurrency(discount)}</span></div>` : ''}
      <div class="totals-row total">
        <span>Total:</span>
        <span>₹${formatCurrency(total)}</span>
      </div>
    </div>

    <div class="status-badges">
      <span class="badge badge-${(order.paymentStatus || '').toLowerCase()}">${order.paymentStatus || 'Pending'}</span>
      <span class="badge badge-${(order.status || '').toLowerCase()}">${order.status || 'Processing'}</span>
    </div>

    <div class="footer">
      <p>Thank you for your business!</p>
    </div>
  </div>

  <script>
    async function generatePDF() {
      try {
        const element = document.querySelector('.invoice');
        const canvas = await html2canvas(element, { 
          scale: 2,
          useCORS: true,
          logging: false
        });
        
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4'
        });
        
        const imgData = canvas.toDataURL('image/png');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
        pdf.save('invoice-${escapeHtml(order.orderId || 'invoice')}.pdf');
      } catch (error) {
        console.error('PDF generation failed:', error);
        alert('Error generating PDF. Please try again.');
      }
    }
    
    generatePDF();
  </script>
</body>
</html>`;

  const container = document.createElement('div');
  container.style.display = 'none';
  container.innerHTML = html;
  document.body.appendChild(container);

  try {
    const element = container.querySelector('.invoice');
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff'
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const imgData = canvas.toDataURL('image/png');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save(`invoice-${order.orderId || 'invoice'}.pdf`);
  } catch (error) {
    console.error('PDF generation error:', error);
    alert('Error generating PDF. Please try again.');
  } finally {
    document.body.removeChild(container);
  }
}

export function downloadInvoice(order) {
  const addr = order.shippingAddress || {};
  const date = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric'
  });

  const editableItems = (order.items || []).map((item, index) => ({
    index,
    name: item.name || '',
    size: item.size || '',
    color: item.color || '',
    quantity: toNumber(item.quantity, 1),
    price: toNumber(item.price, 0),
  }));

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice - ${escapeHtml(order.orderId || '')}</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"><\/script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"><\/script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #1a1a1a; background: #fff; }
    .page { max-width: 960px; margin: 0 auto; padding: 32px 24px 48px; }
    .toolbar { position: sticky; top: 0; z-index: 20; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 16px 20px; margin-bottom: 24px; background: rgba(255,255,255,.96); backdrop-filter: blur(10px); border: 1px solid #ececec; border-radius: 16px; }
    .toolbar h1 { font-size: 14px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: #000; }
    .toolbar p { font-size: 12px; color: #666; margin-top: 4px; }
    .toolbar-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .toolbar button { border: none; border-radius: 999px; padding: 10px 16px; font-size: 13px; font-weight: 700; cursor: pointer; transition: transform .15s ease, opacity .15s ease, background .15s ease; }
    .toolbar button:hover { transform: translateY(-1px); }
    .toolbar .primary { background: #000; color: #c8ff00; }
    .toolbar .secondary { background: #f3f3f3; color: #111; }
    .toolbar .ghost { background: #fff; color: #111; border: 1px solid #ddd; }
    .hint { margin-bottom: 18px; font-size: 12px; color: #666; }
    .hint strong { color: #111; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 32px; padding-bottom: 24px; border-bottom: 3px solid #c8ff00; }
    .brand { font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #000; }
    .brand-sub { font-size: 11px; letter-spacing: 3px; color: #888; margin-top: 4px; }
    .invoice-label { text-align: right; }
    .invoice-label h2 { font-size: 22px; font-weight: 700; color: #000; letter-spacing: 3px; }
    .invoice-label p { font-size: 12px; color: #666; margin-top: 4px; }
    .invoice-label .order-id { font-size: 14px; font-weight: 700; color: #c8ff00; background: #000; padding: 4px 12px; border-radius: 4px; display: inline-block; margin-top: 6px; letter-spacing: 1px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 28px; }
    .info-box h3 { font-size: 10px; font-weight: 700; letter-spacing: 2px; color: #999; text-transform: uppercase; margin-bottom: 10px; }
    .info-box p { font-size: 13px; color: #333; line-height: 1.7; }
    .info-box strong { color: #000; }
    .field { width: 100%; border: 1px solid #e2e2e2; border-radius: 10px; padding: 10px 12px; font-size: 13px; color: #111; background: #fff; outline: none; transition: border-color .15s ease, box-shadow .15s ease; }
    .field:focus { border-color: #000; box-shadow: 0 0 0 3px rgba(0,0,0,.06); }
    .field.slim { padding: 8px 10px; border-radius: 8px; }
    .stack { display: grid; gap: 10px; }
    .split { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 0; }
    thead tr { background: #000; }
    thead th { padding: 12px 8px; text-align: left; font-size: 11px; letter-spacing: 1.5px; color: #c8ff00; font-weight: 600; text-transform: uppercase; }
    thead th:last-child, thead th:nth-child(3), thead th:nth-child(2) { text-align: right; }
    thead th:nth-child(2) { text-align: center; }
    tbody tr:last-child td { border-bottom: none; }
    .editable-row td { vertical-align: top; }
    .editable-row input { width: 100%; }
    .item-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
    .remove-btn { border: 1px solid #f0d1d1; background: #fff5f5; color: #b91c1c; border-radius: 8px; padding: 8px 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .totals { margin-top: 0; border-top: 2px solid #000; }
    .totals table { width: 320px; margin-left: auto; }
    .totals td { padding: 8px 8px; font-size: 13px; }
    .totals .total-row td { font-size: 16px; font-weight: 700; padding-top: 12px; border-top: 1px solid #ddd; }
    .totals .discount td { color: #16a34a; }
    .total-amount { color: #000; }
    .totals input { width: 120px; text-align: right; }
    .badges { display: flex; gap: 12px; margin: 24px 0; }
    .badge { padding: 6px 16px; border-radius: 20px; font-size: 12px; font-weight: 600; letter-spacing: 0.5px; text-transform: capitalize; }
    .badge-paid { background: #dcfce7; color: #15803d; }
    .badge-pending { background: #fef9c3; color: #a16207; }
    .badge-delivered { background: #dcfce7; color: #15803d; }
    .badge-shipped { background: #ede9fe; color: #7c3aed; }
    .badge-processing { background: #dbeafe; color: #1d4ed8; }
    .badge-cancelled { background: #fee2e2; color: #b91c1c; }
    .footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; }
    .footer p { font-size: 11px; color: #aaa; }
    .footer strong { color: #000; font-size: 12px; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
      .toolbar { position: static; border: none; padding: 0; margin: 0 0 24px; backdrop-filter: none; }
    }
  </style>
</head>
<body>
<div class="page">
  <div class="toolbar no-print">
    <div>
      <h1>Edit Invoice</h1>
      <p>Make changes here, then print or save as PDF.</p>
    </div>
    <div class="toolbar-actions">
      <button type="button" class="ghost" onclick="resetInvoice()">Reset</button>
      <button type="button" class="secondary" onclick="window.print()">Print</button>
      <button type="button" class="primary" onclick="downloadPdf(this)">Save PDF</button>
    </div>
  </div>

  <div class="hint no-print"><strong>Tip:</strong> edit the fields directly. Totals update automatically.</div>

  <div class="header">
    <div>
      <div class="brand">ALONA</div>
      <div class="brand-sub">MEN'S STREETWEAR</div>
    </div>
    <div class="invoice-label">
      <h2>INVOICE</h2>
      <p>Date: ${escapeHtml(date)}</p>
      <div class="order-id">${escapeHtml(order.orderId || '')}</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-box">
      <h3>Bill To</h3>
      <div class="stack">
        <input class="field" data-bind="billName" value="${escapeHtml(order.userName || addr.fullName || '—')}" />
        <input class="field" data-bind="billPhone" value="${escapeHtml(order.userPhone || addr.phone || '')}" placeholder="Phone" />
        <input class="field" data-bind="billEmail" value="${escapeHtml(order.userEmail || '')}" placeholder="Email" />
      </div>
    </div>
    <div class="info-box">
      <h3>Ship To</h3>
      <div class="stack">
        <input class="field" data-bind="shipName" value="${escapeHtml(addr.fullName || '—')}" />
        <input class="field" data-bind="shipLine1" value="${escapeHtml(addr.line1 || '')}" placeholder="Address line 1" />
        <input class="field" data-bind="shipLine2" value="${escapeHtml(addr.line2 || '')}" placeholder="Address line 2" />
        <div class="split">
          <input class="field slim" data-bind="shipCity" value="${escapeHtml(addr.city || '')}" placeholder="City" />
          <input class="field slim" data-bind="shipState" value="${escapeHtml(addr.state || '')}" placeholder="State" />
          <input class="field slim" data-bind="shipPincode" value="${escapeHtml(addr.pincode || '')}" placeholder="Pincode" />
        </div>
        <input class="field" data-bind="shipPhone" value="${escapeHtml(addr.phone || order.userPhone || '')}" placeholder="Phone" />
      </div>
    </div>
    <div class="info-box">
      <h3>Payment</h3>
      <div class="stack">
        <input class="field" data-bind="paymentMethod" value="${escapeHtml((order.paymentMethod || '').toUpperCase())}" placeholder="Payment method" />
        <input class="field" data-bind="txnId" value="${escapeHtml(order.upiTransactionId || '')}" placeholder="Transaction ID" />
        <input class="field" data-bind="paidAt" value="${escapeHtml(order.paidAt ? new Date(order.paidAt).toLocaleDateString('en-IN') : '')}" placeholder="Paid date" />
      </div>
    </div>
    <div class="info-box">
      <h3>Order Info</h3>
      <div class="stack">
        <input class="field" data-bind="placedOn" value="${escapeHtml(date)}" />
        <input class="field" data-bind="trackingNumber" value="${escapeHtml(order.trackingNumber || '')}" placeholder="Tracking number" />
        <input class="field" data-bind="couponCode" value="${escapeHtml(order.couponCode || '')}" placeholder="Coupon code" />
      </div>
    </div>
  </div>

  <div class="badges">
    <span class="badge badge-${escapeHtml(order.orderStatus || 'pending')}">${escapeHtml(order.orderStatus || 'pending')}</span>
    <span class="badge badge-${escapeHtml(order.paymentStatus || 'pending')}">${escapeHtml(order.paymentStatus || 'pending')}</span>
  </div>

  <table>
    <thead>
      <tr>
        <th>Product</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Price</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>
      ${editableItems.map(item => `
    <tr class="editable-row" data-item-index="${item.index}">
      <td style="padding:10px 8px;border-bottom:1px solid #f0f0f0;">
        <input class="field slim item-field" data-item-field="name" value="${escapeHtml(item.name)}" />
        <div class="item-meta">
          <input class="field slim item-field" data-item-field="size" value="${escapeHtml(item.size)}" placeholder="Size" />
          <input class="field slim item-field" data-item-field="color" value="${escapeHtml(item.color)}" placeholder="Color" />
        </div>
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #f0f0f0;text-align:center; width: 110px;">
        <input class="field slim item-field" data-item-field="quantity" type="number" min="1" value="${item.quantity}" style="text-align:center;" />
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #f0f0f0;text-align:right; width: 150px;">
        <input class="field slim item-field" data-item-field="price" type="number" min="0" step="0.01" value="${item.price}" style="text-align:right;" />
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #f0f0f0;text-align:right;font-weight:600; width: 140px;">
        <div class="item-total">&#8377;${formatCurrency(item.price * item.quantity)}</div>
      </td>
    </tr>
  `).join('')}
    </tbody>
  </table>

  <div class="totals">
    <table>
      <tr><td style="color:#666;">Subtotal</td><td style="text-align:right;"><span id="subtotalValue">&#8377;${formatCurrency(order.subtotal)}</span></td></tr>
      <tr><td style="color:#666;">Shipping</td><td style="text-align:right;"><input id="shippingCharge" class="field slim" type="number" min="0" step="0.01" value="${toNumber(order.shippingCharge, 0)}" /></td></tr>
      <tr class="discount"><td>Discount</td><td style="text-align:right;"><input id="discountValue" class="field slim" type="number" min="0" step="0.01" value="${toNumber(order.discount, 0)}" /></td></tr>
      <tr class="total-row"><td class="total-amount">Total Amount</td><td style="text-align:right;" class="total-amount"><span id="totalValue">&#8377;${formatCurrency(order.totalAmount)}</span></td></tr>
    </table>
  </div>

  <div class="footer">
    <p>Thank you for shopping with <strong>ALONA</strong></p>
    <p>alona.in &bull; support@alona.in</p>
  </div>

</div>
<script>
  const invoiceFileName = ${JSON.stringify(`invoice-${order.orderId || 'order'}.pdf`)};

  async function waitForLibraries(timeout = 10000) {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      if (window.html2canvas && window.jspdf && window.jspdf.jsPDF) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return false;
  }

  async function downloadPdf(button) {
    try {
      const actionButton = button || document.querySelector('.primary');
      if (!actionButton) return;
      actionButton.disabled = true;
      actionButton.innerText = 'Generating...';
      
      // Wait for libraries to load
      const libsReady = await waitForLibraries();
      if (!libsReady) {
        alert('PDF libraries failed to load. Please try Print instead.');
        actionButton.disabled = false;
        actionButton.innerText = 'Save PDF';
        return;
      }

      const invoicePage = document.querySelector('.page');
      const { html2canvas: h2c } = window;
      const { jsPDF } = window.jspdf;

      const canvas = await h2c(invoicePage, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        windowWidth: invoicePage.scrollWidth,
        windowHeight: invoicePage.scrollHeight,
      });

      const imageData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = 210;
      const pdfHeight = 297;
      const margin = 10;
      const printableWidth = pdfWidth - margin * 2;
      const printableHeight = pdfHeight - margin * 2;
      const imageHeight = (canvas.height * printableWidth) / canvas.width;
      let heightLeft = imageHeight;
      let position = margin;

      pdf.addImage(imageData, 'PNG', margin, position, printableWidth, imageHeight, undefined, 'FAST');
      heightLeft -= printableHeight;

      while (heightLeft > 0) {
        pdf.addPage();
        position = margin - (imageHeight - heightLeft);
        pdf.addImage(imageData, 'PNG', margin, position, printableWidth, imageHeight, undefined, 'FAST');
        heightLeft -= printableHeight;
      }

      pdf.save(invoiceFileName);
      actionButton.innerText = 'PDF Downloaded!';
      setTimeout(() => {
        actionButton.disabled = false;
        actionButton.innerText = 'Save PDF';
      }, 2000);
    } catch (error) {
      console.error('PDF download failed:', error);
      alert('Error generating PDF: ' + error.message + '\\n\\nPlease use Print instead.');
      const actionButton = button || document.querySelector('.primary');
      if (actionButton) {
        actionButton.disabled = false;
        actionButton.innerText = 'Save PDF';
      }
    }
  }

  const initialInvoice = ${JSON.stringify({
    billName: order.userName || addr.fullName || '—',
    billPhone: order.userPhone || addr.phone || '',
    billEmail: order.userEmail || '',
    shipName: addr.fullName || '—',
    shipLine1: addr.line1 || '',
    shipLine2: addr.line2 || '',
    shipCity: addr.city || '',
    shipState: addr.state || '',
    shipPincode: addr.pincode || '',
    shipPhone: addr.phone || order.userPhone || '',
    paymentMethod: (order.paymentMethod || '').toUpperCase(),
    txnId: order.upiTransactionId || '',
    paidAt: order.paidAt ? new Date(order.paidAt).toLocaleDateString('en-IN') : '',
    placedOn: date,
    trackingNumber: order.trackingNumber || '',
    couponCode: order.couponCode || '',
    shippingCharge: toNumber(order.shippingCharge, 0),
    discount: toNumber(order.discount, 0),
    items: editableItems,
  })};

  function readNumber(selector) {
    const element = document.querySelector(selector);
    return element ? Number(element.value || 0) : 0;
  }

  function updateTotals() {
    const itemRows = Array.from(document.querySelectorAll('.editable-row'));
    const subtotal = itemRows.reduce((sum, row) => {
      const quantity = Number(row.querySelector('[data-item-field="quantity"]').value || 0);
      const price = Number(row.querySelector('[data-item-field="price"]').value || 0);
      const lineTotal = quantity * price;
      row.querySelector('.item-total').innerHTML = '&#8377;' + lineTotal.toLocaleString('en-IN');
      return sum + lineTotal;
    }, 0);

    const shippingCharge = readNumber('#shippingCharge');
    const discountValue = readNumber('#discountValue');
    const total = subtotal + shippingCharge - discountValue;

    document.querySelector('#subtotalValue').innerHTML = '&#8377;' + subtotal.toLocaleString('en-IN');
    document.querySelector('#totalValue').innerHTML = '&#8377;' + total.toLocaleString('en-IN');
  }

  function resetInvoice() {
    document.querySelector('[data-bind="billName"]').value = initialInvoice.billName;
    document.querySelector('[data-bind="billPhone"]').value = initialInvoice.billPhone;
    document.querySelector('[data-bind="billEmail"]').value = initialInvoice.billEmail;
    document.querySelector('[data-bind="shipName"]').value = initialInvoice.shipName;
    document.querySelector('[data-bind="shipLine1"]').value = initialInvoice.shipLine1;
    document.querySelector('[data-bind="shipLine2"]').value = initialInvoice.shipLine2;
    document.querySelector('[data-bind="shipCity"]').value = initialInvoice.shipCity;
    document.querySelector('[data-bind="shipState"]').value = initialInvoice.shipState;
    document.querySelector('[data-bind="shipPincode"]').value = initialInvoice.shipPincode;
    document.querySelector('[data-bind="shipPhone"]').value = initialInvoice.shipPhone;
    document.querySelector('[data-bind="paymentMethod"]').value = initialInvoice.paymentMethod;
    document.querySelector('[data-bind="txnId"]').value = initialInvoice.txnId;
    document.querySelector('[data-bind="paidAt"]').value = initialInvoice.paidAt;
    document.querySelector('[data-bind="placedOn"]').value = initialInvoice.placedOn;
    document.querySelector('[data-bind="trackingNumber"]').value = initialInvoice.trackingNumber;
    document.querySelector('[data-bind="couponCode"]').value = initialInvoice.couponCode;
    document.querySelector('#shippingCharge').value = initialInvoice.shippingCharge;
    document.querySelector('#discountValue').value = initialInvoice.discount;

    initialInvoice.items.forEach((item, index) => {
      const row = document.querySelector('[data-item-index="' + index + '"]');
      if (!row) return;
      row.querySelector('[data-item-field="name"]').value = item.name;
      row.querySelector('[data-item-field="size"]').value = item.size;
      row.querySelector('[data-item-field="color"]').value = item.color;
      row.querySelector('[data-item-field="quantity"]').value = item.quantity;
      row.querySelector('[data-item-field="price"]').value = item.price;
    });

    updateTotals();
  }

  document.addEventListener('input', function(event) {
    if (event.target.matches('[data-item-field], #shippingCharge, #discountValue')) {
      updateTotals();
    }
  });

  window.resetInvoice = resetInvoice;
  window.downloadPdf = downloadPdf;

  window.addEventListener('load', function() {
    updateTotals();
  });
</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
