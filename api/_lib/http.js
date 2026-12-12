/**
 * Applies CORS headers, handles OPTIONS preflight, enforces POST, and ensures req.body is parsed.
 * Returns true if the response has already been handled (e.g. OPTIONS or error).
 */
export async function handleCorsAndPost(req, res) {
  const origin = req.headers?.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return true;
  }

  if (!req.body || typeof req.body === 'string') {
    if (typeof req.body === 'string') {
      try {
        req.body = JSON.parse(req.body);
      } catch {
        res.status(400).json({ error: 'Invalid JSON request body' });
        return true;
      }
    } else {
      req.body = {};
    }
  }

  return false;
}

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}
