# Thesis figures

How to regenerate every figure of the thesis from the running app. Nothing here needs a
screenshot tool: the app exports the files itself. Room figure tools are under Settings →
**Figures**, only rendered while a room is open (`main.ts` passes the figure tools only when
`active` is set). The synthetic office floor vector is exported directly from Building →
**Floor plan** → **Download floor SVG** after choosing a floor.

![Example: scene + HUD in figure mode](examples/threatscope-room-scene-hud-2400x1350-20261125-1754.png)

## Before you start: bundled Demo, no reset, no ingest

The safe Room workflow for figures uses the compiled **bundled synthetic Demo** (`frontend/src/ui/demoScenario.json`).
It does not need a database reset, a backend, a simulator stream, or any real/live event data:

```bash
cd frontend
npm install        # first time only
npm run dev        # or: npm run build && npm run preview
```

Open the room in Demo mode directly:

```text
http://localhost:5173/?replay=demo#/space/room
http://localhost:5173/?replay=demo&at=32#/space/room   # paused at 32 s for a repeatable moment
```

- Do **not** run `make reset-db`, `make simulate` or other destructive/live-ingest commands for
  this workflow. The 39-event demo fixture is bundled and fictional; it is not stored by the app.
- `?replay=demo` starts from 0 and plays; `&at=<seconds>` opens paused at that relative offset.
  Press the replay play/pause control to hold the moment before exporting.
- The Demo itself plays offline. Other existing exports (scene/state JSON/event files) may still
  call the local API and record errors when the backend is not running; the synthetic
  timeline SVG is the standalone fixture-only Room export. The separate Building floor SVG
  is also a fixture-only local download.
- Use a desktop window **at least 1280 px wide** for the 2400×1350 scene exports. For the
  synthetic SVG, all drawing is a fixed 1200×740 vector built from the fixture, so the window
  width does not change the downloaded file.
- Arcs live 2.6 s (`LIFETIME` in `viz/roomArcs.ts`). To get an arc in a scene picture, pause the
  Demo while an arc is visible, or use live mode separately; this is unrelated to the synthetic
  timeline SVG.

## Exact steps

### Safe bundled synthetic timeline (available since v0.9.0)

> **Release state:** shipped in v0.9.0; verified in v0.9.1 on `main` and the public app
> (2026-12-29, historical). Present in v0.10.0 source. Check Settings for the deployed app version; the
> instructions below describe the documented source behavior.

1. Open `http://localhost:5173/?replay=demo&at=32#/space/room` (or click **Demo** in the replay
   controls). The badge must read `SIMULATED · DEMO` and the timeline must show 39 events.
2. Pause at the relative position you want to mark.
3. Open **Settings → Figures**. The section always shows the non-redacted warning for the
   current-room exports and, in Demo mode, a separate synthetic note starting
   **“Fictional recorded demo · not observed telemetry.”** plus the button **Synthetic timeline
   SVG**. In Live or History, or after leaving the room, the synthetic note and button are absent.
4. Press **Synthetic timeline SVG**. The status line reports
   `Saved threatscope-synthetic-timeline.svg`; the fixed filename is independent of the user,
   space and time.
5. Check the result: it is a white, print-friendly SVG containing the exact disclaimer
   `Fictional recorded demo · not observed telemetry`, the note that it is the full bundled demo
   with timeline filters not applied, kill-chain stage labels, severity shapes (not colour
   alone), relative time offsets, the current replay position and the relative duration. It
   contains no event IDs, hosts, IPs, file names, messages, absolute timestamps, external fonts,
   images, links, scripts, `foreignObject` or network references.

What the exported vector contains, and what it deliberately does not:

- Built only from the bundled fixture and allowlisted stage/severity labels plus relative numeric
  offsets (milliseconds/seconds). The playhead uses the verified Timeline Demo state; the export
  checks again at click time and refuses if the source is not the exact bundled Demo.
- Full bundled demo: **timeline filters are not applied** (asset/attack filters narrow the screen
  only). This is stated on both the SVG and the Settings note.
- No storage, clipboard or network call is made by the export; the download uses the existing
  `downloadBlob` helper, which revokes the blob URL after 10 s.
- The file is deterministic for a given Demo playhead. It does not depend on viewport, space,
  user or export clock.

**Source integration** (`frontend/src/main.ts`): the `createFigureTools({ ... })` call in
`openSpace` passes the verified snapshot accessor:

