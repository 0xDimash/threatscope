# ThreatScope product shell — 2026-12-29

Branch `feat/threatscope-product-shell-20261229`, base `b48f46a`.
Scope: app shell only — `frontend/index.html`, `frontend/src/main.ts`, general shell modules in
`frontend/src/ui/`, `frontend/src/styles/menu.css`, `mobile.css`, `easy.css`, and new shell-owned
modules/styles. No changes to data, backend, auth, CI, infra, landing, dependencies, `src/scene/*`,
`src/viz/*`, `styles/scene.css`, `ui/networkMap.*`, `ui/netLayout.ts`, `src/import/*` or
`ui/aiWorkspace.*`.

## What changed

1. **Routes and hierarchy.** Pure route parsing in `ui/shellRoutes.ts` +
   `ui/shellRoutes.test.ts`: `#/` workspace, `#/space/:id` (unchanged shape), `#/building`,
   `#/logs`, `#/ai`; anything else is an explicit not-found page instead of silently showing the
   menu. Unknown routes and missing spaces have honest messages and links back.
2. **Workspace home.** Replaced the two-column splash + animated pixel map with a workbench home:
   248 px sidebar (brand, four primary destinations, live backend status, provenance note,
   version, Settings) and a main column with Spaces, Tools (Building/Logs/AI) and a short Data
   provenance section. Rows keep open/edit/delete (with confirm), badges and device counts from
   `spaces.ts`; desktop and phone layouts use the same DOM. No decorative metrics, no gradients.
3. **Persistent workspace header** (`ui/shellHeader.ts`) on every non-home route: back to
   Workspace, context tag + title + meta, provenance/status chip, section links, Map (room only)
   and Settings. The chip shows backend state (`CONNECTED`, `RECONNECTING`, `OFFLINE · MOCK`),
   the fixed `Synthetic · not live telemetry` tag on Building, or nothing on not-found. The
   document title tracks each route; focus moves to the page heading on page entry from home.
4. **Shell pages** (`ui/modulePages.ts`, `ui/buildingPage.ts`, `ui/buildingData.ts`,
   `ui/shellModules.ts`, `ui/shellLoader.ts`):
   - `#/building` loads the optional building scene through exact `import.meta.glob('../scene/building.ts')`
     and exposes accessible Whole building / floor / room controls, a synthetic event selector
     with explicit provenance, selected-target readout, click picking (5 px drag guard), live
     status announcements, and full lifecycle cleanup (stop + dispose + callback guard).
   - `#/logs` mounts `../import/index.ts` `mountLogImport(host, { getAssets })` lazily with the
     read-only inventory lookup; `#/ai` mounts `./aiWorkspace.ts` `mountAiWorkspace(host)` with its
     own pane inside and shell nav outside.
   - Missing module, load error and bad export each render a specific "module not available in
     this build" fallback (no stub UI); nothing is read, uploaded or called by the shell.
5. **Room workspace coherence.** Solid 52 px header; aligned HUD banner, Events panel, replay
   bar, timeline and selected-asset card with shared tokens (surface, border, radius, typography),
   compact sans UI + mono data, restrained accent for focus/active/selection, no new gradients.
   Events header now shows a real shown/total count; all-off filters offer "Show all severities"
   and return focus to the list; severity markers keep monochrome shape encoding (solid square /
   ring / dot) without looking like checkboxes; asset card gains a "Selected asset" kicker.
   `--events-inset` and the canvas reserve are untouched (`scene.css`). Dialogs, new-space builder,
   Settings, What's new, figure mode and notices use the same tokens.
6. **Mobile / compact layout.** Rebuilt `mobile.css` for the new header/home/pages: 44 px targets,
   room title visible at 320 px (icons-only header controls), horizontal home nav that wraps,
   scrollable home footer, single-column tool cards, building page stage-first portrait and
   side-by-side landscape, dialogs fit 320/390/1024/844×390. Existing repairs retained: H hide-all
   focus hand-off, panel resize separator ARIA, dialog focus trap + opener restore, Escape closes
   compact panels, replay note visible in Easy mode, delete confirmation, figure-mode rules.
7. **Robustness fix** in `ui/dom.ts`: native dialogs clean themselves up from the `open`
   attribute as well as the `close` event (headless Chrome occasionally missed `close`, leaving a
   closed `<dialog>` in `#modal-root`).

## Integration contract status

`src/import/index.ts`, `src/ui/aiWorkspace.ts` and `src/scene/building.ts` do **not** exist on this
branch. `ui/shellLoader.ts` discovers them at build time with literal `import.meta.glob` paths;
`ui/shellModules.ts` guards the exports; when absent the routes show the honest fallback pages
visible in this branch's build.

Before removing them, the mount paths were exercised with a temporary local harness (not
committed): floors/rooms from `getModel`, `setView` + `onViewChange`, canvas pick for floor/room/
device, evidence accept/refuse/clear, `mountLogImport` receiving `getAssets`, `mountAiWorkspace`,
and unmount/dispose on navigation. All 24 harness checks passed. Exact `BuildingEvidenceEvent`
fields remain generic until the worker lands (`ui/buildingData.ts` reads loose records, never
throws, and renders only text); the coordinator must rebuild and re-run the final integrated build
against the real modules.

