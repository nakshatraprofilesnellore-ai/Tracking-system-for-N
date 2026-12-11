# Production Firebase setup and go-live checklist

This guide intentionally contains no project IDs, API keys, service-account credentials or Owner account identifiers. Complete it in the Firebase Console and a trusted local/admin environment.

## 1. Create/select the Firebase project

1. Create or select the production Firebase project owned by Nakshatra Profiles.
2. Record its exact project ID locally. Confirm billing and Cloud Functions prerequisites for the chosen region.
3. Enable Google Analytics only if wanted; it is not required by this repository.
4. Do not put service-account JSON files, private keys or production environment files in this repository.

## 2. Register app clients

### Android Drive
- Register Android package `com.nakshatra.drive`.
- Download `google-services.json` into `apps/driver/android/app/`.
- Keep it out of public Git commits.
- Configure Play Integrity in Firebase App Check for the release app.
- For debug testing, install the debug App Check provider, capture the debug token from Logcat and register that token in Firebase Console. Debug tokens are secrets: use only in a controlled test environment.

### Web Owner and Driver
- Register the Owner and Driver web apps separately in the same Firebase project.
- Copy the values into each app's local environment file based on its `.env.example`.
- Configure the Owner web push VAPID public key as `VITE_FIREBASE_VAPID_KEY` only after enabling/configuring Firebase Cloud Messaging for the web app.
- Do not commit populated `.env.local` files.

## 3. Enable Firebase services

- Authentication: enable Email/Password.
- Firestore: create the production database in the intended region.
- Cloud Functions: confirm required billing/plan and region.
- Cloud Messaging: enabled for Android; configure Web Push certificates for Owner browser alerts.
- App Check: configure Android Play Integrity for release and register debug tokens only for debug builds.

## 4. Provision roles securely

- Create the one Owner user through a trusted admin process.
- Set the Owner custom claim `owner: true` using Firebase Admin SDK in a secure environment.
- Never allow Owner self-registration or client-side claim assignment.
- Driver sign-up creates a pending `drivers/{uid}` profile. Owner approval must assign `role: "driver"` and set the profile status to active through the trusted backend.
- Sign in to the Owner console after the claim is set so it can register `ownerSettings/main` for notification routing.
- Do not share Owner credentials or Admin SDK credentials with Drivers.

## 5. Validate and deploy

Install Firebase CLI in a trusted local environment and authenticate as the project administrator. From the repository root:

```sh
npm --prefix functions install
npm --prefix functions test
npm --prefix functions run lint
firebase login
firebase use --add
firebase deploy --only functions,firestore:rules,firestore:indexes
```

At `firebase use --add`, select the exact production project and verify it before deploying. Never deploy to an assumed/default project.

Before production, run Firebase Emulator Suite tests for:
- unauthenticated users denied;
- Drivers cannot read other Drivers' GPS before Owner approval;
- only Owner can approve/reject/revoke location-share grants;
- current snapshot shares do not expose continuing GPS reads;
- live shares stop at expiry, revocation or source Driver deactivation;
- Driver access disabled by Owner blocks GPS submissions;
- notification documents are visible only to their recipient.

## 6. Real-device acceptance checks

Use one Owner account and at least two test Driver accounts on physical Android devices.

- Verify Owner login and Owner-only navigation.
- Register Driver A and Driver B; confirm both remain pending until Owner activation.
- Activate each Driver and verify GPS uploads appear only for the Owner and the Driver themselves.
- Request current and live location sharing from Driver A to Driver B. Confirm no location is visible before Owner approval.
- Approve, reject and revoke requests from Owner; verify expiry and notifications.
- Test Android 13+ notification permission allow/deny paths.
- Test foreground tracking, app backgrounding, screen lock, battery saver, network loss/recovery and device restart.
- Confirm a forced-stop or denied permission is reported as unavailable/stale, not as live.
- Verify push notification delivery on a real configured Firebase project.

## 7. Release gates

Do not call the system production-ready until Firebase services are deployed, Firestore rules/indexes are live, Owner claims are provisioned, App Check is enforced with the production provider, web push is configured, emulator security tests pass and real-device acceptance checks are recorded. Android CI debug APK success alone is not a production release.
