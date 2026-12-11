# Owner app Firebase setup

Create a local .env.local in apps/owner/ using the keys in .env.example and values from the Firebase project web-app configuration. Do not commit real credentials or service-account keys.

Enable Firebase Authentication Email/Password and Firestore. Provision the one authorised Owner account outside this app using trusted Firebase Admin tooling with the custom claim { owner: true }. There is intentionally no Owner self-registration.

The Owner app checks the custom claim after sign-in. Accounts without it cannot enter the privileged workspace. The Drivers screen reads drivers from Firestore and invokes the callable setDriverAccess for approval/disable actions. Firestore rules and deployed Cloud Functions must be published before live use.

Cloud Functions are configured for us-central1 by default; change VITE_FIREBASE_FUNCTIONS_REGION if the deployed region differs.