## Verification (local only)

Fixtures: a throwaway Node HTTP + WebSocket fixture server under ignored `frontend/tmp/` serving
read-only synthetic inventory/events/risk; no production backend, external uploads, PII or
credentials. Offline checks ran with that fixture stopped.

- `npm run test` — **17 of 17 test files passed** (added `shellRoutes.test.ts`,
  `buildingData.test.ts`, `shellModules.test.ts`; 3 new files cover route parsing, model/pick/
  evidence guards and optional-module guards).
- `npm run typecheck` — clean.
- `npm run build` — clean; existing Vite chunk-size warning only (main JS 751.93 kB, gzip
  205.52 kB; +~2 kB from the shell modules). No dependency or config changes.
- `npm run lint` — not runnable (ESLint 9 without a flat config, unchanged by this work).
- Headless Chrome via local CDP at **1440×900, 1024×768, 390×844, 320×700, 844×390**:
  - online fixture: **113/113 checks** — workspace/nav, pointer room open, live rows, event
    selection + backend risk card, filters/empty/reset, demo replay + timeline + synthetic badge
    + demo-feed hidden, CSV export notice, Settings focus trap/Escape restore, figure mode on/off
    + light HUD, network map dialog Escape + focus, `H` hide/reveal, history back/forward, new
    space dialog trap/Escape, building/logs/AI/not-found fallbacks, reduced-motion, target sizes,
    accessible names/duplicate ids, no horizontal overflow, overlay bounds at 1024 and 390, grid
    separation and landscape rail/panel/scene separation.
  - offline: **23/23 checks** — immediate workspace render, `OFFLINE · MOCK` chip, mock room
    fallback, offline banner + Retry, honest empty list, `LIVE · OFFLINE` live badge, demo replay
    offline with `SIMULATED · DEMO`, no invented risk score ("no risk data"), export of replay
    events, synthetic provenance on Building, phone offline layout/44 px Retry.
  - offline space flow: **11/11 checks** — create cached room locally, open it, edit/rename,
    delete with confirmation; no backend writes.
  - temporary integration harness: **24/24 checks** (see above; stubs deleted).
  - `extra` smoke: device-details dialog, State JSON + scene PNG export status, figure-mode
    computed styles; no unexpected console errors (fixture returned expected 404 for one CVE
    endpoint and connection-refused only in offline runs).
- Actual screenshots (ignored `frontend/tmp/shots/`, not committed):
  - baseline before changes: `before-1440-menu.png`, `before-1440-room.png`,
    `before-390-menu.png`, `before-390-room.png`
  - after: `after-1440-workspace.png`, `after-1440-workspace-offline.png`,
    `after-1440-room-card.png`, `after-1440-room-replay.png`, `after-1440-room-offline.png`,
    `after-1440-room-offline-replay.png`, `after-1440-settings.png`,
    `after-1440-building-fallback.png`, `after-1440-404.png`,
    `after-1440-device-modal.png`, `after-1440-figure-mode.png`,
    `after-1440-workspace-cached.png`, `after-1024-workspace.png`,
    `after-1024-room-card.png`, `after-1024-new-space.png`, `after-390-workspace.png`,
    `after-390-workspace-footer.png`, `after-390-room-card.png`,
    `after-390-room-replay.png`, `after-390-timeline.png`, `after-390-settings.png`,
    `after-390-new-space.png`, `after-390-building-fallback.png`,
    `after-320-workspace.png`, `after-320-room.png`, `after-320-room-events.png`,
    `after-320-new-space.png`, `after-320-logs-fallback.png`,
    `after-844x390-workspace.png`, `after-844x390-room-events.png`,
    `after-844x390-building-fallback.png`.
  - temporary-harness captures of the mounted building/logs pages (not in this build):
    `d-1440-building-module.png`, `d-390-building-module.png`, `d-1440-logs-module.png`.
- Visual checks found and fixed: clipped workspace footer, stretched Synthetic tag, checkbox-like
  ring markers, wrapped filter row, cut-off New space actions at 1024×768, offline banner showing
  only a dash, building pluralization and below-fold selected target.

## Limitations / handoff

- Building, Logs and AI remain explicit fallback pages in this branch's build until the worker
  modules are merged by the coordinator; integration is verified only through the temporary
  harness, not against the final worker modules.
- Real backend was not run here (Python deps absent); live behaviour was exercised with a local
  synthetic fixture server. Backend feed provenance is still `CONNECTED` + `DEMO FEED` + replay
  badge only — no per-event provenance field exists in the API contract.
- Desktop room panels are still separate floating surfaces (aligned and styled as one system);
  no architectural layout rewrite was attempted. `networkMap` visual style was left untouched
  (excluded file); the device modal inherits the shared `.modal` tokens.
- On compact screens the global section links live on the Workspace home; the room header keeps
  Back to Workspace, title, Map and Settings so the 320 px header stays usable with 44 px targets.
- Vite chunk-size warning and missing ESLint flat config are pre-existing and unchanged.
