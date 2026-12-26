import {
  DELIVERY_FEE_UNDER_THRESHOLD,
  FREE_DELIVERY_THRESHOLD,
  GIFT_WRAP_FEE,
  GST_RATE,
  PLATFORM_FEE,
  STORE_UPI_ID,
  getRazorpayCredentials,
  sendJson,
  setCors,
} from '../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  sendJson(res, 200, {
    razorpayConfigured: Boolean(getRazorpayCredentials()),
    upiConfigured: true,
    upiId: STORE_UPI_ID,
    currency: 'INR',
    giftWrapFee: GIFT_WRAP_FEE,
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
    deliveryFeeBelowThreshold: DELIVERY_FEE_UNDER_THRESHOLD,
    platformFee: PLATFORM_FEE,
    gstRate: GST_RATE,
    gstSlabs: [0, 5, 12, 18, 28],
    gstMode: 'realistic_per_product',
  });
}
