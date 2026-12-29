# Diploma demo walkthrough — ThreatScope 3D (verified v0.13.0)

A 5–8 minute, read-only walkthrough for a diploma audience using only the bundled synthetic
fixtures and browser previews. It requires no **local backend setup**, local install, simulator,
real log file or external AI service. Bundled Demo, Building, Logs and the AI guide render
without a local setup; the hosted Room may issue normal read-only demo API/WebSocket requests,
and no zero-network claim is made. Verified against public release **v0.13.0** — check
**Settings → What's new** and `CHANGELOG.md` for newer releases.

## Public entry points

- Landing site: <https://threatscope.dpdns.org>
- App: <https://app.threatscope.dpdns.org> — verified public release **v0.13.0** (check
  **Settings → What's new** for newer releases)
- Routes:
  - Workspace: <https://app.threatscope.dpdns.org/#/>
  - Recorded Room Demo: <https://app.threatscope.dpdns.org/?replay=demo#/space/room>
  - Demo paused at 0:40: <https://app.threatscope.dpdns.org/?replay=demo&at=40#/space/room>
  - Office building: <https://app.threatscope.dpdns.org/#/building>
  - Logs: <https://app.threatscope.dpdns.org/#/logs>
  - AI workspace: <https://app.threatscope.dpdns.org/#/ai>

Keep the demo read-only: do not use **New space**, edit/delete custom spaces, device **Save**,
**Mark as patched**, **Check NVD now**, **Analyse**, live ingest, or any copied AI/MCP setup
snippet. Write tools stay off, and no credentials or real data are needed. Never present
synthetic fixtures, recorded replay or local previews as live telemetry or confirmed evidence.

## 1. Workspace home (`#/`) — about 1 minute

Open the app home and point out:

- **Workspace**, the sidebar version **v0.13.0**, and **Settings → What's new** showing
  **ThreatScope 3D v0.13.0**.
- The connection chip (`CONNECTED`, `CONNECTING`/`RECONNECTING`, or `OFFLINE · MOCK`) describes
  the feed link only, not whether events are real telemetry.
- **Spaces** lists the built-in **Room** plus any custom spaces; leave custom-space edit and
  delete actions untouched.
- **Tools** has **Building** (tag **Synthetic**), **Logs** (“Local log preview and redacted
  counts”) and **AI** (“Guide to external skills and MCP setup”). **Data provenance** states the
  Rooms / Building / Logs & AI boundaries.
- The optional **Guide** button opens the inline, non-modal **Guided investigation** panel. It
  is closed by default and the guide itself makes no network, storage, telemetry or AI calls.
  **Tab** reaches it, **Enter/Space** opens it, and **Escape** or the close button returns
  focus.

**Say:** this is a student diploma prototype and public demo at verified release v0.13.0, not a
production detection service. The app UI is English-only; the landing site has English, Russian
and Kazakh pages.

Screenshot: [Workspace desktop](images/releases/0.6.1/workspace-desktop.png).

## 2. Recorded Room Demo (`?replay=demo&at=40#/space/room`) — about 1.5 minutes

Open the paused deep link so the moment is repeatable. Point out:

- The **SIMULATED · DEMO** badge and replay controls **Live / Demo / History**, play/pause,
  speeds **0.5x / 1x / 2x / 4x**, scrub bar and progress note
  **“Simulated scenario · no real traffic”**.
- The HUD banner (threat level, severity counts, kill-chain stages, connection chip) and the
  **Events** panel. Click an event row to select its target and open the asset card; missing
  values show `—`, and risk is shown only when backend data is available. Leave **Investigate
  event**, **Details and CVEs**, **Show on map** and other backend-dependent or write actions
  untouched in this read-only walkthrough.
- **H** hides all HUD panels for a clean scene; **Show panels · H** restores them. Severity
  filters have a **Show all severities** recovery. Collapse or resize Events; focus the separator
  and use **←/→** or **Home**, or double-click to reset.
- The **Timeline** under the room has one row per kill-chain stage. **Tab** to a mark,
  **Enter/Space** selects it (highlighting the device, arc and detail), **←/→** steps between
  events and **Escape** clears. Clicking an asset filters the timeline; **All assets** clears it.
