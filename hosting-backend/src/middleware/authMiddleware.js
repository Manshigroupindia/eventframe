'use strict';

const config = require('../config/env');

/**
 * Checks whether the decoded Firebase ID token is authorized for admin actions.
 * - Accepts explicit `admin === true` custom claim when present.
 * - If ADMIN_EMAILS or ADMIN_UIDS allowlists are configured, requires membership.
 * - Otherwise matches the project's existing Firestore rule model where only
 *   Firebase Console admin accounts exist in Firebase Auth.
 */
const isAuthorizedAdminToken = (decodedToken) => {
  if (!decodedToken || !decodedToken.uid) return false;
  if (decodedToken.admin === true) return true;

  const hasEmailAllowlist = config.adminEmails.length > 0;
  const hasUidAllowlist = config.adminUids.length > 0;

  if (hasEmailAllowlist || hasUidAllowlist) {
    const emailMatch =
      hasEmailAllowlist &&
      typeof decodedToken.email === 'string' &&
      config.adminEmails.includes(decodedToken.email.toLowerCase());
    const uidMatch = hasUidAllowlist && config.adminUids.includes(decodedToken.uid);
    return emailMatch || uidMatch;
  }

  return true;
};

/**
 * Express middleware factory verifying Firebase ID tokens on admin-only routes.
 * Accepts an injected auth provider for clean unit/integration testing.
 */
const createRequireAdminAuth = (getAuthFn) => async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({ error: 'Missing Authorization token' });
    return;
  }

  try {
    const authService = getAuthFn();
    const decodedToken = await authService.verifyIdToken(token, true);
    if (!isAuthorizedAdminToken(decodedToken)) {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }
    req.adminUser = {
      uid: decodedToken.uid,
      email: typeof decodedToken.email === 'string' ? decodedToken.email : null,
    };
    next();
  } catch (err) {
    if (err && err.statusCode === 503) {
      res.status(503).json({ error: 'Firebase Admin authentication is unavailable.' });
      return;
    }
    res.status(403).json({ error: 'Unauthorized or invalid authentication token' });
  }
};

module.exports = {
  isAuthorizedAdminToken,
  createRequireAdminAuth,
};
