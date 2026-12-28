# ThreatScope 3D 0.4.0 — product workflow guide

User-facing walkthrough for the **diploma demo**, checked against commit `0915386`
(`v0.4.0`) on 2026-12-29. This is a local synthetic demonstration, not a production
deployment guide. It does not repeat deployment claims or change any shared contract.

Routes, page mounts and backend behaviour are taken from the current source; the source map
is at the end of this page. Verification evidence and reproducible issues are in
[`local-product-verification.md`](local-product-verification.md).

## Routes at a glance

| Address | Page | What it is for |
|---|---|---|
| `#/` | Workspace | Backend status, saved spaces, Building / Logs / AI tools, Settings, version |
| `#/space/:id` | Room workspace | Live feed, recorded Demo replay, HUD, timeline, asset card, network map, exports |
| `#/building` | Office building | Synthetic three-floor office with fixture events and illustrative cable paths |
| `#/logs` | Log import | Local, in-browser review of supported log files; never ingested |
| `#/ai` | AI workspace | Local guide and copyable snippets for the external MCP server and skills |
| anything else | Page not found | Explicit 404 with links back to the four sections |

Sources: `frontend/src/ui/shellRoutes.ts`, `frontend/src/main.ts`.

## Local demo setup (no auth bypass)

Use a **separate local synthetic/demo database** and your **existing private local
`INGEST_TOKEN` configuration**. Do not put token values in docs, commits or screenshots.
Do not enable the unauthenticated ingest escape hatches (`DEMO_FEED=1`,
`ALLOW_UNAUTHENTICATED_INGEST=1`) for this workflow. Optional AI analysis stays off.

From the repository root, with the backend Python environment active and your existing
private local `INGEST_TOKEN` configuration available (exported in the environment your
commands inherit, or configured in `backend/.env` for the backend process):

```bash
# One time for a fresh synthetic database: seed the demo inventory and CVE records.
# `make` recipes run inside backend/, so this relative path is backend/data/local-demo.db
DATABASE_URL="sqlite+pysqlite:///./data/local-demo.db" make seed

# Start the local backend with optional AI analysis off.
DATABASE_URL="sqlite+pysqlite:///./data/local-demo.db" AI_ANALYSIS=false make backend
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

- Keep Vite on port `5173`: the backend's default CORS allow-list is
  `http://localhost:5173` and `http://127.0.0.1:5173`. The frontend's default API base mirrors
  the page host on port `8000` (`frontend/src/data/api.ts`, `backend/app/core/config.py`).
- `make backend` changes into `backend/`, so pydantic-settings loads `backend/.env` there;
  the repository-root `.env` is used by Docker Compose (`make up`), not by `make backend`.
  The simulator reads `INGEST_TOKEN` from its own process environment, so use the same
  private local configuration for both terminals without copying a token into a command.
- Start with the recorded **Demo** replay if you do not want to write any events. For a live
  synthetic feed (stored in the local database), set the same private environment and run
  `make simulate`, or post the mixed-source scenario:
  `python3 simulator/simulate.py --scenario ransomware-municipal --speed 2`
  (`simulator/README.md`, `simulator/scenarios/ransomware-municipal.json`).
- If there is no backend, the Workspace and Room fall back to an explicitly marked offline
  mock. Risk scores are not invented; the card says `no risk data` / `score pending`.
- Backend auth guard: startup refuses a missing token unless an explicit demo escape hatch is
  enabled; `POST /api/ingest*` uses bearer auth (constant-time comparison). Do not work around
  it. Sources: `backend/app/main.py`, `backend/app/api/ingest.py`,
  `backend/tests/test_ingest_auth.py`.

## Suggested diploma walkthrough (about 8 minutes)

### 1. Workspace home (`#/`)

Open the app and point out:

- **ThreatScope 3D v0.4.0**, release notes under **Settings → What's new**.
- Backend status chip (`CONNECTED`, `RECONNECTING` or `OFFLINE · MOCK`) and the provenance
  note: inventory and scenarios are simulated, CVE records come from NVD.
- **Spaces**: the seeded built-in **Room** (8 devices) plus any custom/shared spaces. Space
  rows show built-in/shared/cached state and device count. **New space** creates a saved room
  layout; custom rows support edit and delete with confirmation.
- **Tools**: Building is tagged **Synthetic**; Logs and AI are local tools with no live feed.
- **Settings**: bloom, device labels, Easy mode, Figures (only while a room is open),
  What's new. Settings and New space dialog focus is trapped; Escape closes and returns focus.

