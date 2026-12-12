import { getAdminAuth } from './_lib/firebaseAdmin.js';
import { handleCorsAndPost } from './_lib/http.js';
import { verifyResetToken } from './_lib/otpCrypto.js';

const STRONG_PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[!@#$&*]).{6,}$/;

export default async function handler(req, res) {
  if (await handleCorsAndPost(req, res)) return;

  try {
    const { resetToken, newPassword } = req.body || {};

    const verification = verifyResetToken(resetToken);
    if (!verification.valid) {
      res.status(400).json({ error: verification.error });
      return;
    }

    if (typeof newPassword !== 'string' || !STRONG_PASSWORD_REGEX.test(newPassword)) {
      res.status(400).json({
        error: 'Password must be 6+ chars, include 1 uppercase & 1 special character (!@#$&*).'
      });
      return;
    }

    const adminAuth = getAdminAuth();
    await adminAuth.updateUser(verification.uid, { password: newPassword });

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('reset-password failed:', err);
    res.status(500).json({ error: err?.message || 'Failed to update password.' });
  }
}
