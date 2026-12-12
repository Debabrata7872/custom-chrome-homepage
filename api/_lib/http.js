/**
 * Applies CORS headers, handles OPTIONS preflight, enforces POST, and ensures req.body is parsed.
 * Returns true if the response has already been handled (e.g. OPTIONS or error).
 */
export function sendJson(res, statusCode, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(statusCode).json(payload);
    return;
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

async function readRawRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function handleCorsAndPost(req, res) {
  const origin = req.headers?.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    if (typeof res.status === 'function') {
      res.status(204).end();
    } else {
      res.statusCode = 204;
      res.end();
    }
    return true;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return true;
  }

  let body;
  try {
    body = req.body;
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body' });
    return true;
  }

  if (body === undefined && typeof req.on === 'function' && req.readable && !req.readableEnded && !req.complete) {
    body = await readRawRequestBody(req);
  } else if (Buffer.isBuffer(body)) {
    body = body.toString('utf8');
  }

  if (typeof body === 'string') {
    if (!body.trim()) {
      req.body = {};
    } else {
      try {
        req.body = JSON.parse(body);
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON request body' });
        return true;
      }
    }
  } else if (!body || typeof body !== 'object') {
    req.body = {};
  } else {
    req.body = body;
  }

  return false;
}

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}
