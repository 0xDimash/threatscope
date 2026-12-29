# ThreatScope 3D product workflow guide — 0.10.0

User-facing walkthrough for the **diploma demo**. Current source/version metadata is **0.10.0**
on this integration release candidate; it is **not yet verified on the public app** and is not
live until the coordinator verifies it. It adds the 2D synthetic office floor plan (with a
no-WebGL fallback) and Room Network Map device search to the 0.9.x workflow.

The earlier **0.9.1** release was verified on `main` and the public app
(`app.threatscope.dpdns.org`) on 2026-12-29; that public verification is historical and true. It
covered the 0.9.0 synthetic timeline export and Room graphics recovery, plus the 0.9.1
non-redacted figure confirmation, stale-export guards and Building graphics recovery.

The earlier walkthrough was revalidated on 2026-12-29 against the historical **0.4.0** baseline
`8dd29a9` (including the optional inline Workspace guide); its original evidence pass used
`0915386`. Those checks verified the three-floor **Meridian House** office and remain historical
evidence only: [`local-product-verification.md`](local-product-verification.md) keeps them
separate from current 0.10.0 source behaviour. In 0.7.0 Aster Tower became the default synthetic
model and Meridian House remains a selectable alternative.

This is a local **synthetic offline/demo** walkthrough, not a production deployment or
live-ingest guide. It uses only bundled fixtures and synthetic local samples: no live simulator
runs, no real logs, no arbitrary endpoints, no public API writes, and no external AI or NVD
calls. Routes, page mounts and behaviour are taken from the current source; the source map is at
the end of this page.

## Routes at a glance

| Address | Page | What it is for |
|---|---|---|
| `#/` | Workspace | Backend status, saved spaces, inline optional Guide, Building / Logs / AI tools, Settings, version |
| `#/space/:id` | Room workspace | Live feed when a backend is connected, bundled recorded Demo replay, HUD, timeline, asset card, network map with device search, exports |
| `#/building` | Office building | Fictional synthetic models: **Aster Tower** ten-floor high-rise default, with **Meridian House** three-floor office selectable; 3D / Floor plan views, fixture events and modeled cable paths |
| `#/logs` | Log import | Local, in-browser review of supported log files or the synthetic sample; cached session inventory only; never uploaded or ingested |
| `#/ai` | AI workspace | Local guide and copyable snippets for the external MCP server and skills; never connects to an AI or MCP service |
| anything else | Page not found | Explicit 404 with links back to the four sections |

Sources: `frontend/src/ui/shellRoutes.ts`, `frontend/src/main.ts`.

## Offline/demo scope

- **No backend is required** for Workspace, the bundled recorded Demo replay, the synthetic
  office, the Logs synthetic sample/local files, or the AI guide page. Opening `#/logs` directly
  makes **no backend request**; asset matching reads only inventory already cached in the
  session by an opened Room.
- Room **Live / History** and the network-map investigation actions need a local backend. They
  are outside this offline walkthrough. If you use a local backend elsewhere, keep it on a
  separate synthetic/demo database with your existing private local auth configuration, leave
  optional AI analysis off, and never point it at real logs, production records or public
  endpoints. Do not use the unauthenticated ingest escape hatches (`DEMO_FEED=1`,
  `ALLOW_UNAUTHENTICATED_INGEST=1`) and do not work around the ingest auth guard. Never put token
  values in docs, commits or screenshots.
- Do not click write or external-network actions during this walkthrough: **New space**, edit or
  delete custom spaces, device **Save**, **Mark as patched**, **Check NVD now**, **Analyse**, or
  live ingest. The guide itself makes no network, storage, telemetry, timer or AI calls.
- Backend auth guard, for reference only: startup refuses a missing token unless an explicit
  demo escape hatch is enabled; ingest requires bearer auth with constant-time comparison.
  Sources: `backend/app/main.py`, `backend/app/api/ingest.py`,
  `backend/tests/test_ingest_auth.py`.

## Suggested diploma walkthrough (about 8 minutes)

### 1. Workspace home (`#/`)

Open the app and point out:

- **ThreatScope 3D v0.10.0**, release notes under **Settings → What's new** (historical 0.4.0
  checks showed `v0.4.0`).
- Backend status chip (`CONNECTED`, `RECONNECTING` or `OFFLINE · MOCK`) and the provenance
  note: inventory and scenarios are simulated, CVE records come from NVD.