Sources: `frontend/src/ui/menu.ts`, `frontend/src/ui/shellHeader.ts`,
`frontend/src/ui/settings.ts`.

### 2. Room workspace (`#/space/room`)

Open **Room** from Workspace, then show:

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
  `—`; unbound devices say they are not bound to an asset.
- In live mode, a synthetic feed is labelled `DEMO FEED` where the control is shown. The
  backend has no per-event real/synthetic provenance field, so do not present a live-feed row
  as proof of real telemetry. Source: `frontend/src/ui/hud.ts`,
  `frontend/src/ui/feedControl.ts`, `frontend/src/ui/panels.ts`.

### 3. Recorded Demo replay (the defence safety net)

Click **Demo** in the replay controls, or open:

```text
http://localhost:5173/?replay=demo#/space/room
http://localhost:5173/?replay=demo&at=32#/space/room   # paused at 32 s for rehearsal
```

What is actually bundled and deterministic (`frontend/src/ui/demoScenario.json`,
`simulator/demo_scenario.py`):

- Name `defence-demo`; **39 events** from 2026-03-12 09:00:01 UTC to 09:01:00 UTC (1–60 s
  scripted offsets). Severity: 0 info, 6 low, 4 medium, 17 high, 12 critical.
- Types cover recon/scan, web attack, phishing, credential attack, C2, lateral movement,
  data exfiltration and ransomware across all six kill-chain stages. Its sensor label is
  `demo-scenario`; it is **not** the mixed Zeek/Suricata/syslog/Windows Event scenario.
  That separate synthetic feed is `simulator/scenarios/ransomware-municipal.json` (40 steps,
  180 s) and is posted through the authenticated ingest API when you want stored live data.
- Demo works without a backend, ignores the live feed, shows badge **SIMULATED · DEMO**, and
  never stores events in the backend. Therefore the MCP server cannot look up `demo-*`
  events; use a stored live/simulated feed for MCP lookups.
- Replay controls: Live / Demo / History; play/pause; speeds 0.5×, 1×, 2×, 4×; scrub bar;
  progress note (e.g. `Simulated scenario · no real traffic · 1 / 39 events`).
  History offers 5 m / 15 m / 1 h / 24 h windows, reads at most 3,000 newest stored events,
  and says when the window is capped. Empty-window, loading and unreachable-backend messages
  are distinct.
- The deep-link `?replay=demo` is consumed once for that room URL; switching modes or leaving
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

### 5. Investigate on the network map

From an event row/card choose **Investigate event**, or use **Map** in the room header:

- **Physical** lines are recorded cables; **Logical** lines are recorded conversations;
  a redundant pair with the same group name counts as one router. Hover cables (desktop)
  for port labels; use + / − / Fit, drag to pan, wheel/pinch to zoom. Device nodes are
  keyboard reachable (Tab, Enter/Space).
- With an event, the map draws the **calculated likely path** (shortest route over recorded
  links), source/target, alternates and reachable neighbours. It is **not observed** and
  "reachable" does not mean "attacked". If no route can be calculated, the reason is shown
  instead of a guessed path.
- The side panel shows device model/version/interfaces/VLANs, open CVE count, CVE statuses
  (`vulnerable`, `patched`, `possible`, `not_listed`, `unknown`), and **Analyse**. With
  `AI_ANALYSIS=false` (this guide) Analyse uses built-in rules; optional AI can be enabled
  outside this setup. **Download report** saves a Markdown report; **Mark as patched** and
  device **Save** write to the local database over `PUT`/`PATCH`; **Check NVD now** sends the
  product name/version to NVD. Demo edits last until reseeding (`make seed` replaces device
  details and patch marks). Sources: `frontend/src/ui/networkMap.ts`,
  `frontend/src/ui/investigation.ts`, `frontend/src/ui/deviceDetails.ts`,
  `frontend/src/ui/eventExport.ts`.
- **Export events** in the Events panel respects active severity filters. In replay it
  exports the loaded replay events; in live mode it reads up to 10,000 newest stored events
  and says if it truncated or fell back to on-screen rows. CSV cells are formula-escaped for
  spreadsheet safety. Source: `frontend/src/main.ts`.

### 6. Synthetic office building (`#/building`)

The page is explicitly tagged **Synthetic · not live telemetry** and makes no backend, room
or live-feed calls. It is the fictional **Meridian House** model, not a real site or
inventory (`frontend/src/scene/buildingModel.ts`, `frontend/src/scene/building.ts`):

