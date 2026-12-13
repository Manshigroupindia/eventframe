'use strict';

const fs = require('node:fs');
const admin = require('firebase-admin');
const config = require('../config/env');

let initError = null;
let initErrorDetails = null;
let initializedApp = null;
let lastDiagnostics = null;

/**
 * Redacts private keys or inline credential JSON strings if ever echoed inside an exception message.
 */
const sanitizeErrorText = (text) => {
  if (typeof text !== 'string') return '';
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/"private_key"\s*:\s*"[^"]*"/gi, '"private_key":"[REDACTED]"')
    .replace(/"private_key_id"\s*:\s*"[^"]*"/gi, '"private_key_id":"[REDACTED]"');
};

const formatSafeError = (err) => {
  if (!err) return null;
  if (err instanceof Error) {
    return {
      name: err.name || 'Error',
      code: typeof err.code === 'string' || typeof err.code === 'number' ? String(err.code) : null,
      message: sanitizeErrorText(err.message || 'Unknown error'),
      stack: err.stack ? sanitizeErrorText(err.stack).split('\n').slice(0, 6).join(' | ') : null,
    };
  }
  return {
    name: 'Error',
    code: null,
    message: sanitizeErrorText(String(err)),
    stack: null,
  };
};

/**
 * Safely checks credential file existence and read permissions without reading or logging file contents.
 */
const inspectCredentialFile = (rawPath) => {
  const cleanedRaw = config.cleanEnvString(rawPath);
  const resolvedPath = config.resolveFilePath(cleanedRaw);

  const info = {
    isSet: Boolean(cleanedRaw),
    resolvedPath: resolvedPath || null,
    exists: false,
    isFile: false,
    canRead: false,
    sizeBytes: null,
    readErrorCode: null,
    readErrorMessage: null,
  };

  if (!resolvedPath) {
    return info;
  }

  info.exists = fs.existsSync(resolvedPath);
  if (!info.exists) {
    info.readErrorCode = 'ENOENT';
    info.readErrorMessage = 'Credential file does not exist at the resolved path.';
    return info;
  }

  try {
    const stats = fs.statSync(resolvedPath);
    info.isFile = stats.isFile();
    info.sizeBytes = stats.size;
    if (!stats.isFile()) {
      info.readErrorCode = 'NOT_A_FILE';
      info.readErrorMessage = 'Configured credential path is not a regular file.';
      return info;
    }
    if (stats.size === 0) {
      info.readErrorCode = 'EMPTY_FILE';
      info.readErrorMessage = 'Credential file exists but is empty (0 bytes).';
      return info;
    }
    fs.accessSync(resolvedPath, fs.constants.R_OK);
    info.canRead = true;
  } catch (err) {
    info.readErrorCode = err && err.code ? String(err.code) : 'READ_CHECK_FAILED';
    info.readErrorMessage =
      err instanceof Error ? sanitizeErrorText(err.message) : 'Current Node process cannot read credential file.';
  }

  return info;
};

const parseAndValidateServiceAccountJson = (rawText, sourceLabel) => {
  const cleanJson = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!cleanJson) {
    const err = new Error(`${sourceLabel} credential JSON is empty.`);
    err.code = 'EMPTY_CREDENTIAL_JSON';
    throw err;
  }

  const parsed = JSON.parse(cleanJson);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error(`${sourceLabel} did not parse to a JSON object.`);
    err.code = 'INVALID_CREDENTIAL_OBJECT';
    throw err;
  }

  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }

  if (!parsed.client_email || !parsed.private_key) {
    const err = new Error(
      `${sourceLabel} JSON is missing required service-account fields (client_email / private_key).`
    );
    err.code = 'MISSING_SERVICE_ACCOUNT_FIELDS';
    throw err;
  }

  return parsed;
};