- **Guide**: an optional native button in the Workspace header beside **New space**. It is
  closed by default and opens a non-modal inline panel in the page flow after the header — not
  a fixed floating overlay. Opening moves focus into the panel; **Escape** or the close button
  closes it and returns focus to the Guide button. The panel links to the real routes
  `#/building`, `?replay=demo#/space/room`, `?replay=demo&at=32#/space/room`, `#/logs` and
  `#/ai`, and explains the synthetic office models/floor bar, 3D / Floor plan choice and
  no-WebGL fallback, Room network map search, History-only time windows, local log preview and
  redacted summary caveat, external AI setup, safe Demo-only synthetic timeline vs non-redacted
  current-room exports, and Room/Building graphics recovery. Time windows
  (5m/15m/1h/24h) belong to History, not Demo; `&at=32` is a relative paused deep link. It makes
  no network, storage, telemetry, timer or AI calls, and its listeners are torn down on
  pending/final re-render and when leaving the Workspace route. On 320 px, 390 px and desktop
  widths the header actions wrap and the panel stays in normal page flow without horizontal
  overflow.
  Sources: `frontend/src/ui/productGuide.ts`, `frontend/src/styles/productGuide.css`,
  `frontend/src/ui/menu.ts`, `frontend/src/main.ts`.
- **Spaces**: the seeded built-in **Room** (8 devices) plus any custom/shared spaces. Space
  rows show built-in/shared/cached state and device count. **New space** creates a saved room
  layout; custom rows support edit and delete with confirmation. Leave these write actions
  untouched for the read-only demo.
- **Room editor integrity (0.8.0):** the room editor adds an accessible device list, explicit
  **Move selected** / **Cancel move**, and one-level **Remove** / **Clear** draft undo;
  name-only and binding-only saves preserve stacked, boundary, off-grid and valid-precision
  records. Verified against synthetic intercepted payloads, not production writes; see
  [`room-editor-audit.md`](room-editor-audit.md). Leave its write actions untouched in the
  read-only demo.
- **Tools**: Building is tagged **Synthetic**; Logs is described as local log preview and
  redacted counts (nothing sent), and AI as a guide to external skills and MCP setup; neither
  runs AI or sends log contents.
- **Settings**: bloom, device labels, Easy mode, Figures (only while a room is open), What's
  new. Settings and New space dialog focus is trapped; Escape closes and returns focus.

Sources: `frontend/src/ui/menu.ts`, `frontend/src/ui/productGuide.ts`,
`frontend/src/ui/shellHeader.ts`, `frontend/src/ui/settings.ts`, `frontend/src/ui/uiMode.ts`.

### 2. Room workspace (`#/space/room`)

Open **Room** from Workspace (or use the recorded Demo deep link in the next section), then
show:

- The header keeps Back to Workspace, room name/context, Map and Settings. On compact screens
  the section links live on Workspace home.
- **HUD banner**: threat level, severity counts, kill-chain stages and connection chip. The
  chip describes the feed link (`CONNECTED`), not whether the events are real telemetry.
- **Events panel**: up to 60 newest on-screen rows; human-readable type, target, severity text
  and relative time; severity filters with an explicit `Shown 0 of …` / "Show all severities"
  recovery; CSV/JSON export; collapse and resize controls.
- Click an event row to select the target asset and open the **asset card**. It shows name,
  kind, criticality, district, IP, tags and backend risk when available. From the card:
  **Investigate event**, **Details and CVEs**, **Show on map**.
- Click a device in the 3D room to focus it and open its card. Unknown or missing values show
  `—`; unbound devices say they are not bound to an asset. Pointer movement beyond 6 px between
  press and release is treated as an orbit drag, not a selection
  (`frontend/src/ui/pointerGesture.ts`).
- In live mode, the synthetic demo feed control (when the backend exposes it) is labelled
  `demo feed` and is clearly synthetic. The backend has no per-event real/synthetic provenance
  field, so do not present a live-feed row as proof of real telemetry. Source:
  `frontend/src/ui/hud.ts`, `frontend/src/ui/feedControl.ts`, `frontend/src/ui/panels.ts`.

### 3. Recorded Demo replay (the defence safety net)

Click **Demo** in the replay controls, or open one of these relative deep links:

```text
?replay=demo#/space/room
?replay=demo&at=32#/space/room   # paused at 32 s for rehearsal
```

What is actually bundled and deterministic (`frontend/src/ui/demoScenario.json`,
`simulator/demo_scenario.py`):

- Name `defence-demo`; **39 events** from 2026-03-12 09:00:01 UTC to 09:01:00 UTC (1–60 s
  scripted offsets). Severity: 0 info, 6 low, 4 medium, 17 high, 12 critical.
- Types cover recon/scan, web attack, phishing, credential attack, C2, lateral movement,
  data exfiltration and ransomware across all six kill-chain stages. Its sensor label is
  `demo-scenario`; it is **not** the mixed Zeek/Suricata/syslog/Windows Event scenario. A
  separate synthetic simulator scenario (`ransomware-municipal`, 40 steps, 180 s) exists for
  provenance comparison only; it is not part of the bundled Demo and is not executed in this
  walkthrough.
