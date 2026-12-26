import { cleanEnvValue } from './_shared.js';

async function sendEmailResend({ to, subject, text }) {
  const apiKey = cleanEnvValue(process.env.RESEND_API_KEY);
  const from =
    cleanEnvValue(process.env.RESEND_FROM_EMAIL) ||
    cleanEnvValue(process.env.NOTIFICATION_EMAIL_FROM) ||
    'Kartx <onboarding@resend.dev>';
  if (!apiKey || !to) {
    return {
      channel: 'email',
      recipient: to || 'missing',
      content: `${subject}: ${text}`,
      status: apiKey ? 'skipped_no_recipient' : 'logged_unconfigured',
    };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
    });
    return {
      channel: 'email',
      recipient: to,
      content: `${subject}: ${text}`,
      status: res.ok ? 'sent' : `failed_${res.status}`,
    };
  } catch {
    return {
      channel: 'email',
      recipient: to,
      content: `${subject}: ${text}`,
      status: 'failed_network',
    };
  }
}

async function sendSmsAuto({ to, message }) {
  if (!to) {
    return { channel: 'sms', recipient: 'missing', content: message, status: 'skipped_no_recipient' };
  }
  const fast2smsKey = cleanEnvValue(process.env.FAST2SMS_API_KEY);
  if (fast2smsKey) {
    try {
      const cleanNumber = String(to).replace(/\D/g, '').slice(-10);
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: { authorization: fast2smsKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ route: 'q', message, language: 'english', numbers: cleanNumber }),
      });
      return {
        channel: 'sms',
        recipient: cleanNumber,
        content: message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'sms', recipient: to, content: message, status: 'failed_network' };
    }
  }

  const twilioSid = cleanEnvValue(process.env.TWILIO_ACCOUNT_SID);
  const twilioToken = cleanEnvValue(process.env.TWILIO_AUTH_TOKEN);
  const twilioFrom =
    cleanEnvValue(process.env.TWILIO_FROM_NUMBER) ||
    cleanEnvValue(process.env.TWILIO_PHONE_NUMBER);

  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const form = new URLSearchParams({ To: to, From: twilioFrom, Body: message });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
      );
      return {
        channel: 'sms',
        recipient: to,
        content: message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'sms', recipient: to, content: message, status: 'failed_network' };
    }
  }

  return { channel: 'sms', recipient: to, content: message, status: 'logged_unconfigured' };
}

async function sendWhatsAppAuto({ to, message }) {
  if (!to) {
    return {
      channel: 'whatsapp',
      recipient: 'missing',
      content: message,
      status: 'skipped_no_recipient',
    };
  }
  const waToken =
    cleanEnvValue(process.env.WHATSAPP_CLOUD_TOKEN) ||
    cleanEnvValue(process.env.WHATSAPP_CLOUD_API_TOKEN);
  const waPhoneId = cleanEnvValue(process.env.WHATSAPP_PHONE_NUMBER_ID);
  if (waToken && waPhoneId) {
    try {
      const cleanNumber = String(to).replace(/\D/g, '');
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanNumber,
            type: 'text',
            text: { body: message },
          }),
        },
      );
      return {
        channel: 'whatsapp',
        recipient: cleanNumber,
        content: message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'whatsapp', recipient: to, content: message, status: 'failed_network' };
    }
  }

  const callMeBotKey = cleanEnvValue(process.env.CALLMEBOT_API_KEY);
  if (callMeBotKey) {
    try {
      const cleanNumber = String(to).replace(/\D/g, '');
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(cleanNumber)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(callMeBotKey)}`;
      const res = await fetch(url);
      return {
        channel: 'whatsapp',
        recipient: cleanNumber,
        content: message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'whatsapp', recipient: to, content: message, status: 'failed_network' };
    }
  }

  return { channel: 'whatsapp', recipient: to, content: message, status: 'logged_unconfigured' };
}

export async function dispatchOrderComms({ sb, user, order, totals }) {
  const orderId = order?.id;
  const totalAmount = order?.total_amount ?? totals?.totalAmount ?? order?.totalAmount ?? 0;
  const trackingId = order?.tracking_id ?? order?.trackingId ?? null;
  const items = Array.isArray(order?.items) ? order.items : Array.isArray(totals?.items) ? totals.items : [];
  const shipping = order?.shipping_address || order?.shippingAddress || {};

  const appUrl = cleanEnvValue(process.env.APP_URL) || '';
  const trackLink = trackingId ? `${appUrl}/track/${trackingId}` : `${appUrl}/orders`;
  const invoiceLink = `${appUrl}/order-confirmation/${orderId}`;
  const itemSummary = items.map((i) => `${i.name} x${i.quantity}`).join(', ') || 'Kartx Items';

  const smsText = `Kartx: Order #${orderId} confirmed! Amount ₹${totalAmount}. Track: ${trackLink}`;
  const emailBody = `Your Kartx order #${orderId} is confirmed!\nItems: ${itemSummary}\nTotal: ₹${totalAmount}\nTrack: ${trackLink}\nInvoice: ${invoiceLink}`;

  const adminEmail = cleanEnvValue(process.env.ADMIN_EMAIL) || 'mitpatel24112007@gmail.com';
  const adminPhone = cleanEnvValue(process.env.ADMIN_PHONE);
  const adminWhatsapp = cleanEnvValue(process.env.ADMIN_WHATSAPP);

  const tasks = [];
  if (user?.email) {
    tasks.push(sendEmailResend({ to: user.email, subject: `Order Confirmed - Kartx #${orderId}`, text: emailBody }));
  }
  const customerPhone = shipping?.phone || '';
  if (customerPhone) {
    tasks.push(sendSmsAuto({ to: customerPhone, message: smsText }));
    tasks.push(sendWhatsAppAuto({ to: customerPhone, message: smsText }));
  }
  if (adminEmail) {
    tasks.push(sendEmailResend({ to: adminEmail, subject: `[Admin Copy] Order #${orderId} - Kartx`, text: emailBody }));
  }
  if (adminPhone) tasks.push(sendSmsAuto({ to: adminPhone, message: `[Admin] ${smsText}` }));
  if (adminWhatsapp) tasks.push(sendWhatsAppAuto({ to: adminWhatsapp, message: `[Admin] ${smsText}` }));

  const results = await Promise.all(tasks);

  if (sb && user?.uid) {
    const writes = [
      ...results.map((r) =>
        fetch(`${sb.url}/rest/v1/message_logs`, {
          method: 'POST',
          headers: sb.headers,
          body: JSON.stringify({
            user_uid: user.uid,
            channel: r.channel,
            recipient: String(r.recipient || '').slice(0, 180),
            content: String(r.content || '').slice(0, 500),
            status: r.status,
          }),
        }),
      ),
      fetch(`${sb.url}/rest/v1/notifications`, {
        method: 'POST',
        headers: sb.headers,
        body: JSON.stringify({
          user_uid: user.uid,
          title: `Order #${orderId} Confirmed`,
          message: `Payment verified for ₹${totalAmount}. Track your shipment anytime.`,
          type: 'order',
          read: false,
        }),
      }),
      fetch(`${sb.url}/rest/v1/admin_alerts`, {
        method: 'POST',
        headers: sb.headers,
        body: JSON.stringify({
          type: 'order',
          reference_id: Number(orderId) || 0,
          message: `New paid order #${orderId} · ₹${totalAmount} (${itemSummary.slice(0, 60)})`,
          read: false,
        }),
      }),
    ];
    await Promise.allSettled(writes);
  }

  return results;
}
