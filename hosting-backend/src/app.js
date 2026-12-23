'use strict';

const express = require('express');
const config = require('./config/env');
const {
  admin,
  getFirestore,
  getAuth,
  isFirebaseReady,
} = require('./config/firebaseAdmin');
const { createCorsMiddleware } = require('./middleware/corsConfig');
const {
  safeRequestLogger,
  requestTimeoutMiddleware,
  notFoundHandler,
  errorHandler,
} = require('./middleware/errorHandler');
const { createHealthRouter } = require('./routes/healthRoutes');
const { createMatchingRouter } = require('./routes/matchingRoutes');
const { createCloudinaryRouter } = require('./routes/cloudinaryRoutes');
const { createWatermarkRouter } = require('./routes/watermarkRoutes');
const {
  MIN_BOOTSTRAP_SECRET_LENGTH,
  createAdminBootstrapRouter,
} = require('./routes/adminBootstrapRoutes');

const defaultServerTimestamp = () => admin.firestore.FieldValue.serverTimestamp();

const createApp = (deps = {}) => {
  const getDbFn = deps.getDbFn || getFirestore;
  const getAuthFn = deps.getAuthFn || getAuth;
  const serverTimestampFn = deps.serverTimestampFn || defaultServerTimestamp;
  const isFirebaseReadyFn = deps.isFirebaseReadyFn || isFirebaseReady;
  const fetchFn = deps.fetchFn || globalThis.fetch;
  const adminBootstrapEnabled =
    typeof deps.adminBootstrapEnabled === 'boolean'
      ? deps.adminBootstrapEnabled
      : config.adminBootstrapEnabled;
  const adminBootstrapSecret =
    typeof deps.adminBootstrapSecret === 'string'
      ? deps.adminBootstrapSecret
      : config.adminBootstrapSecret;
  const bootstrapAdminEmails = Array.isArray(deps.adminEmails)
    ? deps.adminEmails
    : config.adminEmails;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const corsMiddleware = createCorsMiddleware();
  app.use(corsMiddleware);
  app.options('*', corsMiddleware);

  app.use(requestTimeoutMiddleware);
  app.use(safeRequestLogger);
  app.use(express.json({ limit: '1mb' }));

  app.use(createHealthRouter({ isFirebaseReadyFn }));
  app.use(createMatchingRouter({ getDbFn, serverTimestampFn }));
  app.use(createCloudinaryRouter({ getDbFn, getAuthFn, serverTimestampFn, fetchFn }));
  app.use(createWatermarkRouter({ getDbFn, getAuthFn, serverTimestampFn, fetchFn }));

  if (
    adminBootstrapEnabled === true &&
    typeof adminBootstrapSecret === 'string' &&
    adminBootstrapSecret.length >= MIN_BOOTSTRAP_SECRET_LENGTH
  ) {
    app.use(
      createAdminBootstrapRouter({
        getAuthFn,
        bootstrapSecret: adminBootstrapSecret,
        adminEmails: bootstrapAdminEmails,
      })
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

module.exports = {
  createApp,
};
