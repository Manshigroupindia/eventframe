'use strict';

const fs = require('node:fs');
const path = require('node:path');

const config = require('../src/config/env');
const {
  AUTH_APP_NAME,
  FIRESTORE_APP_NAME,
  initializeFirebaseAdmin,
  isAuthReady,
  isFirestoreReady,
  isFirebaseReady,
  getAuthApp,
  getFirestoreApp,
  getFirestore,
  getAuth,
  getDiagnostics,
} = require('../src/config/firebaseAdmin');

const printRoleSummary = (label, roleDiag) => {
  if (!roleDiag) return;
  console.log(`\n--- ${label} (${roleDiag.appName}) ---`);
  console.log('Configured Project ID       :', roleDiag.configuredProjectId || '(not set)');
  console.log('Credential Source           :', roleDiag.credentialSource || 'none');
  console.log('Credential Path Set         :', Boolean(roleDiag.credentialPathSet));
  console.log('Resolved Credential Path    :', roleDiag.resolvedCredentialPath || '(not set)');
  console.log('File Exists                 :', Boolean(roleDiag.fileExists));
  console.log('Node Can Read File          :', Boolean(roleDiag.canReadFile));
  if (roleDiag.serviceAccountProjectIdMatches !== null) {
    console.log('JSON project_id Matches Env :', roleDiag.serviceAccountProjectIdMatches);
  }
  console.log('Instance Ready              :', Boolean(roleDiag.ready));
  if (roleDiag.error) {
    console.error('Error Name                  :', roleDiag.error.name);
    console.error('Error Code                  :', roleDiag.error.code || 'none');
    console.error('Error Message               :', roleDiag.error.message);
  }
};

const runDiagnostics = () => {
  const envFilePath = path.resolve(__dirname, '../.env');

  console.log('=== EventFrame Dual Firebase Admin Diagnostic Check ===');
  console.log('Node version                :', process.version);
  console.log('Working directory           :', process.cwd());
  console.log('Local .env file present     :', fs.existsSync(envFilePath));
  console.log('Auth Project ID             :', config.firebaseAuthProjectId);
  console.log('Firestore Project ID        :', config.firebaseFirestoreProjectId);

  initializeFirebaseAdmin();
  const diag = getDiagnostics() || {};

  printRoleSummary('Auth Admin Instance (OLD Project)', diag.auth);
  printRoleSummary('Firestore Admin Instance (NEW Project)', diag.firestore);

  let authBound = false;
  let firestoreBound = false;
  let bindError = null;

  if (isAuthReady() && isFirestoreReady()) {
    try {
      const authApp = getAuthApp();
      const firestoreApp = getFirestoreApp();
      const auth = getAuth();
      const db = getFirestore();
      authBound = Boolean(
        authApp &&
          authApp.name === AUTH_APP_NAME &&
          auth &&
          typeof auth.verifyIdToken === 'function'
      );
      firestoreBound = Boolean(
        firestoreApp &&
          firestoreApp.name === FIRESTORE_APP_NAME &&
          db &&
          typeof db.collection === 'function'
      );
    } catch (err) {
      bindError = err instanceof Error ? err.message : String(err);
    }
  }

  console.log('\n--- Overall Status ---');
  console.log('authReady                   :', isAuthReady() && authBound);
  console.log('firestoreReady              :', isFirestoreReady() && firestoreBound);
  console.log('firebaseReady               :', isFirebaseReady() && authBound && firestoreBound);

  if (!isFirebaseReady() || !authBound || !firestoreBound) {
    if (bindError) {
      console.error('Service binding error       :', bindError);
    }
    process.exitCode = 1;
    return;
  }

  console.log('Result                      : OK (Both Auth & Firestore Admin instances are ready)');
  process.exitCode = 0;
};

runDiagnostics();
