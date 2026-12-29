# Network map adaptive detail pane — UX audit — 2026-12-29

Scope: Room `Network map` dialog only. Base `4650d5a9223b67e22c2fb5c821f7a2a2bd89c661`
(`main`, v0.10.0), branch `feat/threatscope-network-map-pane-20261229`. No scene, Building,
figure, landing, API/backend, auth, contract, persistence, shared-style or layout changes.

## Changes

- `frontend/src/ui/networkPane.ts` — pure, DOM-free helper:
  - `detailsOpenFor` — desktop always shows the side pane; compact follows an explicit in-dialog
    preference (`open` / `closed`) or, with no preference, opens for a selection or event and
    starts collapsed when empty. No persistence.
  - `resizeMapView` — keeps on-screen scale and top/centre anchor on stage resize, fills the new
    stage without letterboxing, and only pans enough to keep a selected node inside the safe area
    if that node was already visible before the resize. A node the user intentionally panned away
    from is not pulled back.
- `frontend/src/ui/networkMap.ts` / `networkMap.css`:
  - Compact detail pane is now a native `<button>` disclosure summary (`aria-expanded`,
    `aria-controls`, 44 px target) with visible title, selected device name/status and
    Show/Hide action, plus a `role="status"` live status line. Hidden detail body uses the
    `hidden` attribute, so collapsed controls/links are not tabbable.
  - Compact unselected/cleared maps start collapsed to one 44 px summary row; the stage takes the
    remaining viewport. Selecting a node/search result or opening an event auto-opens details
    unless the user explicitly collapsed the pane; collapse/open preference survives selection,
    layer switches and device-modal stacking inside the dialog. Expanded details scroll in a
    bounded body (`overflow-y: auto; overscroll-behavior: contain`).
  - Landscape phones use two columns when expanded (`minmax(0, 1fr)` + `clamp(210px, 34%, 330px)`)
    so the map keeps full row height; collapsed remains a bottom 44 px row. Portrait expanded
    keeps the existing 45/55 split; desktop keeps the existing 330 px side column and never shows
    the compact toggle.
  - `ResizeObserver` on the stage calls `resizeMapView`; crossing the compact/desktop breakpoint
    rebuilds the layout and fits. It is disconnected in `cleanupMap()`; no global listeners were
    added. Selection before reveal syncs the new stage size first, so `revealNode` works after the
    auto-open layout change without letterboxing. Disclosure toggles keep focus on the summary
    button and do not scroll the document or detail body.
  - Link warning is now only `No logical links are recorded.` / `No physical links are recorded.`
    (no `make seed` prompt or guess). When collapsed the summary status says `No logical links
    recorded` / `No physical links recorded`; expanded shows the full truthful sentence.
- `frontend/src/ui/networkPane.test.ts` — plain-script unit tests for disclosure defaults/preference
  and resize scale/anchor/keep-visible/pan-away/degenerate cases.

## Method (local only)

- Synthetic-only local fixture API on `127.0.0.1:18952` (Vite dev on `127.0.0.1:18951`,
  `VITE_API_BASE`), read-only: all non-GET methods return 405 and are logged; only GET and a passive
  `/ws/events` WebSocket were served. Baseline fixture used separate ports
  `18952→18954`/`18951→18955` for the 18-device repo inventory. No production API, credentials,
  logs or private user data.
- Headless Chrome via CDP with a fresh disposable profile per run; before screenshots on the exact
  base commit, after screenshots on this branch, real pointer/keyboard/touch events. Scripts are
  untracked under `tmp/`; screenshots under `tmp/audit-screens/`.
- Synthetic 64-asset inventory (63 logical nodes, duplicate names, redundant pair, 8 subnets) plus
  read-only baseline repo inventory (18 mapped devices). No writes were sent to the fixture.
- Event/evidence mode was opened with the map module against a local synthetic event while
  `POST /api/investigations` and `POST /api/analyses` were fulfilled by an in-page local fetch
  interception; the fixture server received no investigation/analysis write. No real event actions
  (mark patched, analyse, download) were clicked.

## Measured stage before/after

`tmp/audit-before-rects.json` and `tmp/audit-after-rects.json` hold the full bounding rects.
Stage height is the map viewport (`header` excluded); side height is the detail pane.

| Viewport | State | Before stage | After stage | After side | Gain |
|---|---|---:|---:|---:|---:|
| 320×700 | unselected | 320×265.0 | 320×545.0 | 320×44 | +280.0 |
| 390×844 | unselected | 390×328.9 | 390×687.0 | 390×44 | +358.1 |
| 768×1024 tablet | unselected | 768×409.9 | 768×867.0 | 768×44 | +457.1 |
| 844×390 landscape | unselected | 844×148.0 | 844×285.0 | 844×44 | +137.0 |
| 1440×900 | unselected | 1076×801 | 1076×801 | 330×801 | 0 (unchanged) |

