# EventFrame Standalone Backend (HostingRaja cPanel)

Production-ready CommonJS Node.js/Express backend for **EventFrame**, designed for HostingRaja cPanel (`Node.js 22.23.5` / Phusion Passenger) without requiring Firebase Blaze / Cloud Functions.

## Architecture & API Contract

| Method & Path | Access | Request Body / Headers | Response |
| :--- | :--- | :--- | :--- |
| `GET /health` | Public | — | `{ success, service, nodeVersion, environment, firebaseReady, uptimeSeconds }` |
| `POST /matchAttendeePhotos` | Registered & Consented Attendee | `{ registrationId, eventId, selfieDescriptor (128 numbers), selfieUrl?, threshold? }` | `{ matches, thresholdUsed, matchResultId }` |
| `POST /recordAttendeeDownload` | Registered Attendee | `{ registrationId, eventId, downloadedPhotoIds: string[] }` | `{ ok: true }` |
| `POST /deleteCloudinaryPhoto` | Admin Only | Header `Authorization: Bearer <firebaseIdToken>`, Body `{ publicId }` | Cloudinary `/image/destroy` response (`{ result: "ok" }`, etc.) |

---

## Directory Structure

```text
hosting-backend/
├── app.js                               # cPanel startup entrypoint (listens on process.env.PORT)
├── package.json
├── .env.example
├── .gitignore
├── README.md
├── src/
│   ├── app.js                           # Express app factory with dependency injection
│   ├── config/
│   │   ├── env.js                       # Environment & defaults loader
│   │   └── firebaseAdmin.js             # Firebase Admin SDK initializer (safe startup)
│   ├── middleware/
│   │   ├── authMiddleware.js            # Firebase ID token + admin verification
│   │   ├── corsConfig.js                # Strict CORS allowlist
│   │   └── errorHandler.js              # Safe request logging, timeout, 404 & error handlers
│   ├── routes/
│   │   ├── healthRoutes.js
│   │   ├── matchingRoutes.js
│   │   └── cloudinaryRoutes.js
│   └── services/
│       ├── matchingService.js           # Euclidean distance, event scoping, Firestore persistence
│       └── cloudinaryService.js         # SHA-1 signed Cloudinary image/destroy
└── tests/
    └── backend.test.js                  # Automated API & unit tests (node --test)
```

---

## Environment Variables

Copy `.env.example` to `.env` (or configure directly in HostingRaja cPanel **Setup Node.js App** environment variables):

| Variable | Required | Notes |
| :--- | :--- | :--- |
| `PORT` | Managed by cPanel | Automatically injected by cPanel Passenger (`3000` default locally). |
| `NODE_ENV` | Recommended | `production` |
| `CORS_ALLOWED_ORIGINS` | Optional | Defaults include `https://eventframe.jantalive.in`, `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`. Add comma-separated origins to extend. |
| `FIREBASE_PROJECT_ID` | Yes | `eventframe-e853f` |
| `GOOGLE_APPLICATION_CREDENTIALS` | One Firebase Admin method required | **Recommended on cPanel:** upload service account JSON outside `public_html`, e.g. `/home/devenjha/secrets/firebase-service-account.json`. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Alternative | Single-line JSON or base64-encoded service account JSON. |
| `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` | Alternative | Individual credential fields (`\n` escapes supported). |
| `ADMIN_EMAILS` / `ADMIN_UIDS` | Recommended | Comma-separated admin emails or UIDs. If omitted, any valid Firebase Auth user (or user with `admin: true` claim) passes, matching projects with public signup disabled. |
| `CLOUDINARY_CLOUD_NAME` | Yes | `nsuoczn1` |
| `CLOUDINARY_API_KEY` | Yes (for deletion) | Cloudinary API key (`948967893241685`) |
| `CLOUDINARY_API_SECRET` | Yes (for deletion) | **Backend only** — obtain from Cloudinary Dashboard -> Settings -> API Keys. Never expose in `VITE_*` variables. |
| `DEFAULT_MATCH_THRESHOLD` | Optional | Defaults to `0.52`. |
| `REQUEST_TIMEOUT_MS` | Optional | Defaults to `25000`. |

---

## Local Setup & Testing

```bash
cd hosting-backend
npm install
npm test
npm run diagnose:firebase
npm start
```

### Firebase Credential Diagnostic Script (`scripts/diagnose-firebase.js`)

