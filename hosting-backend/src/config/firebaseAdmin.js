'use strict';

const fs = require('node:fs');
const admin = require('firebase-admin');
const config = require('../config/env');

const AUTH_APP_NAME = 'eventframe-auth';
const FIRESTORE_APP_NAME = 'eventframe-firestore';

let authAppInstance = null;
let firestoreAppInstance = null;
let authInitError = null;
let firestoreInitError = null;
let initError = null;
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

const getRoleSettings = (role) => {
  const legacyPath =
    config.cleanEnvString(process.env.GOOGLE_APPLICATION_CREDENTIALS) ||
    config.googleApplicationCredentials;
  const legacyJson =
    config.cleanEnvString(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) ||
    config.firebaseServiceAccountJson;
  const legacyEmail =
    config.cleanEnvString(process.env.FIREBASE_CLIENT_EMAIL) || config.firebaseClientEmail;
  const legacyKey =
    config.cleanEnvString(process.env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n') ||
    config.firebasePrivateKey;
  const legacyProjectId =
    config.cleanEnvString(process.env.FIREBASE_PROJECT_ID) || config.firebaseProjectId;

  if (role === 'auth') {
    const explicitAuthPath =
      config.cleanEnvString(process.env.FIREBASE_AUTH_CREDENTIALS) ||
      config.firebaseAuthCredentials;
    const explicitAuthJson =
      config.cleanEnvString(process.env.FIREBASE_AUTH_SERVICE_ACCOUNT_JSON) ||
      config.firebaseAuthServiceAccountJson;
    const explicitAuthEmail =
      config.cleanEnvString(process.env.FIREBASE_AUTH_CLIENT_EMAIL) ||
      config.firebaseAuthClientEmail;
    const explicitAuthKey =
      config.cleanEnvString(process.env.FIREBASE_AUTH_PRIVATE_KEY).replace(/\\n/g, '\n') ||
      config.firebaseAuthPrivateKey;

    const hasExplicitAuth = Boolean(
      explicitAuthPath || explicitAuthJson || (explicitAuthEmail && explicitAuthKey)
    );

    return {
      role: 'auth',
      appName: AUTH_APP_NAME,
      pathEnvName: explicitAuthPath ? 'FIREBASE_AUTH_CREDENTIALS' : 'GOOGLE_APPLICATION_CREDENTIALS',
      credentialsPath: hasExplicitAuth ? explicitAuthPath : legacyPath,
      serviceAccountJson: hasExplicitAuth ? explicitAuthJson : legacyJson,
      clientEmail: hasExplicitAuth ? explicitAuthEmail : legacyEmail,
      privateKey: hasExplicitAuth ? explicitAuthKey : legacyKey,
      projectId:
        config.cleanEnvString(process.env.FIREBASE_AUTH_PROJECT_ID) ||
        config.firebaseAuthProjectId ||
        legacyProjectId ||
        'eventframe-e853f',
    };
  }

  const explicitFsPath =
    config.cleanEnvString(process.env.FIREBASE_FIRESTORE_CREDENTIALS) ||
    config.firebaseFirestoreCredentials;
  const explicitFsJson =
    config.cleanEnvString(process.env.FIREBASE_FIRESTORE_SERVICE_ACCOUNT_JSON) ||
    config.firebaseFirestoreServiceAccountJson;
  const explicitFsEmail =
    config.cleanEnvString(process.env.FIREBASE_FIRESTORE_CLIENT_EMAIL) ||
    config.firebaseFirestoreClientEmail;
  const explicitFsKey =
    config.cleanEnvString(process.env.FIREBASE_FIRESTORE_PRIVATE_KEY).replace(/\\n/g, '\n') ||
    config.firebaseFirestorePrivateKey;

  const hasExplicitFsCreds = Boolean(
    explicitFsPath || explicitFsJson || (explicitFsEmail && explicitFsKey)
  );
  const explicitFsProjectId = cleanProjectOrDefault(
    process.env.FIREBASE_FIRESTORE_PROJECT_ID,
    hasExplicitFsCreds ? 'eventframe-1' : ''
  );

  // Never silently point an explicit new Firestore projectId (e.g. eventframe-1)
  // to the old Auth project's legacy service-account file.
  const disallowLegacyFallback = Boolean(
    explicitFsProjectId && explicitFsProjectId !== legacyProjectId && !hasExplicitFsCreds
  );

  return {
    role: 'firestore',
    appName: FIRESTORE_APP_NAME,
    pathEnvName: explicitFsPath
      ? 'FIREBASE_FIRESTORE_CREDENTIALS'
      : 'GOOGLE_APPLICATION_CREDENTIALS',
    credentialsPath: hasExplicitFsCreds
      ? explicitFsPath
      : disallowLegacyFallback
        ? ''
        : legacyPath,
    serviceAccountJson: hasExplicitFsCreds
      ? explicitFsJson
      : disallowLegacyFallback
        ? ''
        : legacyJson,
    clientEmail: hasExplicitFsCreds
      ? explicitFsEmail
      : disallowLegacyFallback
        ? ''
        : legacyEmail,
    privateKey: hasExplicitFsCreds
      ? explicitFsKey
      : disallowLegacyFallback
        ? ''
        : legacyKey,
    projectId:
      explicitFsProjectId ||
      (hasExplicitFsCreds ? 'eventframe-1' : config.firebaseFirestoreProjectId || legacyProjectId),
  };
};

function cleanProjectOrDefault(raw, fallback) {
  const cleaned = config.cleanEnvString(raw);
  return cleaned || fallback;
}

const loadCredentialForRole = (roleSettings) => {
  const fileCheck = inspectCredentialFile(roleSettings.credentialsPath);

  if (fileCheck.isSet) {
    if (!fileCheck.exists) {
      const err = new Error(
        `${roleSettings.pathEnvName} file was not found at resolved path: ${fileCheck.resolvedPath}`
      );
      err.code = fileCheck.readErrorCode || 'ENOENT';
      throw err;
    }
    if (!fileCheck.canRead) {
      const err = new Error(
        `${roleSettings.pathEnvName} file is not readable by Node process (${fileCheck.readErrorCode || 'EACCES'}): ${fileCheck.resolvedPath}`
      );
      err.code = fileCheck.readErrorCode || 'EACCES';
      throw err;
    }

    const raw = fs.readFileSync(fileCheck.resolvedPath, 'utf8');
    const parsed = parseAndValidateServiceAccountJson(raw, roleSettings.pathEnvName);
    return {
      source: roleSettings.pathEnvName,
      projectId: roleSettings.projectId || parsed.project_id,
      jsonProjectId: parsed.project_id || null,
      fileCheck,
      credential: admin.credential.cert(parsed),
    };
  }

  if (roleSettings.serviceAccountJson) {
    let rawJson = roleSettings.serviceAccountJson;
    if (!rawJson.startsWith('{')) {
      rawJson = Buffer.from(rawJson, 'base64').toString('utf8');
    }
    const label =
      roleSettings.role === 'auth'
        ? 'FIREBASE_AUTH_SERVICE_ACCOUNT_JSON'
        : 'FIREBASE_FIRESTORE_SERVICE_ACCOUNT_JSON';
    const parsed = parseAndValidateServiceAccountJson(rawJson, label);
    return {
      source: label,
      projectId: roleSettings.projectId || parsed.project_id,
      jsonProjectId: parsed.project_id || null,
      fileCheck,
      credential: admin.credential.cert(parsed),
    };
  }

  if (roleSettings.clientEmail && roleSettings.privateKey) {
    const label =
      roleSettings.role === 'auth'
        ? 'FIREBASE_AUTH_CLIENT_EMAIL'
        : 'FIREBASE_FIRESTORE_CLIENT_EMAIL';
    return {
      source: label,
      projectId: roleSettings.projectId,
      jsonProjectId: null,
      fileCheck,
      credential: admin.credential.cert({
        projectId: roleSettings.projectId,
        clientEmail: roleSettings.clientEmail,
        privateKey: roleSettings.privateKey,
      }),
    };
  }

  return {
    source: 'none',
    projectId: roleSettings.projectId,
    jsonProjectId: null,
    fileCheck,
    credential: null,
  };
};

const buildRoleDiagnostics = ({
  roleSettings,
  source = 'none',
  projectId = roleSettings.projectId,
  jsonProjectId = null,
  fileCheck,
  ready = false,
  errorDetails = null,
}) => ({
  ts: new Date().toISOString(),
  role: roleSettings.role,
  appName: roleSettings.appName,
  processUid: typeof process.getuid === 'function' ? process.getuid() : null,
  credentialPathSet: fileCheck.isSet,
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
  ready,
  error: errorDetails,
});

const findNamedApp = (appName) =>
  admin.apps.find((existing) => existing && existing.name === appName) || null;

const initializeNamedRoleApp = (role) => {
  const roleSettings = getRoleSettings(role);
  const preFileCheck = inspectCredentialFile(roleSettings.credentialsPath);
  const attemptedSource = preFileCheck.isSet
    ? roleSettings.pathEnvName
    : roleSettings.serviceAccountJson
      ? `${role.toUpperCase()}_SERVICE_ACCOUNT_JSON`
      : roleSettings.clientEmail
        ? `${role.toUpperCase()}_CLIENT_EMAIL`
        : 'none';

  try {
    let app = findNamedApp(roleSettings.appName);
    let diagMeta = null;

    if (!app) {
      const loaded = loadCredentialForRole(roleSettings);
      if (!loaded.credential) {
        const missingMsg =
          role === 'firestore'
            ? 'Firestore Admin credentials not configured. Set FIREBASE_FIRESTORE_CREDENTIALS (or GOOGLE_APPLICATION_CREDENTIALS in single-project mode).'
            : 'Auth Admin credentials not configured. Set FIREBASE_AUTH_CREDENTIALS or GOOGLE_APPLICATION_CREDENTIALS.';
        const err = new Error(missingMsg);
        err.code = 'MISSING_CREDENTIALS';
        throw err;
      }

      app = admin.initializeApp(
        {
          credential: loaded.credential,
          projectId: loaded.projectId,
        },
        roleSettings.appName
      );
      diagMeta = loaded;
    }

    if (role === 'auth') {
      admin.auth(app);
    } else {
      admin.firestore(app);
    }

    const diagnostics = buildRoleDiagnostics({
      roleSettings,
      source: diagMeta ? diagMeta.source : 'existing_named_app',
      projectId:
        (app.options && app.options.projectId) ||
        (diagMeta && diagMeta.projectId) ||
        roleSettings.projectId,
      jsonProjectId: diagMeta ? diagMeta.jsonProjectId : null,
      fileCheck: diagMeta ? diagMeta.fileCheck : preFileCheck,
      ready: true,
    });

    return { app, error: null, diagnostics };
  } catch (err) {
    const safeErr = formatSafeError(err);
    const diagnostics = buildRoleDiagnostics({
      roleSettings,
      source: attemptedSource,
      projectId: roleSettings.projectId,
      fileCheck: preFileCheck,
      ready: false,
      errorDetails: safeErr,
    });
    return { app: null, error: safeErr, diagnostics };
  }
};

const initializeFirebaseAdmin = () => {
  const existingAuthApp = findNamedApp(AUTH_APP_NAME);
  const existingFirestoreApp = findNamedApp(FIRESTORE_APP_NAME);

  if (
    authAppInstance &&
    firestoreAppInstance &&
    existingAuthApp &&
    existingFirestoreApp &&
    !authInitError &&
    !firestoreInitError
  ) {
    return { authApp: authAppInstance, firestoreApp: firestoreAppInstance };
  }

  const authResult = initializeNamedRoleApp('auth');
  const firestoreResult = initializeNamedRoleApp('firestore');

  authAppInstance = authResult.app;
  firestoreAppInstance = firestoreResult.app;
  authInitError = authResult.error ? authResult.error.message : null;
  firestoreInitError = firestoreResult.error ? firestoreResult.error.message : null;

  const bothReady = Boolean(
    authAppInstance && firestoreAppInstance && !authInitError && !firestoreInitError
  );
  initError = !bothReady
    ? [
        authInitError ? `Auth(${AUTH_APP_NAME}): ${authInitError}` : null,
        firestoreInitError
          ? `Firestore(${FIRESTORE_APP_NAME}): ${firestoreInitError}`
          : null,
      ]
        .filter(Boolean)
        .join(' | ') || 'Firebase Admin initialization failed.'
    : null;

  const primaryDiag = !firestoreResult.diagnostics.ready
    ? firestoreResult.diagnostics
    : authResult.diagnostics;

  lastDiagnostics = {
    ts: new Date().toISOString(),
    firebaseReady: bothReady,
    authReady: Boolean(authAppInstance && !authInitError),
    firestoreReady: Boolean(firestoreAppInstance && !firestoreInitError),
    // Preserved top-level summary fields for existing diagnostics/tests
    googleApplicationCredentialsSet: primaryDiag.credentialPathSet,
    resolvedCredentialPath: primaryDiag.resolvedCredentialPath,
    fileExists: primaryDiag.fileExists,
    isRegularFile: primaryDiag.isRegularFile,
    canReadFile: primaryDiag.canReadFile,
    fileSizeBytes: primaryDiag.fileSizeBytes,
    readCheckErrorCode: primaryDiag.readCheckErrorCode,
    credentialSource: primaryDiag.credentialSource,
    configuredProjectId: primaryDiag.configuredProjectId,
    serviceAccountProjectIdMatches: primaryDiag.serviceAccountProjectIdMatches,
    error: primaryDiag.error,
    auth: authResult.diagnostics,
    firestore: firestoreResult.diagnostics,
  };

  if (bothReady) {
    console.info(
      '[FIREBASE_DIAG] Firebase Admin SDK instances initialized',
      JSON.stringify(lastDiagnostics)
    );
    return { authApp: authAppInstance, firestoreApp: firestoreAppInstance };
  }

  console.error(
    '[FIREBASE_DIAG] Firebase Admin SDK initialization incomplete',
    JSON.stringify(lastDiagnostics)
  );
  return null;
};

// Attempt initialization on module load without crashing /health
initializeFirebaseAdmin();

const getAuthApp = () => {
  if (!authAppInstance || !findNamedApp(AUTH_APP_NAME) || authInitError) {
    initializeFirebaseAdmin();
  }
  if (!authAppInstance || authInitError) {
    const err = new Error('Firebase Auth Admin SDK is not initialized.');
    err.statusCode = 503;
    throw err;
  }
  return authAppInstance;
};

const getFirestoreApp = () => {
  if (!firestoreAppInstance || !findNamedApp(FIRESTORE_APP_NAME) || firestoreInitError) {
    initializeFirebaseAdmin();
  }
  if (!firestoreAppInstance || firestoreInitError) {
    const err = new Error('Firebase Firestore Admin SDK is not initialized.');
    err.statusCode = 503;
    throw err;
  }
  return firestoreAppInstance;
};

const getAuth = () => admin.auth(getAuthApp());

const getFirestore = () => admin.firestore(getFirestoreApp());

const isAuthReady = () =>
  Boolean(authAppInstance && !authInitError && findNamedApp(AUTH_APP_NAME));

const isFirestoreReady = () =>
  Boolean(firestoreAppInstance && !firestoreInitError && findNamedApp(FIRESTORE_APP_NAME));

const isFirebaseReady = () => Boolean(isAuthReady() && isFirestoreReady());

const resetFirebaseAdminForTests = () => {
  authAppInstance = null;
  firestoreAppInstance = null;
  authInitError = null;
  firestoreInitError = null;
  initError = null;
  lastDiagnostics = null;
};

module.exports = {
  admin,
  AUTH_APP_NAME,
  FIRESTORE_APP_NAME,
  getAuthApp,
  getFirestoreApp,
  getFirestore,
  getAuth,
  isAuthReady,
  isFirestoreReady,
  isFirebaseReady,
  initializeFirebaseAdmin,
  inspectCredentialFile,
  getInitError: () => initError,
  getDiagnostics: () => lastDiagnostics,
  resetFirebaseAdminForTests,
};
