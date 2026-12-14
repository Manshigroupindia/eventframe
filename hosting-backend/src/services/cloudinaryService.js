'use strict';

const crypto = require('node:crypto');
const config = require('../config/env');

const signCloudinaryParams = (params, apiSecret) => {
  const canonical = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');

  return crypto.createHash('sha1').update(`${canonical}${apiSecret}`).digest('hex');
};

const buildDestroySignature = ({ publicId, timestamp, apiSecret }) =>
  signCloudinaryParams({ public_id: publicId, timestamp }, apiSecret);

/**
 * Deletes an image from Cloudinary using server-side signed `/image/destroy`.
 * API Secret is read strictly from backend environment variables.
 */
const deleteCloudinaryPhotoService = async ({
  publicId,
  fetchFn = fetch,
}) => {
  if (typeof publicId !== 'string' || !publicId.trim()) {
    const err = new Error('Missing publicId');
    err.statusCode = 400;
    throw err;
  }

  if (!config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    const err = new Error(
      'Cloudinary server credentials are not configured (CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET).'
    );
    err.statusCode = 503;
    throw err;
  }

  const cleanPublicId = publicId.trim();
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = buildDestroySignature({
    publicId: cleanPublicId,
    timestamp,
    apiSecret: config.cloudinaryApiSecret,
  });

  const body = new URLSearchParams({
    public_id: cleanPublicId,
    timestamp: String(timestamp),
    api_key: config.cloudinaryApiKey,
    signature,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const cloudRes = await fetchFn(
      `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/image/destroy`,
      {
        method: 'POST',
        body,
        signal: controller.signal,
      }
    );

    const data = await cloudRes.json().catch(() => ({}));
    return {
      ok: cloudRes.ok,
      status: cloudRes.ok ? 200 : 400,
      data,
    };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      const timeoutErr = new Error('Cloudinary deletion request timed out.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

module.exports = {
  signCloudinaryParams,
  buildDestroySignature,
  deleteCloudinaryPhotoService,
};
