'use strict';

const express = require('express');
const { createRequireAdminAuth } = require('../middleware/authMiddleware');
const {
  ensureWatermarkAssetService,
  applyWatermarkToPhotoService,
  backfillWatermarksService,
} = require('../services/watermarkService');

const createWatermarkRouter = ({
  getDbFn,
  getAuthFn,
  serverTimestampFn,
  fetchFn,
}) => {
  const router = express.Router();
  const requireAdminAuth = createRequireAdminAuth(getAuthFn);

  router.post('/admin/watermark/ensure-asset', requireAdminAuth, async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const db = getDbFn();
      const result = await ensureWatermarkAssetService({
        db,
        serverTimestamp: serverTimestampFn,
        fetchFn,
        forceCheck: Boolean(body.forceCheck),
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/watermark/apply', requireAdminAuth, async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const db = getDbFn();
      const result = await applyWatermarkToPhotoService({
        db,
        serverTimestamp: serverTimestampFn,
        photoId: body.photoId,
        force: Boolean(body.force),
        fetchFn,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/watermark/backfill', requireAdminAuth, async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const db = getDbFn();
      const result = await backfillWatermarksService({
        db,
        serverTimestamp: serverTimestampFn,
        eventId: body.eventId,
        batchSize: body.batchSize,
        includeFailed: body.includeFailed !== false,
        fetchFn,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
};

module.exports = {
  createWatermarkRouter,
};
