import { jsPDF } from 'jspdf';
import type { Order } from '../types.ts';
import { formatDateTime } from './format.ts';
import { calculateOrderPricing } from './pricing.ts';

export function downloadOrderInvoicePdf(order: Order) {
  const doc = new jsPDF();

  // Brand header bar
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('KARTX', 16, 17);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Shop Smart. Live Better.  |  GST Tax Invoice (HSN Itemized)', 16, 25);

  doc.setTextColor(31, 41, 55);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice for Order #${order.id}`, 16, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Date: ${formatDateTime(order.createdAt)}`, 16, 53);
  doc.text(`Tracking ID: ${order.trackingId ?? 'Pending'}`, 16, 59);
  doc.text(`Payment Status: ${order.paymentStatus.toUpperCase()}`, 16, 65);
  if (order.razorpayPaymentId) {
    doc.text(`Payment Ref: ${order.razorpayPaymentId}`, 16, 71);
  }

  // Shipping address
  doc.setFont('helvetica', 'bold');
  doc.text('Ship To:', 125, 46);
  doc.setFont('helvetica', 'normal');
  const addr = order.shippingAddress;
  doc.text(addr.fullName, 125, 53);
  doc.text(addr.street, 125, 59, { maxWidth: 70 });
  doc.text(`${addr.city}, ${addr.state} ${addr.pincode}`, 125, 68);
  doc.text(`Phone: ${addr.phone}`, 125, 74);
  if (addr.gstin) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Buyer GSTIN: ${addr.gstin.toUpperCase()}`, 125, 80);
    doc.setFont('helvetica', 'normal');
  }

  const subtotal = order.subtotalAmount || order.totalAmount;
  const computed = calculateOrderPricing({
    subtotal,
    discountAmount: order.discountAmount,
    loyaltyPointsUsed: order.loyaltyPointsUsed,
    giftWrapFee: order.giftWrapFee,
    items: order.items,
  });

  // Table header
  let y = 92;
  doc.setFillColor(243, 244, 246);
  doc.rect(16, y - 6, 178, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Item', 18, y);
  doc.text('HSN', 98, y);
  doc.text('GST', 114, y);
  doc.text('Qty', 130, y);
  doc.text('Tax', 146, y);
  doc.text('Amount', 170, y);

  y += 9;
  doc.setFont('helvetica', 'normal');
  for (let idx = 0; idx < order.items.length; idx++) {
    const item = order.items[idx];
    const detail = computed.itemGstDetails[idx];
    doc.text(item.name.slice(0, 38), 18, y);
    doc.text(detail?.hsn ?? '9999', 98, y);
    doc.text(`${detail?.gstRate ?? 18}%`, 114, y);
    doc.text(String(item.quantity), 132, y);
    doc.text(`INR ${(detail?.gstAmount ?? 0).toLocaleString('en-IN')}`, 146, y);
    doc.text(`INR ${(item.price * item.quantity).toLocaleString('en-IN')}`, 170, y);
    y += 7.5;
  }

  // Totals breakdown
  y += 5;
  doc.setDrawColor(229, 231, 235);
  doc.line(16, y, 194, y);
  y += 9;

  const deliveryFee = order.deliveryFee ?? computed.deliveryFee;
  const platformFee = order.platformFee ?? computed.platformFee;
  const gstAmount = order.gstAmount ?? computed.gstAmount;
  const cgst = Math.floor(gstAmount / 2);
  const sgst = gstAmount - cgst;

  doc.setFontSize(9.5);
  doc.text('Subtotal:', 126, y);
  doc.text(`INR ${subtotal.toLocaleString('en-IN')}`, 170, y);
  y += 6.5;

  if (order.discountAmount > 0) {
    doc.text(`Coupon (${order.couponCode ?? 'PROMO'}):`, 126, y);
    doc.text(`- INR ${order.discountAmount.toLocaleString('en-IN')}`, 170, y);
    y += 6.5;
  }
  if (order.loyaltyPointsUsed > 0) {
    doc.text('Loyalty Points Used:', 126, y);
    doc.text(`- INR ${order.loyaltyPointsUsed.toLocaleString('en-IN')}`, 170, y);
    y += 6.5;
  }
  if (order.giftWrapFee > 0) {
    doc.text('Gift Wrap:', 126, y);
    doc.text(`+ INR ${order.giftWrapFee.toLocaleString('en-IN')}`, 170, y);
    y += 6.5;
  }
  doc.text('Delivery Fee:', 126, y);
  doc.text(deliveryFee === 0 ? 'FREE' : `+ INR ${deliveryFee.toLocaleString('en-IN')}`, 170, y);
  y += 6.5;
  doc.text('Platform Fee:', 126, y);
  doc.text(`+ INR ${platformFee.toLocaleString('en-IN')}`, 170, y);
  y += 6.5;
  doc.text(`Total GST (${computed.effectiveGstRate}% avg):`, 126, y);
  doc.text(`+ INR ${gstAmount.toLocaleString('en-IN')}`, 170, y);
  y += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(`CGST: INR ${cgst.toLocaleString('en-IN')}  |  SGST: INR ${sgst.toLocaleString('en-IN')}`, 126, y);
  doc.setTextColor(31, 41, 55);
  doc.setFontSize(9.5);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Total Paid:', 126, y + 2);
  doc.text(`INR ${order.totalAmount.toLocaleString('en-IN')}`, 170, y + 2);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(107, 114, 128);
  doc.text('Seller GSTIN: 24AABCK9142F1Z8  |  Kartx Fulfillment Hub, Ahmedabad, Gujarat.', 16, 280);

  doc.save(`Kartx-Invoice-${order.id}.pdf`);
}
