# Firebase data and security contract

These Firestore rules are a **starter security baseline**, not a deployed configuration. Review them against the final document schemas and test with the Firebase Emulator before deployment. Production writes for GPS ingestion, Owner approval, trip completion and audit logging should pass through trusted Cloud Functions or another authenticated server.

## Identity
- Owner: Firebase Auth identity with a server-issued custom claim `owner: true`. Only one configured Owner identity is intended. Never let a client set this claim.
- Driver: custom claim `role: "driver"`; an active `drivers/{uid}` profile is also required.
- Driver account creation, activation, deactivation and role claims are Owner/server controlled.
- Driver messages are addressed only to the Owner UID supplied in the trusted `ownerUid` token claim.

## Collections
| Collection | Purpose | Client write policy |
|---|---|---|
| `drivers/{uid}` | Driver profile, status and assignment metadata | Owner only |
| `vehicles/{vehicleId}` | Vehicle details and assigned driver UID | Owner only |
| `deliveries/{id}` | Delivery assignments and status | Owner; assigned driver may update limited delivery fields |
| `trips/{id}` | Automatically detected trips and Owner completion | Owner/server only |
| `gpsLocations/{driverUid}` | Latest verified GPS state | Owner/server only |
| `locationShareRequests/{id}` | Driver-to-driver current/live share requests | Requesting active driver creates; Owner decides |
| `locationShareGrants/{driverUid_recipientUid}` | Owner-approved time-limited access | Owner/server only |
| `announcements/{id}` | Official Owner instructions | Owner only |
| `messages/{id}` | Driver-to-Owner private messages | Driver creates; Owner manages |
| `expenses/{id}` | Driver expense submissions and Owner review | Driver creates pending; Owner reviews |
| `moduleVisibility/{id}` | Owner-controlled app navigation visibility | Owner only |
| `themeReleases/{id}` | Theme version and publication state | Owner only |
| `auditLogs/{id}` | Append-only privileged action history | Trusted backend only |

## Location-sharing invariant
A driver request is always pending initially. No recipient access exists until the Owner explicitly approves it. The backend must validate requester, recipient, share type, duration and current driver status, then create a grant with an expiry timestamp. Rejecting or revoking a request must not create or retain an active grant. Expired grants must be treated as unavailable even if a client is stale.

The rules require a grant document ID of `{driverUid}_{recipientUid}` for the simple recipient read check. If multiple concurrent grants per pair are needed, replace this with a server-maintained active-grant index or a query-safe access model.

## Important implementation notes
- These rules intentionally deny direct client writes to GPS, trips and audit logs.
- The Owner app must use the same backend, but Owner-only operations still require server-side claim checks.
- Module visibility affects navigation only; it must never grant or remove data permissions.
- Do not deploy until the exact field names, custom claims and query patterns are aligned and emulator tests pass.
- Add App Check, rate limits, retention controls and monitoring before production.
