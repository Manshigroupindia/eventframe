'use strict';

const config = require('../config/env');

/**
 * Safe structured request logger.
 * Never logs Authorization headers, tokens, passwords, credentials, or face descriptors.
 */
const safeRequestLogger = (req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    const eventId =
      req.body && typeof req.body.eventId === 'string' ? req.body.eventId : undefined;
    console.info(
      JSON.stringify({
        ts: new Date().toISOString(),
        method: req.method,
        path: req.originalUrl || req.url,
        status: res.statusCode,
        durationMs,
        ...(eventId ? { eventId } : {}),
      })
    );
  });
  next();
};

const requestTimeoutMiddleware = (req, res, next) => {
  res.setTimeout(config.requestTimeoutMs, () => {
    if (!res.headersSent) {
      res.status(504).json({ error: 'Request timed out.' });
    }
  });
  next();
};

const notFoundHandler = (req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err && err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const statusCode =
    err && typeof err.statusCode === 'number' && err.statusCode >= 400
      ? err.statusCode
      : 500;

  const message =
    statusCode === 503
      ? err.message || 'Service temporarily unavailable.'
      : statusCode >= 500
        ? 'Internal server error.'
        : err.message || 'Request could not be processed.';

  console.error('[ERROR]', {
    path: req.originalUrl || req.url,
    statusCode,
    message: err instanceof Error ? err.message : String(err),
  });

  res.status(statusCode).json({ error: message });
};

module.exports = {
  safeRequestLogger,
  requestTimeoutMiddleware,
  notFoundHandler,
  errorHandler,
};
