import {
  getAdminPasswordCandidates,
  issueAdminToken,
  timingSafeEqualsStr,
} from '../_admin.js';
import { parseBody, sendJson, setCors } from '../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const body = await parseBody(req);
  const entered = String(body?.password ?? '');
  const trimmed = entered.trim();
  if (!trimmed) {
    sendJson(res, 400, { error: 'Password is required.' });
    return;
  }

  const candidates = getAdminPasswordCandidates();
  if (candidates.length === 0) {
    sendJson(res, 409, {
      error:
        'Add ADMIN_PASSWORD (or DATABASE_URL / SQL_PASSWORD) in Vercel Project Settings → Environment Variables and redeploy.',
    });
    return;
  }

  const ok = candidates.some(
    (secret) => timingSafeEqualsStr(entered, secret) || timingSafeEqualsStr(trimmed, secret),
  );
  if (!ok) {
    sendJson(res, 401, { error: 'Incorrect database or admin password.' });
    return;
  }

  const adminToken = issueAdminToken();
  sendJson(res, 200, { adminToken });
}
