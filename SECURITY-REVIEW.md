# Security Review

Read-only review findings for the ABCO Glazing team hub.

## Verified findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | app.js | 251 | Session bearer token is placed in a GET query parameter. | 9/10 |
| 2 | 🟡 MEDIUM | app.js | 1440-1445 | CSV formula injection was identified; formula-leading values are now neutralized in the frontend. | 9/10 |

## Hypotheses requiring backend verification

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 3 | 🟡 MEDIUM | `app.js: 103-124, 1019-1023; files.html: 127, 153-165` | — | Arbitrary stored link schemes may become unsafe links if server-side validation is absent. | 7/10 |
| 4 | 🟡 MEDIUM | users.html | 58-59, 87-92 | Admin actions may rely on browser role state unless the Apps Script backend independently authorizes every privileged action. | 8/10 |

## Finding details

### 1. Bearer token in API query parameters

`apiGet()` adds `token` to the URL search parameters. GET URLs may be retained in browser history, network logs, proxies, monitoring systems, or third-party diagnostics. The same token is also submitted in POST JSON bodies.

Recommended hardening:

- Send the token in an `Authorization: Bearer` header where the Apps Script endpoint supports it.
- If headers are unavailable, avoid adding the token to URLs and use a short-lived server-issued session mechanism.
- Rotate exposed session values and enforce server-side expiration.

### 2. Spreadsheet formula injection in CSV exports

`downloadCsv()` now prefixes values beginning with formula characters (including after leading whitespace) with an apostrophe before CSV quoting. Cross-spreadsheet import behavior has not been verified.

Recommended hardening:

- Frontend mitigation is applied to every exported cell, not only values from a specific field.
- Test exports in Excel and LibreOffice.

### 3. Stored URL scheme and host allowlisting

The UI stores arbitrary file links. Frontend rendering now allows only secure HTTPS URLs and displays rejected values as plain text; the Apps Script endpoint is not included here, so direct API writes still require backend validation.

Recommended hardening:

- Validate the URL scheme and, where appropriate, allowed hosts in the backend before storing or returning links.
- For general external links, allow only approved hosts or validate each URL before storage.
- Client-rendered external links use `noopener noreferrer` and omit anchors for rejected schemes.

### 4. Server-side authorization

The team admin UI uses `A.isAdmin()`, with role data originating in the browser session. UI hiding is not an authorization boundary.

Recommended hardening:

- Resolve the server-side role from the session token for every privileged action.
- Reject unauthorized API actions before reading or writing data.
- Add server-side tests for direct privileged API calls.

## UI and animation review

The app's calm visual system and cyan brand accent remain the default. This change adds a coordinated Blueprint palette and preserves Light and Dark modes.

- Add restrained focus, press, card-hover, modal-entry, and loading-indicator motion; the existing `prefers-reduced-motion` rule still disables animations and transitions.
- Make busy buttons announce their state, and render success/error toasts with live-region semantics.
- Lift dragged cards and clarify their drag state while retaining existing destination highlighting.
- Keep current responsive layouts and mobile target sizing; the theme control now reports the active and next theme to assistive technology.

## Performance review

- Positive: `getFast()` serves saved local data for up to three days, then applies fresh API data; this is a strong stale-while-revalidate pattern.
- Positive: the service worker caches the app shell and applies network-first behavior.
- Cache only page-shell assets by setting shorter, explicit cache keys; avoid retaining stale shell content across deployments.
- Reduce repeated API payload work; split large board, hub, chat, and tracking responses into focused endpoints or pagination.
- Latest-request guards now prevent stale `getFast()` responses from overwriting newer results; in-flight requests are not aborted.
- Debounce board and file searches; pagination or a stable filtered index may still help larger datasets.
- Notification polling now pauses in hidden tabs; chat and board polling already skip hidden tabs.
- Batch DOM updates and avoid re-rendering the entire page for small notification or task changes.
- Replace repeated full `innerHTML` refreshes in boards and feeds with targeted updates where practical.
- Add `loading="lazy"` and explicit dimensions to images; the logo and icons are small, but the pattern protects future media-heavy pages.
- Self-host or subset the Red Hat Display font and provide `font-display: swap` to reduce external font dependency and layout shift.
- Split and defer page-specific JavaScript instead of loading one large shared script into every page.
- Use incremental chat rendering and paging rather than rebuilding the full message list every poll.

## Scope and verification

The local static preview rendered the sign-in UI; the authenticated dashboard was not exercised because no test data/session was configured. Browser checks exercised theme colors, contrast, HTTPS-link filtering, CSV neutralization, and latest-request behavior. Client-side checks are defense-in-depth and do not replace Apps Script authorization or validation.
