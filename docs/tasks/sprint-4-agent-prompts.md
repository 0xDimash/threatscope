# Sprint 4 (Dec 10–23) — who does what, and prompts for each agent

Board: "ThreatScope 3D — Sprints" on Trello. Sprint 5 (Dec 24 – Jan 6) is listed at the bottom.

| Person | Lane | Sprint 4 tasks, in order |
|---|---|---|
| Gorbunok | Platform | 1. Auth: finish and merge · 2. Frontend tests run in CI · 3. Postgres cut-over |
| Dimash | Threat intel | 1. Register syslog + Windows adapters · 2. Simulator sends the ingest token · 3. Scenario + data for the timeline |
| Pazun | Design (frontend) | 1. Drill-down timeline · 2. Connection and failure states in the HUD · 3. Measure and hold 60 fps |

Cross-lane dependencies:

- Auth merges together with "Simulator sends the ingest token". The simulator sends no header
  today, so without that card `make simulate` and the defence demo get 401.
- The timeline needs "Scenario + data for the timeline" for convincing demo data.
- Frontend tests in CI touches `frontend/package.json` (shared file): announce it in the group chat.

---

## Prompt for Gorbunok's agent (Platform)

```
Continue working on ThreatScope 3D. Re-read AGENTS.md, docs/api-contract.md and docs/team.md
before changing anything.

My lane: Platform. My zone: backend/app/api, backend/app/core, backend/app/models,
backend/app/schemas, backend/tests, infra/, .github/, frontend/src/data.
Rules: never push to main, one branch and one PR per task, rebase on origin/main before
pushing, never print or commit tokens, no AI attribution lines in commits or PR text. If a task
needs another zone, stop and tell me.

Do the three tasks below in this order. Report after each one: branch, PR link, what changed,
commands run, blockers.

=== 1. Auth: finish and merge (branch feat/api-auth, PR already open) ===
Why: it has been in review since Nov 28 and Deployment and Hardening both depend on it.
- Rebase on origin/main. It has moved a lot (spaces, syslog and Windows parsers, replay).
- Re-run `ruff check . && pytest -q` in backend/.
- docs/api-contract.md must describe the flow exactly as the code behaves after the rebase:
  Authorization: Bearer <INGEST_TOKEN> on POST /api/ingest and /api/ingest/batch, 401 with a
  readable detail, startup refusal without a token unless DEMO_FEED=1 or
  ALLOW_UNAUTHENTICATED_INGEST=1, /ws/events read-only and open.
- Check infra/docker-compose.yml and .env.example: `make up` must pass INGEST_TOKEN through,
  and must fail loudly, not silently, when it is missing.
- When it merges, tell Dimash: the simulator has to send the token (his Sprint 4 card).
Done when: PR green and merged; curl with the header is accepted, without it returns 401.

=== 2. Frontend tests run in CI (branch chore/frontend-tests-ci) ===
Why: frontend/src has *.test.ts files (ui/replayMath.test.ts, ui/assetInfo.test.ts,
viz/arcEndpoints.test.ts) but package.json has no test script and .github/workflows/
frontend-ci.yml only runs typecheck and build. They have never run in CI.
- Add vitest as a dev dependency and an `npm test` script. No other new dependency.
- Run it in frontend-ci.yml between typecheck and build.
- Fix anything that fails. Do not delete or skip tests.
- Make `make test` run the frontend tests too.
- frontend/package.json is a shared file: say so in the PR body.
Done when: deliberately breaking replayMath makes CI fail (show it in the PR), and main is green.

=== 3. Postgres cut-over (branch feat/db-postgres) ===
Why: Retention & backup and the runbook (Sprint 5) depend on which database we run.
- Start a real Postgres (docker compose service or a throwaway container), set DATABASE_URL to
  the Postgres line in .env.example.
- `alembic upgrade head` from empty, then `make seed`. Both must work unchanged.
- Run the whole backend test suite against Postgres. Fix dialect problems in code, not in tests.
- Verify the two event indexes are used (EXPLAIN on the from/to query and on asset_id) and paste
  the plans in the PR.
- No model changes. If a migration needs fixing, add a new one; never edit an old one.
- Record the result in a short ADR (docs/adr/, next number) and update README if the default
  changes.
Done when: pytest is green on Postgres and SQLite, and the ADR says which is the default and why.
```

---

## Prompt for Dimash's agent (Threat intel)

