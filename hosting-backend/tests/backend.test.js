'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

const config = require('../src/config/env');
const {
  admin,
  AUTH_APP_NAME,
  FIRESTORE_APP_NAME,
  getAuthApp,
  getFirestoreApp,
  initializeFirebaseAdmin,
  isAuthReady,
  isFirestoreReady,
  isFirebaseReady,
  getFirestore,
  getAuth,
  getDiagnostics,
  inspectCredentialFile,
  resetFirebaseAdminForTests,
} = require('../src/config/firebaseAdmin');
const {
  inspectAdminClaimByEmail,
  ensureAdminClaimForUid,
} = require('../src/services/adminBootstrapService');
const {
  buildCloudinaryWatermarkTransforms,
  WATERMARK_ASSET_PATH,
} = require('../src/services/watermarkService');
const {
  invalidateCloudinaryLibraryCache,
} = require('../src/services/cloudinaryLibraryService');
const { createApp } = require('../src/app');

const makeDescriptor = (fillValue = 0) => Array.from({ length: 128 }, () => fillValue);

const createInMemoryDb = ({
  registrations = {},
  events = {},
  photos = {},
  photoDescriptors = [],
  settings = {},
  cloudinaryAuditLogs = [],
} = {}) => {
  const store = {
    registrations: new Map(
      Object.entries(registrations).map(([id, data]) => [id, { ...data }])
    ),
    events: new Map(
      Object.entries(events).map(([id, data]) => [id, { ...data }])
    ),
    photos: new Map(
      Object.entries(photos).map(([id, data]) => [id, { ...data }])
    ),
    settings: new Map(
      Object.entries(settings).map(([id, data]) => [id, { ...data }])
    ),
    photoDescriptors: photoDescriptors.map((item, idx) => ({
      id: item.id || `desc_${idx + 1}`,
      data: { ...item },
    })),
    matchResults: [],
    downloadLogs: [],
    cloudinaryAuditLogs: [...cloudinaryAuditLogs],
  };

  const db = {
    collection(name) {
      if (name === 'events') {
        return {
          async get() {
            const docs = [];
            for (const [id, data] of store.events.entries()) {
              docs.push({ id, data: () => ({ ...data }) });
            }
            return { docs };
          },
        };
      }
      if (name === 'registrations') {
        return {
          doc(id) {
            return {
              async get() {
                const record = store.registrations.get(id);
                return {
                  exists: Boolean(record),
                  data: () => (record ? { ...record } : undefined),
                };
              },
              async update(patch) {
                const existing = store.registrations.get(id);
                if (!existing) throw new Error(`Missing registration ${id}`);
                store.registrations.set(id, { ...existing, ...patch });
              },
            };
          },
        };
      }

      if (name === 'photos') {
        const makePhotoDocWrapper = (id, data) => ({
          id,
          data: () => ({ ...data }),
          ref: {
            async update(patch) {
              const existing = store.photos.get(id);
              if (!existing) throw new Error(`Missing photo ${id}`);
              store.photos.set(id, { ...existing, ...patch });
            },
          },
        });
        return {
          doc(id) {
            return {
              async get() {
                const record = store.photos.get(id);
                return {
                  exists: Boolean(record),
                  id,
                  data: () => (record ? { ...record } : undefined),
                };
              },
              async update(patch) {
                const existing = store.photos.get(id);
                if (!existing) throw new Error(`Missing photo ${id}`);
                store.photos.set(id, { ...existing, ...patch });
              },
              async delete() {
                store.photos.delete(id);
              },
            };
          },
          where(field, op, value) {
            assert.equal(op, '==');
            return {
              async get() {
                const docs = [];
                for (const [id, data] of store.photos.entries()) {
                  if (data[field] === value) {
                    docs.push(makePhotoDocWrapper(id, data));
                  }
                }
                return { docs };
              },
            };
          },
          async get() {
            const docs = [];
            for (const [id, data] of store.photos.entries()) {
              docs.push(makePhotoDocWrapper(id, data));
            }
            return { docs };
          },
        };
      }

      if (name === 'settings') {
        return {
          doc(id) {
            return {
              async get() {
                const record = store.settings.get(id);
                return {
                  exists: Boolean(record),
                  data: () => (record ? { ...record } : undefined),
                };
              },
              async set(data, options = {}) {
                const existing = store.settings.get(id);
                store.settings.set(
                  id,
                  options.merge && existing ? { ...existing, ...data } : { ...data }
                );
              },
            };
          },
        };
      }

      if (name === 'photoDescriptors') {
        return {
          where(field, op, value) {
            assert.equal(op, '==');
            return {
              async get() {
                const docs = store.photoDescriptors
                  .filter((doc) => doc.data[field] === value)
                  .map((doc) => ({
                    id: doc.id,
                    data: () => ({ ...doc.data }),
                    ref: {
                      async update(patch) {
                        doc.data = { ...doc.data, ...patch };
                      },
                      async delete() {
                        const idx = store.photoDescriptors.indexOf(doc);
                        if (idx >= 0) store.photoDescriptors.splice(idx, 1);
                      },
                    },
                  }));
                return { docs };
              },
            };
          },
        };
      }

      if (name === 'matchResults') {
        return {
          async add(docData) {
            const id = `match_${store.matchResults.length + 1}`;
            store.matchResults.push({ id, ...docData });
            return { id };
          },
        };
      }

      if (name === 'downloadLogs') {
        return {
          async add(docData) {
            const id = `dl_${store.downloadLogs.length + 1}`;
            store.downloadLogs.push({ id, ...docData });
            return { id };
          },
        };
      }

      if (name === 'cloudinaryAuditLogs') {
        return {
          async add(docData) {
            const id = `audit_${store.cloudinaryAuditLogs.length + 1}`;
            store.cloudinaryAuditLogs.push({ id, ...docData });
            return { id };
          },
          orderBy() {
            return {
              limit(maxItems) {
                return {
                  async get() {
                    const docs = [...store.cloudinaryAuditLogs]
                      .reverse()
                      .slice(0, maxItems)
                      .map((entry) => ({
                        id: entry.id,
                        data: () => ({ ...entry }),
                      }));
                    return { docs };
                  },
                };
              },
            };
          },
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  };

  return { db, store };
};

const withServer = async (app, fn) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

describe('EventFrame Hosting Backend', () => {
  it('GET /health returns service metadata and firebaseReady state', async () => {
    const app = createApp({
      isFirebaseReadyFn: () => true,
    });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.equal(body.service, 'eventframe-backend');
      assert.equal(body.nodeVersion, process.version);
      assert.equal(body.firebaseReady, true);
    });
  });

  it('allows configured CORS origins and blocks disallowed origins', async () => {
    const app = createApp({ isFirebaseReadyFn: () => true });

    await withServer(app, async (baseUrl) => {
      const allowedPreflight = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://eventframe.jantalive.in',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.equal(allowedPreflight.status, 204);
      assert.equal(
        allowedPreflight.headers.get('access-control-allow-origin'),
        'https://eventframe.jantalive.in'
      );

      const localPreflight = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:5173',
          'Access-Control-Request-Method': 'POST',
        },
      });
      assert.equal(localPreflight.status, 204);
      assert.equal(
        localPreflight.headers.get('access-control-allow-origin'),
        'http://localhost:5173'
      );

      const blocked = await fetch(`${baseUrl}/health`, {
        headers: { Origin: 'https://unauthorized.example.com' },
      });
      assert.equal(blocked.status, 403);
      const body = await blocked.json();
      assert.match(body.error, /CORS/i);
    });
  });

  it('POST /matchAttendeePhotos validates payload and enforces registration + consent + event isolation', async () => {
    const { db } = createInMemoryDb({
      registrations: {
        reg_no_consent: { eventId: 'evt_1', consent: false },
        reg_other_event: { eventId: 'evt_2', consent: true },
      },
    });
    const app = createApp({
      getDbFn: () => db,
      serverTimestampFn: () => 'SERVER_TS',
    });

    await withServer(app, async (baseUrl) => {
      const invalidDesc = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_1',
          eventId: 'evt_1',
          selfieDescriptor: [0.1, 0.2],
        }),
      });
      assert.equal(invalidDesc.status, 400);

      const missingReg = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'missing_reg',
          eventId: 'evt_1',
          selfieDescriptor: makeDescriptor(0),
        }),
      });
      assert.equal(missingReg.status, 403);

      const noConsent = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_no_consent',
          eventId: 'evt_1',
          selfieDescriptor: makeDescriptor(0),
        }),
      });
      assert.equal(noConsent.status, 403);

      const wrongEvent = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_other_event',
          eventId: 'evt_1',
          selfieDescriptor: makeDescriptor(0),
        }),
      });
      assert.equal(wrongEvent.status, 403);
    });
  });

  it('POST /matchAttendeePhotos computes Euclidean distances, deduplicates multi-face photos, isolates events, and updates Firestore', async () => {
    const selfie = makeDescriptor(0);
    // Exact distance = sqrt(128 * 0.02^2) = sqrt(0.0512) ~= 0.2263
    const closeVec = makeDescriptor(0.02);
    // Exact distance = sqrt(128 * 0.01^2) = sqrt(0.0128) ~= 0.1131
    const veryCloseVec = makeDescriptor(0.01);
    // Exact distance = sqrt(128 * 0.03^2) = sqrt(0.1152) ~= 0.3394
    const mediumVec = makeDescriptor(0.03);
    // Outside threshold 0.52: sqrt(128 * 0.1^2) ~= 1.1314
    const farVec = makeDescriptor(0.1);

    const { db, store } = createInMemoryDb({
      registrations: {
        reg_valid: { eventId: 'evt_1', consent: true },
      },
      photoDescriptors: [
        {
          photoId: 'photo_a',
          eventId: 'evt_1',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/a.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/t_a.jpg',
          fileName: 'a.jpg',
          descriptor: closeVec,
        },
        {
          // Second face inside photo_a with even closer distance -> deduped, count=2, min distance kept
          photoId: 'photo_a',
          eventId: 'evt_1',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/a.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/t_a.jpg',
          fileName: 'a.jpg',
          descriptor: veryCloseVec,
        },
        {
          photoId: 'photo_b',
          eventId: 'evt_1',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/b.jpg',
          fileName: 'b.jpg',
          descriptor: mediumVec,
        },
        {
          photoId: 'photo_far',
          eventId: 'evt_1',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/far.jpg',
          fileName: 'far.jpg',
          descriptor: farVec,
        },
        {
          // Different event with identical face -> MUST NOT leak into evt_1 results
          photoId: 'photo_other_event',
          eventId: 'evt_2',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/other.jpg',
          fileName: 'other.jpg',
          descriptor: selfie,
        },
      ],
    });

    const app = createApp({
      getDbFn: () => db,
      serverTimestampFn: () => 'SERVER_TS',
    });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/matchAttendeePhotos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_valid',
          eventId: 'evt_1',
          selfieDescriptor: selfie,
          selfieUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/selfie.jpg',
          threshold: 0.52,
        }),
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.thresholdUsed, 0.52);
      assert.equal(data.matchResultId, 'match_1');
      assert.equal(data.matches.length, 2);

      // Sorted ascending by distance (photo_a ~0.1131 before photo_b ~0.3394)
      assert.equal(data.matches[0].photoId, 'photo_a');
      assert.equal(data.matches[0].matchedFacesCount, 2);
      assert.equal(data.matches[0].distance, 0.1131);
      assert.equal(data.matches[0].confidence, 89);

      assert.equal(data.matches[1].photoId, 'photo_b');
      assert.equal(data.matches[1].matchedFacesCount, 1);
      assert.equal(data.matches[1].distance, 0.3394);
      assert.equal(data.matches[1].confidence, 66);

      assert.equal(store.matchResults.length, 1);
      assert.deepEqual(store.matchResults[0].matchedPhotoIds, ['photo_a', 'photo_b']);
      assert.equal(store.matchResults[0].mode, 'server');

      const updatedReg = store.registrations.get('reg_valid');
      assert.equal(updatedReg.matchingStatus, 'matched');
      assert.equal(updatedReg.matchedCount, 2);
      assert.equal(
        updatedReg.selfieUrl,
        'https://res.cloudinary.com/nsuoczn1/image/upload/selfie.jpg'
      );
    });
  });

  it('POST /recordAttendeeDownload validates registration and writes downloadLogs', async () => {
    const { db, store } = createInMemoryDb({
      registrations: {
        reg_1: { eventId: 'evt_1', consent: true },
      },
    });
    const app = createApp({
      getDbFn: () => db,
      serverTimestampFn: () => 'SERVER_TS',
    });

    await withServer(app, async (baseUrl) => {
      const badBody = await fetch(`${baseUrl}/recordAttendeeDownload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_1',
          eventId: 'evt_1',
          downloadedPhotoIds: [],
        }),
      });
      assert.equal(badBody.status, 400);

      const wrongEvent = await fetch(`${baseUrl}/recordAttendeeDownload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_1',
          eventId: 'evt_other',
          downloadedPhotoIds: ['photo_1'],
        }),
      });
      assert.equal(wrongEvent.status, 403);

      const okRes = await fetch(`${baseUrl}/recordAttendeeDownload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationId: 'reg_1',
          eventId: 'evt_1',
          downloadedPhotoIds: ['photo_1', 'photo_2'],
        }),
      });
      assert.equal(okRes.status, 200);
      assert.deepEqual(await okRes.json(), { ok: true });
      assert.equal(store.downloadLogs.length, 1);
      assert.equal(store.downloadLogs[0].downloadCount, 2);
    });
  });

  it('POST /deleteCloudinaryPhoto enforces admin Firebase token and sends signed Cloudinary destroy request', async () => {
    const prevKey = config.cloudinaryApiKey;
    const prevSecret = config.cloudinaryApiSecret;
    const prevEmails = [...config.adminEmails];

    config.cloudinaryApiKey = 'test_api_key';
    config.cloudinaryApiSecret = 'test_api_secret';
    config.adminEmails = ['admin@eventframe.in'];

    let capturedCloudinaryCall = null;

    const app = createApp({
      getAuthFn: () => ({
        async verifyIdToken(token) {
          if (token === 'valid-admin-token') {
            return { uid: 'uid_admin', email: 'admin@eventframe.in' };
          }
          if (token === 'non-admin-token') {
            return { uid: 'uid_user', email: 'visitor@example.com' };
          }
          throw new Error('Invalid token');
        },
      }),
      fetchFn: async (url, options) => {
        capturedCloudinaryCall = {
          url,
          method: options.method,
          params: Object.fromEntries(new URLSearchParams(options.body.toString())),
        };
        return {
          ok: true,
          async json() {
            return { result: 'ok' };
          },
        };
      },
    });

    try {
      await withServer(app, async (baseUrl) => {
        const noAuth = await fetch(`${baseUrl}/deleteCloudinaryPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ publicId: 'eventframe/sample' }),
        });
        assert.equal(noAuth.status, 401);

        const nonAdmin = await fetch(`${baseUrl}/deleteCloudinaryPhoto`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer non-admin-token',
          },
          body: JSON.stringify({ publicId: 'eventframe/sample' }),
        });
        assert.equal(nonAdmin.status, 403);

        const missingId = await fetch(`${baseUrl}/deleteCloudinaryPhoto`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-admin-token',
          },
          body: JSON.stringify({}),
        });
        assert.equal(missingId.status, 400);

        const validRes = await fetch(`${baseUrl}/deleteCloudinaryPhoto`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-admin-token',
          },
          body: JSON.stringify({ publicId: 'eventframe/events/evt_1/photo_1' }),
        });
        assert.equal(validRes.status, 200);
        assert.deepEqual(await validRes.json(), { result: 'ok' });

        assert.ok(capturedCloudinaryCall);
        assert.equal(
          capturedCloudinaryCall.url,
          `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/image/destroy`
        );
        assert.equal(capturedCloudinaryCall.params.public_id, 'eventframe/events/evt_1/photo_1');
        assert.equal(capturedCloudinaryCall.params.api_key, 'test_api_key');

        const expectedSig = crypto
          .createHash('sha1')
          .update(
            `public_id=${capturedCloudinaryCall.params.public_id}&timestamp=${capturedCloudinaryCall.params.timestamp}test_api_secret`
          )
          .digest('hex');
        assert.equal(capturedCloudinaryCall.params.signature, expectedSig);
      });
    } finally {
      config.cloudinaryApiKey = prevKey;
      config.cloudinaryApiSecret = prevSecret;
      config.adminEmails = prevEmails;
    }
  });

  it('cleans quoted GOOGLE_APPLICATION_CREDENTIALS and diagnoses missing or invalid credential files without leaking secrets', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-diag-'));
    const badJsonPath = path.join(tmpDir, 'bad-service-account.json');
    fs.writeFileSync(
      badJsonPath,
      '{"type":"service_account","private_key":"-----BEGIN PRIVATE KEY-----\\nSECRET_KEY_MATERIAL\\n-----END PRIVATE KEY-----\\n"',
      'utf8'
    );

    const prevEnvCred = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    const prevConfigCred = config.googleApplicationCredentials;

    try {
      assert.equal(
        config.cleanEnvString('"/home/devenjha/secrets/test.json"'),
        '/home/devenjha/secrets/test.json'
      );

      const missingCheck = inspectCredentialFile(`"${path.join(tmpDir, 'missing.json')}"`);
      assert.equal(missingCheck.isSet, true);
      assert.equal(missingCheck.exists, false);
      assert.equal(missingCheck.canRead, false);
      assert.equal(missingCheck.readErrorCode, 'ENOENT');

      resetFirebaseAdminForTests();
      process.env.GOOGLE_APPLICATION_CREDENTIALS = `"${badJsonPath}"`;
      config.googleApplicationCredentials = badJsonPath;

      const appResult = initializeFirebaseAdmin();
      assert.equal(appResult, null);
      assert.equal(isFirebaseReady(), false);

      const diag = getDiagnostics();
      assert.equal(diag.googleApplicationCredentialsSet, true);
      assert.equal(diag.resolvedCredentialPath, badJsonPath);
      assert.equal(diag.fileExists, true);
      assert.equal(diag.canReadFile, true);
      assert.equal(diag.firebaseReady, false);
      assert.ok(diag.error);
      assert.equal(diag.error.name, 'SyntaxError');
      assert.doesNotMatch(JSON.stringify(diag), /SECRET_KEY_MATERIAL/);
    } finally {
      if (prevEnvCred === undefined) {
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      } else {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = prevEnvCred;
      }
      config.googleApplicationCredentials = prevConfigCred;
      resetFirebaseAdminForTests();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('initializes Firebase Admin from GOOGLE_APPLICATION_CREDENTIALS (including UTF-8 BOM JSON) and reports firebaseReady: true only after init', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-valid-'));
    const saPath = path.join(tmpDir, 'valid-service-account.json');
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const serviceAccountPayload = {
      type: 'service_account',
      project_id: 'eventframe-e853f',
      private_key_id: 'test-key-id',
      private_key: privateKey,
      client_email: 'firebase-adminsdk-test@eventframe-e853f.iam.gserviceaccount.com',
      client_id: '123456789012345678901',
      auth_uri: 'https://accounts.google.com/o/oauth2/auth',
      token_uri: 'https://oauth2.googleapis.com/token',
    };

    // Write with UTF-8 BOM prefix to verify BOM-safe parsing
    fs.writeFileSync(saPath, `\uFEFF${JSON.stringify(serviceAccountPayload)}`, 'utf8');

    const prevEnvCred = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    const prevEnvProject = process.env.FIREBASE_PROJECT_ID;
    const prevConfigCred = config.googleApplicationCredentials;

    try {
      resetFirebaseAdminForTests();
      await Promise.all(admin.apps.map((existing) => existing.delete()));

      process.env.GOOGLE_APPLICATION_CREDENTIALS = `"${saPath}"`;
      process.env.FIREBASE_PROJECT_ID = 'eventframe-e853f';
      config.googleApplicationCredentials = saPath;

      assert.equal(isFirebaseReady(), false);
      const initialized = initializeFirebaseAdmin();
      assert.ok(initialized);
      assert.equal(isFirebaseReady(), true);
      assert.ok(getFirestore());
      assert.ok(getAuth());

      const diag = getDiagnostics();
      assert.equal(diag.firebaseReady, true);
      assert.equal(diag.credentialSource, 'GOOGLE_APPLICATION_CREDENTIALS');
      assert.equal(diag.fileExists, true);
      assert.equal(diag.canReadFile, true);
      assert.equal(diag.serviceAccountProjectIdMatches, true);
      assert.doesNotMatch(JSON.stringify(diag), /BEGIN PRIVATE KEY/);

      // Ensure /health reports firebaseReady: true without exposing credential paths or internal diagnostics
      const app = createApp();
      await withServer(app, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/health`);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.firebaseReady, true);
        assert.equal(body.resolvedCredentialPath, undefined);
        assert.equal(body.error, undefined);
      });
    } finally {
      await Promise.all(admin.apps.map((existing) => existing.delete()));
      resetFirebaseAdminForTests();
      if (prevEnvCred === undefined) {
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      } else {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = prevEnvCred;
      }
      if (prevEnvProject === undefined) {
        delete process.env.FIREBASE_PROJECT_ID;
      } else {
        process.env.FIREBASE_PROJECT_ID = prevEnvProject;
      }
      config.googleApplicationCredentials = prevConfigCred;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('initializes separate named Admin instances for old Auth (eventframe-e853f) and new Firestore (eventframe-1)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ef-dual-'));
    const authJsonPath = path.join(tmpDir, 'auth-sa.json');
    const fsJsonPath = path.join(tmpDir, 'fs-sa.json');

    const { privateKey: authKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const { privateKey: fsKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    fs.writeFileSync(
      authJsonPath,
      JSON.stringify({
        type: 'service_account',
        project_id: 'eventframe-e853f',
        private_key_id: 'auth-k1',
        private_key: authKey,
        client_email: 'auth-sa@eventframe-e853f.iam.gserviceaccount.com',
        client_id: '111',
      }),
      'utf8'
    );
    fs.writeFileSync(
      fsJsonPath,
      JSON.stringify({
        type: 'service_account',
        project_id: 'eventframe-1',
        private_key_id: 'fs-k1',
        private_key: fsKey,
        client_email: 'fs-sa@eventframe-1.iam.gserviceaccount.com',
        client_id: '222',
      }),
      'utf8'
    );

    const prevEnv = {
      FIREBASE_AUTH_PROJECT_ID: process.env.FIREBASE_AUTH_PROJECT_ID,
      FIREBASE_AUTH_CREDENTIALS: process.env.FIREBASE_AUTH_CREDENTIALS,
      FIREBASE_FIRESTORE_PROJECT_ID: process.env.FIREBASE_FIRESTORE_PROJECT_ID,
      FIREBASE_FIRESTORE_CREDENTIALS: process.env.FIREBASE_FIRESTORE_CREDENTIALS,
      GOOGLE_APPLICATION_CREDENTIALS: process.env.GOOGLE_APPLICATION_CREDENTIALS,
      FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    };

    try {
      await Promise.all(admin.apps.map((existing) => existing.delete()));
      resetFirebaseAdminForTests();

      delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      process.env.FIREBASE_PROJECT_ID = 'eventframe-e853f';
      process.env.FIREBASE_AUTH_PROJECT_ID = 'eventframe-e853f';
      process.env.FIREBASE_AUTH_CREDENTIALS = authJsonPath;
      process.env.FIREBASE_FIRESTORE_PROJECT_ID = 'eventframe-1';
      process.env.FIREBASE_FIRESTORE_CREDENTIALS = fsJsonPath;

      const result = initializeFirebaseAdmin();
      assert.ok(result);
      assert.equal(isAuthReady(), true);
      assert.equal(isFirestoreReady(), true);
      assert.equal(isFirebaseReady(), true);

      const authApp = getAuthApp();
      const firestoreApp = getFirestoreApp();
      const authInstance = getAuth();
      const firestoreInstance = getFirestore();

      assert.equal(authApp.name, AUTH_APP_NAME);
      assert.equal(authApp.options.projectId, 'eventframe-e853f');
      assert.equal(authInstance.app.name, AUTH_APP_NAME);
      assert.equal(authInstance.app.options.projectId, 'eventframe-e853f');

      assert.equal(firestoreApp.name, FIRESTORE_APP_NAME);
      assert.equal(firestoreApp.options.projectId, 'eventframe-1');
      assert.equal(typeof firestoreInstance.collection, 'function');
      assert.notEqual(firestoreInstance, admin.firestore(authApp));

      const diag = getDiagnostics();
      assert.equal(diag.authReady, true);
      assert.equal(diag.firestoreReady, true);
      assert.equal(diag.auth.serviceAccountProjectIdMatches, true);
      assert.equal(diag.firestore.serviceAccountProjectIdMatches, true);
      assert.doesNotMatch(JSON.stringify(diag), /BEGIN PRIVATE KEY/);

      // Ensure missing FIREBASE_FIRESTORE_CREDENTIALS does NOT fall back to old auth credentials
      await Promise.all(admin.apps.map((existing) => existing.delete()));
      resetFirebaseAdminForTests();
      delete process.env.FIREBASE_AUTH_CREDENTIALS;
      delete process.env.FIREBASE_FIRESTORE_CREDENTIALS;
      process.env.GOOGLE_APPLICATION_CREDENTIALS = authJsonPath;
      process.env.FIREBASE_FIRESTORE_PROJECT_ID = 'eventframe-1';

      initializeFirebaseAdmin();
      assert.equal(isAuthReady(), true);
      assert.equal(isFirestoreReady(), false);
      assert.equal(isFirebaseReady(), false);
      assert.throws(() => getFirestore(), { statusCode: 503 });
    } finally {
      await Promise.all(admin.apps.map((existing) => existing.delete()));
      resetFirebaseAdminForTests();
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('inspects and sets admin custom claim safely via adminBootstrapService while preserving existing claims', async () => {
    const claimsByUid = {
      uid_admin_1: { role: 'owner' },
    };

    const mockAuth = {
      async getUserByEmail(email) {
        assert.equal(email, 'eventframe@jantalive.in');
        return {
          uid: 'uid_admin_1',
          email: 'eventframe@jantalive.in',
          emailVerified: false,
          disabled: false,
          customClaims: claimsByUid.uid_admin_1,
        };
      },
      async getUser(uid) {
        return {
          uid,
          email: 'eventframe@jantalive.in',
          customClaims: claimsByUid[uid],
        };
      },
      async setCustomUserClaims(uid, claims) {
        claimsByUid[uid] = { ...claims };
      },
    };

    const before = await inspectAdminClaimByEmail({
      authService: mockAuth,
      email: 'eventframe@jantalive.in',
    });
    assert.equal(before.hasAdminClaim, false);
    assert.deepEqual(before.customClaimKeys, ['role']);

    const firstApply = await ensureAdminClaimForUid({
      authService: mockAuth,
      uid: before.uid,
    });
    assert.equal(firstApply.alreadyAdmin, false);
    assert.equal(firstApply.adminClaimSet, true);
    assert.deepEqual(claimsByUid.uid_admin_1, { role: 'owner', admin: true });

    const secondApply = await ensureAdminClaimForUid({
      authService: mockAuth,
      uid: before.uid,
    });
    assert.equal(secondApply.alreadyAdmin, true);
    assert.equal(secondApply.adminClaimSet, true);
  });

  it('keeps /internal/bootstrap-admin-claim disabled (404) by default and enforces auth + secret + lockout + one-time gate when enabled', async () => {
    const defaultApp = createApp();
    await withServer(defaultApp, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
        method: 'POST',
      });
      assert.equal(res.status, 404);
    });

    const shortSecretApp = createApp({
      adminBootstrapEnabled: true,
      adminBootstrapSecret: 'too-short',
      adminEmails: ['eventframe@jantalive.in'],
    });
    await withServer(shortSecretApp, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
        method: 'POST',
      });
      assert.equal(res.status, 404);
    });

    const prevEmails = [...config.adminEmails];
    config.adminEmails = ['eventframe@jantalive.in'];

    let storedClaims = {};
    let setCalls = 0;
    const validSecret = 'A_Very_Strong_Random_Bootstrap_Secret_At_Least_32_Chars';

    const mockAuth = {
      async verifyIdToken(token) {
        if (token === 'admin-id-token') {
          return { uid: 'uid_ef', email: 'eventframe@jantalive.in' };
        }
        if (token === 'other-user-token') {
          return { uid: 'uid_other', email: 'visitor@example.com' };
        }
        throw new Error('Invalid token');
      },
      async getUser(uid) {
        if (uid === 'uid_ef') {
          return {
            uid: 'uid_ef',
            email: 'eventframe@jantalive.in',
            customClaims: storedClaims,
          };
        }
        return { uid, email: 'visitor@example.com', customClaims: {} };
      },
      async setCustomUserClaims(uid, claims) {
        setCalls += 1;
        assert.equal(uid, 'uid_ef');
        storedClaims = { ...claims };
      },
    };

    try {
      const enabledApp = createApp({
        getAuthFn: () => mockAuth,
        adminBootstrapEnabled: true,
        adminBootstrapSecret: validSecret,
        adminEmails: ['eventframe@jantalive.in'],
      });

      await withServer(enabledApp, async (baseUrl) => {
        const noAuth = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
          method: 'POST',
        });
        assert.equal(noAuth.status, 401);

        const nonAdmin = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer other-user-token',
            'X-Bootstrap-Secret': validSecret,
          },
        });
        assert.equal(nonAdmin.status, 403);

        const badSecret = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer admin-id-token',
            'X-Bootstrap-Secret': 'wrong-secret',
          },
        });
        assert.equal(badSecret.status, 403);

        const okRes = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer admin-id-token',
            'X-Bootstrap-Secret': validSecret,
          },
        });
        assert.equal(okRes.status, 200);
        const okBody = await okRes.json();
        assert.equal(okBody.ok, true);
        assert.equal(okBody.alreadyAdmin, false);
        assert.equal(okBody.adminClaimSet, true);
        assert.equal(setCalls, 1);

        const repeatRes = await fetch(`${baseUrl}/internal/bootstrap-admin-claim`, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer admin-id-token',
            'X-Bootstrap-Secret': validSecret,
          },
        });
        assert.equal(repeatRes.status, 200);
        const repeatBody = await repeatRes.json();
        assert.equal(repeatBody.alreadyAdmin, true);
        assert.equal(setCalls, 1);
      });
    } finally {
      config.adminEmails = prevEmails;
    }
  });

  it('builds aspect-locked bottom-right Cloudinary watermark transforms and bundles exact sticker.png', () => {
    assert.equal(fs.existsSync(WATERMARK_ASSET_PATH), true);
    const rootHash = crypto
      .createHash('sha256')
      .update(fs.readFileSync(path.resolve(__dirname, '../../sticker.png')))
      .digest('hex');
    const backendAssetHash = crypto
      .createHash('sha256')
      .update(fs.readFileSync(WATERMARK_ASSET_PATH))
      .digest('hex');
    assert.equal(backendAssetHash, rootHash);

    const jpgTransforms = buildCloudinaryWatermarkTransforms({
      watermarkPublicId: 'eventframe/branding/deven-jha-watermark',
      preservePng: false,
    });
    assert.match(jpgTransforms.fullResTransform, /^a_exif\/l_eventframe:branding:deven-jha-watermark\/c_scale,fl_relative,w_0\.21\/fl_layer_apply,fl_relative,g_south_east,x_0\.015,y_0\/q_92,f_jpg$/);
    assert.match(jpgTransforms.thumbnailTransform, /w_640,c_limit,q_auto,f_auto$/);

    const pngTransforms = buildCloudinaryWatermarkTransforms({
      watermarkPublicId: 'eventframe/branding/deven-jha-watermark',
      preservePng: true,
    });
    assert.match(pngTransforms.fullResTransform, /f_png$/);
  });

  it('applies watermark to existing & new photos via Cloudinary explicit, prevents duplicate watermarking, supports retry, and preserves original imageUrl + event isolation', async () => {
    const prevKey = config.cloudinaryApiKey;
    const prevSecret = config.cloudinaryApiSecret;
    const prevEmails = [...config.adminEmails];
    config.cloudinaryApiKey = 'test_api_key';
    config.cloudinaryApiSecret = 'test_api_secret';
    config.adminEmails = ['eventframe@jantalive.in'];

    const selfie = makeDescriptor(0);
    const closeVec = makeDescriptor(0.01);

    const { db, store } = createInMemoryDb({
      registrations: {
        reg_1: { eventId: 'evt_1', consent: true },
      },
      photos: {
        photo_existing_1: {
          eventId: 'evt_1',
          cloudinaryPublicId: 'eventframe/events/evt_1/p1',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_1/p1.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/w_640,c_limit,q_auto,f_auto/v1/eventframe/events/evt_1/p1.jpg',
          fileName: 'p1.jpg',
          processingStatus: 'completed',
          faceCount: 1,
        },
        photo_existing_2_fail_once: {
          eventId: 'evt_1',
          cloudinaryPublicId: 'eventframe/events/evt_1/p2',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_1/p2.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/w_640,c_limit,q_auto,f_auto/v1/eventframe/events/evt_1/p2.jpg',
          fileName: 'p2.jpg',
          processingStatus: 'completed',
          faceCount: 0,
        },
        photo_other_event: {
          eventId: 'evt_2',
          cloudinaryPublicId: 'eventframe/events/evt_2/p3',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_2/p3.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/w_640,c_limit,q_auto,f_auto/v1/eventframe/events/evt_2/p3.jpg',
          fileName: 'p3.jpg',
          processingStatus: 'completed',
          faceCount: 1,
        },
      },
      photoDescriptors: [
        {
          photoId: 'photo_existing_1',
          eventId: 'evt_1',
          cloudinaryPublicId: 'eventframe/events/evt_1/p1',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_1/p1.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/w_640,c_limit,q_auto,f_auto/v1/eventframe/events/evt_1/p1.jpg',
          fileName: 'p1.jpg',
          descriptor: closeVec,
        },
        {
          photoId: 'photo_other_event',
          eventId: 'evt_2',
          cloudinaryPublicId: 'eventframe/events/evt_2/p3',
          imageUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_2/p3.jpg',
          thumbnailUrl: 'https://res.cloudinary.com/nsuoczn1/image/upload/w_640,c_limit,q_auto,f_auto/v1/eventframe/events/evt_2/p3.jpg',
          fileName: 'p3.jpg',
          descriptor: selfie,
        },
      ],
    });

    let explicitCalls = [];
    let failP2Once = true;

    const app = createApp({
      getDbFn: () => db,
      serverTimestampFn: () => 'SERVER_TS',
      getAuthFn: () => ({
        async verifyIdToken(token) {
          if (token === 'admin-token') {
            return { uid: 'uid_admin', email: 'eventframe@jantalive.in' };
          }
          throw new Error('Unauthorized');
        },
      }),
      fetchFn: async (url, options) => {
        if (url.endsWith('/image/upload')) {
          return {
            ok: true,
            status: 200,
            async json() {
              return {
                public_id: config.watermarkPublicId,
                secure_url: `https://res.cloudinary.com/nsuoczn1/image/upload/v1/${config.watermarkPublicId}.png`,
              };
            },
          };
        }
        if (url.endsWith('/image/explicit')) {
          const params = Object.fromEntries(new URLSearchParams(options.body.toString()));
          explicitCalls.push(params.public_id);
          if (failP2Once && params.public_id.endsWith('/p2')) {
            failP2Once = false;
            return {
              ok: false,
              status: 500,
              async json() {
                return { error: { message: 'Temporary Cloudinary transform timeout' } };
              },
            };
          }
          const baseName = params.public_id.split('/').pop();
          return {
            ok: true,
            status: 200,
            async json() {
              return {
                eager: [
                  {
                    secure_url: `https://res.cloudinary.com/nsuoczn1/image/upload/wm/${baseName}.jpg`,
                  },
                  {
                    secure_url: `https://res.cloudinary.com/nsuoczn1/image/upload/wm_thumb/${baseName}.jpg`,
                  },
                ],
              };
            },
          };
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      },
    });

    try {
      await withServer(app, async (baseUrl) => {
        // 1. Unauthenticated caller blocked
        const noAuth = await fetch(`${baseUrl}/admin/watermark/apply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photoId: 'photo_existing_1' }),
        });
        assert.equal(noAuth.status, 401);

        // 2. Apply watermark to photo_existing_1
        const applyRes = await fetch(`${baseUrl}/admin/watermark/apply`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({ photoId: 'photo_existing_1' }),
        });
        assert.equal(applyRes.status, 200);
        const applyBody = await applyRes.json();
        assert.equal(applyBody.skipped, false);
        assert.equal(
          applyBody.watermarkedUrl,
          'https://res.cloudinary.com/nsuoczn1/image/upload/wm/p1.jpg'
        );

        // Original imageUrl & face descriptor remain completely intact!
        const storedP1 = store.photos.get('photo_existing_1');
        assert.equal(
          storedP1.imageUrl,
          'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_1/p1.jpg'
        );
        assert.equal(
          storedP1.watermarkedUrl,
          'https://res.cloudinary.com/nsuoczn1/image/upload/wm/p1.jpg'
        );
        assert.deepEqual(store.photoDescriptors[0].data.descriptor, closeVec);

        // 3. Calling apply again on already-watermarked photo must skip (no duplicate watermarking!)
        const countBeforeDuplicate = explicitCalls.length;
        const dupRes = await fetch(`${baseUrl}/admin/watermark/apply`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({ photoId: 'photo_existing_1' }),
        });
        assert.equal(dupRes.status, 200);
        const dupBody = await dupRes.json();
        assert.equal(dupBody.skipped, true);
        assert.equal(explicitCalls.length, countBeforeDuplicate);

        // 4. Batch backfill scoped to evt_1: skips p1, fails p2 on first attempt and marks 'failed'
        const backfill1 = await fetch(`${baseUrl}/admin/watermark/backfill`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({ eventId: 'evt_1', batchSize: 10 }),
        });
        assert.equal(backfill1.status, 200);
        const bfBody1 = await backfill1.json();
        assert.equal(bfBody1.skippedAlreadyWatermarked, 1);
        assert.equal(bfBody1.failedCount, 1);
        assert.equal(store.photos.get('photo_existing_2_fail_once').watermarkStatus, 'failed');
        // evt_2 photo remains untouched during evt_1 backfill
        assert.equal(store.photos.get('photo_other_event').watermarkStatus, undefined);

        // 5. Retry failed p2 succeeds cleanly on retry
        const backfillRetry = await fetch(`${baseUrl}/admin/watermark/backfill`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({ eventId: 'evt_1', batchSize: 10, includeFailed: true }),
        });
        assert.equal(backfillRetry.status, 200);
        const bfBody2 = await backfillRetry.json();
        assert.equal(bfBody2.completedCount, 1);
        assert.equal(bfBody2.failedCount, 0);
        assert.equal(
          store.photos.get('photo_existing_2_fail_once').watermarkStatus,
          'completed'
        );

        // 6. Attendee face matching still matches against original descriptors & serves watermarked URLs strictly isolated to evt_1
        const matchRes = await fetch(`${baseUrl}/matchAttendeePhotos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            registrationId: 'reg_1',
            eventId: 'evt_1',
            selfieDescriptor: selfie,
            threshold: 0.52,
          }),
        });
        assert.equal(matchRes.status, 200);
        const matchBody = await matchRes.json();
        assert.equal(matchBody.matches.length, 1);
        assert.equal(matchBody.matches[0].photoId, 'photo_existing_1');
        assert.equal(
          matchBody.matches[0].imageUrl,
          'https://res.cloudinary.com/nsuoczn1/image/upload/wm/p1.jpg'
        );
        assert.equal(
          matchBody.matches[0].thumbnailUrl,
          'https://res.cloudinary.com/nsuoczn1/image/upload/wm_thumb/p1.jpg'
        );
        assert.equal(matchBody.matches[0].isWatermarked, true);
      });
    } finally {
      config.cloudinaryApiKey = prevKey;
      config.cloudinaryApiSecret = prevSecret;
      config.adminEmails = prevEmails;
    }
  });

  it('fetches all Cloudinary images across next_cursor pages (>500), detects linked EventFrame photos, protects linked photos by default, chunk-deletes safely, preserves events/downloads, and logs audit history', async () => {
    const prevKey = config.cloudinaryApiKey;
    const prevSecret = config.cloudinaryApiSecret;
    const prevEmails = [...config.adminEmails];
    config.cloudinaryApiKey = 'test_api_key';
    config.cloudinaryApiSecret = 'test_secret_never_exposed';
    config.adminEmails = ['eventframe@jantalive.in'];
    invalidateCloudinaryLibraryCache();

    // Generate 510 Cloudinary assets across 2 pages (500 + 10) to prove next_cursor never stops at 100 or 500
    const page1Assets = Array.from({ length: 500 }, (_, i) => ({
      asset_id: `asset_${i}`,
      public_id: i === 0 ? 'eventframe/events/evt_1/linked_p1' : `misc/unused/img_${i}`,
      format: 'jpg',
      width: 1200,
      height: 800,
      bytes: 204800,
      created_at: new Date(Date.UTC(2026, 11, 1, 12, 0, 500 - i)).toISOString(),
      url: `http://res.cloudinary.com/nsuoczn1/image/upload/v1/misc/unused/img_${i}.jpg`,
      secure_url:
        i === 0
          ? 'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_1/linked_p1.jpg'
          : `https://res.cloudinary.com/nsuoczn1/image/upload/v1/misc/unused/img_${i}.jpg`,
    }));

    const page2Assets = Array.from({ length: 10 }, (_, j) => ({
      asset_id: `asset_${500 + j}`,
      public_id: j === 0 ? 'legacy/by_url_match' : `archive/old_${j}`,
      format: 'png',
      width: 800,
      height: 800,
      bytes: 102400,
      created_at: new Date(Date.UTC(2026, 10, 1, 12, 0, j)).toISOString(),
      url: `http://res.cloudinary.com/nsuoczn1/image/upload/v1/archive/old_${j}.png`,
      secure_url:
        j === 0
          ? 'https://res.cloudinary.com/nsuoczn1/image/upload/v99/legacy/by_url_match.png'
          : `https://res.cloudinary.com/nsuoczn1/image/upload/v1/archive/old_${j}.png`,
    }));

    const { db, store } = createInMemoryDb({
      events: {
        evt_1: { title: 'Iconic Gala Night' },
      },
      registrations: {
        reg_keep: { eventId: 'evt_1', fullName: 'Keep Me', consent: true },
      },
      photos: {
        fs_photo_1: {
          eventId: 'evt_1',
          cloudinaryPublicId: 'eventframe/events/evt_1/linked_p1',
          imageUrl:
            'https://res.cloudinary.com/nsuoczn1/image/upload/v1/eventframe/events/evt_1/linked_p1.jpg',
          fileName: 'linked_p1.jpg',
        },
        fs_photo_2: {
          eventId: 'evt_1',
          cloudinaryPublicId: 'different_id_url_fallback',
          imageUrl:
            'https://res.cloudinary.com/nsuoczn1/image/upload/v123/legacy/by_url_match.png',
          fileName: 'by_url_match.png',
        },
      },
      photoDescriptors: [
        { photoId: 'fs_photo_1', eventId: 'evt_1', descriptor: makeDescriptor(0.1) },
      ],
    });
    store.downloadLogs.push({ id: 'dl_keep', registrationId: 'reg_keep', eventId: 'evt_1', downloadCount: 2 });

    const listCalls = [];
    const deleteCalls = [];

    const app = createApp({
      getDbFn: () => db,
      serverTimestampFn: () => '2026-12-23T10:00:00.000Z',
      getAuthFn: () => ({
        async verifyIdToken(token) {
          if (token === 'admin-token') {
            return { uid: 'uid_admin', email: 'eventframe@jantalive.in' };
          }
          throw new Error('Unauthorized');
        },
      }),
      fetchFn: async (url, options = {}) => {
        if (options.method === 'GET' && url.includes('/resources/image/upload')) {
          listCalls.push(url);
          const u = new URL(url);
          const cursor = u.searchParams.get('next_cursor');
          if (!cursor) {
            return {
              ok: true,
              status: 200,
              async json() {
                return { resources: page1Assets, next_cursor: 'cursor_page_2' };
              },
            };
          }
          return {
            ok: true,
            status: 200,
            async json() {
              return { resources: page2Assets };
            },
          };
        }

        if (options.method === 'DELETE' && url.includes('/resources/image/upload')) {
          const u = new URL(url);
          const publicIds = u.searchParams.getAll('public_ids[]');
          deleteCalls.push(publicIds);
          const deleted = {};
          for (const pid of publicIds) {
            deleted[pid] = pid === 'misc/unused/img_30' ? 'not_found' : 'deleted';
          }
          return {
            ok: true,
            status: 200,
            async json() {
              return { deleted };
            },
          };
        }

        throw new Error(`Unexpected fetch ${options.method} ${url}`);
      },
    });

    try {
      await withServer(app, async (baseUrl) => {
        // 1. Unauthenticated blocked
        const noAuth = await fetch(`${baseUrl}/admin/cloudinary/media`);
        assert.equal(noAuth.status, 401);

        // 2. Fetch all 510 assets across next_cursor pages & verify linked vs unlinked counts
        const listRes = await fetch(
          `${baseUrl}/admin/cloudinary/media?page=1&pageSize=20&sort=oldest`,
          {
            headers: { Authorization: 'Bearer admin-token' },
          }
        );
        assert.equal(listRes.status, 200);
        const listBody = await listRes.json();
        assert.equal(listCalls.length, 2); // Retrieved both pages via next_cursor
        assert.equal(listBody.totalCount, 510);
        assert.equal(listBody.linkedCount, 2); // linked_p1 + legacy/by_url_match
        assert.equal(listBody.unlinkedCount, 508);
        assert.equal(listBody.items.length, 20);
        assert.doesNotMatch(JSON.stringify(listBody), /test_secret_never_exposed/);

        // Subsequent cached query should NOT hit Cloudinary Admin API again
        const cachedFilter = await fetch(
          `${baseUrl}/admin/cloudinary/media?linkFilter=linked`,
          {
            headers: { Authorization: 'Bearer admin-token' },
          }
        );
        assert.equal(cachedFilter.status, 200);
        const linkedBody = await cachedFilter.json();
        assert.equal(listCalls.length, 2);
        assert.equal(linkedBody.filteredCount, 2);
        assert.equal(linkedBody.items[0].linkedEventName, 'Iconic Gala Night');

        // 3. Reject missing DELETE confirmation text
        const badConfirm = await fetch(`${baseUrl}/admin/cloudinary/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({
            assets: [{ publicId: 'misc/unused/img_1' }],
            confirmText: 'WRONG',
          }),
        });
        assert.equal(badConfirm.status, 400);

        // 4. Linked event photos MUST be blocked by default
        const blockedLinked = await fetch(`${baseUrl}/admin/cloudinary/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({
            assets: [
              { publicId: 'eventframe/events/evt_1/linked_p1' },
              { publicId: 'misc/unused/img_1' },
            ],
            confirmText: 'DELETE',
            allowLinkedDeletion: false,
          }),
        });
        assert.equal(blockedLinked.status, 403);
        const blockedBody = await blockedLinked.json();
        assert.equal(blockedBody.linkedAssets.length, 1);
        assert.equal(deleteCalls.length, 0);

        // 5. Bulk delete 30 unlinked items (tests chunking: 25 + 5 = 2 calls)
        const unlinked30 = Array.from({ length: 30 }, (_, idx) => ({
          publicId: `misc/unused/img_${idx + 1}`,
          assetId: `asset_${idx + 1}`,
          fileName: `img_${idx + 1}.jpg`,
        }));
        const bulkRes = await fetch(`${baseUrl}/admin/cloudinary/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({
            assets: unlinked30,
            confirmText: 'DELETE',
            allowLinkedDeletion: false,
          }),
        });
        assert.equal(bulkRes.status, 200);
        const bulkBody = await bulkRes.json();
        assert.equal(deleteCalls.length, 2);
        assert.equal(bulkBody.deletedCount, 29);
        assert.equal(bulkBody.notFoundCount, 1);
        assert.equal(bulkBody.firestorePhotosRemoved, 0);

        // 6. Explicit confirmation allows deleting linked event photo & cleans up Firestore photo + descriptors ONLY
        const delLinked = await fetch(`${baseUrl}/admin/cloudinary/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer admin-token',
          },
          body: JSON.stringify({
            assets: [
              {
                publicId: 'eventframe/events/evt_1/linked_p1',
                assetId: 'asset_0',
                fileName: 'linked_p1.jpg',
              },
            ],
            confirmText: 'DELETE',
            allowLinkedDeletion: true,
          }),
        });
        assert.equal(delLinked.status, 200);
        const delLinkedBody = await delLinked.json();
        assert.equal(delLinkedBody.deletedCount, 1);
        assert.equal(delLinkedBody.firestorePhotosRemoved, 1);

        // Event, registration, downloadLogs preserved; fs_photo_1 & its descriptor removed
        assert.equal(store.photos.has('fs_photo_1'), false);
        assert.equal(store.photoDescriptors.length, 0);
        assert.equal(store.events.has('evt_1'), true);
        assert.equal(store.registrations.has('reg_keep'), true);
        assert.equal(store.downloadLogs.length, 1);

        // 7. Audit logs recorded & fetchable
        const auditRes = await fetch(`${baseUrl}/admin/cloudinary/audit-logs?limit=50`, {
          headers: { Authorization: 'Bearer admin-token' },
        });
        assert.equal(auditRes.status, 200);
        const auditBody = await auditRes.json();
        assert.equal(auditBody.items.length, 31);
        assert.equal(auditBody.items[0].publicId, 'eventframe/events/evt_1/linked_p1');
        assert.equal(auditBody.items[0].linkedToEvent, true);
        assert.equal(auditBody.items[0].adminEmail, 'eventframe@jantalive.in');
      });
    } finally {
      invalidateCloudinaryLibraryCache();
      config.cloudinaryApiKey = prevKey;
      config.cloudinaryApiSecret = prevSecret;
      config.adminEmails = prevEmails;
    }
  });
});
