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

Two cards are still open and carry into sprint 4: Auth (branch pushed, PR not merged) and the
Windows Event parser.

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
| — Recorded ransomware municipal scenario | Threat intel | #42 |

Not done from sprint 3 — carried into sprint 4:

- [ ] **Auth (Platform)** — `feat/api-auth` has the commit "require ingest bearer token and
  restrict ws messages"; it still needs a PR, the flow documented in `docs/api-contract.md`,
  and a green CI.
- [ ] **Windows Event parser (Threat intel)** — `backend/app/ingest` has `zeek.py`,
  `suricata.py` and the syslog parser only.
- [ ] **"Narrate in <30 s" check** — not run with a non-team member yet; note the result in a PR.

---

## Sprint 4 — next

Carried over: Auth, Windows Event parser, the narration check (see above). New: drill-down
timeline (Design + Threat intel) and the Platform follow-ups below.

### Cybersecurity B (Platform) — follow-ups

Ordered by dependency; every item needs its own branch and PR.

- [ ] **Auth** — carried from sprint 3: token issue/verify, protect `/api/ingest*` and the WS
  handshake; document the flow in `docs/api-contract.md` before merging
- [ ] **Postgres cut-over** — verify `DATABASE_URL` swap, migrations and the two event indexes
  on a real Postgres instance; no model changes
- [ ] **Deployment** — reverse proxy + TLS in front of `infra/docker-compose.yml`, healthchecks,
  restart policy, `.env` template for production
- [ ] **Retention & backup** — scheduled prune of old `events` / `risk_snapshots`, SQLite backup
  step in the runbook
- [ ] **Hardening** — request size limits on ingest, rate limiting, CORS allow-list per
  environment, dependency audit in CI
- [ ] **Operational runbook** — start, seed, reset, migrate, troubleshoot in `README.md`

