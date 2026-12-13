'use strict';

const config = require('./src/config/env');
const { isFirebaseReady } = require('./src/config/firebaseAdmin');
const { createApp } = require('./src/app');

const app = createApp();

const server = app.listen(config.port, () => {
  console.info(
    JSON.stringify({
      ts: new Date().toISOString(),
      event: 'server_started',
      port: config.port,
      nodeVersion: process.version,
      environment: config.nodeEnv,
      firebaseReady: isFirebaseReady(),
    })
  );
});

const shutdown = (signal) => {
  console.info(
    JSON.stringify({
      ts: new Date().toISOString(),
      event: 'server_stopping',
      signal,
    })
  );
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
