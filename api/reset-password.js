import { handleCorsAndPost, sendJson } from './_lib/http.js';

const STRONG_PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[!@#$&*]).{6,}$/;

export default async function handler(req, res) {
  try {
    if (await handleCorsAndPost(req, res)) return;

    const { resetToken, newPassword } = req.body || {};

    const [{ getAdminAuth }, { verifyResetToken }] = await Promise.all([
      import('./_lib/firebaseAdmin.js'),
      import('./_lib/otpCrypto.js')
    ]);

    const verification = verifyResetToken(resetToken);
    if (!verification.valid) {
      sendJson(res, 400, { error: verification.error });
      return;
    }

    if (typeof newPassword !== 'string' || !STRONG_PASSWORD_REGEX.test(newPassword)) {
      sendJson(res, 400, {
        error: 'Password must be 6+ chars, include 1 uppercase & 1 special character (!@#$&*).'
      });
      return;
    }

    const adminAuth = getAdminAuth();
    await adminAuth.updateUser(verification.uid, { password: newPassword });

    sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('reset-password failed:', err);
    sendJson(res, 500, { error: 'Could not update your password right now. Please try again.' });
  }
}
