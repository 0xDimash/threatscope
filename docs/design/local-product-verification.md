# Local product verification — ThreatScope 0.4.0 (0915386)

Follow-up evidence for [`product-workflow-guide.md`](product-workflow-guide.md). Scope was
**new documentation only**; no app code, shared contracts, existing shell/scene/help modules,
backend/AI API or environment configuration was changed. No push or deployment was performed.
The current release `v0.4.0` does not wait for this follow-up.

## Method and boundaries

- Candidate: commit `0915386` (`v0.4.0`), branch `feat/threatscope-product-help-20261229`.
- Local synthetic browser check against the current fixture API at
  `http://127.0.0.1:18916` and the coordinator-controlled stage app at
  `http://127.0.0.1:18917`. The stage app was not modified or restarted; no conflicting ports
  were started.
- One headless Chrome instance (CDP, fresh profile inside ignored `tmp/`, removed after the
  check), desktop **1440×900** and compact **390×844**. No public writes, no real logs, no
  credentials, no token values. No write action was clicked (no Analyse, patch mark, device
  save, space create or ingest); the retained network capture had no non-GET request
  (`writeRequests: []`).
- Read-only fixture API checks: `/healthz` returned `{"status":"ok"}`; `/api/state` and
  `/api/assets` returned local synthetic data; `/api/spaces` returned the seeded `room`.
- Source was read directly for routes, component copy, parser limits and auth. Existing team
  docs (`README.md`, `CHANGELOG.md`, `docs/design/*`, `docs/team.md`, `docs/backend`/MCP/
  simulator READMEs) were read for context; where they differ from current code, the guide
  follows code and notes the limitation below.

## Verified from source and runtime

| Area | Verified behaviour | Source |
|---|---|---|
| Routes | `#/`, `#/space/:id`, `#/building`, `#/logs`, `#/ai`; unknown hash shows explicit 404 with section links. | `frontend/src/ui/shellRoutes.ts`, `frontend/src/ui/modulePages.ts` |
| Workspace | Version `v0.4.0` from changelog; built-in Room shows 8 devices; Building tagged Synthetic; Logs/AI local tools; connection chip `CONNECTED` against local fixture. | `frontend/src/ui/menu.ts`, `frontend/src/ui/whatsNew.ts` (via browser) |
| Synthetic office | Fictional Meridian House; 3 floors with 18 / 22 / 22 devices (62 total); floor names `L0 · Reception & Meeting`, `L1 · Studio & Support`, `L2 · Operations & Equipment`; 4 synthetic events low/medium/high/critical; click event shows `Illustrative synthetic cable path … Simulated demo only — not observed telemetry`; view switching works; canvas had WebGL in headless Chrome. Fixed labels include `ILLUSTRATIVE CABLE PATH · SYNTHETIC DEMO` and X-ray/narrow variants. | `frontend/src/scene/buildingModel.ts`, `frontend/src/scene/buildingEvidence.ts`, `frontend/src/scene/building.ts`, `frontend/src/ui/buildingPage.ts` |
| Recorded Demo | 39 events, first `2026-03-12T09:00:01.000Z`, last `09:01:00.000Z` (59 s between timestamps; 1–60 s script), 0 info / 6 low / 4 medium / 17 high / 12 critical; `raw_source` is `demo-scenario` for all 39. Deep link `?replay=demo#/space/room` auto-starts; badge `SIMULATED · DEMO`; note `1 / 39 events`; timeline shows 6 kill-chain rows and 39 events; bundle fixture check current. Demo events are not stored. | `frontend/src/ui/demoScenario.json`, `frontend/src/ui/replay.ts`, `frontend/src/ui/timeline.ts`, `simulator/demo_scenario.py` |
| Mixed-source scenario | Separate simulator scenario `ransomware-municipal` has 40 steps over 180 s across `suricata` (12), `syslog` (10), `zeek` (9), `win_evtx` (9). It is posted to `/api/ingest/batch`, not the bundled Demo button. | `simulator/scenarios/ransomware-municipal.json`, `simulator/simulate.py` |
| Local logs | Formats: normalized contract JSON (array/object/JSONL), Suricata alerts only, Zeek notice TSV only, RFC 5424 syslog only. Limits 2 MiB / 5,000 records / 16,384 chars per line; UTF-8; CSV and RFC 3164 rejected; no upload/storage/ingest; discard/leave clears; synthetic sample 5 raw → 4 unique + 1 duplicate, 0 skipped/invalid; rows matched Egov Portal / Municipal DC; filename input cleared. Page loads `GET /api/assets` only for matching. | `frontend/src/import/parse.ts`, `frontend/src/import/logImport.ts`, `frontend/src/import/fixtures.ts`, `frontend/src/main.ts` |
| AI/MCP workspace | Local guide only; status `Not connected in this browser · read-only`; tabs Skills/MCP/Example; 4 skills; 5 read tools; 3 disabled write tools; snippets pin `http://127.0.0.1:8000` and `THREATSCOPE_ALLOW_CHANGES=false`; local backend command `AI_ANALYSIS=false make backend`; prerequisites include private local `INGEST_TOKEN` config and separate local synthetic-only `DATABASE_URL`; no token value/generation/bypass; sample preview 39 events, 17 high + 12 critical, selected IDs `demo-0009`, `demo-0010`, `demo-0023`, `demo-0024`; no network calls by the module. | `frontend/src/ui/aiWorkspace.ts`, `frontend/src/ui/aiWorkspaceData.ts`, `mcp-server/README.md` |
| Ingest auth | Startup `_require_ingest_auth_config()` refuses empty `INGEST_TOKEN` unless demo/unauth escape hatch is explicitly enabled; `/api/ingest*` requires bearer auth and compares with `hmac.compare_digest`; wrong/missing tokens return 401. Read-only verification from source and existing tests, not from a live write. | `backend/app/main.py`, `backend/app/api/ingest.py`, `backend/tests/test_ingest_auth.py` |
| Local env loading | `Settings` uses `env_file=".env"`; pydantic-settings resolves that relative to the backend process CWD. `make backend` runs `cd backend && uvicorn …`, while Docker Compose passes repo-root `../.env`. The guide tells users to use exported private env or `backend/.env` for `make backend`, and repo-root `.env` for `make up`. | `backend/app/core/config.py`, `Makefile`, `infra/docker-compose.yml` |

