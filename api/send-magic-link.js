import { getAdminAuth } from './_lib/firebaseAdmin.js';
import { handleCorsAndPost, normalizeEmail } from './_lib/http.js';
import { sendMagicLinkEmail } from './_lib/mailer.js';

function resolveContinueUrl(requestedUrl, originHeader) {
  for (const candidate of [requestedUrl, process.env.APP_URL, originHeader]) {
    if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate.trim())) {
      return candidate.trim().replace(/\/$/, '');
    }
  }
  return '';
}

export default async function handler(req, res) {
  if (await handleCorsAndPost(req, res)) return;

  try {
    const email = normalizeEmail(req.body?.email);
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const targetUrl = resolveContinueUrl(req.body?.continueUrl, req.headers?.origin);
    if (!targetUrl) {
      res.status(400).json({
        error: 'APP_URL (or VITE_APP_URL) must be set to an http(s) URL for Magic Link sign-in.'
      });
      return;
    }

    const adminAuth = getAdminAuth();
    const magicLink = await adminAuth.generateSignInWithEmailLink(email, {
      url: targetUrl,
      handleCodeInApp: true
    });

    await sendMagicLinkEmail({ to: email, magicLink });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('send-magic-link failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to send Magic Link email.' });
  }
}
