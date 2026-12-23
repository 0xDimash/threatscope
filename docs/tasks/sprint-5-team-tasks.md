# Sprint 5 (Dec 24 – Jan 6): tasks per person

Checked on 2026-12-23 against `main` (`51f0001`), the open pull requests and the
`feat/network-investigation` branch. It builds on the sprint 5 plan in PR #63.

**Goal:** everything finished is on `main`, the app can be deployed safely, and the defence is rehearsed.

## Where we are

**On `main`, CI green:** live and replayed attacks in the 3D room, drill-down timeline, spaces,
risk engine, four log sources (Zeek, Suricata, syslog, Windows Event), phone layout, connection states.

**Finished but not on `main`:**

| Work | Where | State |
|---|---|---|
| Ingest auth | #45, Gorbunok | Open since Nov 25. Conflicts with `main` in `backend/app/api/ingest.py` and `docs/api-contract.md` |
| Simulator sends the token | #60, Dimash | Ready. Must merge right after #45 |
| Frontend tests in CI | #66, Pazun | Ready |
| Landing page | #67, Pazun | Ready. No owner for `landing/` yet |
| Backlog, changelog, release notes | #63, #64, #65, Pazun | Drafts. #65 has conflicts |
| Network map, attack path, CVEs, event export, analysis, and `showcase/` | `feat/network-investigation`, Pazun | PR opened Dec 23, needs review. 269 backend tests and the frontend typecheck pass |

**Not started:** Postgres, deployment, hardening, backup, runbook, detection evaluation, rehearsal pack.

**Main risks**

1. #45 blocks #60, Postgres, deployment and hardening.
2. The network branch changes the contract to v0.3 and touches all three zones, so Dimash and
   Gorbunok need to review it.
3. #45 protects only `/api/ingest*`. Endpoints that edit spaces, devices and CVE status, and the one
   that switches the demo feed, stay open. This matters for any public deployment.

## Merge order

1. #66 (independent)
2. #45, then #60 straight after it
3. `feat/network-investigation`, rebased on the result. It conflicts with #45 in `.env.example`,
   `ingest.py` and `api-contract.md`; Pazun resolves this
4. #63, then #64 and #65

## Pazun: design and product

| # | Task | Done when | Depends on |
|---|---|---|---|
| P1 | **Done Dec 23.** Push `feat/network-investigation` and open a PR | The PR is open and lists what each person should review | – |
| P2 | Merge #66 | `npm test` runs on every PR | – |
| P3 | Choose between `landing/` (#67) and `showcase/`: both present the project. Name an owner | One public site, the other closed or given a clear separate purpose | Team decision |
| P4 | Rebase the network branch after auth and merge it | CI green; after `make seed` the map, path, CVEs and export work from `main` | G1, D2, G2 |
| P5 | Finish #63, #64, #65 | Merged or closed; the backlog matches `main` | P4 |
| P6 | Production frontend build | Static build served by the proxy, no Vite dev server | URLs agreed in G4 |
| P7 | Narration test (open since sprint 2) | One person outside the team explains the room in under 30 s; result written down | – |
| P8 | Test on a real phone | fps for the scenarios in `docs/scene.md` recorded; fix if below 60 | P4 |
| P9 | Refresh thesis figures and design docs | Exported from the final `main`; phone dock, Easy mode and network map described | P4 |
| P10 | Defence pack: 5-minute script and a plan for no internet or backend | Everyone has it before the first dry run | P4 |

## Dimash (0xDimash): threat intelligence

| # | Task | Done when | Depends on |
|---|---|---|---|
| D1 | Merge #60 right after #45 | `make simulate` works with `INGEST_TOKEN` and gives a readable error without it | G1 |
| D2 | Review the security logic in the network branch: `topology.py`, `cves.py`, `analysis.py`, `ingest/cve.py` | Attack path, CVE matching, danger levels and first actions confirmed or corrected in the PR | P1 |
| D3 | Approve contract v0.3 as its owner | Approved, or changes requested | P1 |
| D4 | Detection evaluation for the thesis | One command produces the tables and a chart-ready CSV: what was detected, missed and wrongly flagged, per source and attack type | – |
| D5 | Update `docs/threat-model.md` | Covers the likely path, CVE exposure and analysis, including their limits | D2 |
| D6 | Check the `ransomware-municipal` scenario on final `main` | Plays end to end, with sensible path and CVE results | D1, P4 |

D4 is the largest task and nothing blocks it, so start it now.

## Gorbunok (revelcev564-ship-it): platform

| # | Task | Done when | Depends on |
|---|---|---|---|
| G1 | **Do first.** Rebase #45, resolve the two conflicts, merge | 401 without a token, accepted with one, CI green. Keep the syslog and Windows Event adapters now on `main` | – |
| G1a | Pass `INGEST_TOKEN` to the container, as part of G1 | `make up` works by following the README. Today `docker-compose.yml` does not pass it and the root `.env` is not mounted, so the backend would refuse to start | – |
| G2 | Review the platform side of the network branch: migration, models, new endpoints | Migration works on an empty and an existing database; comments in the PR | P1 |
| G3 | Postgres | Migrations, seed and tests pass on Postgres and SQLite; index plans in the PR; short ADR on the default | G1, P4 |
| G4 | Deployment | Proxy with TLS, healthchecks, restart policy, production `.env` template; no `--reload` or dev server | G1 |
| G5 | Hardening | Size and rate limits, CORS per environment, dependency audit in CI, and a rule for who may call the open write endpoints | G1 |
| G6 | Retention and backup | Old events pruned on a schedule; a backup has been restored once | G3 |
| G7 | Runbook in `README.md` | A teammate can start, seed, reset, migrate and restore using only the text | G3–G6 |

This is the heaviest list. If time runs short, keep G1, G2, G4, G5 and a short G7. SQLite is enough
for the demo, so G3 can become future work; G6 then only needs a SQLite backup.

## Everyone

- [ ] Agree on this list and the merge order
- [ ] Two timed dry runs of the 5-minute script, one with the network cut

## Suggested dates

| Dates | Pazun | Dimash | Gorbunok |
|---|---|---|---|
| Dec 24–26 | P1, P2, P3 | D1, D2, D3, start D4 | G1, G1a, G2 |
| Dec 27–31 | P4, P5, P6, P7 | D4, D5 | G4, G5 |
| Jan 1–4 | P8, P9, P10 | finish D4, D6 | G3, G6, G7 |
| Jan 5–6 | Dry runs and fixes | Dry runs and fixes | Dry runs and fixes |

## Left for later

Reading device model and version automatically, more parsers, and new visual features.