- In the room header, **Devices** (devices icon; available only while the Room 3D scene is usable
  and hidden in figure mode) opens the placed-device directory. It lists only components already
  placed in the current in-memory room layout, separate from the network-wide **Map**, and
  searches visible kinds and loaded human-readable names. Type a kind or name, then choose a row
  with the native button, **Tab** and **Enter** (or touch/pointer) to close the dialog, focus that
  exact existing component in the 3D scene, open its ordinary asset card and return focus to the
  scene. Duplicate labels get
  stable layout ordinals; unbound devices and unavailable names or bindings are labelled honestly,
  and raw identifiers or IP literals are not substituted as directory labels or search fields
  (ordinary app views and asset cards still show existing asset information and may be
  non-redacted). It makes no new API, WebSocket, storage or topology query. **Escape** closes the
  dialog without closing the underlying compact dock.
- In the room header, **Map** opens the network map. **Physical** and **Logical** lines depict
  configured/recorded inventory fixture links (cables / conversations respectively), not
  directly observed real cabling or traffic; a redundant pair counts as one router.
  **Search devices** matches only already-loaded names and types, not IDs, IPs, interfaces or
  tags, and makes no extra API request; **↑/↓** moves results, **Enter** selects/reveals and
  **Escape** clears the query before closing. Focused network nodes pan into view without changing
  zoom or selection. With an event, the highlighted path is a
  **calculated, model-based likely path** over those links — illustrative, not observed — and
  “reachable” does not mean attacked.
- On compact screens the bottom dock has **Replay**, **Timeline** and **Events**; Easy mode is
  the compact default and removes History/speed/filter controls.

**Say:** the bundled recorded fixture is `defence-demo`: **39 events** from 2026-03-12
09:00:01–09:01:00 UTC, sensor `demo-scenario`, rendering without a local backend setup (the
hosted Room may make normal read-only demo API/WS requests) and never stored in the backend or
available to MCP lookup. It is **not live detection**, and it is separate from the Building
fixtures and from the separate `ransomware-municipal` simulator scenario. **History** windows
(5m / 15m / 1h / 24h) require a configured backend connection; **Demo** renders without a local
backend setup.

Screenshot: [Room devices mobile](images/releases/0.13.0/room-device-directory-mobile.png)
(wholly fictional local Custom Synthetic Room fixture, English UI).

## 3. Synthetic office building (`#/building`) — about 1.75 minutes

Open the office route. The header reads **Synthetic demo / Office building / Simulated fixtures ·
not live telemetry**, with the chip **Synthetic · not live telemetry**. The page is a standalone
local synthetic model — never the API event stream or loaded real topology — and states that no
backend, workspace or live feed is connected.

- **Aster Tower** is the default fictional model: **10 floors, 60 rooms, 67 devices, 66 modeled
  cable links** and four synthetic fixture events. The **Synthetic model** selector also offers
  **Meridian House · 3 floors** (62 devices, its own four fixtures). Both models are fictional;
  neither uses real facility plans, real inventory or telemetry.
- Use the **3D / Floor plan** switch. Both views share the same fictional model, selection and
  explicit synthetic evidence fixture. If WebGL is unavailable or the 3D view fails, the floor
  plan opens without WebGL and shows a notice; a failed 3D download can offer **Retry 3D view**.
- The elevator-style floor bar offers **Overview**, previous/next floor and direct floor choices;
  the **View** tree switches whole building → floor → room. Building search covers floors, rooms
  and devices with type/floor filters and keyboard result selection. Clicking a floor, room or
  device fills **Selected target**.
- Under **Synthetic events**, select one explicit fixture to highlight its illustrative modeled
  cable route; **Clear evidence** removes it. Paths are fictional modeled topology, not observed
  telemetry or proof of cause.
- In **Floor plan**, choose a floor or room to open its fictional schematic. In a focused
  floor/room, **Download floor SVG** is an explicit local action producing the fixed filename
  `threatscope-synthetic-floor.svg`; in the overview the panel says **Choose a floor to export**.
  It rebuilds canonical bundled model geometry with room labels, generic device symbols and only
  canonical physically depicted floor segments; cross-floor continuation is text only. It makes
  no network or storage request and contains no raw records, internal IDs, hosts, addresses,
  timestamps or real telemetry.

**Say:** Aster Tower and Meridian House are invented demonstration models, and the 3D and 2D
views show the same fictional model and evidence fixture. The 2D plan is not a real facility
plan, depicted/logical segments are modeled rather than real observed telemetry, and no route is
proof of causation. Imported logs remain separate and do not establish physical incident
movement.

Screenshots: [Aster Tower overview](images/releases/0.7.0/aster-tower-overview.png) ·
[2D floor mobile](images/releases/0.10.0/aster-2d-floor-mobile.png) ·
[Synthetic floor SVG preview](images/releases/0.11.0/synthetic-aster-floor-preview.png).

