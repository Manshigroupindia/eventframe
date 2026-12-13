'use strict';

const crypto = require('node:crypto');
const express = require('express');
const config = require('../config/env');
const { createRequireAdminAuth } = require('../middleware/authMiddleware');
const { ensureAdminClaimForUid } = require('../services/adminBootstrapService');

const MIN_BOOTSTRAP_SECRET_LENGTH = 32;
const MAX_FAILED_SECRET_ATTEMPTS = 5;

const timingSafeSecretMatch = (providedSecret, expectedSecret) => {
  if (
    typeof providedSecret !== 'string' ||
    typeof expectedSecret !== 'string' ||
    !providedSecret ||
    !expectedSecret
  ) {
    return false;
  }
  const providedDigest = crypto.createHash('sha256').update(providedSecret, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expectedSecret, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
};

/**
 * Strictly gated, disabled-by-default one-time admin claim bootstrap route.
 * Requires:
 * 1) ADMIN_BOOTSTRAP_ENABLED=true and ADMIN_BOOTSTRAP_SECRET >= 32 chars
 * 2) Non-empty ADMIN_EMAILS allowlist
 * 3) Valid Firebase ID token belonging to an allowlisted admin email
 * 4) Matching X-Bootstrap-Secret header (timing-safe comparison + lockout)
 */
const createAdminBootstrapRouter = ({
  getAuthFn,
  bootstrapSecret = config.adminBootstrapSecret,
  adminEmails = config.adminEmails,
}) => {
  const router = express.Router();
  const requireAdminAuth = createRequireAdminAuth(getAuthFn);

  let failedSecretAttempts = 0;
  let bootstrapCompleted = false;

  router.post(
    '/internal/bootstrap-admin-claim',
    requireAdminAuth,
    async (req, res, next) => {
      try {
        if (!Array.isArray(adminEmails) || adminEmails.length === 0) {
          res.status(403).json({
            error: 'ADMIN_EMAILS must be explicitly configured before bootstrapping admin claims.',
          });
          return;
        }

        if (failedSecretAttempts >= MAX_FAILED_SECRET_ATTEMPTS) {
          res.status(429).json({
            error: 'Bootstrap locked due to repeated invalid secret attempts. Restart app to reset.',
          });
          return;
        }

        const headerSecret = req.get('x-bootstrap-secret') || '';
        if (
          typeof bootstrapSecret !== 'string' ||
          bootstrapSecret.length < MIN_BOOTSTRAP_SECRET_LENGTH ||
          !timingSafeSecretMatch(headerSecret, bootstrapSecret)
        ) {
          failedSecretAttempts += 1;
          res.status(403).json({ error: 'Invalid bootstrap authorization.' });
          return;
        }

        // Re-verify email allowlist explicitly using the authenticated Firebase user record
        const authService = getAuthFn();
        const uid = req.adminUser && req.adminUser.uid;
        const userRecord = await authService.getUser(uid);
        const userEmail = String(userRecord.email || '').trim().toLowerCase();

        if (!userEmail || !adminEmails.includes(userEmail)) {
          res.status(403).json({ error: 'User email is not in ADMIN_EMAILS allowlist.' });
          return;
        }

        const existingClaims =
          userRecord.customClaims && typeof userRecord.customClaims === 'object'
            ? userRecord.customClaims
            : {};

        if (existingClaims.admin === true) {
          res.status(200).json({
            ok: true,
            uid: userRecord.uid,
            email: userEmail,
            alreadyAdmin: true,
            adminClaimSet: true,
          });
          return;
        }

        if (bootstrapCompleted) {
          res.status(409).json({
            error: 'Admin bootstrap already completed in this process.',
          });
          return;
        }

        const result = await ensureAdminClaimForUid({
          authService,
          uid: userRecord.uid,
        });

        if (result.adminClaimSet) {
          bootstrapCompleted = true;
        }

        console.info(
          JSON.stringify({
            ts: new Date().toISOString(),
            event: 'admin_claim_bootstrapped',
            uid: result.uid,
            alreadyAdmin: result.alreadyAdmin,
            adminClaimSet: result.adminClaimSet,
          })
        );

        res.status(200).json({
          ok: true,
          uid: result.uid,
          email: result.email,
          alreadyAdmin: result.alreadyAdmin,
          adminClaimSet: result.adminClaimSet,
          nextStep:
            'Sign out and sign back in (or refresh the ID token) before removing ADMIN_BOOTSTRAP_ENABLED and ADMIN_BOOTSTRAP_SECRET and restarting the app.',
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
};

module.exports = {
  MIN_BOOTSTRAP_SECRET_LENGTH,
  createAdminBootstrapRouter,
  timingSafeSecretMatch,
};
