# Cloud Functions

These callable functions are the trusted server layer for the two apps.

## Functions
- `registerOwnerSettings`: Owner-only; records the verified single Owner UID for notification routing.
- `listActiveDriversForSharing`: Driver-only; returns minimal names and UIDs for active Drivers, excluding the caller.
- `submitLocationShareRequest`: Driver-only; validates the recipient, records a pending request and alerts the Owner. It never creates a location grant.
- `approveLocationShare`: Owner-only; validates both active Drivers and creates a time-limited grant only after approval. `current` shares store a one-time GPS snapshot; `live` shares allow live GPS reads until expiry or revocation.
- `rejectLocationShare`: Owner-only; records rejection and notifies both Drivers.
- `revokeLocationShare`: Owner-only; revokes an approved grant immediately and notifies both Drivers.
- `completeTrip`: Owner-only; records trip completion and notifies the assigned driver.
- `submitDriverGps`: Driver-only callable endpoint with App Check enforcement and coordinate validation.
- `registerDeviceToken` / `unregisterDeviceToken`: authenticated-user callables that register or remove the caller's FCM token. Clients cannot write token documents directly. Invalid/unregistered tokens are cleaned up after FCM delivery attempts.

## Required Firebase setup
1. Configure Firebase Authentication and provision the single Owner custom claim `owner: true` from trusted Admin SDK tooling. Never set it from a client.
2. Provision Drivers with custom claim `role: "driver"` and an active `drivers/{uid}` profile.
3. Add the Owner UID as `ownerUid` custom claim to Driver tokens if the direct message rule is used.
4. The verified Owner console calls `registerOwnerSettings` to maintain `ownerSettings/main` with the authorised `ownerUid`; this routes new Driver and location-sharing requests to the single Owner. In-app notifications are stored in `userNotifications/{notificationId}`. The Android Drive app registers its FCM token through `registerDeviceToken`; tokens are private server-managed records in `deviceTokens/{uid}`.
5. Enable App Check for supported app clients.
6. Install dependencies with `npm --prefix functions install`.
7. Run `npm --prefix functions run lint`.
8. Deploy the updated backend and security configuration with `firebase deploy --only functions,firestore:rules,firestore:indexes` after reviewing the target Firebase project.
9. Test rules and callable functions in Firebase Emulator Suite before deploying to production.

## GPS semantics
The callable endpoint stores the server receipt time and validates coordinate bounds, accuracy, speed and heading. A production Android app must collect location using a visible Android foreground service with the required permissions and send updates while permitted. This callable endpoint alone does not provide background tracking, reboot recovery, offline buffering or guaranteed 24/7 operation.

## Important follow-up hardening
- Add per-driver rate limiting and replay protection to GPS ingestion.
- Add retry/backoff for transient FCM delivery failures and web push registration for the Owner browser console.
- Use a dedicated active-grant document per driver/recipient pair; current model permits one active grant per pair.
- Add automated emulator tests for Owner/Driver claims, denied pre-approval reads, expiry and revocation.
- Review the Firestore document field names against final client queries before deployment.

## Location-sharing security
- Driver requests contain requester, recipient, share type and a duration of 1–1440 minutes. The server derives requester identity from the authenticated token.
- The Owner must approve or reject every request. Driver clients cannot create or modify grants.
- `current` shares copy the latest GPS fix into the grant at approval time; they do not grant access to the source Driver's live GPS document.
- `live` shares permit reads of the source Driver's GPS document only while the grant is approved, unexpired, and the source Driver remains active.
- The recipient's Firestore grant query is backed by the composite indexes in `firestore.indexes.json`.
- Owner revocation changes the grant status immediately. The recipient's GPS read rule then denies access.
