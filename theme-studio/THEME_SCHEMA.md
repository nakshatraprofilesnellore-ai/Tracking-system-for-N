# Shared Theme Schema and Publishing Contract

Schema version: `1`

## Theme object

```json
{
  "schemaVersion": 1,
  "id": "professional",
  "name": "Professional",
  "mode": "light",
  "colors": {
    "background": "#f3f6fb",
    "surface": "#ffffff",
    "text": "#182235",
    "muted": "#718096",
    "accent": "#e87932",
    "border": "#e5eaf1"
  },
  "radius": 14,
  "font": "system"
}
```

Only validated hex colours, bounded corner radius and allowlisted font families are accepted. Imported HTML/CSS is treated as text; scripts, event handlers, remote URLs and arbitrary declarations must never be executed. PNG/JPG palette extraction is a separate image-processing feature and is not implemented by the current import parser.

## App targets

- `owner_android`
- `owner_windows`
- `driver_android`
- `driver_windows`

Owner can select one target, an Owner pair, a Driver pair, or all four. Driver-facing releases must be approved by the Owner before publication. Publishing to all four includes the Driver approval gate.

## Suggested backend records

### themeDrafts/{draftId}
`theme`, `createdByUid`, `createdAt`, `updatedAt`, `sourceType`, `sourceFileName`.

### themeReleases/{releaseId}
`theme`, `targets[]`, `status`, `version`, `createdByUid`, `createdAt`, `publishAt`, `approvedByOwnerUid`, `approvedAt`, `publishedAt`, `rollbackOf`.

### themeAssignments/{appTarget}
`activeReleaseId`, `activeVersion`, `updatedAt`, `updatedByUid`.

## Mandatory server-side rules

1. Only the single authorised Owner identity may create, approve, schedule, publish, disable or roll back releases.
2. Driver clients may read only the currently published Driver theme assignment and approved theme payload. They cannot write theme records.
3. A Driver-target release cannot publish unless `approvedByOwnerUid` equals the authorised Owner UID and `approvedAt` is set by a trusted server operation.
4. Scheduled publishing must run in a trusted server scheduler, re-check approval and target, and write an immutable audit event.
5. Version numbers are monotonic per target. Rollback creates a new release referencing an older version; it does not erase history.
6. All approval, publish, schedule, cancel and rollback operations append an audit record.
7. Validate the theme again on the server. Never trust client-side validation or a client-provided Owner UID.

## Release lifecycle

`draft → preview → awaiting_owner_approval → approved_ready / approved_scheduled → published`

Rejected and cancelled releases remain in history. Owner-only releases can use the Owner preview and publish path without the Driver approval stage.

## Integration status

The current GitHub repository has a Theme Studio preview foundation. These contracts and helpers are a reusable next layer; they are not yet connected to Firebase, native Android background services, Windows packaging, or production app authentication.