- Demo works without a backend, ignores the live feed, shows badge **SIMULATED · DEMO**, and
  never stores events in the backend. Therefore the MCP server cannot look up `demo-*`
  events; MCP lookups need stored events from a local synthetic setup outside this walkthrough.
- Replay controls: Live / Demo / History; play/pause; speeds 0.5×, 1×, 2×, 4×; scrub bar;
  progress note (e.g. `Simulated scenario · no real traffic · 1 / 39 events`). History offers
  5m / 15m / 1h / 24h windows, reads at most 3,000 newest stored events, and says when the
  window is capped. Empty-window, loading and unreachable-backend messages are distinct.
- The deep link `?replay=demo` is consumed once for that room URL; switching modes or leaving
  the room clears the replay query through history replacement. Re-entering the exact
  deep-link URL starts the demo again. Sources: `frontend/src/ui/replay.ts`,
  `frontend/src/ui/replayLink.ts`, `frontend/src/ui/replayMath.ts`.

### 4. Drill-down timeline

While a replay (Demo or History) is loaded, the timeline appears under the room:

- One row per kill-chain stage and contribution marks for events; dense periods show count
  badges. The playhead follows the replay and can be dragged; the Replay controls also scrub.
- Click or focus a mark and press Enter/Space to select it. The mark highlights its device and
  draws the arc; the detail row shows time, offset, type, severity, source → target, MITRE
  technique, sensor and note. Keyboard: Tab to a mark, Enter/Space opens, ←/→ step between
  events, Esc clears. On compact screens use the Timeline dock button.
- Clicking an asset filters the timeline to that asset; **All assets** clears it. A native
  attack filter appears when loaded events carry `meta.scenario`; it combines with the asset
  filter. The timeline caps at 2,000 events and says when it dropped older items.
- In Easy mode the attack/asset filters are hidden; the timeline and marks still work.
  Sources: `frontend/src/ui/timeline.ts`, `frontend/src/viz/timelineMath.ts`,
  `frontend/src/viz/killChain.ts`.

### 5. Investigate on the network map (source-validated; backend actions outside this walkthrough)

The map and investigation panels are present in a Room, with the read-only panel content
described below revalidated from source. Opening an event's investigation, **Analyse**,
**Mark as patched**, device **Save** and **Check NVD now** require a local backend and some make
write or external requests; they are **not** part of the offline read-only walkthrough.

- From an event row/card choose **Investigate event**, or use **Map** in the room header.
  **Physical** lines are recorded cables; **Logical** lines are recorded conversations; a
  redundant pair with the same group name counts as one router. Hover cables (desktop) for port
  labels; use + / − / Fit, drag to pan, wheel/pinch to zoom. Device nodes are keyboard reachable
  (Tab, Enter/Space).
- **Search devices** in the map header matches only already-loaded device names and types — never
  raw IDs, IP addresses, interfaces or tags — and makes no additional API requests. Selecting a
  result selects it and reveals it at readable scale on the active Physical or Logical layer;
  **Clear** empties the query without changing the selection. Arrow keys move through results,
  Enter selects, and Escape clears the query before closing the map. Sources:
  `frontend/src/ui/networkMap.ts`, `frontend/src/ui/networkSearch.ts`,
  `frontend/src/ui/networkReveal.ts`.
- With an event, the map draws the **calculated likely path** (shortest route over recorded
  links), source/target, alternates and reachable neighbours. It is **not observed** and
  "reachable" does not mean "attacked". If no route can be calculated, the reason is shown
  instead of a guessed path.
- The side panel shows device model/version/interfaces/VLANs, open CVE count, CVE statuses
  (`vulnerable`, `patched`, `possible`, `not_listed`, `unknown`), and **Analyse**. With
  `AI_ANALYSIS=false`, Analyse answers with built-in rules; optional backend AI analysis is a
  separate setting. **Download report** saves a local Markdown report. **Mark as patched** and
  device **Save** write to the local database over `PUT`/`PATCH`; **Check NVD now** sends the
  product name/version to NVD. None of these actions are exercised in this walkthrough.
  Sources: `frontend/src/ui/networkMap.ts`, `frontend/src/ui/investigation.ts`,
  `frontend/src/ui/deviceDetails.ts`, `frontend/src/ui/eventExport.ts`.
- **Export events** in the Events panel respects active severity filters. In replay it
  exports the loaded replay events (so Demo export is local and synthetic); in live mode it
  reads up to 10,000 newest stored events and says if it truncated or fell back to on-screen
  rows. CSV cells are formula-escaped for spreadsheet safety. Source: `frontend/src/main.ts`.

### 6. Synthetic office building (`#/building`) — Aster Tower default, Meridian alternative

The page is explicitly tagged **Synthetic · not live telemetry** and makes no backend, room
or live-feed calls. **The default is the fictional Aster Tower high-rise**; the original
fictional **Meridian House** three-floor office remains selectable from the **Synthetic model**
selector (`frontend/src/scene/towerModel.ts`, `frontend/src/ui/buildingPage.ts`).

