# Local product verification — ThreatScope 0.4.0

Evidence and revalidation notes for [`product-workflow-guide.md`](product-workflow-guide.md).
Two checkpoints are kept deliberately distinct:

- **Historical check — `0915386`:** the earlier v0.4.0 checkpoint where the original guide and
  verification evidence were authored.
- **Final baseline — `8dd29a9`:** the merged/deployed 0.4.0 baseline, with the optional inline
  Workspace guide and these docs revalidated against current source.

Nothing here is a deployment record. No push or deployment was performed. All checks were
local and synthetic/offline: no live simulator runs, no real logs, no arbitrary endpoints, no
public API writes, no credentials or token values, and no external AI or NVD calls. The only
local synthetic API use was read-only fixture data; the final browser pass ran against the
bundled frontend and local read-only synthetic state.

## Historical check (`0915386`)

Recorded when the guide was first authored, against the earlier v0.4.0 checkpoint and a local
read-only synthetic fixture API. One headless Chrome instance with a fresh temporary profile
(removed after the check) covered desktop **1440×900** and compact **390×844**. No write action
was clicked and the retained network capture contained no non-GET request. Source was read
directly for routes, component copy, parser limits and auth.

| Area | Historical finding (`0915386`) |
|---|---|
| Routes | `#/`, `#/space/:id`, `#/building`, `#/logs`, `#/ai`; unknown hash shows an explicit 404 with section links. |
| Workspace | Version `v0.4.0`; built-in Room shows 8 devices; Building tagged Synthetic; Logs/AI local tools; connection chip `CONNECTED` against the local fixture. |
| Synthetic office | Fictional Meridian House; 3 floors with 18 / 22 / 22 devices (62 total); four synthetic events low/medium/high/critical; illustrative cable path wording; canvas had WebGL in headless Chrome. |
| Recorded Demo | 39 events, first `2026-03-12T09:00:01.000Z`, last `09:01:00.000Z`, 0 info / 6 low / 4 medium / 17 high / 12 critical; `raw_source` is `demo-scenario` for all 39; deep link `?replay=demo#/space/room` auto-starts; badge `SIMULATED · DEMO`; timeline shows 6 stages and 39 events; Demo events are not stored. |
| Mixed-source scenario | Separate synthetic simulator scenario `ransomware-municipal` has 40 steps over 180 s across `suricata`/`syslog`/`zeek`/`win_evtx`; it was never part of the bundled Demo button and is not executed by this walkthrough. |
| **Local logs (historical only)** | Formats: normalized contract JSON (array/object/JSONL), Suricata alerts only, Zeek notice TSV only, RFC 5424 syslog only; limits 2 MiB / 5,000 records / 16,384 chars per line; UTF-8; CSV and RFC 3164 rejected; no upload/storage/ingest; synthetic sample 5 raw → 4 unique + 1 duplicate. **At `0915386`, `main.ts` called `refreshInventoryAssets()` on entering `#/logs`, issuing `GET /api/assets` (no vulnerability fetch) for matching.** The original verification recorded “Page loads `GET /api/assets` only for matching.” **This is historical and does not describe final deployed behaviour.** |
| AI/MCP workspace | Local guide only; status `Not connected in this browser · read-only`; tabs Skills/MCP/Example; 4 skills; 5 read tools; 3 disabled write tools; snippets pin a loopback API and `THREATSCOPE_ALLOW_CHANGES=false`; sample preview 39 events, 17 high + 12 critical, selected IDs `demo-0009`, `demo-0010`, `demo-0023`, `demo-0024`; no network calls by the module. |
| Ingest auth | Startup refuses empty `INGEST_TOKEN` unless a demo/unauth escape hatch is explicitly enabled; ingest requires bearer auth and compares with `hmac.compare_digest`; read-only verification from source and existing tests. |
| Browser journey | Workspace, Building, Logs sample, AI, unknown route, Room Demo deep link, timeline, settings focus/Escape, map open without write actions, route scope on Logs, compact 390×844 no overflow. |

## Final baseline revalidation (`8dd29a9` + optional inline guide)

### What changed in the final baseline

- **Logs privacy gate:** `main.ts` no longer calls `refreshInventoryAssets()`. `showPage()` for
  `#/logs` calls `mountLogsPage(pageRoot, () => inventory.assets)`: no backend request is made
  on the direct route; asset matching reads only the read-only inventory already cached by an
  opened Room, possibly empty until then (every endpoint shown as unmapped when empty).
  Sources: `frontend/src/main.ts`, `frontend/src/ui/modulePages.ts`,
  `frontend/src/import/logImport.ts`.
