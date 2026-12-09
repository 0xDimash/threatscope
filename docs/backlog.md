# Backlog — current sprint

One section per sprint, one task per lane slot. Copy each into GitHub Issues and assign the
owner. A task is done when CI is green and it runs from `main`.

Reference: [`parallel-work.md`](parallel-work.md) for the seams,
[`api-contract.md`](api-contract.md) for the shapes,
[`team.md`](team.md) for zone ownership.

---

## Sprint 1 — shipped (updated 2026-11-12)

| Task | Lane | PR |
|---|---|---|
| `data/assets.json` shared inventory (26 assets, 33 links) | Design | #8 |
| City model ported into `frontend/src/scene` | Design | #13 |
| Backend models + Alembic + seed | Platform | #9 |
| `POST /api/ingest` + DB-backed events/assets API | Platform | #10 |
| Live feed `WS /ws/events` | Platform | #11 |
| Contract fixtures validated against parser and types | shared | #12 |

Not done from sprint 1 — carried into sprint 2:

- [x] **Suricata `eve.json` parser** (see task 1 below) — shipped in #21, registered in #28

The contract also gained `GET /api/state`, `GET /api/assets/{id}/risk` and the `risk_snapshots`
table (empty until the risk engine writes to it). Phase 1 is closed; phase 2/3 work begins.

---

## Sprint 2 — shipped (updated 2026-11-25)

The product moved from the city model to the **room** scene in #16; the city scene is kept as
`frontend/src/scene/city.legacy.ts` and is no longer mounted. Sprint 2 frontend work landed in
the room.

| Task | Lane | PR |
|---|---|---|
| 1. Suricata `eve.json` parser + adapter registration | Threat intel | #21, #28 |
| 2. Asset mapping — IP/host → `asset_id` | Threat intel | #29 |
| 3. Risk engine → `risk_snapshots` + `risk` frames | Threat intel | #30 |
| — Kill-chain progress derived from event types | Threat intel | #31 |
| 4. Frontend REST + WS client (`frontend/src/data`) | Platform | #19 |
| 5. Attack arcs — room (`viz/roomArcs.ts`), live from the socket | Design | #18, #23 |
| 6. HUD — event feed, threat banner, kill chain, severity filter, detail card | Design | #20, #23 |
| — Mobile / vertical HUD layout + screenshots | Design | #23, #27 |
| — Live per-asset risk in the detail card | Design | #24, #32 |
| — Simulator targets the shared inventory | Threat intel | #25 |
| — Demo threat-rate control in the room HUD | Design | #33 |
| — Room devices mapped to inventory assets (`scene/roomMap.ts`) | Design | #35 |
| — Custom spaces: create, build from scratch, edit (localStorage only) | Design | #37, #38, #39 |
| — Electron desktop build (moved to its own repo) | Platform | #34, reverted in #36 |

Arcs are **monochrome**: severity is carried by line width, opacity, dash pattern and packet
size instead of colour (`STYLES` in `viz/roomArcs.ts`). Unknown `severity` falls back to the
`info` style.

Not done from sprint 2 — carried into sprint 3:

- [ ] **Unmapped destinations (task 5).** An event whose `dst.asset_id` is not in the room is
  hashed onto a stable device, so the arc lands on a device that was not attacked. That
  contradicts the "never a guessed asset" rule. Decision still to make and record.
- [ ] **60 fps with arcs (task 5).** Measured for the city scene (`docs/scene.md`), not for the
  room under `make simulate` load.
- [ ] **Asset fields in the detail card (task 6).** It shows id + RiskState only; name, kind,
  criticality, district, ip and tags are missing.
- [ ] **Event row shows host/ip, not the asset name (task 6).**
- [ ] **"Narrate in <30 s" check (task 6)** — not run with a non-team member yet.

---

## Sprint 3 — shipped (updated 2026-12-01)

One card is still open and carries into sprint 4: Auth (branch pushed, PR not merged).

| Task | Lane | PR |
|---|---|---|
| 1. Persistent spaces — `spaces` resource | Platform | #44, #46 |
| 2. Spaces on the backend — frontend (create / edit / delete via `/api/spaces`) | Design | #51 |
| 3. Honest arcs for unmapped destinations (unknown-target marker, room fps recorded) | Design | #48 |
| 4. HUD detail card + event rows use the inventory | Design | #47 |
| 5. Replay / time controls + deterministic defence demo scenario | Design | #49, #52 |
| 6. Design documentation for the thesis (`docs/design/`) | Design | #50 |
| — Export for thesis figures | Design | #41 |
| — Syslog parser (RFC 3164 / 5424) | Threat intel | #43 |
| — Windows Event XML parser | Threat intel | #53, #54 |
| — Recorded ransomware municipal scenario | Threat intel | #42 |

