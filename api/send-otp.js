import { handleCorsAndPost, normalizeEmail, sendJson } from './_lib/http.js';

export default async function handler(req, res) {
  try {
    if (await handleCorsAndPost(req, res)) return;

    const email = normalizeEmail(req.body?.email);
    if (!email || !email.includes('@')) {
      sendJson(res, 400, { error: 'Please provide a valid email address.' });
      return;
    }

    const [{ getAdminAuth }, { sendOtpEmail }, { createOtpToken, generateOtpCode }] =
      await Promise.all([
        import('./_lib/firebaseAdmin.js'),
        import('./_lib/mailer.js'),
        import('./_lib/otpCrypto.js')
      ]);

    const adminAuth = getAdminAuth();
    try {
      await adminAuth.getUserByEmail(email);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        sendJson(res, 404, { error: 'No account found with this email address.' });
        return;
      }
      throw err;
    }

    const otp = generateOtpCode();
    const otpToken = createOtpToken(email, otp);

    await sendOtpEmail({ to: email, otp });

    sendJson(res, 200, { ok: true, otpToken });
  } catch (err) {
    console.error('send-otp failed:', err);
    sendJson(res, 500, { error: 'Could not send the verification code right now. Please try again.' });
  }
}
