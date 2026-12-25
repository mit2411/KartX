import { getAdminPasswordCandidates, isValidAdminToken } from '../_admin.js';
import { sendJson, setCors } from '../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  const candidates = getAdminPasswordCandidates();
  const envConfigured = candidates.length > 0;
  sendJson(res, 200, {
    envConfigured,
    hasCustomPassword: false,
    claimed: false,
    unlocked: isValidAdminToken(req),
  });
}