Use the **3D / Floor plan** switch to change views. Both show the same fictional model, selection
and explicit synthetic evidence fixture. The 2D floor plan is a fictional schematic built from
the demo model — not a real facility layout — and cross-floor route continuation is shown as
text only: no cable is invented across floors and no route implies causation. If WebGL is
unavailable or the optional 3D view fails, the page opens the floor plan without WebGL and shows
an honest notice (failed 3D downloads also offer **Retry 3D view**).

**Aster Tower (default):**

- Explicitly fictional ten-floor high-rise with **60 rooms, 67 devices, 66 modeled cable links
  and four synthetic fixtures**. It uses no real facility plans, real inventory or telemetry,
  and is not derived from any observed network.
- Desktop starts on the **whole-building overview**; compact/coarse layouts (`max-width: 900px`
  or coarse pointer) start focused on **L0**. The synthetic model selector switches to
  Meridian House and rebuilds the active view. The floor plan uses a floor directory as its
  whole-building view, native room/device controls and numbered markers on narrow phones; only
  the validated floor-level cable segment is drawn.
- A near-canvas **elevator-like floor picker** shows the current floor/room indicator, direct
  floor selection (vertical rail on desktop, native select on compact), previous/next floor
  controls and an **Overview** toggle. It has accessible labels, live-region announcements and
  Escape focus return. The sidebar **View** tree also switches overview → floor → room; on the
  tower variant room lists collapse to the active floor.
- **Building search** covers floors, rooms and devices in the active model, with type/floor
  filters, keyboard navigation and device focus/selection.
- **Synthetic events** are four tower fixture records: L0 reception terminal → L0 riser switch
  (low); L9 file server through the riser to L0 switch (high); L5 research workstation → L3
  switch (medium); L9 core router → L9 riser switch (critical). Clicking one highlights its
  predefined modeled cable route; **Clear evidence** removes it. Paths are explicit fictional
  **modeled topology**, not live observation, not actual traffic and not proof of causation.
  Imported logs remain a separate local preview and do not establish physical incident movement.
  Sources: `frontend/src/scene/towerModel.ts`, `frontend/src/scene/towerEvidence.ts`,
  `frontend/src/scene/buildingEvidence.ts`, `frontend/src/viz/buildingRoutes.ts`.

**Meridian House (selectable alternative; historical 0.4.0 verification baseline):**

- The original fictional three-floor model described for historical verification: **62
  devices** — `L0 · Reception & Meeting` (18 devices), `L1 · Studio & Support` (22), `L2 ·
  Operations & Equipment` (22) — with 29 room/lobby/riser entries (Reception, Meeting Room A,
  Collaboration Room, Print & Archive, Open Workspace, Support Office, Records Office; Design
  Studio, Project Room, Finance Office, Archive Room, Open Studio, Meeting Room B, Break Room,
  Support Desk; Network Operations, Operations Office, Equipment Room, Power & UPS, Training
  Room, Meeting Room C, Engineering Lab, Facilities Office; plus Lobby & Circulation and
  Service Riser on each floor).
- Meridian keeps its own four fixture records (reception terminal link; workspace session to
  archive NAS; studio workstation to file server; training workstation to backup NAS) and its
  illustrative modeled cable routes. The 0.4.0 checks in
  [`local-product-verification.md`](local-product-verification.md) verified this Meridian model,
  not the current Aster Tower default.
- Use the **View** buttons to switch Whole building → floor → room. Click a floor, room or
  device in the scene to populate **Selected target** (a 6 px movement threshold distinguishes
  click from drag); the panel lists floor, room and device counts. Sources:
  `frontend/src/scene/buildingModel.ts`, `frontend/src/scene/buildingEvidence.ts`,
  `frontend/src/viz/buildingRoutes.ts`.
- If the optional 3D module is missing, fails to load, has an unexpected interface or cannot
  start WebGL, the page shows an explicit notice and opens the 2D floor plan instead of a blank
  page. If the bundled floor plan itself cannot start, a **Floor plan could not be shown**
  fallback links back to Workspace. Sources:
  `frontend/src/ui/buildingData.ts`, `frontend/src/ui/buildingPage.ts`,
  `frontend/src/ui/buildingFloorPicker.ts`, `frontend/src/ui/buildingFloorState.ts`,
  `frontend/src/ui/buildingDiscovery.ts`, `frontend/src/ui/buildingSearch.ts`,
  `frontend/src/ui/buildingSchematic.ts`, `frontend/src/ui/buildingSchematicLayout.ts`,
  `frontend/src/ui/buildingSchematicSession.ts`.

### 7. Local log evidence review (`#/logs`)