```ts
getSyntheticTimelineFigure: () => document.body.dataset.route === 'room' ? activeTimeline?.getSyntheticTimelineFigure() ?? null : null,
```

`activeTimeline` is assigned after `mountTimeline` and cleared by `disposeActive()`. The
accessor was wired in v0.9.1 and remains wired in the v0.10.0 source.
`getReplay` and `getTimelineSvg` are still not passed to
`createFigureTools`, so `exportState()` uses the verified synthetic snapshot's relative Demo
metadata in Demo and writes `replay: null` in Live/History, and the generic on-screen Timeline
SVG button remains hidden.

### Safe synthetic floor-plan SVG (Building → Floor plan)

The accessible 2D floor plan on `#/building` has its own local vector export. It is available
only in a focused floor or room view, directly below the schematic title; in the whole-building
floor directory the panel says **Choose a floor to export** instead of offering a button.

1. Open `#/building`, switch to **Floor plan**, choose a model (Aster Tower or Meridian House)
   and open a floor (or a room/device on that floor). Selecting a synthetic event, room or device
   is optional and only affects the highlighted context, never the exported geometry.
2. Press **Download floor SVG**. The status line announces
   `Saved threatscope-synthetic-floor.svg — local file only.` The filename is fixed; no file
   is downloaded automatically, and no route, selection or view mode changes.
3. Check the result: a white, print-friendly 1000-unit-wide vector with the exact fictional model
   name, floor purpose, relative floor index (for example `Relative floor 10 of 10`), clear room
   labels (tiny rooms are numbered and listed in a room key), generic device symbols, a legend,
   and the exact phrases
   `Fictional synthetic model · not observed telemetry · not a real facility plan` and
   `illustrative modeled links, not proof of causation`.

What the exported floor vector contains, and what it deliberately does not:

- The helper (`frontend/src/ui/syntheticFloorFigure.ts`) accepts only a strictly allowlisted
  variant (`tower` or `meridian`), an exact canonical floor ID, and optional exact room/device
  IDs on that floor plus an optional active canonical fixture route ID. It rebuilds everything
  from `schematicProfile`, the static model/evidence catalog, `layoutFloor`, `resolveEvidence`
  and `routeViewForFloor`. Caller snapshots, display text, severity, routes or geometry are never
  trusted; unknown, malformed, wrong-floor or cross-model input fails closed with no download.
- Only canonical physically depicted model cable segments on the exported floor are drawn. An
  active cross-floor fixture with no floor-level segment (for example an arrival or intermediate
  floor) shows truthful text-only continuation wording from the canonical layout helper and never
  invents a cable or connection across floors. A route that does not visit the floor says so and
  draws nothing.
- Selected rooms are highlighted with an outline and fill; selected devices use a generic symbol
  ring plus the generic device kind, never a device name. Room names, floor names and the model
  name are canonical display text, XML-escaped. No device/file/floor/route/event IDs, asset IDs,
  hosts, addresses, absolute timestamps, raw records, user input or filenames appear in the SVG
  bytes.
- The SVG is built as markup from the pure layout, not cloned from the interactive DOM. It uses
  only the standard SVG namespace, allowlisted tags and presentation attributes, a plain white
  background and embedded generic font stack (`Helvetica, Arial, sans-serif`); there are no
  scripts, images, links, `foreignObject`, `href`/`xlink`, `style`/CSS URLs, data attributes,
  classes or external references. `<title>` and `<desc>` give plain-language accessibility text.
- The download uses a small local Blob URL helper in `buildingSchematic.ts` (not the room figure
  tools, so no Three.js/data client is pulled into the schematic chunk), revokes the URL after
  10 s, and makes no network, API, WebSocket or storage call. The native button is 44 px high,
  works with keyboard Enter/Space and touch, keeps focus, and announces success/failure in a
  polite live region. A disposed, stale or unavailable schematic never downloads.

### Other figure exports in the bundled Demo

1. Open the Demo room as above (backend optional).
2. Open **Settings** and turn on **Figure mode**. The panels turn white, the 3D scene becomes a
   light print variant, and the cursor/hover/debug controls are hidden. Turning it off restores
   the live UI exactly.
3. Orbit with the mouse, or click a device to fly to it. The 2400×1350 export keeps the camera
   angle but changes the aspect to 16:9, so frame with that in mind.