Run locally or inside cPanel SSH / virtual environment to validate `GOOGLE_APPLICATION_CREDENTIALS`, file readability, JSON fields, and Firebase Admin initialization **without printing secrets**:

```bash
/home/devenjha/nodevenv/api-eventframe/22/bin/node /home/devenjha/api-eventframe/scripts/diagnose-firebase.js
```

### Admin Custom Claim (`admin: true`) Verification & Bootstrap

Notice: cPanel Terminal access is not required. Choose **Option A (Recommended)** whenever you have a local copy of your Firebase service account JSON:

- **Option A — Local CLI Verification & One-Time Bootstrap (Zero Server Attack Surface)**:
  ```bash
  # 1. Verify whether eventframe@jantalive.in already has custom claim { admin: true }
  GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json \
    FIREBASE_PROJECT_ID=eventframe-e853f \
    node scripts/bootstrap-admin-claim.js --email eventframe@jantalive.in --verify-only

  # 2. If missing, apply { admin: true } once
  GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json \
    FIREBASE_PROJECT_ID=eventframe-e853f \
    node scripts/bootstrap-admin-claim.js --email eventframe@jantalive.in --apply
  ```
- **Option B — Gated Temporary Endpoint (`POST /internal/bootstrap-admin-claim`, Disabled by Default)**:
  Only active when **both** `ADMIN_BOOTSTRAP_ENABLED=true` and a 32+ character `ADMIN_BOOTSTRAP_SECRET` are explicitly added to cPanel env vars (and `ADMIN_EMAILS` is configured). Requires a valid Firebase ID token for an `ADMIN_EMAILS` user **plus** matching `X-Bootstrap-Secret` header. Remove both temporary env vars and restart cPanel immediately after use.

### Automated Test Plan (`tests/backend.test.js`)

1. **Health check (`GET /health`)**: verifies `success: true`, `service`, `nodeVersion`, and `firebaseReady`.
2. **CORS enforcement**: verifies allowed preflight/requests for `https://eventframe.jantalive.in` and `http://localhost:5173`, and `403` rejection for unauthorized origins.
3. **Matching validation & security**: verifies `400` on malformed 128-D descriptors/threshold, and `403` when registration is missing, `consent !== true`, or `eventId` does not match.
4. **Euclidean distance & event isolation**: verifies exact Euclidean distance, multi-face deduplication per `photoId` (keeping minimum distance and face count), ascending distance sorting, confidence score calculation, exclusion of descriptors from other events, `matchResults` insertion, and `registrations` update.
5. **Download logging**: verifies payload validation, event/registration verification, and `downloadLogs` creation.
6. **Cloudinary signed deletion**: verifies `401` on missing Bearer token, `403` on invalid/non-admin token, `400` on missing `publicId`, and valid SHA-1 signature sent to Cloudinary `image/destroy`.

---

## HostingRaja cPanel Deployment Steps

1. Upload the contents of `hosting-backend/` (excluding `node_modules` and local `.env`) into `/home/devenjha/api-eventframe`.
2. Upload your Firebase Admin service account JSON (generated in Firebase Console -> Project Settings -> Service accounts -> Generate new private key for `eventframe-e853f`) to a private directory outside `public_html`, e.g. `/home/devenjha/secrets/firebase-service-account.json` (permissions `600`).
3. In cPanel **Setup Node.js App**:
   - **Node.js version**: `22.23.5`
   - **Application mode**: `Production`
   - **Application root**: `/home/devenjha/api-eventframe`
   - **Application URL**: `a.jantalive.in`
   - **Application startup file**: `app.js`
   - Click **Run NPM Install**.
   - Add environment variables (`NODE_ENV=production`, `FIREBASE_PROJECT_ID=eventframe-e853f`, `GOOGLE_APPLICATION_CREDENTIALS=/home/devenjha/secrets/firebase-service-account.json`, `CLOUDINARY_CLOUD_NAME=nsuoczn1`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ADMIN_EMAILS`).
   - Click **Restart**.
4. Verify live health endpoint:
   ```bash
   curl https://a.jantalive.in/health
   ```
   Confirm `"success": true` and `"firebaseReady": true`.

### Frontend Production Environment Variables (Vercel)

Set these in the frontend deployment environment (`.env.production` / Vercel Project Settings):

```env
VITE_MATCHING_BACKEND_URL=https://a.jantalive.in
VITE_CLOUDINARY_DELETE_ENDPOINT=https://a.jantalive.in/deleteCloudinaryPhoto
```