This is a **browser-memory preview**, not ingest. Use **Load synthetic sample (demo)** for
fictional RFC 5737 records, or choose a local file. File contents are not uploaded, stored or
sent to the scene, risk scores or database. Filenames are not shown or kept; the native input
value is cleared immediately.

**Final deployed behaviour (`8dd29a9`):** entering `#/logs` directly makes no backend request.
Asset matching uses only the read-only inventory already cached in the current session by an
opened Room (`mountLogsPage(pageRoot, () => inventory.assets)`). If no Room has loaded an
inventory yet, the cache is empty and every endpoint is shown as unmapped until a Room is
opened. The page does **not** fetch `/api/assets` itself. The earlier `0915386` checkpoint had
called `GET /api/assets` on entering Logs; that historical behaviour is recorded only in the
verification page and does not describe the final app.

Supported input formats (auto-detect or select explicitly):

| Format | What is accepted | Important limits |
|---|---|---|
| Normalized contract JSON | JSON array, single object or JSON Lines; needs `ts`, `type`, `severity`, `src`, `dst` | Timestamps need an explicit time zone; unknown types → Other, unknown severities → info; descriptions/meta are not displayed |
| Suricata `eve.json` | Only `event_type: "alert"` rows | `flow`/`dns`/`http`/`stats` are counted as skipped, never detections; levels 1/2/3 → high/medium/low, others → info |
| Zeek `notice.log` TSV | Classic `#fields` TSV notice log only | Not `conn.log`, `dns.log` or Zeek JSON; unclassified notices → Other/info; `#path` must be notice/notice.log if present |
| Syslog RFC 5424 | Version 1 header with timestamp and explicit time zone | RFC 3164 is rejected (no year/time zone); PRI is a log level, never attack severity; all rows show info/Other and message text is never shown |

Limits and privacy:

- UTF-8 text only; **2 MiB**, **5,000 records**, **16,384 characters per line**; binary/NUL/
  control characters are rejected. CSV is not supported.
- Duplicates are counted and removed; invalid rows are listed (first 100 shown) with counts;
  skipped reasons are counted. Filters: source severity, source format, asset link
  (matched / ambiguous / unmapped); 200 records per page with **Show more records**.
- **Discard results** cancels an in-progress read, clears all results and returns focus to
  the file input; leaving `#/logs` disposes the module and clears results. Records are never
  written to localStorage.
- The page footer states the boundary: local review only, not production ingest, no confirmed
  detection, no automatic intrusion/risk scoring.
- Since 0.6.0, **Download redacted summary (JSON)** prepares a local file only on an explicit
  click. It contains fixed-format aggregate counts, severity/source/matching categories and
  synthetic/imported provenance, never raw records, endpoints, asset names, file names,
  descriptions or absolute timestamps. The fixed file name is `threatscope-log-summary.json`.
  Counts may still be sensitive; decide manually whether to share the downloaded file.
- The local import module itself does not make network requests, upload files or write to the
  API. The hosted site can separately load static assets and emit hosting-platform page
  performance metrics; those are not log processing or an import destination.
- Synthetic sample check: 5 records → 4 unique, 1 duplicate, 0 skipped, 0 invalid; rows show
  type/severity/time and, when the cached inventory contains those assets, match Egov Portal /
  Municipal DC; without a cached inventory they show as unmapped. **Discard results** clears
  the table. Sources: `frontend/src/import/logImport.ts`, `frontend/src/import/parse.ts`,
  `frontend/src/import/validate.ts`, `frontend/src/import/fixtures.ts`.

### 8. AI workspace, skills and read-only MCP setup (`#/ai`)

This page is a **local guide and clipboard helper only**. It never starts processes, opens
sockets, runs commands or connects to an AI service/MCP server; status says
`Not connected in this browser · read-only`. It has three tabs:

- **Skills** — expandable overview of the four shipped Agent Skills in
  `mcp-server/skills/`: `threatscope-triage`, `threatscope-investigate`,
  `threatscope-report` and `threatscope-record-fix`. Install outside the app by copying those
  folders to your external client's skills directory and restarting the client; copy snippets
  are on the page (replace the placeholder repository path). The server also works without
  skills. `record-fix` is documented only; write tools stay off.
