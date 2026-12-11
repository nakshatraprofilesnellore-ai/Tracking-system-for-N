# Nakshatra Profiles — Vehicle Tracking & Delivery Management

This repository contains the working foundations for the Nakshatra Profiles TR System (Owner) and Drive (Driver) applications.

## Products
- `apps/owner/`: Owner web console.
- `apps/driver/`: Driver web app.
- `apps/driver/android/`: Native Android Driver app.
- `functions/`: Firebase Cloud Functions backend.
- `firebase/firestore.rules` and `firestore.indexes.json`: Firestore access policy and indexes.
- `theme-studio/`: Theme Studio foundation.

The Owner is the single privileged administrator. Driver access, assignments, announcements, trip completion and driver-to-driver location sharing approvals are Owner-controlled.

## Current verified build status

The Drive Android debug APK successfully compiled in GitHub Actions on 11 December 2026. The workflow uses a temporary placeholder Firebase configuration and is a compile check only. It is not a production-connected or signed release APK.

[View the successful Android build](https://github.com/nakshatraprofilesnellore-ai/Tracking-system-for-N/actions/runs/48753729030).

## Firebase production setup

Follow [docs/production-firebase-setup.md](docs/production-firebase-setup.md) before connecting a real project. Do not commit production service-account keys, Android `google-services.json`, web secrets or private credentials.

The backend is not deployed by repository CI. A Firebase project, billing/plan eligibility, Auth providers, Firestore, App Check, Owner custom claim and production web/Android app configuration must be set up and tested before live use.

## Android Drive

See [Android setup and runtime notes](apps/driver/android/README.md). JDK 17 is required. Debug builds use the App Check debug provider; release builds use Play Integrity. Debug tokens must be registered only in the Firebase Console and must never be shipped in a release build.

## Cloud Functions checks

From the repository root:

```sh
cd functions
npm install
npm test
npm run lint
```

## Security and operational limitations

- Client apps cannot grant themselves Owner or active Driver permissions.
- Driver-to-driver location sharing is unavailable until the Owner approves a request.
- Android location tracking depends on runtime permissions, OS policy, battery settings, network and device availability. No uninterrupted 24/7 tracking guarantee is made.
- CI builds do not replace Firebase Emulator Suite tests, production deployment review or real-device validation.