4. Pause the Demo at the state for the figure.
5. Open **Settings → Figures** again. The section states that Scene, Scene + HUD, on-screen
   Timeline SVG and State JSON are **not redacted**: they export the current room and may contain
   room identifiers, device names, backend state and visible events. Files are created locally
   only by pressing a button; nothing is uploaded, and only the Synthetic timeline SVG is
   standalone bundled-demo fixture data.
6. Press the Scene PNG or Scene + HUD PNG button you need (or the on-screen Timeline SVG button
   if it is shown). The status line reports `Saved <file name>`. Each file is a local download
   only.
7. Press **State JSON (not redacted)…** immediately after a PNG so the two files describe the
   same moment. The first press opens an inline confirmation instead of downloading. Read the
   warning and choose **Download State JSON** or **Cancel** (Escape also cancels). Cancelling or
   closing makes no API request and downloads nothing. Confirming makes only the existing
   read-only `GET /api/state` and, when a device is selected, `GET /api/assets/<id>/risk`.
8. Check the result: `file threatscope-*.png` must print the stated size; the PNG must not be
   black; the SVG must open in a browser and Inkscape.

The export buttons, in the order the modal builds them (`ui/settings.ts`):

| Button | File | Content |
|---|---|---|
| **Scene PNG · window** | `…-scene-<stamp>.png` | 3D view only, at window size × device pixel ratio (capped at 2) |
| **Scene PNG · 2400×1350** | `…-scene-2400x1350-<stamp>.png` | 3D view only, 16:9, pixel ratio 1 |
| **Scene + HUD PNG · window (not redacted)** | `…-scene-hud-<stamp>.png` | current scene with the on-screen HUD panels painted on top, window size; may contain room identifiers and visible events |
| **Scene + HUD PNG · 2400×1350 (not redacted)** | `…-scene-hud-2400x1350-<stamp>.png` | same, HUD laid out for 1280×720 and scaled 1.875×; not synthetic-only and not redacted |
| **Timeline SVG (on-screen, not redacted)** | `…-timeline-<stamp>.svg` | vector copy of the on-screen timeline; **not shown in the v0.10.0 source because `getTimelineSvg` is not wired** (clones the live SVG and is **not** the safe synthetic export) |
| **Synthetic timeline SVG** | `threatscope-synthetic-timeline.svg` | safe standalone vector of the bundled Demo only; **shown only while Demo is active and the safe snapshot is available** |
| **State JSON (not redacted)…** | `…-state-<stamp>.json` | opens an explicit second confirmation; then captures the room snapshot and fetches `/api/state` and the selected asset's `RiskState` (see limits below) |

Existing file names for scene/state exports remain
`threatscope-<space>-<view>-<YYYYMMDD-HHmm>.<ext>` (local time; `<space>` is the space id, e.g.
`room`). The view is `scene`, `scene-hud`, `scene-2400x1350` or `scene-hud-2400x1350`; the state
suffix is `state`. The new synthetic timeline is the exception: its filename is fixed
`threatscope-synthetic-timeline.svg`.

## Figure mode and print look

Figure mode is two switches at once:

1. `document.body.classList.add('figure-mode')` — the CSS in `styles/scene.css` turns the HUD
   panels into `rgba(255, 255, 255, 0.92)` with `#15171a` text and hides the feed control, the
   events toggle and the detail-card close button.
2. `scene.setFigureMode(true)` — `room.ts` swaps the WebGL background to `0xffffff`, every themed
   material to its light value, the arcs and packets to `0x15171a`, and tone mapping from
   `ACESFilmicToneMapping` to `NoToneMapping` so the white page stays white. Hover highlights and
   the pointer cursor are suppressed.

`captureFrame()` renders one frame at pixel ratio 1, copies it into a 2D canvas **in the same
task** (the renderer has no `preserveDrawingBuffer`), then restores the live size, camera aspect
and render. The HUD is painted from the live DOM by `ui/domPainter.ts`; it supports backgrounds,
borders, clipping, opacity and per-character text, but **not** shadows, gradients, images or
backdrop blur. If the HUD starts using those, extend the painter or the exports silently omit
them.

The synthetic timeline SVG is independent of figure mode and always white/print-friendly, with
its own fixed layout, palette and text.

## The figure set

Camera: orbit with the mouse, or click a device to fly to it. The pose is saved in the state file
(`camera.position`, `camera.target`, `camera.fov`), so a figure can be re-framed later.

