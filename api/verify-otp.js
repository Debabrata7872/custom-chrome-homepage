import { getAdminAuth } from './_lib/firebaseAdmin.js';
import { handleCorsAndPost, normalizeEmail } from './_lib/http.js';
import { createResetToken, verifyOtpToken } from './_lib/otpCrypto.js';

export default async function handler(req, res) {
  if (await handleCorsAndPost(req, res)) return;

  try {
    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || '').trim();
    const otpToken = req.body?.otpToken;

    if (!email || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
      return;
    }

    const verification = verifyOtpToken(email, otp, otpToken);
    if (!verification.valid) {
      res.status(400).json({ error: verification.error });
      return;
    }

    const adminAuth = getAdminAuth();
    const userRecord = await adminAuth.getUserByEmail(email);
    const customToken = await adminAuth.createCustomToken(userRecord.uid);
    const resetToken = createResetToken(userRecord.uid, email);

    res.status(200).json({ ok: true, customToken, resetToken });
  } catch (err) {
    console.error('verify-otp failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to verify OTP code.' });
  }
}
