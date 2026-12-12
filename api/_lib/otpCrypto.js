import crypto from 'crypto';

const OTP_TTL_MS = 10 * 60 * 1000;
const RESET_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS_PER_TOKEN = 5;

const failedAttempts = new Map();

function getSigningSecret() {
  const explicit = process.env.OTP_SECRET;
  if (explicit) return explicit;

  const fallbackSource =
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    process.env.GMAIL_APP_PASSWORD;

  if (!fallbackSource) {
    throw new Error('Server signing secret unavailable. Set OTP_SECRET in environment variables.');
  }

  return crypto.createHash('sha256').update(`otp-signing:${fallbackSource}`).digest('hex');
}

function signPayload(data) {
  return crypto.createHmac('sha256', getSigningSecret()).update(data).digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function generateOtpCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

export function createOtpToken(email, otp) {
  const exp = Date.now() + OTP_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const sig = signPayload(`otp:${email}:${otp}:${exp}:${nonce}`);
  return Buffer.from(JSON.stringify({ email, exp, nonce, sig }), 'utf8').toString('base64url');
}

export function verifyOtpToken(email, otp, token) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Verification session missing. Please request a new code.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'Invalid verification session. Please request a new code.' };
  }

  const { email: tokenEmail, exp, nonce, sig } = parsed || {};
  if (!tokenEmail || !exp || !nonce || !sig || tokenEmail !== email) {
    return { valid: false, error: 'Invalid verification session.' };
  }

  if (Date.now() > exp) {
    failedAttempts.delete(sig);
    return { valid: false, error: 'Code expired. Please request a new OTP.' };
  }

  const attempts = failedAttempts.get(sig) || 0;
  if (attempts >= MAX_ATTEMPTS_PER_TOKEN) {
    return { valid: false, error: 'Too many invalid attempts. Please request a new OTP.' };
  }

  const expectedSig = signPayload(`otp:${email}:${String(otp).trim()}:${exp}:${nonce}`);
  if (!safeEqualHex(sig, expectedSig)) {
    failedAttempts.set(sig, attempts + 1);
    return { valid: false, error: 'Incorrect OTP code. Please check and try again.' };
  }

  failedAttempts.delete(sig);
  return { valid: true };
}

export function createResetToken(uid, email) {
  const exp = Date.now() + RESET_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const sig = signPayload(`reset:${uid}:${email}:${exp}:${nonce}`);
  return Buffer.from(JSON.stringify({ uid, email, exp, nonce, sig }), 'utf8').toString('base64url');
}

export function verifyResetToken(token) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Password reset session expired. Please verify OTP again.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'Invalid password reset token.' };
  }

  const { uid, email, exp, nonce, sig } = parsed || {};
  if (!uid || !email || !exp || !nonce || !sig) {
    return { valid: false, error: 'Invalid password reset token.' };
  }

  if (Date.now() > exp) {
    return { valid: false, error: 'Password reset session expired. Please verify OTP again.' };
  }

  const expectedSig = signPayload(`reset:${uid}:${email}:${exp}:${nonce}`);
  if (!safeEqualHex(sig, expectedSig)) {
    return { valid: false, error: 'Invalid password reset token.' };
  }

  return { valid: true, uid, email };
}
