# Drive Android GPS and notifications

This is the native Android Driver app foundation. The repository CI workflow assembles a debug APK using a temporary CI-only Firebase configuration. That build verifies Android compilation; it does not connect to the production Firebase project or verify live push delivery.

## Setup
1. Create a Firebase Android app with package name `com.nakshatra.drive`.
2. Place the matching production `google-services.json` in `app/`. Do not commit production Firebase configuration or keys to this public repository.
3. Enable Firebase Authentication, Cloud Functions and Firebase Cloud Messaging in the project.
4. Deploy the repository's Cloud Functions, including `registerDriverProfile`, `registerDeviceToken` and `submitDriverGps`.
5. Build with Android Studio / Gradle using JDK 17 or newer.
6. Sign in with an approved Driver account. Grant notification permission separately using **Enable notifications**, and grant location permissions separately using **Enable location tracking**.

## Notifications
- The app registers its FCM device token after Driver sign-in and after a new Driver access request is submitted.
- Token refreshes are registered by `DriveMessagingService`.
- Notification permission is separate from location permission. On Android 13 and newer, the Driver must grant notification permission before system notifications can be shown.
- Foreground data/notification messages are displayed by `DriveMessagingService`; background notification display is handled by Android/Firebase when the message contains a notification payload.
- Production push delivery requires the real Firebase app configuration, deployed Cloud Functions and an authenticated test device. The CI placeholder configuration cannot receive real messages.

## Location behaviour and limitations
- Driver starts tracking from the visible app after granting Android permissions.
- A persistent notification identifies the location service; tracking is not hidden.
- Location updates are requested approximately every 30 seconds and sent to the `submitDriverGps` callable function.
- The service uses Android foreground-service location type and must comply with Android runtime permission rules.
- Reboot restart is best-effort only. Newer Android versions restrict starting location foreground services from the background; the Driver may need to reopen Drive.
- Android may stop tracking if the user force-stops the app, disables location, revokes permission, powers off the phone, or restrictive battery policies apply. Continuous 24/7 availability cannot be guaranteed.

## CI build
The `Drive Android build` GitHub Actions workflow runs on Android source changes and can also be started manually. It creates a temporary placeholder `google-services.json`, runs `gradle assembleDebug`, and uploads a short-lived debug APK artifact. This is a compile check only; it is not a production-signed APK.
