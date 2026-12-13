'use strict';

const config = require('../src/config/env');
const { getAuth, isFirebaseReady, getInitError } = require('../src/config/firebaseAdmin');
const {
  inspectAdminClaimByEmail,
  ensureAdminClaimForUid,
} = require('../src/services/adminBootstrapService');

const parseArgs = (argv) => {
  const args = {
    email: config.adminEmails[0] || 'eventframe@jantalive.in',
    apply: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--apply') {
      args.apply = true;
    } else if (token === '--verify-only') {
      args.apply = false;
    } else if (token === '--email' && argv[i + 1]) {
      args.email = String(argv[i + 1]).trim();
      i += 1;
    } else if (token.startsWith('--email=')) {
      args.email = token.slice('--email='.length).trim();
    }
  }

  return args;
};

const main = async () => {
  const { email, apply } = parseArgs(process.argv.slice(2));

  console.log('=== EventFrame Admin Custom Claim Verification ===');
  console.log('Target projectId   :', config.firebaseProjectId);
  console.log('Target admin email :', email);
  console.log('Mode               :', apply ? 'APPLY (set admin: true if missing)' : 'VERIFY_ONLY');

  if (!isFirebaseReady()) {
    console.error('Firebase Admin SDK is not initialized:', getInitError() || 'Missing credentials');
    console.error(
      'Set GOOGLE_APPLICATION_CREDENTIALS to your Firebase service account JSON file path before running this script.'
    );
    process.exitCode = 1;
    return;
  }

  const authService = getAuth();
  const status = await inspectAdminClaimByEmail({ authService, email });

  console.log('User UID           :', status.uid);
  console.log('Email verified     :', status.emailVerified);
  console.log('Account disabled   :', status.disabled);
  console.log('Existing claim keys:', status.customClaimKeys.join(', ') || '(none)');
  console.log('Has admin: true    :', status.hasAdminClaim);

  if (status.hasAdminClaim) {
    console.log('Result             : Already configured with custom claim { admin: true }.');
    process.exitCode = 0;
    return;
  }

  if (!apply) {
    console.log(
      'Result             : User does NOT have custom claim { admin: true }. Re-run with --apply to set it.'
    );
    process.exitCode = 2;
    return;
  }

  const updated = await ensureAdminClaimForUid({
    authService,
    uid: status.uid,
  });

  console.log('Updated admin: true:', updated.adminClaimSet);
  console.log(
    'Next step          : Sign out and sign back in as',
    email,
    'so the Firebase ID token refreshes with { admin: true }.'
  );
  process.exitCode = updated.adminClaimSet ? 0 : 1;
};

main().catch((err) => {
  console.error('Admin claim check failed:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