- **MCP** — local prerequisites and copy blocks for Claude Code, Codex, OpenCode and Cursor.
  Every snippet pins the loopback API and sets `THREATSCOPE_ALLOW_CHANGES=false`. Prerequisites
  include `uv` with Python 3.11+, existing private local `INGEST_TOKEN` configuration, and a
  separate local synthetic/demo-only database configured via `DATABASE_URL`. The local backend
  command is `AI_ANALYSIS=false make backend`; it disables optional backend AI analysis and is
  not a live connection.
  - Five read tools are real server capabilities: `get_overview`, `search_events`,
    `get_device`, `investigate_event`, `assess_event`. `assess_event` answers with local
    built-in rules unless optional backend AI analysis is enabled; enabling that optional
    backend analysis may forward the event to the backend's AI provider.
  - **External client cost and privacy are independent:** an external AI client may have its
    own pricing and data policies regardless of optional backend analysis. Optional backend
    analysis only controls whether the local backend calls its AI provider. Data read by an
    external AI client (device names, addresses, CVEs, log text) can leave your network under
    that client's policy. Use synthetic demo data and get permission before pointing it at a
    real network. No token value or generation step is shown.
  - Three write tools (`update_device`, `set_cve_patched`, `check_device_cves`) are off by
    default; the page provides no way to enable them. If enabled separately outside the app,
    they change ThreatScope records only, require a loopback API, and log every attempt to a
    local agent-changes log before sending. They are not used in this walkthrough.
- **Example** — deterministic local preview computed from `demoScenario.json`: 39 synthetic
  events, 17 high + 12 critical (29 high/critical), selected event IDs `demo-0009`,
  `demo-0010`, `demo-0023`, `demo-0024`, plus 4 safe read-only prompts. It is not AI output,
  not live history and does not calculate a path. Recorded replay events are not stored for
  MCP lookup.

Local test hygiene for any future MCP integration check: loopback backend with a separate
synthetic SQLite `DATABASE_URL`, `AI_ANALYSIS=false`, existing private local `INGEST_TOKEN`
configuration and `THREATSCOPE_ALLOW_CHANGES=false`; never point an external model or MCP
client at production/real data. Detailed commands are in `mcp-server/README.md`; they are not
needed for this offline walkthrough. Sources: `frontend/src/ui/aiWorkspace.ts`,
`frontend/src/ui/aiWorkspaceData.ts`, `mcp-server/threatscope_mcp/config.py`,
`mcp-server/threatscope_mcp/read_tools.py`, `mcp-server/README.md`.

## Keyboard and mobile tips

| Context | Tips |
|---|---|
| Workspace / Guide | **Tab** reaches the native Guide button in the header; **Enter/Space** opens the inline non-modal panel and moves focus into it. **Escape** or Close returns focus to Guide. The panel scrolls with the Workspace page and has no fixed overlay. |
| Room / HUD | Press **H** to hide all panels for a clean scene; press **H** again or **Show panels · H** to reveal and restore focus. Ignored while typing in a field or when a dialog is open. |
| Events panel | Collapse with the header control; drag the left separator or focus it and use ←/→ (16 px steps) / Home (default); double-click resets width. Turn severity filters on/off; all-off shows a reset button. |
| Replay | Native buttons and range input are keyboard operable; play/pause, speed and scrub update the progress live region. Easy mode removes History and speed rows; Live/Demo remain. |
| Timeline | Tab to marks; Enter/Space selects; ←/→ steps; Esc clears. On phones drag the playhead or scrub with Replay. |
| Dialogs / map / AI | Dialogs trap Tab and close on Escape, returning focus to the opener. Map nodes accept Enter/Space; map search uses ArrowUp/Down, Enter and Escape (clears the query before closing). AI tabs support ←/→/↑/↓ and Home/End. |
| Building | The 3D / Floor plan switch and floor picker are native controls. The floor plan uses native room/device buttons and keeps the model, selection and synthetic evidence fixture across view switches. |
| Phone / compact | Below 900 px (or short landscape phone) the app uses one bottom dock: **Replay**, **Timeline**, **Events**, one panel open at a time; Escape closes an open compact panel. Easy mode is the default on compact screens. Log table stacks into cards; controls target 44 px. |

## WebGL / render fallback, context recovery and deferred loading

- **Deferred loading states.** Opening a Room, or loading the deferred Room UI, Logs or AI
  module, shows an accessible loading view with no fake progress. **Back to workspace** and
  **Escape** return to Workspace; leaving prevents pending imports from mounting a stale view. Sources:
  `frontend/src/ui/routeRecovery.ts`, `frontend/src/ui/modulePages.ts`, `frontend/src/main.ts`.
- **Room failures are distinct.** A failed chunk download shows a room-load error; a browser
  that cannot start WebGL shows **3D rendering unavailable** with WebGL/hardware-acceleration
  guidance; a scene-start error after download says the 3D room could not start. Each recovery
  view keeps the route/header real, offers reload and back links, and leaks no raw error text.
  Workspace, Logs and AI still work. Sources: `frontend/src/main.ts`,
  `frontend/src/ui/modulePages.ts`, `frontend/src/ui/routeRecovery.ts`.
- **Logs/AI failures are distinct too:** missing module, download error, invalid module and
  mount failure each have their own copy, and loading states state that no backend or external
  AI call is made.
