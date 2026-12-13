'use strict';

const cors = require('cors');
const config = require('../config/env');

const createCorsMiddleware = () => {
  return cors({
    origin(origin, callback) {
      // Allow server-to-server / curl / health checks without an Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      if (config.allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      const err = new Error('Origin not allowed by CORS policy.');
      err.statusCode = 403;
      callback(err);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  });
};

module.exports = {
  createCorsMiddleware,
};
