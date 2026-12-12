import { getAdminAuth } from './_lib/firebaseAdmin.js';
import { handleCorsAndPost, normalizeEmail } from './_lib/http.js';
import { sendOtpEmail } from './_lib/mailer.js';
import { createOtpToken, generateOtpCode } from './_lib/otpCrypto.js';

export default async function handler(req, res) {
  if (await handleCorsAndPost(req, res)) return;

  try {
    const email = normalizeEmail(req.body?.email);
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const adminAuth = getAdminAuth();
    try {
      await adminAuth.getUserByEmail(email);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        res.status(404).json({ error: 'No account found with this email address.' });
        return;
      }
      throw err;
    }

    const otp = generateOtpCode();
    const otpToken = createOtpToken(email, otp);

    await sendOtpEmail({ to: email, otp });

    res.status(200).json({ ok: true, otpToken });
  } catch (err) {
    console.error('send-otp failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to send verification code.' });
  }
}