- **Three floors, 62 devices**: `L0 · Reception & Meeting` (18 devices), `L1 · Studio &
  Support` (22), `L2 · Operations & Equipment` (22). Rooms include Reception, Meeting Room A,
  Collaboration Room, Print & Archive, Lobby & Circulation, Service Riser, Open Workspace,
  Support Office, Records Office; Design Studio, Project Room, Finance Office, Archive Room,
  Open Studio, Meeting Room B, Break Room, Support Desk; Network Operations, Operations
  Office, Equipment Room, Power & UPS, Training Room, Meeting Room C, Engineering Lab,
  Facilities Office; and Service Riser / Lobby on each floor.
- Use the **View** buttons to switch Whole building → floor → room. Click a floor, room or
  device in the scene to populate **Selected target** (click is distinguished from drag by a
  5 px threshold); the panel lists floor, room and device counts.
- **Synthetic events** are exactly four fixture records:
  1. *reception terminal link* (low): Reception Terminal → Floor 0 IDF Switch.
  2. *workspace session to archive NAS* (medium): Workspace WS-02 → Floor 0 IDF Switch →
     Archive NAS.
  3. *studio workstation to file server* (high): Studio WS-12 → Floor 1 IDF → Floor 2 IDF →
     Core Switch → File Server.
  4. *training workstation to backup NAS* (critical): Training WS-36 → Floor 2 IDF →
     Core Switch → Backup NAS.
- Clicking an event highlights its predefined cable route; **Clear evidence** removes it.
  Routes are labelled `ILLUSTRATIVE CABLE PATH · SYNTHETIC DEMO` (and X-ray/narrow variants)
  and are modeled demo paths, not observed or guaranteed real paths. Cross-floor parts show
  via riser/continuation notes or the building X-ray view. Source:
  `frontend/src/scene/buildingEvidence.ts`, `frontend/src/viz/buildingRoutes.ts`,
  `frontend/src/ui/buildingPage.ts`.

### 7. Local log evidence review (`#/logs`)

This is a **browser-memory preview**, not ingest. Use **Load synthetic sample (demo)** for
fictional RFC 5737 records, or choose a local file. File contents are not uploaded, stored or
sent to the scene, risk scores or database; the page only loads the inventory with
`GET /api/assets` for local asset-name/IP matching (if that is unavailable, endpoints show
unmapped). Filenames are not shown or kept; the native input value is cleared immediately.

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
  (matched / ambiguous / unmapped); 200 records per page with **Show more**.
- **Discard results** cancels an in-progress read, clears all results and returns focus to
  the file input; leaving `#/logs` disposes the module and clears results. Records are never
  written to localStorage.
- The page footer states the boundary: local review only, not production ingest, no confirmed
  detection, no automatic intrusion/risk scoring.
- Browser test on the synthetic sample: 5 records → 4 unique, 1 duplicate, 0 skipped, 0
  invalid; rows show type/severity/time and matched Egov Portal / Municipal DC; Discard
  clears the table. Sources: `frontend/src/import/logImport.ts`,
  `frontend/src/import/parse.ts`, `frontend/src/import/validate.ts`,
  `frontend/src/import/fixtures.ts`.

### 8. AI workspace, skills and read-only MCP setup (`#/ai`)

This page is a **local guide and clipboard helper only**. It never starts processes, opens
sockets, runs commands or connects to an AI service/MCP server; status says
`Not connected in this browser · read-only`. It has three tabs:

- **Skills** — expandable overview of the four shipped Agent Skills in
  `mcp-server/skills/`: `threatscope-triage`, `threatscope-investigate`,
  `threatscope-report` and `threatscope-record-fix`. Install outside the app by copying those
  folders to your client's skills directory, then restarting the client:
  `~/.claude/skills/` for Claude Code, `~/.agents/skills/` for Codex/Cursor/OpenCode
  (copy snippets are on the page; replace `/path/to/threatscope`). The server also works
  without skills. `record-fix` is documented only; write tools stay off.