Not done from sprint 3 — carried into sprint 4:

- [ ] **Auth (Platform)** — `feat/api-auth` has the commit "require ingest bearer token and
  restrict ws messages"; it still needs a PR, the flow documented in `docs/api-contract.md`,
  and a green CI.
- [ ] **"Narrate in <30 s" check** — not run with a non-team member yet; note the result in a PR.

---

## Sprint 4 — Dec 10–23

Goal: Auth merged and the demo still works, the drill-down timeline shipped, the room proven at
60 fps, and the database settled before the production work in sprint 5.

Agent prompts for every task below: [`tasks/sprint-4-agent-prompts.md`](tasks/sprint-4-agent-prompts.md).

| # | Task | Lane (who) | Depends on |
|---|---|---|---|
| 1 | Auth — finish and merge | Platform (Gorbunok) | — |
| 2 | Simulator sends the ingest token | Threat intel (Dimash) | lands together with 1 |
| 3 | Register syslog + Windows Event adapters | Threat intel (Dimash) | — |
| 4 | Scenario + data for the drill-down timeline | Threat intel (Dimash) | — |
| 5 | Drill-down timeline | Design (Pazun) | replay (shipped); 4 for good demo data |
| 6 | Connection & failure states in the HUD | Design (Pazun) | — |
| 7 | Measure and hold 60 fps in a standalone window | Design (Pazun) | re-run once 5 merges |
| 8 | Frontend tests run in CI | Platform (Gorbunok) | — |
| 9 | Postgres cut-over | Platform (Gorbunok) | 1 |

### 1. Auth — finish and merge

**Owner:** Platform · **Zone:** `backend/app/api`, `backend/app/core`, `backend/tests`, `infra/`,
`docs/api-contract.md` · **Branch:** `feat/api-auth` · **Depends on:** nothing

Carried from sprint 3. `POST /api/ingest*` requires `Authorization: Bearer <INGEST_TOKEN>`;
`/ws/events` stays read-only and open.

- [ ] rebase on `origin/main`, `ruff check . && pytest -q` green
- [ ] flow documented in `docs/api-contract.md` exactly as the code behaves
- [ ] `make up` passes `INGEST_TOKEN` through and fails loudly without one
- [ ] Threat intel told it merged (task 2)

**Done when:** curl with the header is accepted, without it returns 401, CI green on `main`.

### 2. Simulator sends the ingest token

**Owner:** Threat intel · **Zone:** `simulator/` · **Branch:** `fix/sim-ingest-token`
· **Depends on:** #1 (start now, merge right after it)

The simulator sends no auth header today, so `make simulate` and the defence demo would get 401
once Auth merges.

- [ ] `simulate.py` and `demo_scenario.py` read `INGEST_TOKEN` and send the header
- [ ] readable message on 401, no stack trace
- [ ] `simulator/README.md` explains the flow; no real token in any file
- [ ] the recorded defence scenario still plays end to end

### 3. Register syslog + Windows Event adapters

**Owner:** Threat intel · **Zone:** `backend/app/api/ingest.py` (adapter registry only),
`backend/tests` · **Branch:** `feat/ingest-register-adapters` · **Depends on:** nothing

The parsers shipped in #43, #53 and #54, but `ADAPTERS` only lists `zeek` and `suricata`, so
the new sources cannot be posted to `/api/ingest`.

