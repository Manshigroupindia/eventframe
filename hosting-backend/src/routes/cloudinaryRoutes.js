'use strict';

const express = require('express');
const { createRequireAdminAuth } = require('../middleware/authMiddleware');
const { deleteCloudinaryPhotoService } = require('../services/cloudinaryService');
const {
  listCloudinaryMediaService,
  bulkDeleteCloudinaryMediaService,
  listCloudinaryAuditLogsService,
} = require('../services/cloudinaryLibraryService');

const getOptionalDb = (getDbFn) => {
  if (typeof getDbFn !== 'function') return null;
  try {
    return getDbFn();
  } catch (err) {
    if (err && err.statusCode === 503) {
      return null;
    }
    throw err;
  }
};

const createCloudinaryRouter = ({
  getDbFn,
  getAuthFn,
  serverTimestampFn,
  fetchFn,
}) => {
  const router = express.Router();
  const requireAdminAuth = createRequireAdminAuth(getAuthFn);

  router.post('/deleteCloudinaryPhoto', requireAdminAuth, async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const result = await deleteCloudinaryPhotoService({
        publicId: body.publicId,
        fetchFn,
      });

      if (!result.ok) {
        res.status(400).json({
          error: 'Cloudinary deletion failed',
          details: result.data,
        });
        return;
      }

      res.status(200).json(result.data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/cloudinary/media', requireAdminAuth, async (req, res, next) => {
    try {
      const db = getOptionalDb(getDbFn);
      const result = await listCloudinaryMediaService({
        db,
        fetchFn,
        page: req.query.page,
        pageSize: req.query.pageSize,
        search: req.query.search,
        folder: req.query.folder,
        sort: req.query.sort,
        linkFilter: req.query.linkFilter,
        refresh: req.query.refresh === 'true',
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/cloudinary/delete', requireAdminAuth, async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const db = getOptionalDb(getDbFn);
      const result = await bulkDeleteCloudinaryMediaService({
        db,
        serverTimestamp: serverTimestampFn,
        adminUser: req.adminUser,
        assets: body.assets,
        confirmText: body.confirmText,
        allowLinkedDeletion: body.allowLinkedDeletion === true,
        fetchFn,
      });
      res.status(200).json(result);
    } catch (err) {
      if (err && err.linkedAssets) {
        res.status(err.statusCode || 403).json({
          error: err.message,
          linkedAssets: err.linkedAssets,
        });
        return;
      }
      next(err);
    }
  });

  router.get('/admin/cloudinary/audit-logs', requireAdminAuth, async (req, res, next) => {
    try {
      const db = getOptionalDb(getDbFn);
      if (!db) {
        res.status(200).json({ items: [] });
        return;
      }
      const result = await listCloudinaryAuditLogsService({
        db,
        limitCount: req.query.limit,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
};

module.exports = {
  createCloudinaryRouter,
};
