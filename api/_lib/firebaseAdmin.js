import fs from 'fs';
import path from 'path';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function parseServiceAccountJson(rawJson, sourceLabel) {
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed.private_key) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return cert(parsed);
  } catch {
    throw new Error(`${sourceLabel} is not valid JSON.`);
  }
}

function findLocalServiceAccountFile() {
  try {
    const cwd = process.cwd();
    const preferredPath = path.resolve(cwd, 'firebase-service-account.json');
    if (fs.existsSync(preferredPath)) return preferredPath;

    const adminSdkFile = fs
      .readdirSync(cwd)
      .find((name) => name.includes('firebase-adminsdk') && name.endsWith('.json'));
    return adminSdkFile ? path.resolve(cwd, adminSdkFile) : null;
  } catch {
    return null;
  }
}

function loadServiceAccountCredential() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (rawJson) {
    return parseServiceAccountJson(rawJson, 'FIREBASE_SERVICE_ACCOUNT_KEY');
  }

  const localKeyPath = findLocalServiceAccountFile();
  if (localKeyPath) {
    return parseServiceAccountJson(fs.readFileSync(localKeyPath, 'utf8'), path.basename(localKeyPath));
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    return cert({ projectId, clientEmail, privateKey });
  }

  throw new Error(
    'Firebase Admin credentials are missing. Add FIREBASE_SERVICE_ACCOUNT_KEY to .env (or drop firebase-service-account.json in the project root for local dev).'
  );
}

/**
 * Returns the singleton Firebase Admin Auth instance.
 */
export function getAdminAuth() {
  if (!getApps().length) {
    initializeApp({
      credential: loadServiceAccountCredential()
    });
  }
  return getAuth();
}