| # | Figure | Space | Scenario / state | Selection | Replay position | Export |
|---|---|---|---|---|---|---|
| 1 | The 3D room, no UI | Minimal room | bundled Demo, paused | none | — | Scene PNG · 2400×1350, figure mode on |
| 2 | Room with demo arcs | Minimal room | bundled Demo at a moment with arcs visible | none | paused when visible | Scene PNG · 2400×1350, figure mode on |
| 3 | Full product screen | Minimal room | bundled Demo, any moment | none | paused | Scene + HUD PNG · 2400×1350, figure mode on |
| 4 | Asset drill-down | Minimal room | bundled Demo | click a device in the scene | paused | Scene + HUD PNG · 2400×1350, figure mode on (detail card shows the risk/selection) |
| 5 | Same figure, dark UI | Minimal room | bundled Demo | none | paused | Scene + HUD PNG · 2400×1350, figure mode **off** |
| 6 | Synthetic timeline | Minimal room | bundled Demo, full 39-event fixture | — | relative offset chosen via Demo/scrub or `at=` | Synthetic timeline SVG (fixed filename; filters not applied) |
| 7 | Synthetic floor plan | `#/building` Floor plan | Aster Tower or Meridian House, any floor | optional room/device + active synthetic event | — | **Download floor SVG** in the focused floor/room view (fixed filename `threatscope-synthetic-floor.svg`) |
| — | Reproduction data | any | any | the asset shown | — | State JSON (non-redacted warning + explicit confirmation), next to every figure above |

The generic **Timeline SVG** button remains hidden in the v0.10.0 source/current release
candidate because `getTimelineSvg` is not wired in `main.ts`; when it lands it serializes the on-screen timeline and can carry
event/asset labels and absolute clock times. Do not use it as the synthetic, non-identifying
thesis timeline.
The **Synthetic timeline SVG** is the safe vector for the demo: it reads only the bundled fixture
and a verified Demo playhead, and is available only while the bundled Demo timeline is loaded.

## Checking a figure

- **PNG size:** `file threatscope-*.png` must print exactly the stated size. A 2400×1350 export
  must be 2400×1350, not the window size.
- **Not black:** the scene is copied out of the WebGL buffer in the same task as the render; an
  all-black PNG means that copy broke.
- **HUD contents:** in figure mode the feed control, events toggle and close button are gone, and
  the panels are light. If they are dark, the `body.figure-mode` class was lost.
- **SVG:** opens in a browser and in Inkscape. Text keeps `SF Mono` for the generic SVG; convert
  text to outlines before sending to print if the font is not installed. The **Synthetic
  timeline SVG** uses only `Helvetica, Arial, sans-serif` with no external font, and should open
  offline with a plain white background.
- **Synthetic SVG content:** exact disclaimer present, full-demo/no-filters wording present,
  relative duration and playhead marked, only SVG namespace and allowlisted tags, no scripts,
  images, links, `foreignObject`, `href`, external URLs, fixture IDs, hosts, IPs, messages or
  absolute timestamps. `syntheticTimelineFigure.test.ts` checks these purely in Node.
- **State file:** the JSON schema is still `threatscope.figure-state/1` and keeps the existing
  fields `exported_at`, `space`, `figure_mode`, `viewport`, `settings`, `camera`, `api_state`,
  `selected_asset`, `replay` and `errors`. All snapshot fields (room id, camera, settings,
  viewport, selection, replay, synthetic metadata) are captured synchronously when the export
  starts, not after the network calls. In Demo with a verified Demo snapshot, `replay` is only
  `{ source: "demo", position_ms, duration_ms, playing }`; it is `null` in Live/History. The
  export also adds a `provenance` object recording `source: "current_room"`,
  `synthetic: false`, `redacted: false`, `local_only: true`, a notice that it is not redacted
  and not synthetic-only (Demo relative replay metadata can sit next to current backend data),
  and the request status (`ok`/`error`, or `not_requested` for asset risk with no selection).
  **Legacy fields are not privacy-safe**: `space`, `selected_asset`, `api_state`, `errors` and
  visible text still identify the current room/backend data; the confirmation and warnings say
  so.

Do **not** use `docs/images/ui/desktop-1440-room-asset-detail.png` as a print figure: despite its
name it is 800×500 px. It is a UI decision screenshot, not a 2400×1350 export.

## Current limits (checked in code)

- **Release verification:** the synthetic snapshot accessor, Settings button and synthetic-only
  replay metadata shipped in v0.9.0 and were verified in v0.9.1 on `main` and the public app
  (historical). They remain present in v0.10.0 source. v0.9.1 also added the explicit non-redacted confirmation
  and stale-export guards. Older releases do not have the synthetic timeline export.
