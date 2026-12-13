'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Load config and firebaseAdmin modules
const config = require('../src/config/env');
const {
  initializeFirebaseAdmin,
  isFirebaseReady,
  getFirestore,
  getAuth,
  getDiagnostics,
} = require('../src/config/firebaseAdmin');

const runDiagnostics = () => {
  const envFilePath = path.resolve(__dirname, '../.env');
  const rawEnvVal = process.env.GOOGLE_APPLICATION_CREDENTIALS || '';

  console.log('=== EventFrame Firebase Admin Diagnostic Check ===');
  console.log('Node version                  :', process.version);
  console.log('Working directory             :', process.cwd());
  console.log('Local .env file present       :', fs.existsSync(envFilePath));
  console.log('FIREBASE_PROJECT_ID           :', config.firebaseProjectId || '(not set)');
  console.log('GOOGLE_APPLICATION_CREDENTIALS set:', Boolean(rawEnvVal.trim()));
  console.log(
    'Resolved credential path      :',
    config.googleApplicationCredentials || '(not set)'
  );

  // Re-run initialization cleanly to observe fresh diagnostics
  initializeFirebaseAdmin();
  const diag = getDiagnostics() || {};

  console.log('Credential source selected    :', diag.credentialSource || 'none');
  console.log('Credential file exists        :', Boolean(diag.fileExists));
  console.log('Credential is regular file    :', Boolean(diag.isRegularFile));
  console.log('Node process can read file    :', Boolean(diag.canReadFile));
  if (diag.fileSizeBytes !== null && diag.fileSizeBytes !== undefined) {
    console.log('Credential file size (bytes)  :', diag.fileSizeBytes);
  }
  if (diag.readCheckErrorCode) {
    console.log('File read error code          :', diag.readCheckErrorCode);
  }
  if (diag.serviceAccountProjectIdMatches !== null) {
    console.log(
      'JSON project_id matches env   :',
      diag.serviceAccountProjectIdMatches
    );
  }

  let servicesBound = false;
  let serviceBindError = null;

  if (isFirebaseReady()) {
    try {
      getFirestore();
      getAuth();
      servicesBound = true;
    } catch (err) {
      serviceBindError = err instanceof Error ? err.message : String(err);
    }
  }

  console.log('firebaseReady                 :', isFirebaseReady() && servicesBound);

  if (!isFirebaseReady() || !servicesBound) {
    if (diag.error) {
      console.error('Initialization error name     :', diag.error.name);
      console.error('Initialization error code     :', diag.error.code || 'none');
      console.error('Initialization error message  :', diag.error.message);
    }
    if (serviceBindError) {
      console.error('Service binding error         :', serviceBindError);
    }
    process.exitCode = 1;
    return;
  }

  console.log('Result                        : OK (Firebase Admin SDK is ready)');
  process.exitCode = 0;
};

runDiagnostics();
