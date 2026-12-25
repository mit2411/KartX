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
  doc.text('Shop Smart. Live Better.  |  GST Tax Invoice', 16, 25);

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

  // Table header
  let y = 90;
  doc.setFillColor(243, 244, 246);
  doc.rect(16, y - 6, 178, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Item', 19, y);
  doc.text('Qty', 122, y);
  doc.text('Unit Price', 140, y);
  doc.text('Amount', 172, y);

  y += 10;
  doc.setFont('helvetica', 'normal');
  for (const item of order.items) {
    doc.text(item.name.slice(0, 46), 19, y);
    doc.text(String(item.quantity), 124, y);
    doc.text(`INR ${item.price.toLocaleString('en-IN')}`, 140, y);
    doc.text(`INR ${(item.price * item.quantity).toLocaleString('en-IN')}`, 172, y);
    y += 8;
  }

  // Totals breakdown
  y += 6;
  doc.setDrawColor(229, 231, 235);
  doc.line(16, y, 194, y);
  y += 9;

  const subtotal = order.subtotalAmount || order.totalAmount;
  const computed = calculateOrderPricing({
    subtotal,
    discountAmount: order.discountAmount,
    loyaltyPointsUsed: order.loyaltyPointsUsed,
    giftWrapFee: order.giftWrapFee,
  });
  const deliveryFee = order.deliveryFee ?? computed.deliveryFee;
  const platformFee = order.platformFee ?? computed.platformFee;
  const gstAmount = order.gstAmount ?? computed.gstAmount;

  doc.text('Subtotal:', 130, y);
  doc.text(`INR ${subtotal.toLocaleString('en-IN')}`, 172, y);
  y += 7;

  if (order.discountAmount > 0) {
    doc.text(`Coupon (${order.couponCode ?? 'PROMO'}):`, 130, y);
    doc.text(`- INR ${order.discountAmount.toLocaleString('en-IN')}`, 172, y);
    y += 7;
  }
  if (order.loyaltyPointsUsed > 0) {
    doc.text('Loyalty Points Used:', 130, y);
    doc.text(`- INR ${order.loyaltyPointsUsed.toLocaleString('en-IN')}`, 172, y);
    y += 7;
  }
  if (order.giftWrapFee > 0) {
    doc.text('Gift Wrap:', 130, y);
    doc.text(`+ INR ${order.giftWrapFee.toLocaleString('en-IN')}`, 172, y);
    y += 7;
  }
  doc.text('Delivery Fee:', 130, y);
  doc.text(deliveryFee === 0 ? 'FREE' : `+ INR ${deliveryFee.toLocaleString('en-IN')}`, 172, y);
  y += 7;
  doc.text('Platform Fee:', 130, y);
  doc.text(`+ INR ${platformFee.toLocaleString('en-IN')}`, 172, y);
  y += 7;
  doc.text('GST (INR 15-50):', 130, y);
  doc.text(`+ INR ${gstAmount.toLocaleString('en-IN')}`, 172, y);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Total Paid:', 130, y + 3);
  doc.text(`INR ${order.totalAmount.toLocaleString('en-IN')}`, 172, y + 3);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(107, 114, 128);
  doc.text('Thank you for shopping with Kartx — Ahmedabad Fulfillment Hub.', 16, 280);

  doc.save(`Kartx-Invoice-${order.id}.pdf`);
}
