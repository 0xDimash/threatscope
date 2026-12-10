# Simulator

Generates synthetic `SecurityEvent`s matching `docs/api-contract.md` and pushes them to the
backend. Used for demos, frontend development, and integration tests.

```bash
python3 simulator/simulate.py --rate 2                 # POST live feed
python3 simulator/simulate.py --stdout --count 20      # NDJSON to pipe anywhere
python3 simulator/simulate.py --duration 60 --rate 5   # 5 ev/s for a minute
```

No dependencies — stdlib only.

## Ingest token

`POST /api/ingest` and `POST /api/ingest/batch` accept an `Authorization: Bearer <token>`
header. Both simulator scripts read the token from the **`INGEST_TOKEN`** environment variable
and send it when set; when it is unset they send no header (correct for a backend running in
demo/unauthenticated mode). No token is stored in any file.

```bash
# terminal 1 — start the backend with a token
export INGEST_TOKEN=demo-only-token
make dev-backend

# terminal 2 — the simulator reads the same variable
export INGEST_TOKEN=demo-only-token
make simulate
```

If the backend requires a token and the shell does not have it, the simulator stops with a
readable line instead of a traceback:

```text
[simulator] 401 Unauthorized; set INGEST_TOKEN to the backend's value (the backend reads the same INGEST_TOKEN variable).
```

The token is a local demo secret. Set a strong value in your own `.env`; never commit it.

## Recorded demo scenario (defence safety net)

`demo_scenario.py` writes a fixed 60 s municipal intrusion (recon → phishing → C2 → lateral
movement → exfiltration → ransomware) with a fixed seed, base time and event ids, so the output
is byte-identical on every run. It needs no backend.

```bash
python3 simulator/demo_scenario.py --out simulator/demo/defence-demo.json \
  --out frontend/src/ui/demoScenario.json                  # regenerate both copies
python3 simulator/demo_scenario.py --check simulator/demo/defence-demo.json \
  --check frontend/src/ui/demoScenario.json                # exit 1 if either copy is stale
```

The same events can be pushed through the authenticated ingest API:

```bash
export INGEST_TOKEN=demo-only-token
python3 simulator/demo_scenario.py --post
```

The frontend bundles `demoScenario.json`; open `/?replay=demo#/space/room` (add `&at=32` to start
paused at 32 s) or press **Demo** in the replay controls.
