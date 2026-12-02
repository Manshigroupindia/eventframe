import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  Auth,
} from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';

// Public Firebase Web SDK configuration for project `eventframe-e853f`.
// Reads Vite env vars first, with safe public client fallbacks if hosting env vars are unset.
const PUBLIC_FIREBASE_FALLBACK = {
  apiKey: 'AIzaSyCB5IOqE0E_8ADTXonylyD2Ud9fbAFNEiQ',
  authDomain: 'eventframe-e853f.firebaseapp.com',
  projectId: 'eventframe-e853f',
  storageBucket: 'eventframe-e853f.firebasestorage.app',
  messagingSenderId: '758027251740',
  appId: '1:758027251740:web:c95e19586778263959efd9',
  measurementId: 'G-BBBL33VRM5',
};

const readEnv = (value: string | undefined, fallback: string): string => {
  const trimmed = (value || '').trim();
  return trimmed.length > 0 ? trimmed : fallback;
};

const firebaseConfig = {
  apiKey: readEnv(import.meta.env.VITE_FIREBASE_API_KEY, PUBLIC_FIREBASE_FALLBACK.apiKey),
  authDomain: readEnv(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    PUBLIC_FIREBASE_FALLBACK.authDomain
  ),
  projectId: readEnv(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    PUBLIC_FIREBASE_FALLBACK.projectId
  ),
  storageBucket: readEnv(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    PUBLIC_FIREBASE_FALLBACK.storageBucket
  ),
  messagingSenderId: readEnv(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    PUBLIC_FIREBASE_FALLBACK.messagingSenderId
  ),
  appId: readEnv(import.meta.env.VITE_FIREBASE_APP_ID, PUBLIC_FIREBASE_FALLBACK.appId),
  measurementId: readEnv(
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    PUBLIC_FIREBASE_FALLBACK.measurementId
  ),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

export const firebaseApp: FirebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(firebaseApp);

setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors in restricted browser contexts
});

export const db: Firestore = getFirestore(firebaseApp);

let analyticsInstance: Analytics | null = null;

export const initFirebaseAnalytics = async (): Promise<Analytics | null> => {
  if (analyticsInstance) return analyticsInstance;
  if (!firebaseConfig.measurementId) return null;
  try {
    const supported = await isSupported();
    if (supported) {
      analyticsInstance = getAnalytics(firebaseApp);
      return analyticsInstance;
    }
  } catch {
    // Analytics not supported in this browser/environment
  }
  return null;
};

initFirebaseAnalytics();