## Browser journey results (headless Chrome, local fixture)

- Workspace: title `Workspace · ThreatScope 3D`, version `v0.4.0`, status `CONNECTED`,
  room row `Room · Built-in · 8 devices`; no horizontal overflow at 390×844.
- Building: 33 view buttons total (Whole building, 3 floors and 29 room/lobby/riser entries),
  4 synthetic events; clicking the first event set `aria-pressed=true`, showed the
  illustrative-path status and enabled **Clear evidence**; switching to
  `L0 · Reception & Meeting` updated the status.
- Logs: sample button produced 4 unique rows (1 duplicate), filters/provenance/scope/footer
  visible; **Discard results** hid success and showed `Results discarded. Local evidence
  cleared.`; input value remained empty.
- AI: Skills tab listed all four skills; MCP tab showed read-only tools caveat and write-tools
  off warning; Example tab showed `39 events`, `17 high + 12 critical`, `29 high or critical`
  and the recorded-replay-not-stored note.
- Unknown route `#/nope`: document title `Page not found · ThreatScope 3D`; card explains no
  match and lists Workspace/Building/Logs/AI links; no status chip.
- Room deep link: `?replay=demo#/space/room` loaded Demo immediately (`SIMULATED · DEMO`,
  `1 / 39 events`); timeline showed 6 stages and `39 events`; selecting the first mark showed
  time/type/severity/path/MITRE/sensor detail; selecting the event row opened the Egov Portal
  card with `score pending`, `events 24h 0`, and Investigate/Details/Show on map actions;
  `H` hid panels and moved focus to `.hud-reveal`, `H` restored; Settings opened with focus on
  Close, Escape closed it and returned focus to `#settings-btn`; Map opened 18 nodes / 19
  logical edges without clicking Analyse or any write action.
- Route scope: leaving Room for Logs set `body[data-route="logs"]`, hid `#scene` (`display:
  none`), showed `Local tool · no live feed`, and removed the Room HUD/replay context.
- Compact 390×844: Room auto-enabled `ui-easy`, room title remained visible, dock showed
  `Replay`, `Timeline`, `Events`, no overflow; Demo badge/note worked with no overflow;
  Building/Logs/AI had no horizontal overflow and correct provenance chips.
- Observed HTTP events: only expected fixture 404 for `/api/demo/feed` on non-demo-feed
  fixture; no app exceptions or console errors collected.

## Commands run in this workspace

