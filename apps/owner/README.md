# Owner app Firebase setup

Create a local .env.local in apps/owner/ using the keys in .env.example and values from the Firebase project web-app configuration. Do not commit real credentials or service-account keys.

Enable Firebase Authentication Email/Password and Firestore. Provision the one authorised Owner account outside this app using trusted Firebase Admin tooling with the custom claim { owner: true }. There is intentionally no Owner self-registration.

The Owner app checks the custom claim after sign-in. Accounts without it cannot enter the privileged workspace. The Drivers screen reads drivers from Firestore and invokes the callable setDriverAccess for approval/disable actions. Firestore rules and deployed Cloud Functions must be published before live use.

Cloud Functions are configured for us-central1 by default; change VITE_FIREBASE_FUNCTIONS_REGION if the deployed region differs.

## Owner browser push notifications

To enable browser push alerts, open Firebase Console → Project settings → Cloud Messaging and configure a Web Push certificate key pair. Add the public key as `VITE_FIREBASE_VAPID_KEY` in the local `apps/owner/.env.local` file. Also ensure the Firebase Web app has the Messaging Sender ID configured in `.env.local`.

The Owner opens Notifications and selects **Enable browser alerts**. The browser must be served over HTTPS (localhost is allowed for development), and the Owner must grant notification permission. The app registers `public/firebase-messaging-sw.js` and stores the browser FCM token through the authenticated `registerDeviceToken` callable. Use **Disable browser alerts** to remove this browser token.

Do not commit `.env.local`, VAPID private keys, service-account credentials, or other secrets. The VAPID public key is intended for client configuration. Browser push delivery must be tested on the deployed HTTPS domain after Cloud Functions and Firebase Messaging are configured.