## 4. Local Logs (`#/logs`) — about 1.5 minutes

Open the Logs route. The header reads **Logs / Log import / Local preview · nothing sent**, with
the chip **Local tool · no live feed**.

- Click **Load synthetic sample (demo)** (5 records → 4 unique, 1 duplicate, 0 skipped, 0 invalid,
  using fictional RFC 5737 addresses; message text is not shown) or choose a local file.
- Supported inputs are **Normalized contract JSON**, **Suricata `eve.json`** (only
  `event_type: "alert"` rows become records; others are counted as skipped), **Zeek `notice.log`
  TSV** (classic notice TSV only, not `conn.log`, `dns.log` or Zeek JSON) and **Syslog RFC 5424**
  (RFC 3164 is rejected). Files are UTF-8 text, up to **2 MiB**, **5,000 records** and
  **16,384 characters per line**; CSV is not supported.
- Filters cover **Source severity**, **Event type**, **Source format** and **Asset link**, with
  **Clear filters**. The review shows a fixed **200-row** page with **Previous** / **Next**
  controls above and below the records. Asset matching uses only inventory already cached in
  the current session by an opened Room; opening `#/logs` directly triggers no backend request
  from the preview. **Discard results** cancels an in-progress read and clears the review;
  leaving the page also clears it.
- The **Redacted aggregate summary** section has **Download redacted summary (JSON)**. On an
  explicit click it creates `threatscope-log-summary.json` locally: fixed categories and
  aggregate counts for all unique imported records regardless of filters or page, with no raw
  records, hosts, IPs, asset names, filenames, paths or times. Counts may still be sensitive, so
  decide manually before sharing the file.

**Say:** this is a browser-memory preview only — nothing is uploaded, stored or ingested, the
scene and risk scores do not change, and preview rows are not confirmed detections or automatic
risk scoring.

Screenshot: [Redacted synthetic summary](images/releases/0.6.0/redacted-synthetic-summary.png).

## 5. AI workspace and synthetic figures (`#/ai`, then Room Settings) — about 1.5 minutes

Open the AI workspace. The header reads **AI / AI workspace / External skills & MCP setup
guide**, with the chip **Local tool · no live feed** and status **Not connected in this browser
· read-only**.

- **Skills**, **MCP** and **Example** are native tabs (arrow keys and Home/End navigate). They
  document the repository's local Python stdio MCP package in `mcp-server/` and four shipped
  skills: `threatscope-triage`, `threatscope-investigate`, `threatscope-report` and
  `threatscope-record-fix`. `record-fix` is documented only; write tools are off by default.
- Copyable setup snippets for Claude Code, Codex, OpenCode and Cursor pin the loopback API
  `http://127.0.0.1:8000` and `THREATSCOPE_ALLOW_CHANGES=false`. Prerequisites include a private
  local `INGEST_TOKEN`, a separate synthetic `DATABASE_URL` and `AI_ANALYSIS=false make
  backend`. Write tools stay off; no token values are shown.
- **Example** is a deterministic local preview from the bundled 39-event fixture (17 high, 12
  critical), not AI output, live history or a calculated path. Recorded Demo events are not
  stored, so the MCP server cannot look them up.

**Say:** this page is a setup guide, not a browser-connected AI or MCP client — the browser
cannot start or connect to the local stdio server, and the workspace itself makes no network
request, runs no commands and stores no settings. An external AI client may receive data such as
device names, addresses, CVEs and log text under its own pricing and data policies; use demo
data and get permission before pointing it at a real network. Keep writes off, make no universal
detection claim, and do not run snippets during the read-only demo.

Then show the two safe synthetic vector exports:

- **Building → Floor plan → Download floor SVG** (already shown above): canonical synthetic floor
  fixture, explicit click, fixed local file, no raw records/IDs/real telemetry.
- **Room Settings → Figures → Synthetic timeline SVG** appears only while the exact bundled
  Demo is loaded, never in Live or History. An explicit click saves
  `threatscope-synthetic-timeline.svg`: full 39-event fixture, relative offsets, kill-chain stage
  labels, severity shapes, the label **Fictional recorded demo · not observed telemetry** and
  timeline filters not applied. It contains no event IDs, hosts, IPs, file names, messages,
  absolute timestamps or external references, and makes no network/storage call.

