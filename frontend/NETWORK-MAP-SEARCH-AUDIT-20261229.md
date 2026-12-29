# Network map search & reveal UX audit — 2026-12-29

Scope: Room `Network map` dialog only. Base `726fc02e334e3a0db9c6cdf2c83523080b9c8d69`,
branch `feat/threatscope-network-map-search-20261229`. No Building, scene, data/API, backend,
contract, auth, persistence, export, CI or landing changes.

## Changes

- `frontend/src/ui/networkSearch.ts` — pure, in-memory search over loaded assets. Normalizes
  case/diacritics/whitespace/punctuation and matches public map labels only: device name and
  kind/type/role (raw kind and humanized label). Excludes `external` and `district` synthetic
  nodes (not selectable map devices) and deduplicates repeated asset ids. Results stay per asset;
  redundant pairs and duplicate names carry plain-text context (`redundant pair (2 devices)`,
  `N devices share this name`). IPs, interfaces, districts, IDs and tags are not searchable.
- `frontend/src/ui/networkReveal.ts` — pure reveal transform. If the map is zoomed out below
  readable label scale (1:1), it zooms in to 1:1 around the node (never past the user's current
  zoom, never out) and centres it in the stage safe area, respecting the top controls inset on
  compact layouts and `clampView`. Existing Fit / zoom in / zoom out are unchanged.
- `frontend/src/ui/networkMap.ts` / `networkMap.css` — compact search input + Clear + live count
  + collapsible/scrollable results panel in the header; native search input, real result buttons
  (no fake combobox/ARIA roles), DOM `textContent` only. ArrowDown/Up, Enter and Escape work
  sensibly; Escape on an empty search closes the dialog and returns focus to the Map button.
  Selecting a result reveals `nodeIdOf` on the active layer and keeps the side detail panel.
  Clear resets the search UI only; selection stays until cleared explicitly (blank-map click).
  Switching layers keeps selection and reveals the logical group / physical member. A 400 ms
  in-memory watcher reads the existing `options.inventory()` getter so async inventory arrival
  refreshes the map/search without any API call, polling endpoint or persistence. Pointer click,
  drag guard, wheel zoom, touch tap/drag/pinch and device-modal stacking are preserved.
- `frontend/src/ui/networkSearch.test.ts`, `networkReveal.test.ts` — plain script unit tests
  (empty/invalid/malformed/dedupe/group/duplicate/normalization/private-field exclusions and
  reveal bounds/insets/edge clamping).
- Coordinator follow-up (same branch): `networkKindLabel` now uses a `Map` lookup, so malformed
  kinds such as `constructor`, `__proto__`, `toString`, `hasOwnProperty` and `valueOf` return
  plain label strings (`Constructor`, `Proto`, `ToString`, …) and never a prototype function.
  Missing/blank asset names now display and match the neutral `Unnamed device` label; the
  internal asset id is kept only as `assetId` for selection and is never displayed or searched.
  Same-name/same-kind rows now get stable inventory-order context
  (`device 1 of 2 with this name/type`); same-name/different-kind rows and redundant-pair
  context keep their existing wording/semantics. No new data access was added.

## Method (local only)

- Synthetic-only local fixture API on `127.0.0.1:18942` (Vite on `127.0.0.1:18941`,
  `VITE_API_BASE`), read-only: all non-GET methods returned 405 and were logged; only GET and a
  passive `/ws/events` WebSocket were served. No production API, logs, secrets or real asset
  addresses.
- Headless Chrome via CDP with a fresh throwaway profile per run; real mouse, keyboard and touch
  events; screenshots kept untracked under `tmp/audit-screens/` (not committed):
  - `tmp/audit-screens/baseline-1440-real-fixture.png` (repo `data/assets.json`, 29 assets /
    18 mapped devices)
  - `tmp/audit-screens/64-1440-map.png`, `64-1440-search-duplicate.png`,
    `64-1440-selected-reveal.png`
  - `64-1024-map.png`, `64-390-results.png`, `64-390-selected.png`, `64-320-results.png`,
    `64-844x390-results.png`, `64-844x390-selected.png`, `64-async-refreshed-selected.png`
- 64-asset synthetic inventory: 64 mapped assets (63 logical nodes because the redundant pair
  collapses on the logical layer), duplicate-name pair, redundant pair, 8 subnet groups.

## Verification (actual results)

- `cd frontend && npm test` — **45 of 45 test files passed** (includes new `networkSearch` and
  `networkReveal` suites).
- `cd frontend && npm run typecheck` — clean.
- `cd frontend && npm run build` — clean (unchanged Vite chunk-size warning for Three.js).
- `git diff --check` — clean.
- Baseline real fixture audit: **8/8 checks passed** — count `18 devices`, mapped nodes 18,
  case-insensitive name/kind search, Escape clear/close and focus return to Map button, 0 page
  exceptions.
- 64-asset CDP audit: **78/78 checks passed** — no-selector search/private-field exclusions
  (`10.64`, `fixture`, `asset-syn`, `eth0`, district name → 0 results), empty/no-match/clear,
  duplicate-name context + selection, clear keeps selection, explicit blank-map clear, pair
  logical/physical switching preserves selection and focus, bounded reveal `viewW=1076` at
  `stageW=1076` / node width `156px` and clear of controls, zoom/fit, mouse drag guard, pointer
  click, device-modal stacking + Escape, keyboard semantics, no horizontal overflow at
  1024/768 tablet/390/320/844×390, compact 44 px targets and readable stage height, results
  panel within viewport, touch tap/drag/pinch at 390, final Escape focus return, 0 page
  exceptions.
- Async inventory audit: **7/7 checks passed** — map opens with `No devices yet`, empty-inventory
  search says `No devices are loaded yet.`, typed query updates to `9 of 64` when inventory
  refreshes, map draws 63 logical nodes, exactly **+1** `GET /api/assets` (no extra requests),
  revealed result visible.
- Fixture request log for the 64/async runs: **137 requests, all GET** (including `/ws/events`
  101 handshakes); **0 blocked writes**.
- Follow-up rerun after the prototype/unnamed/ordinal fix: `npm test` **45/45**, typecheck clean,
  build clean, `git diff --check` clean; unit suites add prototype-kind, unnamed-ID secrecy and
  duplicate-ordinal assertions. CDP baseline **8/8**, 64-asset **78/78** (duplicate rows now
  assert `Service · device 1 of 2 with this name/type` / `device 2 of 2 …`; keyboard, clear,
  pair, reveal, touch and modal checks unchanged), async **7/7**. Rerun fixture logs: baseline
  8 GET, synthetic+async 17 GET, **0 blocked writes**; own ports 18941/18942/18943 stopped.

## Limits / notes

- Event investigation path (`options.event`, `POST /api/investigations`) was not exercised
  end-to-end because the local audit fixture intentionally refuses all POST/PUT/PATCH/DELETE
  requests. Its source path is unchanged; search/reveal only touch selection and view state.
- Search deliberately covers name and kind/type only; tags, model/vendor are not shown in the
  Network map (so not searchable), and IPs/interfaces/districts/IDs are excluded on purpose.
- Compact results panel is scrollable and bounded (max `200px`/`32dvh` in compact, `300px`/`55vh`
  desktop); desktop search controls are 44 px high to keep targets consistent.
- `npm run lint` remains unavailable in this repo (ESLint 9 with no flat config); toolchain was
  not changed.
- Screenshots and CDP/fixture scripts are untracked local files under ignored `tmp/`.
