# Nakshatra Profiles — Vehicle Tracking & Delivery Management

This repository is the working source for the Nakshatra Profiles fleet-management system.

## Application targets

| Product | Android | Windows |
|---|---|---|
| TR System — Owner | Owner APK | Owner desktop app |
| Drive — Driver | Driver APK | Driver desktop app |

The four clients are intended to share one backend and synchronised business data. The Owner is the single privileged administrator. Driver access and permissions are controlled by the Owner.

## Current repository status

The repository now contains initial separate React/Vite shells for the TR System Owner web console and Drive Driver web app, plus the Theme Studio foundation. These are early UI foundations, not complete production apps. Android APKs, Windows installers and the production backend are not yet implemented.

### Application foundations
- Separate `apps/owner` and `apps/driver` React/Vite projects.
- Responsive Owner console navigation and operational overview shell.
- Separate Driver app shell with status, vehicle, delivery, messages and location-sharing entry points.
- Explicit pending states: the UI does not present placeholder data as real fleet/GPS activity.

### Theme Studio foundation
- Eight built-in theme presets, including professional, dark, gradient, glass and minimal styles.
- Preview controls for light/dark appearance and accent colour.
- Safe JSON/CSS/HTML theme token inspection; imported code is never executed.
- Local draft saving in the browser.
- Shared theme validation and release lifecycle helpers.
- Driver-target release approval gate represented in the client helper.
- Automated Node.js tests and a GitHub Actions workflow.

### Not yet connected
- Firebase persistence, server-side Owner authorization and audit log.
- Scheduled publication, immutable version history and rollback service.
- PNG/JPG automatic palette extraction.
- Theme distribution to the Android and Windows applications.
- Native Android background GPS service, Windows installers and production deployment.

## Theme Studio
See [Theme Studio](./theme-studio/README.md), [schema and publishing contract](./theme-studio/THEME_SCHEMA.md), and [shared engine](./theme-studio/theme-engine.js).

Run the automated checks with:

```sh
cd theme-studio
npm test
```

For local preview, open `theme-studio/index.html` in a modern browser. ES modules may require a local static server rather than opening the file directly (for example, `npx serve .` from the repository root).

## Security note
Client-side helpers are for preview and UI state only. Production approval, publishing, scheduling, Owner identity checks, role enforcement and audit logging must be enforced by trusted backend code and security rules. Never trust a client-provided Owner UID.