```
Continue working on ThreatScope 3D. Re-read AGENTS.md, docs/api-contract.md, docs/threat-model.md
and docs/team.md before changing anything.

My lane: Threat intel. My zone: backend/app/ingest, backend/app/services, simulator/,
docs/threat-model.md. Exception for task 1: the adapter registry in backend/app/api/ingest.py
(same as the suricata registration in #28). Rules: never push to main, one branch and one PR per
task, rebase on origin/main before pushing, never print or commit tokens, no AI attribution
lines in commits or PR text. If a task needs another zone, stop and tell me.

Do the three tasks below in this order. Report after each one: branch, PR link, what changed,
commands run, blockers.

=== 1. Register syslog + Windows Event adapters (branch feat/ingest-register-adapters) ===
Why: ingest/syslog.py and ingest/win_evtx.py are merged (#43, #53, #54) but ADAPTERS in
backend/app/api/ingest.py only lists "zeek" and "suricata", so the new parsers cannot be reached
through POST /api/ingest.
- Register both adapters under clear source names.
- One API test per source: raw text in, events stored and broadcast.
- An unknown source must still return the readable "known: ..." error.
- List the valid `source` values in docs/api-contract.md (one line, same PR).
Done when: posting a syslog line and a Windows event XML to /api/ingest shows events in the HUD.

=== 2. Simulator sends the ingest token (branch fix/sim-ingest-token) ===
Why: Gorbunok's auth PR makes POST /api/ingest* require `Authorization: Bearer <INGEST_TOKEN>`.
The simulator sends no header today, so `make simulate` and the defence demo would get 401.
Start now, merge right after the auth PR.
- simulator/simulate.py and simulator/demo_scenario.py read INGEST_TOKEN from the environment
  and send the header.
- On 401, print: set INGEST_TOKEN to the backend's value. No stack trace.
- simulator/README.md explains the flow. No real token in any file.
- Check the recorded defence scenario (simulator/demo/defence-demo.json) still plays end to end.
Done when: `make simulate` works against a backend started with a token and fails readably
without one.

=== 3. Scenario + data for the drill-down timeline (branch feat/sim-timeline-data) ===
Why: Pazun's timeline shows one row per kill-chain stage and a detail row with the MITRE
technique id and name. It only looks convincing if the recorded scenario touches every stage and
every event carries ATT&CK fields.
- The recorded scenario (simulator/scenarios/ransomware-municipal.json) covers all stages in
  order: reconnaissance, initial_access, c2, exploitation, lateral_movement, impact.
- Every event has a MITRE technique id and name, or an explicit null (the UI renders a dash).
- Mix the sources: Zeek, Suricata, syslog, Windows Event.
- Document the stage list and the event-type to stage mapping in docs/threat-model.md. The UI
  mirrors backend/app/services/kill_chain.py, so tell Pazun in the PR if a name or id changes.
- Keep the existing tests green; add one that asserts every stage appears in the scenario.
Done when: replaying the scenario lights up all six stage rows and each event has technique
info (or a null).
```

---

## Prompt for Pazun's agent (Design)

```
Continue working on ThreatScope 3D. Re-read AGENTS.md, docs/api-contract.md, docs/backlog.md
and docs/scene.md before changing anything.

My lane: Design. My zone: frontend/src/scene, frontend/src/viz, frontend/src/ui,
frontend/src/styles, docs/. Data access goes through frontend/src/data (Platform's zone): import
from it, do not add fetch calls in ui/ or scene/. Rules: never push to main, one branch and one
PR per task, rebase on origin/main, no new dependencies, UI text via textContent not innerHTML,
no AI attribution lines in commits or PR text. UI PRs need screenshots (desktop + phone).

Task order: 1 (timeline) is in docs/tasks/design-timeline-export.md, Task A, on branch
docs/sprint-3-agent-prompts. Paste that block first. Then these two:

=== 2. Connection and failure states in the HUD (branch feat/ui-connection-state) ===
Why: frontend/src/data/socket.ts reconnects with backoff, but nothing in the HUD says the feed is
down (I found no connection wording in ui/hud.ts; check first). A frozen room during the
defence must read as "reconnecting", not "no attacks".
- Status chip in the HUD: live / reconnecting / offline-mock. Text plus shape, never colour only.
- API unreachable: a banner says the data is the offline mock, with a retry action.
- Audit the 404 / 409 / 422 / 5xx paths in ui/spaces.ts: always a visible, non-blocking message.
- Empty state for a space with no events yet.
- Works in the phone layout.
Done when: killing the backend mid-demo shows "reconnecting" within 2 s and it recovers by itself.

=== 3. Measure and hold 60 fps in a standalone window (branch perf/room-60fps) ===
Why: docs/scene.md says the room's 60 fps was never measured (the preview pane capped at 36).
- Measure in a standalone Chrome window and on one phone: idle, `make simulate` at 2 and 10
  events/s, replay running, timeline open.
- Put a table in docs/scene.md: fps, ms/frame, draw calls, triangles, device.
- If below 60: fix the top offender (reuse arc objects, fewer draw calls, pixel-ratio cap on
  phones). Cap the arcs on screen, oldest fade first.
Done when: the numbers are in docs/scene.md and the room holds 60 fps on the laptop at 10 events/s.
```

---

## Sprint 5 (Dec 24 – Jan 6), for planning

| Owner | Card |
|---|---|
| Gorbunok | Deployment (proxy, TLS, healthchecks) · Hardening · Retention & backup · Operational runbook (last) |
| Dimash | Detection evaluation for the thesis (tables + chart-ready CSV, reproducible) |
| Pazun | Production frontend build behind the proxy · Defence rehearsal pack (script, fallback, narration test, figures refresh, two dry runs) |