- **MCP** — local prerequisites and copy blocks for Claude Code, Codex, OpenCode and Cursor.
  Every snippet pins the loopback API `http://127.0.0.1:8000` and sets
  `THREATSCOPE_ALLOW_CHANGES=false`. Prerequisites include `uv` with Python 3.11+, existing
  private local `INGEST_TOKEN` config, and a separate local synthetic/demo-only database via
  `DATABASE_URL`. The local backend command is `AI_ANALYSIS=false make backend`; it disables
  optional backend AI analysis and is not a live connection.
  - Five read tools are real server capabilities: `get_overview`, `search_events`,
    `get_device`, `investigate_event`, `assess_event`. `assess_event` answers with local
    built-in rules unless optional backend AI is enabled; only then may it forward event data
    to Claude and cost money. The safe sample prompts avoid it.
  - Three write tools (`update_device`, `set_cve_patched`, `check_device_cves`) are off by
    default; the page provides no way to enable them. If enabled separately outside the app,
    they change ThreatScope records only, require a loopback API, and log every attempt to
    `~/.threatscope/agent-changes.jsonl` before sending.
  - Privacy: what an external AI model reads can leave your network (device names, addresses,
    CVEs, log text). Use synthetic demo data and get permission before pointing it at a real
    network. No token value or generation step is shown.
- **Example** — deterministic local preview computed from `demoScenario.json`: 39 synthetic
  events, 17 high + 12 critical (29 high/critical), selected event IDs `demo-0009`,
  `demo-0010`, `demo-0023`, `demo-0024`, plus 4 safe read-only prompts. It is not AI output,
  not live history and does not calculate a path. Recorded replay events are not stored for
  MCP lookup.

Local test hygiene for the MCP integration: run the backend on loopback with a **separate**
synthetic SQLite `DATABASE_URL`, `AI_ANALYSIS=false`, and your private local `INGEST_TOKEN`
configuration; keep `THREATSCOPE_ALLOW_CHANGES=false`; never point an external model or MCP
client at production/real data. Detailed commands are in `mcp-server/README.md` and the
verification page. Sources: `frontend/src/ui/aiWorkspace.ts`,
`frontend/src/ui/aiWorkspaceData.ts`, `mcp-server/threatscope_mcp/config.py`,
`mcp-server/threatscope_mcp/read_tools.py`, `mcp-server/README.md`.

## Keyboard and mobile tips

| Context | Tips |
|---|---|
| Room / HUD | Press **H** to hide all panels for a clean scene; press **H** again or **Show panels · H** to reveal and restore focus. Ignored while typing in a field or when a dialog is open. |
| Events panel | Collapse with the header control; drag the left separator or focus it and use ←/→ (16 px steps) / Home (default); double-click resets width. Turn severity filters on/off; all-off shows a reset button. |
| Replay | Native buttons and range input are keyboard operable; play/pause, speed and scrub update the progress live region. Easy mode removes History and speed rows; Live/Demo remain. |
| Timeline | Tab to marks; Enter/Space selects; ←/→ steps; Esc clears. On phones drag the playhead or scrub with Replay. |
| Dialogs / map / AI | Dialogs trap Tab and close on Escape, returning focus to the opener. Map nodes accept Enter/Space. AI tabs support ←/→/↑/↓ and Home/End. |
| Phone / compact | Below 900 px (or short landscape phone) the app uses one bottom dock: **Replay**, **Timeline**, **Events**, one panel open at a time; Escape closes an open compact panel. Easy mode is the default on compact screens. Log table stacks into cards; controls target 44 px; no horizontal overflow was observed at 390×844 in headless Chrome. |

**WebGL recovery guidance is in flight until tested.** This guide intentionally gives no
recovery steps for a missing/lost WebGL context; do not claim that recovery was tested in the
diploma demo. (The desktop headless Chrome run had a working WebGL canvas for the synthetic
office, but that is not a context-loss recovery test.)

## Honest limitations

- **Local diploma prototype, not production.** No production deployment, auth hardening or
  real-telemetry claims. The browser UI is English-only; the landing site has other
  languages. Local CORS defaults are loopback/dev origins.
- **Provenance:** the API has no per-event synthetic/real flag. Replay is explicitly
  `SIMULATED · DEMO`; a live synthetic feed is labelled where the feed control is shown, but a
  real ingested feed would otherwise look the same. Building and Logs/AI pages have fixed
  provenance chips and no live feed.
- **Demo vs stored data:** recorded Demo events are bundled in the frontend and not stored;
  MCP cannot read them. Use the authenticated simulator feed for MCP lookups. The bundled
  Demo uses `demo-scenario` as its sensor; the mixed-source scenario is the separate
  `ransomware-municipal` simulator scenario.