- **Building failure falls back to the floor plan:** if the optional 3D module is missing,
  fails to download, is invalid or cannot start WebGL, an explicit notice is shown and the 2D
  floor plan opens without WebGL; failed 3D downloads can be retried. If the bundled floor plan
  itself cannot start, a **Floor plan could not be shown** fallback appears with a Workspace
  link. Sources: `frontend/src/ui/buildingPage.ts`, `frontend/src/ui/buildingData.ts`,
  `frontend/src/ui/buildingModeSwitch.css`, `frontend/src/ui/buildingSchematic.ts`.
- **Room context recovery (0.9.0):** a lost WebGL context pauses the room, its live feed and
  any playing replay, and shows an interrupted view. If the browser restores the context, the
  same scene resumes and replay stays paused until the user resumes it. After about 8 seconds
  without restoration, the view becomes terminal and offers explicit Reload and Back actions
  (no auto-reload). Figure exports refuse to capture from interrupted or stale room views.
  Sources: `frontend/src/main.ts`, `frontend/src/ui/routeRecovery.ts`,
  `frontend/src/ui/figureExportState.ts`.
- **Building context recovery (0.9.1; floor-plan option in 0.10.0):** a lost WebGL context
  pauses the synthetic building scene and shows an accessible interruption notice; restoration
  resumes the same scene, floor, camera and selected evidence fixture. After about 8 seconds it
  offers Reload, Back to workspace and **Open floor plan**, with no automatic retry. Switching the
  model or leaving the route disposes the interrupted renderer. Sources:
  `frontend/src/ui/buildingPage.ts`, `frontend/src/scene/buildingContextLifecycle.ts`.

## Honest limitations

- **Diploma prototype, not production.** The app is publicly hosted for the diploma demo at
  `app.threatscope.dpdns.org` (public verification: v0.9.1, historical); the v0.10.0 source
  release candidate is not live until the coordinator verifies it. It still makes no
  auth-hardening or real-telemetry claims. The browser UI is English-only; the landing site has
  other languages. Local CORS defaults are loopback/dev origins.
- **Provenance:** the API has no per-event synthetic/real flag. Replay is explicitly
  `SIMULATED · DEMO`; a live synthetic demo feed is labelled where the feed control is shown,
  but a real ingested feed would otherwise look the same. Building and Logs/AI pages have fixed
  provenance chips and no live feed. Synthetic fixtures, recorded replay and local preview
  records are never confirmed evidence or live telemetry.
- **Demo vs stored data:** recorded Demo events are bundled in the frontend and not stored;
  MCP cannot read them. MCP lookups need stored events from a separate local synthetic setup.
  The bundled Demo uses `demo-scenario` as its sensor; the mixed-source scenario is the
  separate `ransomware-municipal` simulator scenario and is not executed in this walkthrough.
- **Risk and analysis:** risk scores update when new events arrive and can be stale between
  events; missing risk is shown as pending/no data, never invented. Analysis uses built-in
  rules by default; optional backend AI is off in this setup and falls back to rules on
  failure. An external AI client may have independent pricing and data policies regardless of
  optional backend analysis.
- **Logs:** preview only; cached-session-inventory matching; no request to `/api/assets` on
  the direct `#/logs` route. No CSV, no RFC 3164, no Zeek conn/dns/JSON, no Windows Event XML
  in this local preview. Backend raw ingest supports `zeek`, `suricata`, `syslog`, `win_evtx`,
  which is a different path and is not exercised here.
- **AI/MCP:** the `#/ai` page is not connected to anything; MCP is a separate local stdio
  package. Write tools are off by default, `record-fix` is documented only, and an external
  model may receive sensitive data under its own policies. `assess_event` uses local rules
  unless optional backend AI analysis is enabled elsewhere; external client pricing and data
  policies remain independent of that backend switch.
- **Office building:** fictional Aster Tower is the default (ten floors, 60 rooms, 67
  devices, 66 modeled cable links, four synthetic fixtures); fictional Meridian House remains
  the selectable three-floor, 62-device alternative with its own four fixtures. Neither uses
  real facility plans, inventory or telemetry: the 2D floor plan is fictional schematic
  geometry from the same demo model, cross-floor continuation is text only, and routes are
  illustrative synthetic modeled cable paths — not observations or proof of causation. Imported
  logs remain separate and do not establish physical incident movement.
- **Figures and exports (shipped in v0.9.1; present in v0.10.0 source):** **Settings → Figures** in a room offers scene/HUD PNGs and
  State JSON (not redacted; State JSON requires explicit confirmation and may call read-only
  `/api/state` and selected asset risk). It also offers **Synthetic timeline SVG** only while
  the exact bundled Demo is loaded: a safe standalone vector (`threatscope-synthetic-timeline.svg`)
  of the full 39-event fixture with relative times and filters not applied. The generic
  on-screen **Timeline SVG** button remains hidden because `main.ts` does not pass
  `getTimelineSvg`; `getReplay` is also not passed, so State JSON carries Demo relative replay
  metadata in Demo and `replay: null` in Live/History. The Settings **Bloom glow** switch is
  persisted, but the current room renderer hard-codes bloom off, so do not demo it as a
  visible room effect. See `docs/design/figures.md` for the full figure workflow and limits.
