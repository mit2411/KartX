// Netlify Function: Automated Order Confirmation Notifications (Resend Email, Fast2SMS route "q", CallMeBot WhatsApp)
// Zero-dependency REST implementation so Netlify bundles cleanly with no extra packages.

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export async function sendResendEmail({ to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.NOTIFICATION_EMAIL_FROM?.trim() ||
    'Kartx <onboarding@resend.dev>';
  if (!apiKey || !to) {
    return { channel: 'email', recipient: to || 'missing', status: 'skipped_unconfigured' };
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
    return { channel: 'email', recipient: to, status: res.ok ? 'sent' : `error_${res.status}` };
  } catch {
    return { channel: 'email', recipient: to, status: 'error_network' };
  }
}

export async function sendFast2Sms({ to, message }) {
  const fast2SmsKey = process.env.FAST2SMS_API_KEY?.trim();
  if (fast2SmsKey && to) {
    try {
      const cleanPhone = String(to).replace(/\D/g, '').slice(-10);
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message,
          language: 'english',
          numbers: cleanPhone,
        }),
      });
      return { channel: 'sms', recipient: cleanPhone, status: res.ok ? 'sent' : `error_${res.status}` };
    } catch {
      return { channel: 'sms', recipient: to, status: 'error_network' };
    }
  }
  return { channel: 'sms', recipient: to || 'missing', status: 'skipped_unconfigured' };
}

export async function sendCallMeBotWhatsApp({ to, message }) {
  const waToken = (process.env.WHATSAPP_CLOUD_TOKEN || process.env.WHATSAPP_CLOUD_API_TOKEN)?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (waToken && phoneId && to) {
    try {
      const digits = String(to).replace(/\D/g, '');
      const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { body: message },
        }),
      });
      return { channel: 'whatsapp', recipient: digits, status: res.ok ? 'sent' : `error_${res.status}` };
    } catch {
      return { channel: 'whatsapp', recipient: to, status: 'error_network' };
    }
  }
  const cmbKey = process.env.CALLMEBOT_API_KEY?.trim();
  if (cmbKey && to) {
    try {
      const digits = String(to).replace(/\D/g, '');
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(digits)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(cmbKey)}`;
      const res = await fetch(url);
      return { channel: 'whatsapp', recipient: digits, status: res.ok ? 'sent' : `error_${res.status}` };
    } catch {
      return { channel: 'whatsapp', recipient: to, status: 'error_network' };
    }
  }
  return { channel: 'whatsapp', recipient: to || 'missing', status: 'skipped_unconfigured' };
}

export async function dispatchOrderComms({ orderId, userUid, userEmail, userPhone, totalAmount, trackingId }) {
  const appUrl = process.env.APP_URL?.trim() || '';
  const trackLink = trackingId && appUrl ? `${appUrl}/track/${trackingId}` : trackingId || 'Pending';
  const summary = `Kartx Order #${orderId} confirmed (₹${totalAmount ?? 0}). Tracking: ${trackLink}.`;
  const adminEmail = process.env.ADMIN_EMAIL?.trim() || 'mitpatel24112007@gmail.com';
  const adminPhone = process.env.ADMIN_PHONE?.trim() || '';
  const adminWa = process.env.ADMIN_WHATSAPP?.trim() || '';

  const tasks = [];
  if (userEmail) {
    tasks.push(sendResendEmail({ to: userEmail, subject: `Kartx Order #${orderId} Confirmed`, text: summary }));
  }
  if (adminEmail) {
    tasks.push(sendResendEmail({ to: adminEmail, subject: `[Admin Copy] Kartx Order #${orderId} Paid`, text: summary }));
  }
  if (userPhone) {
    tasks.push(sendFast2Sms({ to: userPhone, message: summary }));
    tasks.push(sendCallMeBotWhatsApp({ to: userPhone, message: summary }));
  }
  if (adminPhone) tasks.push(sendFast2Sms({ to: adminPhone, message: `[Admin] ${summary}` }));
  if (adminWa) tasks.push(sendCallMeBotWhatsApp({ to: adminWa, message: `[Admin] ${summary}` }));

  const results = await Promise.all(tasks);

  const sbUrl = process.env.VITE_SUPABASE_URL;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (sbUrl && sbKey) {
    const sbHeaders = {
      apikey: sbKey,
      Authorization: `Bearer ${sbKey}`,
      'Content-Type': 'application/json',
    };
    await fetch(`${sbUrl}/rest/v1/message_logs`, {
      method: 'POST',
      headers: sbHeaders,
      body: JSON.stringify(
        results.map((r) => ({
          user_uid: userUid || null,
          channel: r.channel,
          recipient: r.recipient || 'unconfigured',
          content: summary,
          status: r.status,
        })),
      ),
    }).catch(() => {});

    await fetch(`${sbUrl}/rest/v1/admin_alerts`, {
      method: 'POST',
      headers: sbHeaders,
      body: JSON.stringify({
        type: 'order',
        reference_id: Number(orderId),
        message: `New Paid Order #${orderId} (₹${totalAmount ?? 0})`,
      }),
    }).catch(() => {});
  }

  return results;
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  try {
    const payload = JSON.parse(event.body || '{}');
    if (!payload.orderId) return json(400, { error: 'orderId is required' });
    const results = await dispatchOrderComms(payload);
    return json(200, { ok: true, results });
  } catch (err) {
    return json(500, { error: err instanceof Error ? err.message : 'Notification error' });
  }
}
