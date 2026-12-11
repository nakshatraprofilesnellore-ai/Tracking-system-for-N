import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};
export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
const app = firebaseConfigured ? (getApps()[0] || initializeApp(config)) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const functions = app ? getFunctions(app, import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || 'us-central1') : null;

export async function enableOwnerWebPush() {
  if (!app || !functions) throw new Error('Firebase is not configured.');
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support web push notifications.');
  }
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error('Add VITE_FIREBASE_VAPID_KEY from Firebase Cloud Messaging Web Push certificates.');
  const { isSupported, getMessaging, getToken } = await import('firebase/messaging');
  if (!(await isSupported())) throw new Error('Firebase Messaging is not supported in this browser.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Browser notification permission was not granted.');
  const params = new URLSearchParams({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId,
    messagingSenderId: config.messagingSenderId || '',
  });
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js?' + params.toString());
  const messaging = getMessaging(app);
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error('Firebase did not return a browser notification token.');
  await httpsCallable(functions, 'registerDeviceToken')({ token, platform: 'web' });
  return true;
}

export async function disableOwnerWebPush() {
  if (!app || !functions) throw new Error('Firebase is not configured.');
  const { isSupported, getMessaging, getToken, deleteToken } = await import('firebase/messaging');
  if (!(await isSupported())) return false;
  const params = new URLSearchParams({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId,
    messagingSenderId: config.messagingSenderId || '',
  });
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js?' + params.toString());
  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration
  });
  if (!token) return false;
  await httpsCallable(functions, 'unregisterDeviceToken')({ token });
  await deleteToken(messaging);
  return true;
}