- Selected portrait stays on the existing 45/55 split when details are open (320: 320×265,
  390: 390×328.9), then expands to the full remaining height (320×545 / 320×687) when the user
  collapses the pane.
- Selected/evidence landscape expands to a split column: stage **557×329** vs **844×148** before
  (+181 px height, previously squeezed), side 287×329; collapsed landscape stage grows back to
  844×285 with a 44 px summary row.
- 1440 desktop unselected, selected and evidence rects are identical before/after (stage 1076×801,
  side 330×801, header 65); compact toggle is `display: none` on desktop.
- No state had horizontal document overflow at 320/390/768/844×390/1440.
- Screenshots: `tmp/audit-screens/before-{320,390,768-tablet,844x390,1440}-{unselected,selected,evidence}.png`
  and matching `after-*`, plus interaction captures
  `after-check-390-collapsed.png`, `after-check-390-selected.png`,
  `after-check-390-selected-collapsed.png`, `after-check-390-warning.png`,
  `after-check-390-event.png`, `after-check-844x390-selected.png`,
  `after-check-844x390-collapsed.png`, `after-check-844x390-orientation-panned.png`.

## Verification (actual results)

- `cd frontend && npm test` — **47 of 47 test files passed** (includes new `networkPane` suite).
- `cd frontend && npm run typecheck` — clean.
- `cd frontend && npm run build` — clean (existing Three.js chunk-size warning only).
- `git diff --check` — clean.
- Baseline real-fixture audit: **8/8 checks passed** (`tmp/audit-baseline-baseline.out`).
- 64-asset CDP search/reveal/touch/modal audit: **78/78 checks passed**
  (`tmp/audit-64-after.out`). One expectation was adapted for the intended new behavior: clearing
  selection on desktop keeps the side pane visible and updates the summary/status to
  `No device selected` (compact clears to the collapsed summary instead).
- Async inventory audit: **7/7 checks passed** (`tmp/audit-async-after.out`) — no extra
  `GET /api/assets` beyond the existing refresh, empty inventory honest, typed query updates when
  inventory arrives, 63 logical nodes, revealed result visible, 0 exceptions.
- New pane audit: **66/66 checks passed** (`tmp/audit-pane-checks.out`, `tmp/audit-pane-checks.mjs`):
  - measured stage gains and 44 px collapsed row at 320/390/768/844×390; desktop 1440 exact stable;
  - collapsed hidden body not tabbable (10 Tab presses, never enters `.netmap-side-body`); Space/Enter
    and pointer/touch toggle update `aria-expanded`, keep focus on the summary, and preserve scale;
  - selection auto-opens with selected name/status, reveals inside stage clear of zoom controls,
    no document/dialog/detail scroll jump; manual collapse keeps selected summary and keeps a
    previously visible selected node visible; collapse preference survives new selection and
    logical/physical layer switches; explicit open with no selection shows help notes; fresh
    selection clear returns to collapsed; reopened map has no persisted preference;
  - zoom in/out/Fit/pan preserved; orientation resize keeps scale/aspect and visible selected node;
    a panned-away selected node is not pulled back on resize; compact/landscape aspect error < 0.01;
  - device modal stacks and Escape closes only the modal; Escape on collapsed toggle closes the map
    and returns focus to Map; desktop backdrop click closes and returns focus;
  - no-links warning exact in both layers, visible in collapsed summary as `No logical links
    recorded` / `No physical links recorded`, no `make seed` wording;
  - compact event defaults open with title/status, can be collapsed to an honest summary,
    path links remain discoverable after expanding, selecting a path device updates selected
    name while preserving event content, collapsed preference survives layer change; desktop event
    side pane unchanged;
  - touch tap selects node/opens details, drag pans without changing selection, pinch still zooms,
    44 px toggle row taps expand/collapse;
  - 0 page exceptions; disclosure/search/pan/zoom/resize made 0 additional API calls (log stayed
    16→16 in that section).
- Fixture request log: saved synthetic run **283 total requests, all GET, 0 writes / 0 blocked
  writes** (`tmp/audit-api-log-synthetic.jsonl`); baseline **8 GET, 0 writes**
  (`tmp/audit-api-log-baseline.jsonl`); final pane rerun **18 GET, 0 writes**
  (`tmp/audit-api-log.jsonl`). No POST/PUT/PATCH/DELETE reached the fixture.

## Limits / notes

- Event mode was exercised by opening the map module with a synthetic event and locally
  intercepted investigation/analysis responses, not through the full HUD event-click flow; the
  map's event rendering/status/collapse path is covered, and no real backend/event action was used.
- The pre-existing compact dock Escape handler can intercept Escape before a modal dialog if a
  dock panel (e.g. Replay) is open and unfolded at compact width; this is outside the map's zone and
  was not changed. Fresh compact room and desktop flows pass Escape/backdrop/modal checks.
- Screenshots and CDP/fixture scripts remain untracked under ignored `tmp/`.
- `npm run lint` remains unavailable in this repo (ESLint 9 without flat config); toolchain unchanged.