**Caution:** other current-room exports — **Scene PNG**, **Scene + HUD PNG**, **State JSON (not
redacted)…** and the on-screen **Timeline SVG** if shown — are **not redacted** and may contain
room identifiers, device names, backend state and visible events. **State JSON** requires an
explicit confirmation first and may then call read-only `/api/state` plus the selected asset's
risk; **Cancel** or **Escape** makes no request. Only the **Synthetic timeline SVG** and the
Building **floor SVG** are standalone synthetic fixture exports.

Screenshot: [Synthetic timeline preview](images/releases/0.9.0/synthetic-timeline-preview.png).

## 6. Close and known limits — about 1 minute

- **Status:** verified public release **v0.13.0** (check **Settings → What's new** and
  `CHANGELOG.md` for newer releases); diploma prototype, not production. No claim of production
  auth hardening, real telemetry or universal detection. The v0.12.1 fixes cover route-scoped
  Room dialog cleanup, stale response/export ownership, Building renderer intent and keyboard map
  focus.
- **Provenance:** Room Demo is a recorded synthetic fixture; Building is a standalone local
  synthetic Aster Tower / Meridian House model with explicit fixtures, never the API event stream
  or real topology; Logs is a local browser preview; AI is a local setup guide. None is live
  evidence, and no synthetic or model-based route proves cause.
- **Backend:** Live/History, saved-space writes, device/CVE changes and ingest require a
  configured backend connection. The public hosted app uses its demo backend (this walkthrough
  stays read-only); local developer checks should use a separate synthetic loopback backend,
  auth-required with a privately configured `INGEST_TOKEN`, on a separate local synthetic
  database, never production/shared data, with optional backend AI analysis off
  (`AI_ANALYSIS=false`). The public demo needs no simulator.
- **Assessment:** do not fabricate an assessment. Analysis uses built-in rules by default;
  optional backend AI analysis is off in this setup and external client policies are separate.
  Missing data is shown as missing/pending, never invented.
- **Limits:** the browser UI is English-only; the landing site is English/Russian/Kazakh. No
  real logs, credentials, real attack execution instructions or weapon details are needed for
  this demo.

## Keyboard quick reference

| Context | Keys / controls |
|---|---|
| Workspace / Guide | **Tab** to **Guide**, **Enter/Space** opens, **Escape** or close returns focus |
| Room HUD | **H** hides panels; **H** again or **Show panels · H** restores focus |
| Events | Header collapse; focus separator with **←/→** (16 px steps) / **Home**; double-click resets |
| Replay | Native buttons and range input; play/pause, speed, scrub |
| Timeline | **Tab** to marks, **Enter/Space** select, **←/→** step, **Escape** clear |
| Room devices | **Tab** to **Devices**, **Enter/Space** opens; type to filter; **Tab** and **Enter** choose a row; **Escape** closes the dialog |
| Network map | **Enter/Space** activates nodes; focused nodes pan into view; search **↑/↓**, **Enter**, **Escape** clears before closing |
| Dialogs / AI | Dialogs trap **Tab** and close on **Escape**; AI tabs use arrow keys and **Home/End** |
| Building | Native floor, room and device controls; **3D / Floor plan** switch and floor picker |
| Logs | Native selects; **Previous** / **Next** pager groups above and below; **Discard results** clears |
| Compact | Bottom dock **Replay / Timeline / Events**; one panel open at a time; **Escape** closes an open dialog first, otherwise the dock |

## Committed synthetic screenshots

These are existing release captures from synthetic data. Older release numbers are historical
captures, not pixel-for-pixel current UI; the 0.13.0 Room devices capture uses a wholly fictional
local Custom Synthetic Room fixture with English UI.

| Topic | Screenshot |
|---|---|
| Workspace | [Desktop](images/releases/0.6.1/workspace-desktop.png) · [Mobile](images/releases/0.6.1/workspace-mobile.png) |
| Aster Tower | [Overview](images/releases/0.7.0/aster-tower-overview.png) · [Mobile](images/releases/0.9.0/aster-tower-mobile-refined.png) |
| Room devices | [Mobile](images/releases/0.13.0/room-device-directory-mobile.png) |
| Floor plan and search | [2D floor mobile](images/releases/0.10.0/aster-2d-floor-mobile.png) · [Network search mobile](images/releases/0.10.0/synthetic-network-search-mobile.png) |
| Synthetic floor export | [SVG preview](images/releases/0.11.0/synthetic-aster-floor-preview.png) |
| Synthetic timeline export | [SVG preview](images/releases/0.9.0/synthetic-timeline-preview.png) |
| Redacted log summary | [Counts-only preview](images/releases/0.6.0/redacted-synthetic-summary.png) |
