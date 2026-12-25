import {
  GIFT_WRAP_FEE,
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
  });
}