const resolveCurrentGoogleCredentialPath = () => {
  const liveEnv = config.cleanEnvString(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  if (liveEnv) {
    return config.resolveFilePath(liveEnv);
  }
  return config.googleApplicationCredentials || '';
};

const loadCredentialFromEnv = () => {
  const liveGooglePath = resolveCurrentGoogleCredentialPath();
  const fileCheck = inspectCredentialFile(liveGooglePath);

  const liveServiceAccountJson = config.cleanEnvString(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) ||
    config.firebaseServiceAccountJson;
  const liveClientEmail = config.cleanEnvString(process.env.FIREBASE_CLIENT_EMAIL) ||
    config.firebaseClientEmail;
  const livePrivateKey = config.cleanEnvString(process.env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n') ||
    config.firebasePrivateKey;
  const configuredProjectId = config.cleanEnvString(process.env.FIREBASE_PROJECT_ID) ||
    config.firebaseProjectId;

  if (fileCheck.isSet) {
    if (!fileCheck.exists) {
      const err = new Error(
        `GOOGLE_APPLICATION_CREDENTIALS file was not found at resolved path: ${fileCheck.resolvedPath}`
      );
      err.code = fileCheck.readErrorCode || 'ENOENT';
      throw err;
    }
    if (!fileCheck.canRead) {
      const err = new Error(
        `GOOGLE_APPLICATION_CREDENTIALS file is not readable by Node process (${fileCheck.readErrorCode || 'EACCES'}): ${fileCheck.resolvedPath}`
      );
      err.code = fileCheck.readErrorCode || 'EACCES';
      throw err;
    }

    const raw = fs.readFileSync(fileCheck.resolvedPath, 'utf8');
    const parsed = parseAndValidateServiceAccountJson(raw, 'GOOGLE_APPLICATION_CREDENTIALS');
    return {
      source: 'GOOGLE_APPLICATION_CREDENTIALS',
      projectId: configuredProjectId || parsed.project_id,
      jsonProjectId: parsed.project_id || null,
      fileCheck,
      credential: admin.credential.cert(parsed),
    };
  }

  if (liveServiceAccountJson) {
    let rawJson = liveServiceAccountJson;
    if (!rawJson.startsWith('{')) {
      rawJson = Buffer.from(rawJson, 'base64').toString('utf8');
    }
    const parsed = parseAndValidateServiceAccountJson(rawJson, 'FIREBASE_SERVICE_ACCOUNT_JSON');
    return {
      source: 'FIREBASE_SERVICE_ACCOUNT_JSON',
      projectId: configuredProjectId || parsed.project_id,
      jsonProjectId: parsed.project_id || null,
      fileCheck,
      credential: admin.credential.cert(parsed),
    };
  }

  if (liveClientEmail && livePrivateKey) {
    return {
      source: 'FIREBASE_CLIENT_EMAIL',
      projectId: configuredProjectId,
      jsonProjectId: null,
      fileCheck,
      credential: admin.credential.cert({
        projectId: configuredProjectId,
        clientEmail: liveClientEmail,
        privateKey: livePrivateKey,
      }),
    };
  }

  return {
    source: 'none',
    projectId: configuredProjectId,
    jsonProjectId: null,
    fileCheck,
    credential: null,
  };
};

const buildBaseDiagnostics = ({
  source = 'none',
  projectId = config.firebaseProjectId,
  jsonProjectId = null,
  fileCheck,
  firebaseReady = false,
  errorDetails = null,
}) => ({
  ts: new Date().toISOString(),
  processUid: typeof process.getuid === 'function' ? process.getuid() : null,
  googleApplicationCredentialsSet: fileCheck.isSet,
  resolvedCredentialPath: fileCheck.resolvedPath,
  fileExists: fileCheck.exists,
  isRegularFile: fileCheck.isFile,
  canReadFile: fileCheck.canRead,
  fileSizeBytes: fileCheck.sizeBytes,
  readCheckErrorCode: fileCheck.readErrorCode,
  credentialSource: source,
  configuredProjectId: projectId,
  serviceAccountProjectIdMatches:
    jsonProjectId && projectId ? jsonProjectId === projectId : null,
  firebaseReady,
  error: errorDetails,
});

const initializeFirebaseAdmin = () => {
  if (initializedApp && !initError && admin.apps.length > 0) {
    return initializedApp;
  }

  const preFileCheck = inspectCredentialFile(resolveCurrentGoogleCredentialPath());
  const attemptedSource = preFileCheck.isSet
    ? 'GOOGLE_APPLICATION_CREDENTIALS'
    : config.cleanEnvString(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) || config.firebaseServiceAccountJson
      ? 'FIREBASE_SERVICE_ACCOUNT_JSON'
      : config.cleanEnvString(process.env.FIREBASE_CLIENT_EMAIL) || config.firebaseClientEmail
        ? 'FIREBASE_CLIENT_EMAIL'
        : 'none';

  try {
    if (admin.apps.length > 0) {
      const existingApp = admin.app();
      admin.firestore(existingApp);
      admin.auth(existingApp);
      initializedApp = existingApp;
      initError = null;
      initErrorDetails = null;
      lastDiagnostics = buildBaseDiagnostics({
        source: existingApp.options && existingApp.options.credential ? 'existing_app' : 'none',
        projectId: (existingApp.options && existingApp.options.projectId) || config.firebaseProjectId,
        fileCheck: preFileCheck,
        firebaseReady: true,
      });
      return initializedApp;
    }

    const loaded = loadCredentialFromEnv();
    if (!loaded.credential) {
      const err = new Error(
        'Firebase Admin credentials not configured. Set GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_SERVICE_ACCOUNT_JSON, or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY.'
      );
      err.code = 'MISSING_CREDENTIALS';
      throw err;
    }

    const app = admin.initializeApp({
      credential: loaded.credential,
      projectId: loaded.projectId,
    });

    // Verify core Admin services bind cleanly before marking Firebase ready
    admin.firestore(app);
    admin.auth(app);

    initializedApp = app;
    initError = null;
    initErrorDetails = null;
    lastDiagnostics = buildBaseDiagnostics({
      source: loaded.source,
      projectId: loaded.projectId,
      jsonProjectId: loaded.jsonProjectId,
      fileCheck: loaded.fileCheck,
      firebaseReady: true,
    });

    console.info('[FIREBASE_DIAG] Firebase Admin SDK initialized', JSON.stringify(lastDiagnostics));
    return initializedApp;
  } catch (err) {
    const safeErr = formatSafeError(err);
    initializedApp = null;
    initError = safeErr ? safeErr.message : 'Firebase Admin initialization failed.';
    initErrorDetails = safeErr;
    lastDiagnostics = buildBaseDiagnostics({
      source: attemptedSource,
      projectId: config.cleanEnvString(process.env.FIREBASE_PROJECT_ID) || config.firebaseProjectId,
      fileCheck: preFileCheck,
      firebaseReady: false,
      errorDetails: safeErr,
    });

    console.error('[FIREBASE_DIAG] Firebase Admin SDK initialization failed', JSON.stringify(lastDiagnostics));
    return null;
  }
};

// Attempt initialization on module load without crashing /health
initializeFirebaseAdmin();

const getFirestore = () => {
  const app = initializeFirebaseAdmin();
  if (!app) {
    const err = new Error('Firebase Admin SDK is not initialized.');
    err.statusCode = 503;
    throw err;
  }
  return admin.firestore(app);
};

const getAuth = () => {
  const app = initializeFirebaseAdmin();
  if (!app) {
    const err = new Error('Firebase Admin SDK is not initialized.');
    err.statusCode = 503;
    throw err;
  }
  return admin.auth(app);
};

const isFirebaseReady = () => Boolean(initializedApp && !initError && admin.apps.length > 0);

const resetFirebaseAdminForTests = () => {
  initializedApp = null;
  initError = null;
  initErrorDetails = null;
  lastDiagnostics = null;
};

module.exports = {
  admin,
  getFirestore,
  getAuth,
  isFirebaseReady,
  initializeFirebaseAdmin,
  inspectCredentialFile,
  getInitError: () => initError,
  getDiagnostics: () => lastDiagnostics,
  resetFirebaseAdminForTests,
};