```bash
cd frontend
npm test          # 28 of 28 test files passed
npm run typecheck # clean
npm run build     # clean; pre-existing Vite chunk-size warning (main JS 765.61 kB, gzip 210.26 kB)

# from repository root
python3 simulator/demo_scenario.py \
  --check simulator/demo/defence-demo.json \
  --check frontend/src/ui/demoScenario.json
# printed no output and exited 0 ("demo scenario fixtures current")
```

`frontend/node_modules` was already present (untracked); no dependencies were installed.
Build output `frontend/dist/` and the temporary browser profile under `tmp/` are gitignored
and were not committed. `tmp/` was removed after verification.

### Not run here (environment lacks Python deps)

The system Python has `httpx` and `sqlalchemy` but not `fastapi`, `pydantic` or `pytest`.
The backend and MCP suites were therefore **not executed** in this follow-up. Reproduce them
in prepared environments with the repository's existing commands:

```bash
# backend, from backend/
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
ruff check . && pytest -q

# MCP server, from mcp-server/
uv venv -p 3.12 .venv && uv pip install -p .venv -e ".[dev]"
.venv/bin/ruff check . && .venv/bin/pytest -q
```

Safe local AI/MCP setup check (not run here; requires existing private local `INGEST_TOKEN`
config and a separate synthetic-only DB; never use token values in docs or enable an
unauthenticated bypass):

```bash
# repository root; DATABASE_URL is relative to backend/ because make recipes cd there.
# Seed once if this synthetic database is new (requires backend Python deps):
DATABASE_URL="sqlite+pysqlite:///./data/local-ai-demo.db" make seed
DATABASE_URL="sqlite+pysqlite:///./data/local-ai-demo.db" AI_ANALYSIS=false make backend
# in the external AI client, use the read-only snippets on #/ai (or mcp-server/README.md):
# THREATSCOPE_API_URL=http://127.0.0.1:8000, THREATSCOPE_ALLOW_CHANGES=false,
# uv run --directory "/path/to/threatscope/mcp-server" threatscope-mcp
```

## Reproducible issues observed (not fixed)

1. **Timeline SVG / replay state export not wired.** Steps: open a Room with `Demo`, wait for
   the timeline to load, open Settings. The export grid has scene/HUD PNG and State JSON but
   **no Timeline SVG button**. Reason in source: `settings.ts` adds the button only when
   `figures.hasTimeline()` is true; `figures.ts` needs `deps.getTimelineSvg` and
   `deps.getReplay`; `main.ts` calls `createFigureTools` with only `getScene`, `getSpaceId`,
   `getHudHost`, `getSelectedAssetId`. As a result `hasTimeline()` is always false and
   `exportState().replay` is always `null`. This is an app-code follow-up; docs only here.
   (`docs/design/figures.md` already described Timeline SVG as pending.)
2. **Synthetic building event rows show the provenance word `demo` as a source.** Steps:
   open `#/building`; the first event button reads
   `Synthetic demo · reception terminal link low demo`. Reason in source: the fixture event
   has `source: 'demo'` as provenance, but `buildingPage.ts` sends the raw event through
   `describeEvidence`, which treats `raw.source` as an endpoint (`endpointText`) and falls
   back to it when no target exists. Minor UI issue; no app edit made.
3. **Local backend `.env` location differs from one README sentence.** `README.md` says
   `backend/.env or repo .env must provide INGEST_TOKEN` for `make backend`; current
   pydantic-settings loads `.env` relative to CWD, and `make backend` changes into `backend/`,
   while Docker Compose is what reads repo-root `.env`. The guide documents the working
   setup; shared README was not edited.
4. **Existing doc drift (not edited here).** `docs/design/figures.md` still says the room has
   two live-feed subscriptions (current `main.ts` avoids the second room spawn) and still
   lists Timeline SVG as pending; `CHANGELOG.md`'s phrase about a mixed-source recorded
   scenario matches the separate simulator scenario, not the bundled 39-event Demo file.
   The new guide distinguishes these.
5. **WebGL recovery is not supported/tested.** No context-loss recovery code or tested
   browser guidance was found. The guide marks WebGL recovery as in flight and gives no
   recovery steps. Physical-phone and landscape re-tests were also not run in this follow-up.

## Handoff

- New docs committed on `feat/threatscope-product-help-20261229`; shared README/CHANGELOG,
  contracts, app code, existing shell/scene/help modules and deployment configuration were
  not changed; nothing was pushed or deployed.
- Remaining product work (outside this docs task): wire timeline/replay figure exports, clean
  the synthetic building row metadata, and test/decide WebGL context-loss behaviour before
  documenting recovery.
