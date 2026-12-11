# Drive Android GPS and notifications

The native Driver app is built as package `com.nakshatra.drive`. The GitHub Actions APK is a **debug compile artifact**, not a production-signed release.

## Firebase Android app setup

1. Select the intended Firebase project and register an Android app with package name `com.nakshatra.drive`.
2. Download that app's `google-services.json` and place it at `apps/driver/android/app/google-services.json`. Keep this project-specific file out of public Git history.
3. Enable Email/Password Authentication, Cloud Firestore, Cloud Functions and Firebase Cloud Messaging.
4. In Firebase Console > App Check, register the Android app and configure Play Integrity for release builds.
5. For local debug builds, the app installs the Firebase App Check debug provider. Run the app once, copy the debug token from Logcat, and register it for the Android app in Firebase Console > App Check > Apps. Never use a debug token in a release build.
6. Deploy the Cloud Functions and Firestore rules/indexes using the reviewed project ID (see the repository's production Firebase setup guide).
7. Build with JDK 17 or newer.

## Authentication and Owner provisioning

- Driver self-registration creates a pending profile. It does not grant Driver access.
- The Owner must activate the Driver using trusted Owner tooling. The backend assigns the `role: "driver"` custom claim.
- Provision the single Owner account separately with the `owner: true` custom claim using a trusted Admin SDK environment. Never set Owner claims from a client app.
- Sign in to the Owner console after the Owner claim is provisioned so it can register `ownerSettings/main` for notification routing.

## Notifications

- The app registers its FCM device token after Driver sign-in and after a new Driver access request is submitted.
- Token refreshes are registered by `DriveMessagingService`.
- On Android 13+, notification permission is requested separately from location permission.
- Foreground messages are displayed by `DriveMessagingService`; background notification payloads are handled by Android/Firebase.
- Production push delivery requires the real Firebase app configuration, deployed Cloud Functions and a real authenticated test device.

## Location behaviour and limitations

- Tracking starts only after the Driver signs in and explicitly enables location tracking from the visible app.
- The app uses a visible location foreground service and a persistent notification.
- Location updates are requested approximately every 30 seconds and sent to the App-Check-protected `submitDriverGps` callable.
- Location permission must be granted while the app is visible to start the service. Android may stop or restrict tracking after force-stop, permission revocation, battery restrictions, device shutdown or network loss.
- Reboot restart is best-effort and subject to Android background-start restrictions. The Driver may need to reopen Drive.
- Continuous 24/7 availability cannot be guaranteed by an Android app.

## CI build

The `Drive Android build` workflow creates a temporary placeholder `google-services.json`, runs `gradle assembleDebug`, and uploads a short-lived debug APK. This checks compilation only; the placeholder cannot authenticate to the production Firebase project or deliver real notifications.