- **Known minor UI issue:** synthetic building event rows still include the provenance word
  `demo` in the endpoint/source line because the raw fixture's `source: 'demo'` is read as an
  endpoint by `describeEvidence`; not fixed in this docs/guide change.
- **Testing limits:** the historical 0.4.0 revalidation ran source checks plus headless Chrome
  at 1440×900, 390×844 and 320×844 against Meridian House; no physical phone, no landscape
  re-test, and no backend/MCP pytest run in that workspace (dependencies absent). Historical
  0.9.1 descriptions were checked against source and the verified public app, including its
  synthetic localhost guide pass. The 0.10.0 source copy is checked against current source;
  integrated browser QA is coordinator-run and the public app is not yet verified for 0.10.0.
  See the verification page for historical evidence.

## Source map

| Topic | Existing files used |
|---|---|
| Routes, header, pages | `frontend/src/ui/shellRoutes.ts`, `frontend/src/main.ts`, `frontend/src/ui/shellHeader.ts`, `frontend/src/ui/modulePages.ts` |
| Workspace, guide, settings, modes | `frontend/src/ui/menu.ts`, `frontend/src/ui/productGuide.ts`, `frontend/src/styles/productGuide.css`, `frontend/src/ui/settings.ts`, `frontend/src/ui/uiMode.ts`, `frontend/src/ui/compact.ts`, `frontend/src/ui/panels.ts`, `frontend/src/ui/figures.ts` |
| Room HUD, replay, timeline | `frontend/src/ui/hud.ts`, `frontend/src/ui/replay.ts`, `frontend/src/ui/replayLink.ts`, `frontend/src/ui/replayMath.ts`, `frontend/src/ui/timeline.ts`, `frontend/src/viz/timelineMath.ts`, `frontend/src/viz/killChain.ts`, `frontend/src/ui/demoScenario.json` |
| Network map, investigation, exports | `frontend/src/ui/networkMap.ts`, `frontend/src/ui/networkSearch.ts`, `frontend/src/ui/networkReveal.ts`, `frontend/src/ui/investigation.ts`, `frontend/src/ui/deviceDetails.ts`, `frontend/src/ui/eventExport.ts`, `frontend/src/main.ts` |
| Synthetic office | `frontend/src/ui/buildingPage.ts`, `frontend/src/ui/buildingData.ts`, `frontend/src/ui/buildingFloorPicker.ts`, `frontend/src/ui/buildingFloorState.ts`, `frontend/src/ui/buildingDiscovery.ts`, `frontend/src/ui/buildingSearch.ts`, `frontend/src/ui/buildingSchematic.ts`, `frontend/src/ui/buildingSchematicLayout.ts`, `frontend/src/ui/buildingSchematicSession.ts`, `frontend/src/ui/buildingModeSwitch.css`, `frontend/src/ui/buildingSchematic.css`, `frontend/src/scene/towerModel.ts`, `frontend/src/scene/towerEvidence.ts`, `frontend/src/scene/buildingModel.ts`, `frontend/src/scene/building.ts`, `frontend/src/scene/buildingEvidence.ts`, `frontend/src/scene/buildingLabels.ts`, `frontend/src/viz/buildingRoutes.ts` |
| Loading/recovery | `frontend/src/ui/routeRecovery.ts`, `frontend/src/ui/modulePages.ts`, `frontend/src/main.ts` |
| Local logs | `frontend/src/import/logImport.ts`, `frontend/src/import/parse.ts`, `frontend/src/import/validate.ts`, `frontend/src/import/fixtures.ts` |
| AI/MCP guide, server, skills | `frontend/src/ui/aiWorkspace.ts`, `frontend/src/ui/aiWorkspaceData.ts`, `mcp-server/README.md`, `mcp-server/threatscope_mcp/config.py`, `mcp-server/threatscope_mcp/read_tools.py`, `mcp-server/skills/*/SKILL.md` |
| Backend auth, config, ingest | `backend/app/main.py`, `backend/app/api/ingest.py`, `backend/app/core/config.py`, `backend/tests/test_ingest_auth.py` |
| Simulator fixtures | `simulator/README.md`, `simulator/simulate.py`, `simulator/demo_scenario.py`, `simulator/scenarios/ransomware-municipal.json`, `simulator/demo/defence-demo.json` |
| Existing supporting docs | `docs/design/ai-workspace.md`, `docs/design/figures.md`, `CHANGELOG.md`, `README.md` |
