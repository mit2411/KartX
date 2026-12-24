// Automated server-side communication dispatcher (Resend Email, Fast2SMS/Twilio SMS, WhatsApp Cloud API/CallMeBot)
// Logs every send attempt into PostgreSQL message_logs table. Never exposes secrets to client code.

export type CommsChannel = 'email' | 'sms' | 'whatsapp';

export interface CommsResult {
  channel: CommsChannel;
  recipient: string;
  content: string;
  status: string;
}

export async function sendEmailResend(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<CommsResult> {
  const apiKey = process.env['RESEND_API_KEY']?.trim();
  const from =
    process.env['RESEND_FROM_EMAIL']?.trim() ||
    process.env['NOTIFICATION_EMAIL_FROM']?.trim() ||
    'Kartx <onboarding@resend.dev>';
  if (!apiKey || !params.to) {
    return {
      channel: 'email',
      recipient: params.to || 'missing',
      content: `${params.subject}: ${params.text}`,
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
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        ...(params.html ? { html: params.html } : {}),
      }),
    });
    return {
      channel: 'email',
      recipient: params.to,
      content: `${params.subject}: ${params.text}`,
      status: res.ok ? 'sent' : `failed_${res.status}`,
    };
  } catch {
    return {
      channel: 'email',
      recipient: params.to,
      content: `${params.subject}: ${params.text}`,
      status: 'failed_network',
    };
  }
}

export async function sendSmsAuto(params: { to: string; message: string }): Promise<CommsResult> {
  const fast2smsKey = process.env['FAST2SMS_API_KEY']?.trim();
  const twilioSid = process.env['TWILIO_ACCOUNT_SID']?.trim();
  const twilioToken = process.env['TWILIO_AUTH_TOKEN']?.trim();
  const twilioFrom = process.env['TWILIO_FROM_NUMBER']?.trim();

  if (!params.to) {
    return { channel: 'sms', recipient: 'missing', content: params.message, status: 'skipped_no_recipient' };
  }

  if (fast2smsKey) {
    try {
      const cleanNumber = params.to.replace(/\D/g, '').slice(-10);
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2smsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: params.message,
          language: 'english',
          numbers: cleanNumber,
        }),
      });
      return {
        channel: 'sms',
        recipient: cleanNumber,
        content: params.message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'sms', recipient: params.to, content: params.message, status: 'failed_network' };
    }
  }

  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const form = new URLSearchParams({
        To: params.to,
        From: twilioFrom,
        Body: params.message,
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      return {
        channel: 'sms',
        recipient: params.to,
        content: params.message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'sms', recipient: params.to, content: params.message, status: 'failed_network' };
    }
  }

  return {
    channel: 'sms',
    recipient: params.to,
    content: params.message,
    status: 'logged_unconfigured',
  };
}

export async function sendWhatsAppAuto(params: { to: string; message: string }): Promise<CommsResult> {
  const waToken =
    process.env['WHATSAPP_CLOUD_TOKEN']?.trim() ||
    process.env['WHATSAPP_CLOUD_API_TOKEN']?.trim();
  const waPhoneId = process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim();
  const callMeBotKey = process.env['CALLMEBOT_API_KEY']?.trim();

  if (!params.to) {
    return { channel: 'whatsapp', recipient: 'missing', content: params.message, status: 'skipped_no_recipient' };
  }

  if (waToken && waPhoneId) {
    try {
      const cleanNumber = params.to.replace(/\D/g, '');
      const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanNumber,
          type: 'text',
          text: { body: params.message },
        }),
      });
      return {
        channel: 'whatsapp',
        recipient: cleanNumber,
        content: params.message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'whatsapp', recipient: params.to, content: params.message, status: 'failed_network' };
    }
  }

  if (callMeBotKey) {
    try {
      const cleanNumber = params.to.replace(/\D/g, '');
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(cleanNumber)}&text=${encodeURIComponent(params.message)}&apikey=${encodeURIComponent(callMeBotKey)}`;
      const res = await fetch(url);
      return {
        channel: 'whatsapp',
        recipient: cleanNumber,
        content: params.message,
        status: res.ok ? 'sent' : `failed_${res.status}`,
      };
    } catch {
      return { channel: 'whatsapp', recipient: params.to, content: params.message, status: 'failed_network' };
    }
  }

  return {
    channel: 'whatsapp',
    recipient: params.to,
    content: params.message,
    status: 'logged_unconfigured',
  };
}

export function getAdminContacts() {
  return {
    email: process.env['ADMIN_EMAIL']?.trim() || 'mitpatel24112007@gmail.com',
    phone: process.env['ADMIN_PHONE']?.trim() || '',
    whatsapp: process.env['ADMIN_WHATSAPP']?.trim() || '',
  };
}
