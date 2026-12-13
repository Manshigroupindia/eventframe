'use strict';

const express = require('express');
const {
  matchAttendeePhotosService,
  recordAttendeeDownloadService,
} = require('../services/matchingService');

const createMatchingRouter = ({ getDbFn, serverTimestampFn }) => {
  const router = express.Router();

  router.post('/matchAttendeePhotos', async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const result = await matchAttendeePhotosService({
        getDbFn,
        serverTimestamp: serverTimestampFn,
        registrationId: body.registrationId,
        eventId: body.eventId,
        selfieDescriptor: body.selfieDescriptor,
        selfieUrl: body.selfieUrl,
        threshold: body.threshold,
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/recordAttendeeDownload', async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const result = await recordAttendeeDownloadService({
        getDbFn,
        serverTimestamp: serverTimestampFn,
        registrationId: body.registrationId,
        eventId: body.eventId,
        downloadedPhotoIds: body.downloadedPhotoIds,
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
};

module.exports = {
  createMatchingRouter,
};
