import { sendJson, setCors } from '../_shared.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  sendJson(res, 200, { locked: true });
}
