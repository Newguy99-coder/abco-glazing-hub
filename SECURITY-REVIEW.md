# Security Review

Read-only review findings for the ABCO Glazing team hub.

## Verified findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | app.js | 202 | Session bearer token is placed in a GET query parameter. | 9/10 |
| 2 | 🟡 MEDIUM | app.js | 1387-1392 | Exported CSV values are not protected against spreadsheet formula injection. | 9/10 |

## Hypotheses requiring backend verification

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 3 | 🟡 MEDIUM | `app.js: 974-978, 103-105; files.html: 127` | — | Arbitrary stored link schemes may become unsafe links if server-side validation is absent. | 7/10 |
| 4 | 🟡 MEDIUM | users.html | 58-59, 87-92 | Admin actions may rely on browser role state unless the Apps Script backend independently authorizes every privileged action. | 8/10 |

## Finding details

### 1. Bearer token in API query parameters

`apiGet()` adds `token` to the URL search parameters. GET URLs may be retained in browser history, network logs, proxies, monitoring systems, or third-party diagnostics. The same token is also submitted in POST JSON bodies.

Recommended hardening:

- Send the token in an `Authorization: Bearer` header where the Apps Script endpoint supports it.
- If headers are unavailable, avoid adding the token to URLs and use a short-lived server-issued session mechanism.
- Rotate exposed session values and enforce server-side expiration.

### 2. Spreadsheet formula injection in CSV exports

`downloadCsv()` quotes commas and quotes but does not neutralize values beginning with `=`, `+`, `-`, `@`, tab, or carriage return. User or integration-provided fields exported to CSV can be interpreted as formulas by spreadsheet software.

Recommended hardening:

- Prefix formula-leading values with an apostrophe or a tab-neutralizing safe text marker.
- Apply neutralization to every exported cell, not only values from a specific field.
- Test exports in Excel and LibreOffice.

### 3. Stored URL scheme and host allowlisting

The UI stores arbitrary file links and later renders anchors. `gLink()` does not reject non-Google schemes; it only modifies matching Google URLs for account selection.

Recommended hardening:

- Accept only `https://` URLs in the client and backend.
- For general external links, allow only approved hosts or validate each URL before storage.
- Render links with `noopener noreferrer` and never return a link for a rejected scheme.

### 4. Server-side authorization

The team admin UI uses `A.isAdmin()`, with role data originating in the browser session. UI hiding is not an authorization boundary.

Recommended hardening:

- Resolve the server-side role from the session token for every privileged action.
- Reject unauthorized API actions before reading or writing data.
- Add server-side tests for direct privileged API calls.

## UI and animation review

The app uses a calm, cohesive visual system: a dark brand rail, white or dark work surfaces, cyan accenting, and a dedicated mobile lite app. The strongest immediate improvements are:

- Add short 150-220 ms transitions for tab, mobile-view, modal, and accordion state changes, using `transform` and `opacity`.
- Animate cards and list items only on insertion or completion, not continuously.
- Preserve `prefers-reduced-motion` behavior already present in `styles.css`.
- Add a brief success state or checkmark to task completion and Kanban moves.
- Improve drag feedback with a lifted card, a clearer destination outline, and an undo toast.
- Use skeletons for major data sections instead of a bare “Loading…” placeholder.
- Add restrained loading states to refresh and save actions.
- Improve mobile discoverability with 44 px minimum targets and a clearly active bottom-tab indicator.
- Keep table/card and bottom-navigation layouts consistent across pages.

## Performance review

- Positive: `getFast()` serves saved local data for up to three days, then applies fresh API data; this is a strong stale-while-revalidate pattern.
- Positive: the service worker caches the app shell and applies network-first behavior.
- Cache only page-shell assets by setting shorter, explicit cache keys; avoid retaining stale shell content across deployments.
- Reduce repeated API payload work; split large board, hub, chat, and tracking responses into focused endpoints or pagination.
- Add request cancellation and stale-response protection where fast filters or tab switches overlap.
- Debounce search inputs and use a stable filtered index or pagination for large lists.
- Stop polling chat, notifications, and data refresh when the document is hidden; it already guards many refresh actions, but chat pollers should also check visible state.
- Batch DOM updates and avoid re-rendering the entire page for small notification or task changes.
- Replace repeated full `innerHTML` refreshes in boards and feeds with targeted updates where practical.
- Add `loading="lazy"` and explicit dimensions to images; the logo and icons are small, but the pattern protects future media-heavy pages.
- Self-host or subset the Red Hat Display font and provide `font-display: swap` to reduce external font dependency and layout shift.
- Split and defer page-specific JavaScript instead of loading one large shared script into every page.
- Use incremental chat rendering and paging rather than rebuilding the full message list every poll.

## Scope and verification

The live static preview server returned HTTP 200 for `login.html`, but the browser canvas could not open the local URL, so visual confirmation was limited to source review. The source review covered the shared shell, all HTML entry points, the service worker, responsive CSS, and API usage.
