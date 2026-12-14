# Changelog

What changed in ThreatScope 3D, version by version. Newest first.

Numbers in brackets such as (#55) are pull requests in
[0xDimash/threatscope](https://github.com/0xDimash/threatscope/pulls).

## How versions work

ThreatScope is not 1.0 yet, so the numbers follow `0.MINOR.PATCH`:

| Part | Goes up when | Example |
|---|---|---|
| `MINOR` | a sprint ships new things you can see or use | 0.3.0 → 0.4.0 |
| `PATCH` | a release contains only fixes, no new features | 0.4.0 → 0.4.1 |
| `1.0.0` | the diploma defence version, once auth and deployment are in | — |

Each version has the same four headings, and a heading is left out when it is empty:

- **Added** — new things you can use
- **Changed** — something that already existed now works differently
- **Fixed** — a bug that is gone
- **Removed** — something that was taken out

### Releasing a version

1. Rename the `Unreleased` heading to the new version and date, and open a fresh `Unreleased` above it.
2. Set the same number in `frontend/package.json`, `backend/pyproject.toml` and the `version=` in
   `backend/app/main.py`. All three still say `0.1.0`.
3. Tag the merge commit: `git tag -a v0.4.0 -m "0.4.0" <commit> && git push origin v0.4.0`.

Versions 0.1.0 to 0.3.0 below were assigned afterwards, one per sprint. They are not git tags yet.
The commit to tag is given in each heading.

---

## Unreleased

Work on `main` since 0.3.0 (sprint 4, 10 to 23 December). It becomes 0.4.0 when the sprint closes.

### Added

- **Drill-down timeline.** A panel under the room with one row per kill-chain stage and a mark for
  each event. The playhead follows the replay and can be dragged. Clicking a mark highlights its
  arc and device and shows the time, type, severity, source and target, and the MITRE technique
  (#55)
- **Connection states in the HUD.** The HUD says whether the feed is live, reconnecting or offline,
  and shows a message when the API is unreachable or a request fails (#56)
- **Version and release notes in the app.** Settings has a "What's new" section with the current
  version and what changed in each one, and the landing page shows the version. Both are read from
  this file, so the number can no longer drift from it
- **Hide and resize HUD panels**, with enter animations (#58)
- **Syslog and Windows Event sources** can now be posted to `/api/ingest`. The parsers existed
  since 0.3.0 but were not registered (#59)
- **Timeline demo scenario.** The recorded scenario mixes Zeek, Suricata, syslog and Windows Event
  events and covers every kill-chain stage (#61)

### Changed

- **Arc cap.** At most 48 arcs are on screen. Past that, the oldest fade out first, so the newest
  events stay readable and the frame cost stops growing with the event rate (#57)
- **60 fps numbers** for the room are measured in a standalone browser and written down in
  `docs/scene.md` (#57)

### Fixed

- Every arc was drawn twice because the feed was opened twice. Draw calls at 10 events per second
  dropped from 138 to 99 (#57)

### In review (not on `main` yet)

- Phone layout with one dock bar, Easy mode and a per-attack filter in the timeline (#62)
- Simulator sends the ingest bearer token (#60)
- Ingest bearer token required on `POST /api/ingest*` (#45)

---

## 0.3.0 — 2026-12-02

**Persistent spaces and replay** (sprint 3). Commit to tag: `d7c8c7d`.

### Added

- **Spaces are stored on the backend.** Create, edit and delete a room through `/api/spaces`, and
  open it in another browser. Each device can be bound to an asset (#44, #51)
- **Replay and time controls.** Pause, play, change the speed and scrub over a time window.
  A replay drives the same arcs and HUD as the live feed (#49)
- **Recorded demo scenario** (`ransomware-municipal`) that plays the same way every time, as a
  safety net for the defence (#42, #52)
- **Syslog parser** for RFC 3164 and RFC 5424 (#43)
- **Windows Event XML parser** (#53)
- **Thesis figure export** from the room scene (#41)
- **Design system documentation** in `docs/design/`: palette, why severity is not colour,
  typography, HUD layout and key decisions (#50)

### Changed

- The detail card shows the asset name, kind, criticality, district, IP and tags. Event rows show
  the asset name when the target is known (#47)

### Fixed

- An arc to a target that is not in the room used to land on a random device. It now ends at an
  "unknown target" marker (#48)
- The space risk response now matches the API contract (#46)
- Windows DNS and file events are described by their target (#54)
- The defence scenario no longer gets picked up by the scenario tests (#52)

---

## 0.2.0 — 2026-11-25

**The room** (sprint 2). Commit to tag: `0511664`.

### Added

- **Room scene.** A minimal room with stacked devices replaces the city model as the main view.
  Click a device to select it; the camera flies to it (#16, #18, #20)
- **Landing page and spaces menu** with a pixel world map and a backend status indicator (#16, #17)
- **Attack arcs** from an uplink marker to the targeted device, drawn from live backend events.
  Severity is carried by line width, opacity, dash pattern and packet size, not colour (#18, #22)
- **HUD.** Event feed, severity filter, threat banner, kill-chain progress and a detail card with
  live risk for each asset (#20, #32)
- **Phone layout** for portrait screens (#23, #24, #27)
- **Typed REST and WebSocket client** for the backend (#19)
- **Suricata `eve.json` parser** (#21, #28)
- **Asset mapping.** Event IP or host resolves to an inventory asset (#29)
- **Risk engine.** Per-asset risk score, stored as snapshots and pushed to the browser (#30)
- **Kill-chain progress** derived from event types (#31)
- **Demo threat-rate control** in the room HUD (#33)
- **Room devices mapped to inventory assets** (#35)
- **Custom spaces.** Create one from the landing page, build a room from scratch, edit an existing
  one. Saved in the browser only at this version (#37, #38, #39)

### Changed

- The whole interface is black and white. Glow effects were removed for readability
- The city scene is kept as `city.legacy.ts` and is no longer shown

### Fixed

- A device with no risk data shows "score pending" instead of a made-up 0.0
- The simulator attacks real inventory assets instead of invented ones (#25)
- Synthetic attack animations are gone; arcs appear only for real events

### Removed

- The Electron desktop build was added (#34) and taken out again (#36). It moved to its own repo.

---

## 0.1.0 — 2026-11-11

**Skeleton and event store** (sprint 1). Commit to tag: `d531c38`.

### Added

- **Repository skeleton** with a FastAPI backend, a Vite + Three.js frontend, a simulator, Docker
  files and CI
- **Event store.** SQLite with migrations and seed data (#9)
- **Shared asset inventory** of 26 assets and 33 links (#8)
- **REST API** for events and assets, and `POST /api/ingest` (#10)
- **Live feed.** `WS /ws/events` with throttled state frames (#11)
- **Zeek `notice.log` parser** (#1)
- **Contract fixtures** validated against the parser and the frontend types in CI (#12)
- **City 3D scene** ported from the earlier prototype (#13)
- **Team documents.** Agent rules in `AGENTS.md`, the parallel-work guide, the backlog and the API
  contract (#5, #14)

### Changed

- PostgreSQL was replaced by a single SQLite file for the first phase
- Merges are gated by CI checks instead of human review (#7)

### Fixed

- Editable install in CI for the flat backend layout, and both checks run on every PR (#2, #4)
