'use strict';

/**
 * Inspects a Firebase Auth user by email without returning sensitive credentials.
 */
const inspectAdminClaimByEmail = async ({ authService, email }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) {
    const err = new Error('Target admin email is required.');
    err.statusCode = 400;
    throw err;
  }

  const userRecord = await authService.getUserByEmail(cleanEmail);
  const existingClaims =
    userRecord.customClaims && typeof userRecord.customClaims === 'object'
      ? userRecord.customClaims
      : {};

  return {
    uid: userRecord.uid,
    email: userRecord.email || cleanEmail,
    emailVerified: Boolean(userRecord.emailVerified),
    disabled: Boolean(userRecord.disabled),
    hasAdminClaim: existingClaims.admin === true,
    customClaimKeys: Object.keys(existingClaims),
  };
};

/**
 * Verifies and, if missing, sets `{ admin: true }` custom claim for a target UID.
 * Preserves existing custom claims and re-reads the user record to verify persistence.
 */
const ensureAdminClaimForUid = async ({ authService, uid }) => {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) {
    const err = new Error('Target Firebase UID is required.');
    err.statusCode = 400;
    throw err;
  }

  const userRecord = await authService.getUser(cleanUid);
  const existingClaims =
    userRecord.customClaims && typeof userRecord.customClaims === 'object'
      ? userRecord.customClaims
      : {};

  if (existingClaims.admin === true) {
    return {
      uid: userRecord.uid,
      email: userRecord.email || null,
      alreadyAdmin: true,
      adminClaimSet: true,
    };
  }

  const nextClaims = {
    ...existingClaims,
    admin: true,
  };

  await authService.setCustomUserClaims(userRecord.uid, nextClaims);
  const verifiedUser = await authService.getUser(userRecord.uid);
  const verifiedClaims =
    verifiedUser.customClaims && typeof verifiedUser.customClaims === 'object'
      ? verifiedUser.customClaims
      : {};

  return {
    uid: verifiedUser.uid,
    email: verifiedUser.email || null,
    alreadyAdmin: false,
    adminClaimSet: verifiedClaims.admin === true,
  };
};

module.exports = {
  inspectAdminClaimByEmail,
  ensureAdminClaimForUid,
};