- **Generic Timeline SVG is still not wired in the v0.10.0 source.** `getTimelineSvg` is not passed in
  `main.ts`, so the button remains hidden. It is a DOM serializer of the live/history timeline
  (not standalone safe fixture data), so it must not be presented as privacy-safe or used for
  the demo timeline figure.
- **State JSON is not redacted.** It now requires an explicit second confirmation in Settings,
  but confirming still calls `GET /api/state` and, when a device is selected,
  `GET /api/assets/<id>/risk`, and the file includes `space`, `selected_asset.asset_id`,
  `api_state`, `selected_asset.risk`, camera pose, settings, replay and `errors`. It is a
  local-only download of the current room/backend state, not synthetic-only and not
  privacy-safe. Failures are serialized as a fixed endpoint category plus a validated numeric
  HTTP status when the thrown error carries one (`HTTP 503`), otherwise `network failure`; raw
  exception messages, backend detail bodies, URLs, stacks, repeated asset IDs and extra
  properties are omitted. The intended selected asset ID remains only in `selected_asset`.
  No request is made until confirmation, and cancelling makes none.
- **Stale exports are cancelled, not silently downloaded.** Every export captures the room
  route, scene instance, room id, selected asset, figure mode/revision, replay mode and Demo
  timeline source at click time. State export guards before the state request, after every
  await (before reading risk), and again before download; PNG export guards after frame capture
  and after the async encode, before download. Any route/context-loss/mode/selection/scene
  change throws a clear cancellation message and downloads nothing. Replay position is frozen
  at click time and is not treated as a stale change while the Demo plays.
- **No dependency deferral.** The figure tools use no new dependency; the existing lazy room UI
  cluster already loads them when a room opens, so first-click/browser download behavior is
  unchanged.
- **Bloom is recorded but not rendered in the room.** `room.ts` creates the room's render context
  with `bloom: false`; the Settings toggle is persisted and written into the state file, but it
  does not change the room image. The legacy city scene is the only consumer of the setting.
- **Two live-feed sockets, one room arc path.** A room still opens its own feed and the
  app-wide status feed (`window.__threatscopeLive`), but the app-wide handler skips `spawnArc`
  for room spaces, so each live event is drawn once (see `docs/scene.md`). This affects live-arc
  figures only, not the bundled Demo or synthetic SVG.
- **No automated visual check in CI.** Pure SVG schema/content tests run with frontend tests, and
  a local browser pass can verify downloads, but the repository has no visual regression runner
  and CI runs `typecheck` and `build`, not browser exports.
- **The print HUD is a 1280×720 layout.** The 2400×1350 export scales it 1.875×; it is not a
  responsive 2400 px layout. Very long values are ellipsised by the painter as they are on screen.

## How it works (for maintainers)

- `scene.captureFrame(w, h)` (`scene/room.ts`) renders one frame at pixel ratio 1, copies it into
  a 2D canvas, then restores the live size and camera aspect. `preserveDrawingBuffer` stays off.
- `ui/domPainter.ts` paints the HUD onto that canvas from the live DOM (backgrounds, borders,
  clipping, per-character text).
- `ui/figures.ts` owns file names, downloads, the SVG serializer (inlines styles), snapshot
  capture and the state export. It captures identity and snapshot synchronously before each
  export, calls `collectFigureState` for the State JSON network phase and asserts the same
  identity before every download. `downloadBlob()` appends a temporary link, clicks it and
  revokes its blob URL after 10 s.
- `ui/figureExportState.ts` is the pure helper: identity diff/cancellation error, safe failure
  category/status text (no raw exception or backend detail), snapshot cloning, the
  `threatscope.figure-state/1` payload plus provenance, and the guarded async State JSON
  collection (`collectFigureState`). Unit tests cover stale
  route/scene/space/selection/mode/replay changes, error paths, compatibility and copy.
- `ui/syntheticTimelineFigure.ts` builds the standalone Demo timeline SVG and safe replay
  metadata from `demoScenario.json` only, unchanged. `ui/timeline.ts` exposes
  `getSyntheticTimelineFigure()` only for the exact bundled Demo array and clears it on
  dispose/other modes. `ui/settings.ts` shows the non-redacted warning, the synthetic note and
  button only when that snapshot exists, and routes State JSON through the inline confirmation
  before calling `exportState()`.
- Figure mode = `body.figure-mode` (CSS in `styles/scene.css`) + `scene.setFigureMode()`.
