import { handleCorsAndPost, normalizeEmail, sendJson } from './_lib/http.js';

function resolveContinueUrl(requestedUrl, originHeader) {
  for (const candidate of [requestedUrl, process.env.APP_URL, originHeader]) {
    if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate.trim())) {
      return candidate.trim().replace(/\/$/, '');
    }
  }
  return '';
}

export default async function handler(req, res) {
  try {
    if (await handleCorsAndPost(req, res)) return;

    const email = normalizeEmail(req.body?.email);
    if (!email || !email.includes('@')) {
      sendJson(res, 400, { error: 'Please provide a valid email address.' });
      return;
    }

    const targetUrl = resolveContinueUrl(req.body?.continueUrl, req.headers?.origin);
    if (!targetUrl) {
      sendJson(res, 400, {
        error: 'APP_URL (or VITE_APP_URL) must be set to an http(s) URL for Magic Link sign-in.'
      });
      return;
    }

    const [{ getAdminAuth }, { sendMagicLinkEmail }] = await Promise.all([
      import('./_lib/firebaseAdmin.js'),
      import('./_lib/mailer.js')
    ]);

    const adminAuth = getAdminAuth();
    const magicLink = await adminAuth.generateSignInWithEmailLink(email, {
      url: targetUrl,
      handleCodeInApp: true
    });

    await sendMagicLinkEmail({ to: email, magicLink });

    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('send-magic-link failed:', err);
    sendJson(res, 500, { error: err?.message || 'Failed to send Magic Link email.' });
  }
}