- [ ] both adapters registered (same pattern as #28)
- [ ] one API test per source: raw text in, events stored and broadcast
- [ ] unknown `source` still returns the readable "known: …" error
- [ ] valid `source` values listed in `docs/api-contract.md`

### 4. Scenario + data for the drill-down timeline

**Owner:** Threat intel · **Zone:** `simulator/`, `backend/app/services`,
`docs/threat-model.md` · **Branch:** `feat/sim-timeline-data` · **Depends on:** nothing

- [ ] recorded scenario covers every stage in order: reconnaissance, initial_access, c2,
  exploitation, lateral_movement, impact
- [ ] every event has a MITRE technique id and name, or an explicit `null`
- [ ] sources mixed: Zeek, Suricata, syslog, Windows Event
- [ ] stage list and event-type → stage mapping documented in `docs/threat-model.md`
  (the UI mirrors `kill_chain.py`)
- [ ] a test asserts every stage appears in the scenario

### 5. Drill-down timeline

**Owner:** Design (Threat intel for data) · **Zone:** `frontend/src/ui`, `frontend/src/viz`,
`frontend/src/styles`, `docs/scene.md` · **Branch:** `feat/ui-timeline`
· **Depends on:** replay controls (shipped, #49)

Full prompt: `tasks/design-timeline-export.md`, Task A (branch `docs/sprint-3-agent-prompts`).

- [ ] bottom panel (bottom sheet on phones): time axis over the replay window, one row per
  kill-chain stage, marks encoded like the arcs (no colour), count badges for dense periods
- [ ] playhead follows the replay position; dragging it scrubs
- [ ] clicking an asset filters the timeline to it; "All assets" returns
- [ ] clicking a mark highlights its arc and device and shows a detail row (time, type,
  severity, src → dst, MITRE id + name)
- [ ] keyboard: left/right between events, Esc clears
- [ ] follows `next_cursor`, capped at 2 000 events and says so
- [ ] unknown type or severity goes to a neutral "other" row, never throws

**Done when:** the recorded scenario fills the timeline stage by stage, and drilling into
`asset-municipal-dc` shows only its events.

### 6. Connection & failure states in the HUD

**Owner:** Design · **Zone:** `frontend/src/ui`, `frontend/src/styles` · **Branch:**
`feat/ui-connection-state` · **Depends on:** nothing

`data/socket.ts` reconnects with backoff but the HUD never says the feed is down.

- [ ] status chip: live / reconnecting / offline-mock (text and shape, not colour only)
- [ ] API unreachable: banner says the data is the offline mock, with a retry
- [ ] 404 / 409 / 422 / 5xx paths in `ui/spaces.ts` always show a non-blocking message
- [ ] empty state for a space with no events yet
- [ ] phone layout checked; screenshots in the PR

**Done when:** stopping the backend mid-demo shows "reconnecting" within 2 s and recovers alone.

### 7. Measure and hold 60 fps in a standalone window

**Owner:** Design · **Zone:** `frontend/src/scene`, `frontend/src/viz`, `docs/scene.md`
· **Branch:** `perf/room-60fps` · **Depends on:** nothing (re-run with the timeline open)

The room's fps was only measured in a preview pane capped at 36 fps (`docs/scene.md`).

- [ ] idle, `make simulate` at 2 and 10 events/s, replay running, timeline open — in a
  standalone Chrome window and on one phone
- [ ] table in `docs/scene.md`: fps, ms/frame, draw calls, triangles, device
- [ ] below 60 fps: fix the top offender (reuse arcs, fewer draw calls, pixel-ratio cap)
- [ ] on-screen arc cap, oldest fades first

### 8. Frontend tests run in CI

**Owner:** Platform · **Zone:** `.github/workflows/frontend-ci.yml`, `frontend/package.json`
(shared file — announce) · **Branch:** `chore/frontend-tests-ci` · **Depends on:** nothing

`*.test.ts` files exist (`replayMath`, `assetInfo`, `arcEndpoints`) but there is no test script
and CI only runs typecheck and build.

- [ ] vitest as the only new dev dependency, `npm test`
- [ ] run between typecheck and build in `frontend-ci.yml`
- [ ] `make test` also runs the frontend tests
- [ ] failing tests are fixed, not deleted

### 9. Postgres cut-over

**Owner:** Platform · **Zone:** `backend/app/core/db.py`, `backend/migrations`, `backend/tests`,
`docs/adr/` · **Branch:** `feat/db-postgres` · **Depends on:** #1

- [ ] `alembic upgrade head` from empty and `make seed` work on a real Postgres
- [ ] backend tests green on Postgres and SQLite; dialect fixes in code, not in tests
- [ ] the two event indexes verified with `EXPLAIN`, plans pasted in the PR
- [ ] no model changes; a migration fix is a new migration
- [ ] short ADR records the default database and why

---

## Sprint 5 — Dec 24 – Jan 6 (planned)

Goal: deployable, hardened, rehearsed. Order inside Platform follows the dependencies.

| Task | Lane (who) | Depends on |
|---|---|---|
| Deployment — proxy, TLS, healthchecks, production `.env` template | Platform (Gorbunok) | Auth |
| Production frontend build behind the proxy | Design (Pazun) | Deployment URLs agreed |
| Hardening — size limits, rate limit, CORS allow-list per environment, dependency audit in CI | Platform (Gorbunok) | Auth |
| Retention & backup — scheduled prune, backup step | Platform (Gorbunok) | Postgres cut-over |
| Operational runbook in `README.md` | Platform (Gorbunok) | the four above |
| Detection evaluation for the thesis (tables, chart-ready CSV, one command) | Threat intel (Dimash) | sprint 4 scenario |
| Defence rehearsal pack — 5-minute script, fallback plan, narration test, figures refresh, two timed dry runs | Design (Pazun), all three rehearse | timeline merged |