- **Render-failure recovery:** a Room whose WebGL scene cannot be created or started now shows
  an explicit `3D rendering unavailable` view with recovery links; Building has explicit
  missing/load-error/invalid/render-error fallbacks. Context loss after start remains
  unimplemented/untested. Sources: `frontend/src/main.ts`,
  `frontend/src/ui/modulePages.ts`, `frontend/src/ui/buildingPage.ts`,
  `frontend/src/ui/buildingData.ts`.
- **Pointer gesture guard:** click-vs-drag selection uses a **6 px** movement threshold
  (`GESTURE_SLOP_PX = 6`), not the earlier guide's 5 px wording. Source:
  `frontend/src/ui/pointerGesture.ts`.
- **Optional Workspace guide:** mounted inline as a native button in the Workspace header beside
  New space, with its non-modal panel in normal page flow after the header. It is closed by
  default, makes no network/storage/timer/AI calls, and cleans up listeners on pending/final
  re-render, route disposal and guide teardown. Sources: `frontend/src/ui/productGuide.ts`,
  `frontend/src/styles/productGuide.css`, `frontend/src/ui/menu.ts`,
  `frontend/src/main.ts`.
- **Guide and docs copy correction:** the external AI sentence now states that an external AI
  client may have independent pricing and data policies regardless of optional backend
  analysis; optional backend analysis only controls calls made by the local backend. Logs copy
  states cached-session-inventory matching and no direct-route request.

| Area | Final revalidation (`8dd29a9`) |
|---|---|
| Routes and links | Same route parser and titles; guide links `#/building`, `?replay=demo#/space/room`, `#/logs`, `#/ai` parse and navigate to the existing routes/deep link. |
| Workspace | Same version/status/spaces/tools/settings plus the inline Guide control in the header; pending and final renders each mount a clean guide and tear down the previous one. |
| Local logs | **Final behaviour:** direct `#/logs` makes no backend/API request; matching uses only cached session inventory; no `GET /api/assets` call. Browser check confirmed no `/api/` request when navigating to Logs. |
| AI/MCP workspace | Unchanged local-only module; guide/docs now distinguish external client pricing/data policies from the optional backend AI switch. |
| Synthetic office | Same model/fixtures; fallbacks now distinguish missing/load/invalid/render failure; movement threshold is 6 px. |
| Recorded Demo | Same 39-event fixture; fixture check command below exits 0; deep link and provenance wording preserved. |
| WebGL / rendering | Startup/render failure is handled by explicit recovery views; context-loss recovery is still not claimed or tested. |
| Ingest/auth | Unchanged source-level guard; no ingest or token configuration was exercised in this pass. |

### Browser verification (final guide pass)

Method: isolated local Vite dev server on port **5199**, headless Chrome (fresh temporary
profile removed after the check), no backend fixture attached, so only bundled frontend state
and read-only local behaviour were exercised. Viewports: **1440×900**, **390×844** and
**320×844**. Real CDP pointer events and keyboard events were used; no public API was called
and no write action was clicked.

Results: **44/44 browser checks passed**.

- Guide is present in the Workspace header beside New space during the pending load, opens by
  real pointer click, and is replaced cleanly (old trigger/panel disconnected) when the pending
  view is replaced by the final Workspace render; final view has exactly one trigger and one
  hidden panel.
- Native `button` with `aria-expanded`, `aria-controls`, `aria-haspopup="dialog"`; panel has
  `role="dialog"`, `aria-modal="false"`, `aria-labelledby`, `aria-describedby`; trigger label
  updates on open. Computed `position` is `static` for trigger and panel (not fixed/floating),
  and the panel is in flow after the Workspace header.
- Real pointer open moves focus into the panel; close button returns focus to the trigger;
  **Tab** reaches the Guide button; **Enter** and **Space** open the panel; **Escape** closes it
  and returns focus to the trigger.
- Guide copy contains the corrected external-AI pricing/privacy sentence and the cached-only
  Logs sentence. Links match `#/building`, `?replay=demo#/space/room`, `#/logs`, `#/ai`.
- Opening/closing the guide made **zero network requests** and left `localStorage` unchanged.
- Settings interplay: opening Settings over an open guide moves focus to the modal; **Escape**
  closes only Settings and returns focus to the Workspace Settings button while the guide stays
  open; toggling a setting leaves exactly one guide with intact state; the guide then closes
  cleanly and returns focus to its trigger.
- Open panel and page fit without horizontal overflow at 1440×900, 390×844 and 320×844; header
  controls stay in viewport; interactive targets (trigger, close, links, section summaries) are
  at least 44 px tall (close is 44×44).
- Guide links were clicked with real pointer events: `#/logs` navigated and disposed the guide
  DOM; direct `#/logs` issued **no** `/api/` request; `#/building` and `#/ai` navigated, mounted
  their views, and disposed the guide. No unexpected runtime exceptions were collected.
- The replay deep-link anchor resolves to `?replay=demo#/space/room` (the room scene itself was
  covered by the historical check and source revalidation, not re-run as a live fixture here).

