# Cloud Functions

These callable functions are the trusted server layer for the two apps.

## Functions
- `approveLocationShare`: Owner-only; validates both active drivers and creates a time-limited grant only after approval.
- `rejectLocationShare`: Owner-only; records rejection and notifies the recipient.
- `revokeLocationShare`: Owner-only; revokes an approved grant immediately.
- `completeTrip`: Owner-only; records trip completion and notifies the assigned driver.
- `submitDriverGps`: Driver-only callable endpoint with App Check enforcement and coordinate validation.

## Required Firebase setup
1. Configure Firebase Authentication and provision the single Owner custom claim `owner: true` from trusted Admin SDK tooling. Never set it from a client.
2. Provision Drivers with custom claim `role: "driver"` and an active `drivers/{uid}` profile.
3. Add the Owner UID as `ownerUid` custom claim to Driver tokens if the direct message rule is used.
4. Register FCM tokens in `deviceTokens/{uid}.tokens` through an authenticated, validated token-registration endpoint.
5. Enable App Check for supported app clients.
6. Install dependencies with `npm --prefix functions install`.
7. Run `npm --prefix functions run lint`.
8. Test rules and callable functions in Firebase Emulator Suite before deploying.

## GPS semantics
The callable endpoint stores the server receipt time and validates coordinate bounds, accuracy, speed and heading. A production Android app must collect location using a visible Android foreground service with the required permissions and send updates while permitted. This callable endpoint alone does not provide background tracking, reboot recovery, offline buffering or guaranteed 24/7 operation.

## Important follow-up hardening
- Add per-driver rate limiting and replay protection to GPS ingestion.
- Add FCM token registration/removal and notification delivery retry handling.
- Use a dedicated active-grant document per driver/recipient pair; current model permits one active grant per pair.
- Add automated emulator tests for Owner/Driver claims, denied pre-approval reads, expiry and revocation.
- Review the Firestore document field names against final client queries before deployment.
