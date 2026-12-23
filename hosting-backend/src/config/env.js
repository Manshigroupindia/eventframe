'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dotenv = require('dotenv');

const BACKEND_ROOT = path.resolve(__dirname, '../..');

const cleanEnvString = (value) => {
  const trimmed = String(value || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const resolveFilePath = (rawPath) => {
  const cleaned = cleanEnvString(rawPath);
  if (!cleaned) return '';

  let expanded = cleaned;
  if (cleaned === '~') {
    expanded = os.homedir();
  } else if (cleaned.startsWith('~/') || cleaned.startsWith('~\\')) {
    expanded = path.join(os.homedir(), cleaned.slice(2));
  }

  if (path.isAbsolute(expanded)) {
    return path.resolve(expanded);
  }

  // Prefer hosting-backend root when relative paths like ./credentials/... are used
  const fromBackendRoot = path.resolve(BACKEND_ROOT, expanded);
  if (fs.existsSync(fromBackendRoot)) {
    return fromBackendRoot;
  }

  return path.resolve(expanded);
};

// Load .env from hosting-backend root when present (cPanel injects env vars directly as well)
const envFilePath = path.resolve(BACKEND_ROOT, '.env');
if (fs.existsSync(envFilePath)) {
  const dotenvResult = dotenv.config({ path: envFilePath });
  if (dotenvResult.error) {
    console.error('[ENV_DIAG] Failed to load .env file:', dotenvResult.error.message);
  }
}

const DEFAULT_ORIGINS = [
  'https://eventframe.jantalive.in',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
];

const parseCsvList = (value) =>
  cleanEnvString(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const envAllowedOrigins = parseCsvList(process.env.CORS_ALLOWED_ORIGINS);
const allowedOrigins = Array.from(new Set([...DEFAULT_ORIGINS, ...envAllowedOrigins]));

const rawGoogleCredentials = cleanEnvString(process.env.GOOGLE_APPLICATION_CREDENTIALS);
const resolvedGoogleCredentials = resolveFilePath(rawGoogleCredentials);

// Normalize GOOGLE_APPLICATION_CREDENTIALS in process.env if quotes or ~ were used
if (resolvedGoogleCredentials && process.env.GOOGLE_APPLICATION_CREDENTIALS !== resolvedGoogleCredentials) {
  process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedGoogleCredentials;
}

const rawAuthCredentials = cleanEnvString(process.env.FIREBASE_AUTH_CREDENTIALS);
const rawFirestoreCredentials = cleanEnvString(process.env.FIREBASE_FIRESTORE_CREDENTIALS);
const legacyProjectId = cleanEnvString(process.env.FIREBASE_PROJECT_ID) || 'eventframe-e853f';

module.exports = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: cleanEnvString(process.env.NODE_ENV) || 'production',
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS) || 25000,
  allowedOrigins,

  // Legacy / shared Firebase settings (Auth default remains old project `eventframe-e853f`)
  firebaseProjectId: legacyProjectId,
  firebaseClientEmail: cleanEnvString(process.env.FIREBASE_CLIENT_EMAIL),
  firebasePrivateKey: cleanEnvString(process.env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n'),
  firebaseServiceAccountJson: cleanEnvString(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
  googleApplicationCredentialsRawSet: Boolean(rawGoogleCredentials),
  googleApplicationCredentials: resolvedGoogleCredentials,

  // Explicit dual-project configuration:
  // - Auth instance: OLD project (`eventframe-e853f`)
  // - Firestore instance: NEW project (`eventframe-1`)
  firebaseAuthProjectId:
    cleanEnvString(process.env.FIREBASE_AUTH_PROJECT_ID) || legacyProjectId,
  firebaseAuthCredentials: resolveFilePath(rawAuthCredentials),
  firebaseAuthServiceAccountJson: cleanEnvString(
    process.env.FIREBASE_AUTH_SERVICE_ACCOUNT_JSON
  ),
  firebaseAuthClientEmail: cleanEnvString(process.env.FIREBASE_AUTH_CLIENT_EMAIL),
  firebaseAuthPrivateKey: cleanEnvString(
    process.env.FIREBASE_AUTH_PRIVATE_KEY
  ).replace(/\\n/g, '\n'),

  firebaseFirestoreProjectId:
    cleanEnvString(process.env.FIREBASE_FIRESTORE_PROJECT_ID) ||
    (rawFirestoreCredentials ? 'eventframe-1' : legacyProjectId),
  firebaseFirestoreCredentials: resolveFilePath(rawFirestoreCredentials),
  firebaseFirestoreServiceAccountJson: cleanEnvString(
    process.env.FIREBASE_FIRESTORE_SERVICE_ACCOUNT_JSON
  ),
  firebaseFirestoreClientEmail: cleanEnvString(
    process.env.FIREBASE_FIRESTORE_CLIENT_EMAIL
  ),
  firebaseFirestorePrivateKey: cleanEnvString(
    process.env.FIREBASE_FIRESTORE_PRIVATE_KEY
  ).replace(/\\n/g, '\n'),

  adminEmails: parseCsvList(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
  adminUids: parseCsvList(process.env.ADMIN_UIDS),
  adminBootstrapEnabled:
    cleanEnvString(process.env.ADMIN_BOOTSTRAP_ENABLED).toLowerCase() === 'true',
  adminBootstrapSecret: cleanEnvString(process.env.ADMIN_BOOTSTRAP_SECRET),
  cloudinaryCloudName: cleanEnvString(process.env.CLOUDINARY_CLOUD_NAME) || 'nsuoczn1',
  cloudinaryApiKey: cleanEnvString(process.env.CLOUDINARY_API_KEY),
  cloudinaryApiSecret: cleanEnvString(process.env.CLOUDINARY_API_SECRET),
  watermarkPublicId:
    cleanEnvString(process.env.CLOUDINARY_WATERMARK_PUBLIC_ID) ||
    'eventframe/branding/deven-jha-watermark-v2',
  watermarkVersion: cleanEnvString(process.env.WATERMARK_VERSION) || 'deven-jha-v2-green',
  defaultMatchThreshold: Number(process.env.DEFAULT_MATCH_THRESHOLD) || 0.52,
  cleanEnvString,
  resolveFilePath,
};
