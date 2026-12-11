# Nakshatra Profiles — Vehicle Tracking & Delivery Management

This repository is the working source for the Nakshatra Profiles fleet-management system.

## Application targets

| Product | Android | Windows |
|---|---|---|
| TR System — Owner | Owner APK | Owner desktop app |
| Drive — Driver | Driver APK | Driver desktop app |

The four clients are intended to share one backend and synchronised business data. The Owner is the single privileged administrator. Driver access and permissions are controlled by the Owner.

## Current repository status

The repository currently contains the Theme Studio foundation and its shared theme engine. It does **not** yet contain the complete four-client application or production backend integration.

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
- The complete Owner and Driver applications, native Android background GPS service, installers and production deployment.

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