- **Risk and analysis:** risk scores update when new events arrive and can be stale between
  events; missing risk is shown as pending/no data, never invented. Analysis uses built-in
  rules by default; optional AI is off in this setup and falls back to rules on failure.
- **Logs:** preview only; no CSV, no RFC 3164, no Zeek conn/dns/JSON, no Windows Event XML in
  this local preview. Backend raw ingest supports `zeek`, `suricata`, `syslog`, `win_evtx`,
  which is a different path.
- **AI/MCP:** the `#/ai` page is not connected to anything; MCP is a separate local stdio
  package. Write tools are off by default, `record-fix` is documented only, and an external
  model may receive sensitive data. `assess_event` may forward data/cost money only if
  optional backend AI is enabled elsewhere.
- **Office building:** fictional Meridian House; four fixed fixture events only; routes are
  illustrative synthetic cable paths, not observations. It is not mapped from the room
  inventory.
- **Figures/export gaps confirmed:** Settings → Figures in a room offers scene/HUD PNG and
  State JSON, but **Timeline SVG is not shown** and State JSON `replay` is null because
  `main.ts` does not pass `getTimelineSvg`/`getReplay` into `createFigureTools` (see
  `docs/design/local-product-verification.md`). The Settings **Bloom glow** switch is
  persisted, but the current room renderer hard-codes bloom off, so do not demo it as a
  visible room effect. See also `docs/design/figures.md` for the broader figure-export
  workflow and its older caveats.
- **Testing limits:** this follow-up ran headless Chrome at 1440×900 and 390×844 only; no
  physical phone, no landscape re-test, no WebGL recovery test, and no backend/MCP pytest run
  in this workspace (dependencies absent). See the verification page.

## Source map

| Topic | Existing files used |
|---|---|
| Routes, header, pages | `frontend/src/ui/shellRoutes.ts`, `frontend/src/main.ts`, `frontend/src/ui/shellHeader.ts`, `frontend/src/ui/modulePages.ts` |
| Workspace, settings, modes | `frontend/src/ui/menu.ts`, `frontend/src/ui/settings.ts`, `frontend/src/ui/uiMode.ts`, `frontend/src/ui/compact.ts`, `frontend/src/ui/panels.ts`, `frontend/src/ui/figures.ts` |
| Room HUD, replay, timeline | `frontend/src/ui/hud.ts`, `frontend/src/ui/replay.ts`, `frontend/src/ui/replayLink.ts`, `frontend/src/ui/replayMath.ts`, `frontend/src/ui/timeline.ts`, `frontend/src/viz/timelineMath.ts`, `frontend/src/viz/killChain.ts`, `frontend/src/ui/demoScenario.json` |
| Network map, investigation, exports | `frontend/src/ui/networkMap.ts`, `frontend/src/ui/investigation.ts`, `frontend/src/ui/deviceDetails.ts`, `frontend/src/ui/eventExport.ts`, `frontend/src/main.ts` |
| Synthetic office | `frontend/src/ui/buildingPage.ts`, `frontend/src/ui/buildingData.ts`, `frontend/src/scene/buildingModel.ts`, `frontend/src/scene/building.ts`, `frontend/src/scene/buildingEvidence.ts`, `frontend/src/scene/buildingLabels.ts`, `frontend/src/viz/buildingRoutes.ts` |
| Local logs | `frontend/src/import/logImport.ts`, `frontend/src/import/parse.ts`, `frontend/src/import/validate.ts`, `frontend/src/import/fixtures.ts` |
| AI/MCP guide, server, skills | `frontend/src/ui/aiWorkspace.ts`, `frontend/src/ui/aiWorkspaceData.ts`, `mcp-server/README.md`, `mcp-server/threatscope_mcp/config.py`, `mcp-server/threatscope_mcp/read_tools.py`, `mcp-server/skills/*/SKILL.md` |
| Backend auth, config, ingest | `backend/app/main.py`, `backend/app/api/ingest.py`, `backend/app/core/config.py`, `backend/tests/test_ingest_auth.py` |
| Simulator scenarios | `simulator/README.md`, `simulator/simulate.py`, `simulator/demo_scenario.py`, `simulator/scenarios/ransomware-municipal.json`, `simulator/demo/defence-demo.json` |
| Existing supporting docs | `docs/design/ai-workspace.md`, `docs/design/figures.md`, `frontend/PRODUCT-SHELL-20261229.md`, `frontend/UX-AUDIT-20261229.md`, `CHANGELOG.md`, `README.md` |
