# ThreatScope 3D

> Development of an Interactive 3D Platform for Cybersecurity Threat Visualization and Analysis

**Live public product:** [Landing site](https://threatscope.dpdns.org) ·
[App](https://app.threatscope.dpdns.org) ·
[Recorded Room Demo](https://app.threatscope.dpdns.org/?replay=demo#/space/room)

**Verified public release: v0.20.0** — public demo walkthrough verified against v0.20.0;
check the app sidebar, **Settings → What's new**, version and [`CHANGELOG.md`](CHANGELOG.md)
for newer patches.

ThreatScope 3D is a student diploma prototype and public demo, not a production detection
service. It combines a browser workspace, a fictional City campus, a recorded synthetic Room
replay, a fictional synthetic office building, local browser-only log review, and a local setup
guide for the repository's MCP server and skills. The FastAPI backend, SQLite store, parsers,
risk engine and network map support configured backends. The hosted app connects to a demo
backend for Room modes and may issue normal read-only demo API/WebSocket requests;
**Live/History** and write actions require a configured backend connection. The public
walkthrough is read-only, and local developer work uses a separate synthetic loopback backend.
Bundled Demo, City, Building, Logs and the AI guide can render without a local backend setup.
No real telemetry, production auth hardening, universal detection or zero-network claim is
made.

## Public routes

| Address | Page | What it is |
|---|---|---|
| <https://app.threatscope.dpdns.org/#/> | Workspace | Saved spaces, backend status, optional **Guide**, tool cards, Settings |
| <https://app.threatscope.dpdns.org/#/city> | City | Fictional **Northspar** campus (8 buildings, 23 authored synthetic events), filters, logical links and building inspector |
| <https://app.threatscope.dpdns.org/?replay=demo#/space/room> | Recorded Room Demo | Bundled synthetic replay, HUD, timeline, asset card, placed-device directory, network map; hosted Room may use read-only demo API/WS |
| <https://app.threatscope.dpdns.org/?replay=demo&at=40#/space/room> | Recorded Room Demo (paused) | Opens paused at the relative offset of 40 s (`&at=<seconds>`) |
| <https://app.threatscope.dpdns.org/#/building> | Office building | Fictional **Aster Tower** (default) or **Meridian House**, 3D and Floor plan views; `#/building/aster/L0`–`L39` opens an exact Aster floor |
| <https://app.threatscope.dpdns.org/#/logs> | Logs | Local browser-memory preview of supported log files and the synthetic sample |
| <https://app.threatscope.dpdns.org/#/ai> | AI workspace | Read-only setup guide for the local stdio MCP server and skills |

A 6–9 minute read-only diploma walkthrough, public demo walkthrough verified against v0.20.0,
with v0.20.0 UI labels, keyboard options and warnings, is in
[`docs/demo-walkthrough.md`](docs/demo-walkthrough.md). Check the version or `CHANGELOG.md` for
newer patches.

## What the app includes (verified v0.20.0)

### City workspace (`#/city`)

**Northspar after hours** is a standalone fictional campus of **8 buildings and 23 authored
synthetic events** in a synthetic evening window (20:00–05:30). It loads only when opened and
makes no city data requests or live feed calls. **Event category** and **Time window** filters
reduce the map and the **Synthetic event ledger**; on narrow screens the filters become two
compact native selectors and the map appears first. Arcs show authored logical links, not live
routes, physical paths or proof of cause.

Selecting **SIM-022** with category **Probe** and time window **02:00–05:30** links Signal L02
to **Aster Tower L39** (40th floor, L0–L39). The inspector shows the destination building, its
floor groups and a **Jump to floor** selector; the City's **Open floor Lxx** link follows the
selected floor and opens that exact floor at `#/building/aster/Lxx` (L0–L39) without carrying
the City event or telemetry into the office. City keeps the selected relationship, filter and
floor in browser-session memory, so leaving and returning (or browser **Back**) restores them in
this session only.

Screenshots: [City to Aster L39](docs/images/releases/0.18.0/city-to-aster-L39.png) ·
[Aster L39 3D](docs/images/releases/0.16.0/aster-L39-3d.png) ·
[Aster L39 floor plan mobile](docs/images/releases/0.16.0/aster-L39-floor-plan-mobile.png)
(fictional synthetic models, English UI).

### Recorded Room Demo

The Room's **Demo** mode (or `?replay=demo#/space/room`) plays the bundled `defence-demo` fixture:
**39 events** from 2026-03-12 09:00:01–09:01:00 UTC, sensor `demo-scenario`, covered by the
**SIMULATED · DEMO** badge. The bundled replay renders without a local backend setup; the hosted
Room may still make normal read-only demo API/WebSocket requests. It is not stored in the
backend and cannot be looked up by MCP. It is a recorded synthetic fixture, not live detection;
it is separate from the Building fixtures and from the separate `ransomware-municipal` simulator
scenario. **History** windows (5m/15m/1h/24h) and **Live** require a configured backend
connection (the hosted app uses its demo backend; local development uses a separate synthetic
backend).

### Room devices

In a healthy Room, the header **Devices** button (devices icon, available only while the Room 3D
scene is usable and hidden in figure mode) opens the placed-device directory. It lists only the
components already placed in the current in-memory room layout — separate from the network-wide
**Network Map** — and searches visible kinds and loaded human-readable names. Type a kind or name,
then choose a row with the native button, **Tab** and **Enter** (or touch/pointer) to close the
dialog, focus that exact existing component in the 3D scene, open its ordinary asset card and
return focus to the scene.
Duplicate labels get stable layout ordinals; unbound devices and unavailable names or bindings are
labelled honestly, and raw identifiers or IP literals are not substituted as directory labels or
search fields (ordinary app views and asset cards still show existing asset information and may
be non-redacted). The dialog uses already-loaded layout and inventory data only: no new API,
WebSocket, storage or topology query.
**Escape** closes the dialog without closing the underlying compact dock.

Screenshot: [Room devices mobile](docs/images/releases/0.13.0/room-device-directory-mobile.png)
(wholly fictional local Custom Synthetic Room fixture, English UI).

The v0.12.1 reliability fixes also closed route-scoped Room dialogs on leaving, bound stale
responses and explicit exports to their originating session, preserved Building renderer intent
while the floor plan loads, and panned focused network nodes into view without changing zoom or
selection; see [`CHANGELOG.md`](CHANGELOG.md) for the full list.

### Synthetic office building

The **Building** route is explicitly tagged **Synthetic · not live telemetry**. It is a
standalone local synthetic model in the browser — never the API event stream or loaded real
topology — and makes no backend or live-feed calls. The default fictional model is **Aster
Tower**: **40 floors (L0–L39), 240 rooms, 316 devices, 315 modeled links** and six explicitly
synthetic fixture events. The original fictional **Meridian House** (3 floors, 62 devices, four
fixtures) remains selectable as the **Synthetic model** alternative. Both are invented; no real
facility plans, real inventory or telemetry are used.

The **3D / Floor plan** switch shows the same fictional model, selection and explicit synthetic
evidence fixture in both views. If WebGL is unavailable or the 3D view fails, the floor plan
opens without WebGL and keeps the context. The floor plan's **Download floor SVG** action (in a
focused floor or room) is a canonical synthetic export: fictional geometry, generic device
symbols, only depicted floor-level modeled segments and text-only cross-floor continuation,
with no network or storage call and no raw records, internal IDs or real telemetry.

In the Room's network map, **Physical** lines and **Logical** lines depict configured/recorded
inventory fixture links (cables / conversations respectively), not directly observed real
cabling or traffic. An event's highlighted path is a **calculated, model-based likely path**
over those links — illustrative, not observed — and “reachable” does not mean attacked. In
Building, highlighted fixture routes are explicit fictional modeled cable paths; neither view
is real observed telemetry or proof of causation. Imported logs remain separate and do not
establish physical incident movement.

### Settings, languages and Guide

**Settings → Language** offers **English, Русский and Қазақша**, saved as a browser UI
preference. Translations cover workspace and navigation, City, Building, Room controls, network
map, replay controls, device directory, Logs, AI, Guide, the room editor and connection messages.
Raw records, room/device names, server error text and release notes stay in their original
wording; switching language does not reset active work. The optional **Guide** (opened from
Workspace) includes short replayable animated micro-demos for Workspace, Building, City, Logs and
Replay. They start paused on the first step with no autoplay, offer manual stepping,
Play/Pause and Restart, respect reduced motion with static step frames, load only on request and
involve no app data, AI calls, uploads or storage. Older detailed help remains in closed
disclosures.

### Local Logs (`#/logs`)

The Logs route is a **local browser-memory preview**, not server ingest. It accepts supported
normalized contract JSON, Suricata `eve.json` alert rows, Zeek `notice.log` TSV notices and
Syslog RFC 5424 (not RFC 3164, CSV, Zeek conn/dns or Zeek JSON), up to **2 MiB**, **5,000
records** and **16,384 characters per line**. Files and records are never uploaded, stored,
sent to the scene or database, or used to change risk scores; leaving the page or **Discard
results** clears them. Asset matching uses only inventory already cached in the session by an
opened Room, and opening `#/logs` directly triggers no backend request from the preview. The
hosted page may still load static assets and hosting-platform page performance metrics; those
are not part of log processing or an import destination.

Review offers filters (source severity, event type, source format, asset link) and a fixed
**200-row** page with **Previous / Next** controls above and below the list. The explicit
**Download redacted summary (JSON)** action creates a fixed-schema, counts-only local file
(`threatscope-log-summary.json`) covering all unique imported records regardless of filter or
page: no raw records, hosts, IPs, asset names, filenames, paths or times. Counts may still be
sensitive if shared.

Other current-room exports — **Scene PNG**, **Scene + HUD PNG**, **State JSON (not
redacted)…**, and the on-screen **Timeline SVG** if shown — are **not redacted** and may contain
room identifiers, device names, backend state and visible events. State JSON requires explicit
confirmation and may call read-only `/api/state` plus selected asset risk; cancelling makes no
request. The standalone safe vectors are the Building **floor SVG** and the Room **Synthetic
timeline SVG** (offered under **Settings → Figures** only while the exact bundled Demo is
loaded, never in Live or History). The timeline export is a canonical fixture-only, print-ready
SVG with relative offsets, timeline filters not applied, and the label **Fictional recorded
demo · not observed telemetry**; it requires an explicit click and contains no raw records,
event IDs, hosts or real telemetry.

### AI / Skills / MCP workspace (`#/ai`)

The AI workspace is a **local setup guide and clipboard helper only** — it is not connected to
an AI service or MCP server, cannot start the local stdio server, the workspace itself makes no
network request, runs no commands, and stores no settings. It documents the repository's local
Python stdio MCP package in [`mcp-server/`](mcp-server/) and four Agent Skills
(`threatscope-triage`, `threatscope-investigate`, `threatscope-report`,
`threatscope-record-fix`).

Setup snippets target an external client on the same computer with the loopback API
`http://127.0.0.1:8000` and `THREATSCOPE_ALLOW_CHANGES=false`. Use a privately configured local
`INGEST_TOKEN`, a separate local synthetic database via `DATABASE_URL`, `AI_ANALYSIS=false make
backend`, and demo data only — never production or real records. No token values are shown and
the workspace never enables writes. The three write tools stay off by default; analysis uses
built-in rules unless optional backend AI analysis is enabled separately. An external AI client
has its own pricing and data policies, and data it reads can leave your network; no universal
detection is claimed. Recorded Demo events are not stored, so MCP lookups cannot find them.
Details: [`mcp-server/README.md`](mcp-server/README.md).

## Historical prototype and showcase

This repository replaced the earlier `threat-3d-mvp` prototype. The [`showcase/`](showcase/)
directory is a **historical static project showcase** whose facts and captures were checked at
`b94365a` on 23 December 2026; its older city-model view, feature status lists and test counts
are historical and do not describe the current product. See
[`showcase/README.md`](showcase/README.md) for that historical site.

The current public landing site lives in [`landing/`](landing/): a separate static Vite +
TypeScript + Three.js site (English, Russian and Kazakh, no API calls) served at
<https://threatscope.dpdns.org>. It is not the application and is separate from `frontend/`.
Local preview and build instructions are in [`landing/README.md`](landing/README.md):

```bash
cd landing
npm install
npm run dev     # http://localhost:5180
npm test
npm run build
```

---

## Team

| Person | Background | Role | Owns |
|---|---|---|---|
| **Design & product** | Digital management & design | Product owner, UX/UI, 3D visualization lead | `frontend/`, `docs/`, presentation, project board |
| **Cybersecurity A** | Cybersecurity | Threat intelligence & detection lead | `backend/app/ingest/`, `backend/app/services/` (risk engine, MITRE mapping), `docs/threat-model.md` |
| **Cybersecurity B** | Cybersecurity | Platform / infrastructure lead | `backend/app/api/`, `backend/app/core/`, `backend/app/models/`, `infra/`, CI/CD, deployment |

Nobody here is a dedicated full-stack dev, so the split below is **by domain, not by layer**.
Everyone touches "full stack" inside their own area, but only one person owns each file zone.
See [`docs/team.md`](docs/team.md) for the full responsibility matrix and the interfaces
between the three areas.

---

## Architecture (one paragraph)

Browser (Vite + TypeScript + Three.js) ⇄ REST + WebSocket ⇄ FastAPI backend ⇄ SQLite (single
file). A parser layer normalises heterogeneous security feeds (Zeek, Suricata, syslog, Windows
Event, CSV/JSON) into a single **`SecurityEvent`** contract; a service layer enriches it
(severity, MITRE ATT&CK technique, asset mapping, risk score); the API streams events to the
frontend, which renders them in the Room 3D/network-map/timeline views. The fictional
**Building** page is a separate standalone local synthetic model — it is never fed by the API
event stream and never loads real topology. The browser can also run the bundled recorded Demo,
Building, local Logs preview and AI guide without a local backend setup; Live/History,
saved-space writes, device/CVE changes and ingest require a configured backend connection (the
hosted app uses its demo backend; local development uses a separate synthetic loopback backend).

```
 ┌────────────┐   REST/WS    ┌──────────────┐   SQL   ┌───────────────────┐
 │  frontend  │ ───────────▶ │   backend    │ ──────▶ │  SQLite            │
 │  (Vite/TS/ │ ◀─────────── │  (FastAPI)   │         │  backend/data/*.db │
 │  Three.js) │              └──────┬───────┘         └───────────────────┘
 └────────────┘                     │ ingest
                              ┌─────▼──────┐
                              │ parsers    │ ◀── Zeek / Suricata / syslog /
                              │ normalise  │     Windows Event / CSV / JSON
                              └────────────┘ ◀── simulator/ (synthetic feed)
```

Full detail: [`docs/architecture.md`](docs/architecture.md) ·
Stack decision: [`docs/adr/0001-stack.md`](docs/adr/0001-stack.md), [`0002-sqlite.md`](docs/adr/0002-sqlite.md) ·
Shared data contract: [`docs/api-contract.md`](docs/api-contract.md) ·
Contract fixtures: [`contract/`](contract/) ·
How we work in parallel: [`docs/parallel-work.md`](docs/parallel-work.md) ·
Current backlog: [`docs/backlog.md`](docs/backlog.md) ·
Changelog: [`CHANGELOG.md`](CHANGELOG.md)

---

## Repository layout

```
threatscope/
├── frontend/        # Vite + TypeScript + Three.js app: Workspace, Room, Building, Logs, AI
├── backend/         # FastAPI: API, ingestion, risk engine, SQLite file
├── landing/         # Current public static landing site (threatscope.dpdns.org)
├── mcp-server/      # Local stdio MCP server and four Agent Skills
├── simulator/       # Synthetic feed and recorded demo fixtures
├── infra/           # docker-compose, Dockerfiles
├── contract/        # executable fixtures shared by backend and frontend
├── data/            # Synthetic asset inventory and shipped CVE data
├── showcase/        # Historical static project showcase (not current product)
├── docs/            # architecture, threat model, API contract, ADRs, design, backlog
├── .github/         # PR template, CI
└── Makefile         # one-liners for the whole team
```

---

## Getting started (local development)

No local setup is needed to view the public app, landing site or bundled synthetic walkthrough.
Use the live links at the top. The hosted app connects to its demo backend for Room requests and
may make normal read-only demo API/WebSocket requests; the public walkthrough stays read-only.
“Without a local backend setup” does not mean the hosted site makes zero network requests. The
commands below are for running and checking the code locally; they do not deploy anything.

Toolchain used in this repo: **Node 20+** (CI and static sites) and **Python 3.11+** for the
backend/MCP workflows (CI uses 3.11; local MCP and integration smoke docs use 3.12; the backend
package metadata still allows 3.9).

### Frontend (Demo, Building, Logs and AI guide render without a local backend setup)

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm test
npm run build
```

These routes render without a local backend setup: `#/city`, `#/building`,
`#/building/aster/L0`–`L39`, `#/logs`, `#/ai` and `?replay=demo#/space/room`. Room Live/History and saved-space/device writes require a configured
backend connection; for local development use the separate synthetic loopback backend below.
The public hosted demo needs no simulator.

### Optional local backend (local synthetic data, auth required)

For local development, keep the backend loopback-only, on a separate local
synthetic/disposable database, and never pointed at production, shared or real data.
`INGEST_TOKEN` is required by startup and for `POST /api/ingest` and `POST /api/ingest/batch`;
never commit token values or enable unauthenticated ingest/demo bypass flags.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

Create an untracked local env file from [`.env.example`](.env.example) and fill in your own
private values: set `INGEST_TOKEN` to a secret you generate, set `DATABASE_URL` to a separate
local synthetic SQLite file, and keep `AI_ANALYSIS=false`. For `make backend` (run from the repo
root), Pydantic reads `backend/.env` and Uvicorn's default bind is loopback (`127.0.0.1`).

`make up` / `infra/docker-compose.yml` reads the repo-root `.env` via `--env-file ../.env` and
requires `INGEST_TOKEN` there, but it currently publishes host ports **8000:8000** and
**5173:5173** on all host interfaces, **not loopback-only**. Do not run those default Compose
bindings on an untrusted/shared network or use Compose as production. Do not weaken ingest auth.

From the repo root:

```bash
make backend     # FastAPI on loopback :8000, interactive API docs at /docs
# In another shell, export the same private INGEST_TOKEN, then:
make simulate    # optional local synthetic simulator (defaults to loopback :8000)
```

The simulator is optional and synthetic-only; it is not needed for the public demo, which uses
its hosted demo backend and bundled fixtures.

Backend startup applies Alembic migrations and ensures the built-in **Room** space exists. On a
brand-new disposable synthetic database, `make seed` can populate the demo inventory and shipped
CVE data once; see the warning below before using it.

### Checks and builds

```bash
# Backend (with backend/.venv active)
cd backend && ruff check . && pytest -q

# Frontend
cd frontend && npm run typecheck && npm test && npm run build

# Convenience wrappers from the repo root
make lint
make test
```

MCP server (optional; requires `uv` and Python 3.11+):

```bash
cd mcp-server
uv venv -p 3.12 .venv && uv pip install -p .venv -e ".[dev]"
.venv/bin/ruff check . && .venv/bin/pytest -q
```

### Local database and reseed warning

`make seed` is an explicit **local disposable reseed**, not a routine update step:

- It replaces the inventory with `data/assets.json`; device details and patch marks edited in the
  app are lost.
- It resets risk scores while stored events remain.
- **Never run it on production or shared data.**
- It is never needed for the public demo.

The devices, versions and cables in `data/assets.json` are invented for the demo; the CVE
records are real. `cd backend && python ../data/refresh_cves.py` rebuilds the shipped CVE data
from NVD (network access; not needed for the demo).

---

## Using AI agents

This repo carries its own agent instructions. Point an agent at [`AGENTS.md`](AGENTS.md); for a
first session, send it the role prompt from [`docs/agent-prompt.md`](docs/agent-prompt.md).

## Git workflow (3 people)

`main` is protected (see [Branch protection](#branch-protection-repo-owner-once)) and always
runnable. Everything happens on short-lived branches merged by pull request.

```
main ───●────────────●────────────●──────▶  always demo-ready
         \          /  \          /
          ●───●────●    ●───●────●          feat/…  (1 branch = 1 task)
```

Rules:

1. **One branch per task**, named `feat/<area>-<short>`, `fix/…`, `docs/…`, `chore/…`.
   Example: `feat/frontend-attack-arcs`, `feat/ingest-suricata-parser`.
2. **Never push to `main` directly** — open a PR; it merges once CI (`test` + `typecheck`) is
   green.
3. **Small PRs** (< ~400 lines). If it is bigger, split it.
4. **Rebase on `main` before opening** (`git pull --rebase origin main`).
5. **Commit messages**: `type(scope): summary` — `feat(frontend): add severity filter`,
   `fix(ingest): handle empty zeek conn.log`.
6. **Work in progress**: open the PR as *Draft* so others can see direction early.
7. **Files outside your zone**: open an issue / ask the owner, do not edit.

Branches and conventions in detail: [`docs/team.md`](docs/team.md#git-conventions).

### Clone

```bash
git clone git@github.com:0xDimash/threatscope.git
cd threatscope
git config user.name "<Your Name>"
git config user.email "<id>+<username>@users.noreply.github.com"
```

Use SSH: add your public key once under GitHub → Settings → SSH and GPG keys, then verify with
`ssh -T git@github.com`. If you push over HTTPS, GitHub needs a personal access token, not a
password.

Troubleshooting:

| Error | Cause | Fix |
|---|---|---|
| `403 ... denied to <user>` | invite not accepted, or wrong account cached | accept the invite; clear the cached credential |
| `GH007: ... private email address` | commit email is a private address | set the repo-local email to `<id>+<username>@users.noreply.github.com` |

### Branch protection (repo owner, once)

Settings → Branches → Add branch protection rule → `main` → require the `test` and
`typecheck` status checks. No approving reviews are required — CI is the merge gate, so
teammates may merge their own PRs once the checks are green.

---

## Status and boundaries

- **Verified public release:** **v0.20.0** — public demo walkthrough verified against v0.20.0;
  check the app sidebar, **Settings → What's new**, version and [`CHANGELOG.md`](CHANGELOG.md)
  for newer patches, as later patches may be merged.
- **Student prototype:** the public app is a diploma demo, not a production service. No
  production auth-hardening, real-telemetry or universal-detection claims are made.
- **Provenance:** recorded Room Demo, Building fixtures, local Logs previews and the AI guide are
  not live evidence, not confirmed detections and not proof of cause. The API has no per-event
  synthetic/real flag, so do not present a live feed row as proof of real telemetry.
- **Platform:** the browser UI offers English, Russian and Kazakh (raw records, names, server
  error text and changelog stay unchanged); the landing site also has English, Russian and
  Kazakh pages. The backend defaults to loopback CORS origins and local SQLite; optional backend
  AI analysis is off by default and falls back to built-in rules.
