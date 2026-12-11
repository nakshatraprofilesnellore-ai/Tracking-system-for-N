# Drive Android GPS foundation

This is an initial native Android foreground-location implementation. It is not yet a signed APK and has not been built or tested on a physical phone.

## Setup
1. Create a Firebase Android app with package name `com.nakshatra.drive`.
2. Place the matching Firebase `google-services.json` in `app/` (do not commit production secrets to a public repository).
3. Connect the existing Driver sign-in flow before distributing the app. The GPS service requires an authenticated Firebase user with the trusted `role: "driver"` claim and an active `drivers/{uid}` record.
4. Build with Android Studio / Gradle using JDK 17 or newer.
5. Test fine/coarse permission, notification permission, background access, screen-off operation, network loss and revocation on supported Android versions.

## Behaviour and limitations
- Driver starts tracking from the visible app after granting Android permissions.
- A persistent notification identifies the location service; tracking is not hidden.
- Location updates are requested approximately every 30 seconds and sent to the `submitDriverGps` callable function.
- The service uses Android foreground-service location type and must comply with Android runtime permission rules.
- This starter does not yet implement durable offline queue/retry, remote Owner stop/revoke controls, device-token registration, battery-optimisation guidance, GPS stale-state reconciliation or trip detection.
- Android may stop tracking if the user force-stops the app, disables location, revokes permission, powers off the phone, or restrictive battery policies apply.
- Reboot restart is best-effort only. Newer Android versions restrict starting location foreground services from the background; the app must not bypass those restrictions and may require the Driver to reopen Drive.
- Continuous 24/7 availability cannot be guaranteed by an app.
