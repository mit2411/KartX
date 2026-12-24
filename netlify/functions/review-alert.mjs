// Netlify Function: Admin Alert + Email/SMS/WhatsApp Notification on New Review
// Zero-dependency REST implementation so Netlify bundles cleanly.

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const { reviewId, productId, userUid, userName, rating, comment } = JSON.parse(event.body || '{}');
    if (!reviewId || !productId) return json(400, { error: 'reviewId and productId are required' });

    const message = `New ${rating ?? 5}★ review on Product #${productId} by ${userName ?? 'Shopper'}: "${String(comment ?? '').slice(0, 140)}"`;
    const adminEmail = process.env.ADMIN_EMAIL?.trim() || 'mitpatel24112007@gmail.com';
    const adminPhone = process.env.ADMIN_PHONE?.trim() || '';
    const adminWa = process.env.ADMIN_WHATSAPP?.trim() || '';
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fast2SmsKey = process.env.FAST2SMS_API_KEY?.trim();
    const cmbKey = process.env.CALLMEBOT_API_KEY?.trim();
    const from =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      process.env.NOTIFICATION_EMAIL_FROM?.trim() ||
      'Kartx <onboarding@resend.dev>';

    const logs = [];

    if (adminEmail && resendKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [adminEmail],
          subject: `[Kartx Review] Product #${productId} (${rating ?? 5}★)`,
          text: message,
        }),
      }).catch(() => null);
      logs.push({
        user_uid: userUid || null,
        channel: 'email',
        recipient: adminEmail,
        content: message,
        status: res?.ok ? 'sent' : `error_${res?.status ?? 'network'}`,
      });
    } else {
      logs.push({
        user_uid: userUid || null,
        channel: 'email',
        recipient: adminEmail,
        content: message,
        status: 'skipped_unconfigured',
      });
    }

    if (adminPhone && fast2SmsKey) {
      const cleanPhone = adminPhone.replace(/\D/g, '').slice(-10);
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ route: 'q', message, language: 'english', numbers: cleanPhone }),
      }).catch(() => null);
      logs.push({
        user_uid: userUid || null,
        channel: 'sms',
        recipient: cleanPhone,
        content: message,
        status: res?.ok ? 'sent' : `error_${res?.status ?? 'network'}`,
      });
    }

    if (adminWa && cmbKey) {
      const digits = adminWa.replace(/\D/g, '');
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(digits)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(cmbKey)}`;
      const res = await fetch(url).catch(() => null);
      logs.push({
        user_uid: userUid || null,
        channel: 'whatsapp',
        recipient: digits,
        content: message,
        status: res?.ok ? 'sent' : `error_${res?.status ?? 'network'}`,
      });
    }

    const sbUrl = process.env.VITE_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (sbUrl && sbKey) {
      const sbHeaders = {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        'Content-Type': 'application/json',
      };
      await fetch(`${sbUrl}/rest/v1/admin_alerts`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({
          type: 'review',
          reference_id: Number(reviewId),
          message,
        }),
      }).catch(() => {});

      await fetch(`${sbUrl}/rest/v1/message_logs`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify(logs),
      }).catch(() => {});
    }

    return json(200, { ok: true, logs });
  } catch (err) {
    return json(500, { error: err instanceof Error ? err.message : 'Review alert error' });
  }
}
