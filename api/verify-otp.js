import { handleCorsAndPost, normalizeEmail, sendJson } from './_lib/http.js';

export default async function handler(req, res) {
  try {
    if (await handleCorsAndPost(req, res)) return;

    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || '').trim();
    const otpToken = req.body?.otpToken;

    if (!email || !/^\d{6}$/.test(otp)) {
      sendJson(res, 400, { error: 'Please enter the 6-digit verification code.' });
      return;
    }

    const [{ getAdminAuth }, { createResetToken, verifyOtpToken }] = await Promise.all([
      import('./_lib/firebaseAdmin.js'),
      import('./_lib/otpCrypto.js')
    ]);

    const verification = verifyOtpToken(email, otp, otpToken);
    if (!verification.valid) {
      sendJson(res, 400, { error: verification.error });
      return;
    }

    const adminAuth = getAdminAuth();
    const userRecord = await adminAuth.getUserByEmail(email);
    const customToken = await adminAuth.createCustomToken(userRecord.uid);
    const resetToken = createResetToken(userRecord.uid, email);

    sendJson(res, 200, { ok: true, customToken, resetToken });
  } catch (err) {
    console.error('verify-otp failed:', err);
    sendJson(res, 500, { error: 'Could not verify the code right now. Please try again.' });
  }
}
