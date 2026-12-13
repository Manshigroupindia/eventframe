'use strict';

const express = require('express');
const { createRequireAdminAuth } = require('../middleware/authMiddleware');
const { deleteCloudinaryPhotoService } = require('../services/cloudinaryService');

const createCloudinaryRouter = ({ getAuthFn, fetchFn }) => {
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

  return router;
};

module.exports = {
  createCloudinaryRouter,
};
