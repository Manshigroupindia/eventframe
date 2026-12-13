'use strict';

const express = require('express');
const config = require('../config/env');

const createHealthRouter = ({ isFirebaseReadyFn }) => {
  const router = express.Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'eventframe-backend',
      health: '/health',
    });
  });

  router.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'eventframe-backend',
      nodeVersion: process.version,
      environment: config.nodeEnv,
      firebaseReady: Boolean(isFirebaseReadyFn()),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  return router;
};

module.exports = {
  createHealthRouter,
};