### Commands run in this workspace

```bash
# from frontend/
npm test          # 30 of 30 test files passed (includes productGuide checks)
npm run typecheck # clean
npm run build     # clean; existing Vite chunk-size warning (main JS ~776 kB, gzip ~214 kB)

# from repository root (read-only synthetic fixture check)
python3 simulator/demo_scenario.py \
  --check simulator/demo/defence-demo.json \
  --check frontend/src/ui/demoScenario.json
# printed no output and exited 0
```

`frontend/node_modules` was already present/untracked; no dependency was installed. Build
output and the temporary browser profile were kept in an ignored local scratch directory, were
not committed, and were removed after verification.

### Not run here (environment lacks Python deps)

The backend and MCP test suites were **not executed** in this pass; the system Python lacks
`fastapi`, `pydantic` and `pytest`. Reproduce them in prepared environments with the
repository's existing commands (`backend/`: `ruff check . && pytest -q`; `mcp-server/`:
`ruff check . && pytest -q`). Do not point any local backend/MCP check at real logs,
production data or public endpoints, and keep tokens in the existing private local
configuration only.

## Reproducible issues observed (not fixed)

1. **Timeline SVG / replay state export not wired (still present at `8dd29a9`).** Steps: open a
   Room with `Demo`, wait for the timeline to load, open Settings. The export grid has scene/HUD
   PNG and State JSON but **no Timeline SVG button**. Reason in source: `settings.ts` adds the
   button only when `figures.hasTimeline()` is true; `figures.ts` needs `deps.getTimelineSvg`
   and `deps.getReplay`; `main.ts` calls `createFigureTools` with only `getScene`,
   `getSpaceId`, `getHudHost`, `getSelectedAssetId`. As a result `hasTimeline()` is always false
   and `exportState().replay` is always `null`. This is an app-code follow-up; docs/guide only
   here. (`docs/design/figures.md` already described Timeline SVG as pending.)
2. **Synthetic building event rows show the provenance word `demo` as a source (still present
   at `8dd29a9`).** Steps: open `#/building`; the first event button reads
   `Synthetic demo · reception terminal link low demo`. Reason in source: the fixture event
   has `source: 'demo'` as provenance, but `buildingPage.ts` sends the raw event through
   `describeEvidence`, which treats `raw.source` as an endpoint (`endpointText`) and falls back
   to it when no target exists. Minor UI issue; no buildingPage/scene edit made per ownership.
3. **Local backend environment-file location differs from one README sentence.** The shared
   README still points at a different env-file location than the current local backend loader
   uses; the guide now avoids operational setup commands and the shared README was not
   edited.
4. **Existing doc drift (not edited here).** `docs/design/figures.md` still says the room has
   two live-feed subscriptions (current `main.ts` avoids the second room spawn) and still
   lists Timeline SVG as pending; `CHANGELOG.md`'s phrase about a mixed-source recorded
   scenario matches the separate simulator scenario, not the bundled 39-event Demo file.
5. **WebGL context-loss recovery is not supported/tested.** Final baseline handles startup and
   render failures for Room and Building with explicit fallbacks, but no context-loss recovery
   code or tested browser guidance was found. Physical-phone, landscape and backend/MCP test
   re-runs were also not performed in this pass.

## Handoff

- Local commits only; nothing was pushed or deployed.
- Touched only the optional guide implementation/styles/tests, Workspace menu mount, minimal
  route-lifecycle cleanup hook in `main.ts`, and the two design docs. No edits to
  `buildingPage`, scene files, import/log module, AI workspace, shared contracts, backend or
  deployment configuration.
- Remaining product work (outside this task): wire timeline/replay figure exports, clean the
  synthetic building row metadata, and test/decide WebGL context-loss behaviour before
  documenting recovery.


## Hosted verification follow-up — 0.6.0

The final 0.6.0 app was exercised at desktop, phone, tablet and landscape sizes using only
synthetic records. Repeated explicit redacted-summary downloads were inspected for the fixed
schema, counts and provenance, and synthetic sentinels in record text, host/IP, file name
and timestamp were absent. Local import/discard/route cleanup and both delayed Room chunk
races passed. No import-originated HTTP request, app API write, storage change, browser
exception or server 5xx occurred in the strict repeat.

The hosting layer may independently emit Cloudflare `/cdn-cgi/rum` page performance reports
when navigating the hosted app. All non-GET requests were blocked during the strict test;
only that infrastructure endpoint attempted POSTs and the synthetic log sentinels were
absent. The observed top-level categories were page navigation/referrer, timing/paint/Web
Vitals, memory and instrument identifiers, not imported-record data. No raw metric values
were collected for publication. Thus "no network calls" in this document refers to the
local feature's own processing, not a blanket assertion about every browser or hosting
request. No hosting settings or production data were changed.
