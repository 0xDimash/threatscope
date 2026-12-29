# Thesis figures

How to regenerate every figure of the thesis from the running app. Nothing here needs a
screenshot tool: the app exports the files itself, from Settings → **Figures**. That section is
only rendered while a room is open (`main.ts` passes the figure tools only when `active` is set).

![Example: scene + HUD in figure mode](examples/threatscope-room-scene-hud-2400x1350-20261125-1754.png)

## Before you start: bundled Demo, no reset, no ingest

The safe workflow for figures uses the compiled **bundled synthetic Demo** (`frontend/src/ui/demoScenario.json`).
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
  call the local API and record errors when the backend is not running; only the synthetic
  timeline SVG is local-only.
- Use a desktop window **at least 1280 px wide** for the 2400×1350 scene exports. For the
  synthetic SVG, all drawing is a fixed 1200×740 vector built from the fixture, so the window
  width does not change the downloaded file.
- Arcs live 2.6 s (`LIFETIME` in `viz/roomArcs.ts`). To get an arc in a scene picture, pause the
  Demo while an arc is visible, or use live mode separately; this is unrelated to the synthetic
  timeline SVG.

## Exact steps

### Safe bundled synthetic timeline (new implementation, pending coordinator hook)

> **Deployment state:** this export and its SVG builder are in the frontend source on the
> `feat/threatscope-synthetic-timeline-figure-20261229` branch off deployed
> **0.7.0 main `31be9d5`**. It is **not wired into `main.ts` on deployed main yet** and must not
> be described as live/deployed until the coordinator lands the one-line hook below and the
> branch is merged and released.

1. Open `http://localhost:5173/?replay=demo&at=32#/space/room` (or click **Demo** in the replay
   controls). The badge must read `SIMULATED · DEMO` and the timeline must show 39 events.
2. Pause at the relative position you want to mark.
3. Open **Settings → Figures**. In Demo mode the section shows the note
   **“Fictional recorded demo · not observed telemetry.”** and the button **Synthetic timeline
   SVG**. In Live or History, or after leaving the room, that note and button are absent.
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

**Minimal coordinator integration contract** (`frontend/src/main.ts` only): inside the existing
`createFigureTools({ ... })` call in `openSpace`, add one optional dependency line:

```ts
getSyntheticTimelineFigure: () => activeTimeline?.getSyntheticTimelineFigure() ?? null,
```

`activeTimeline` already exists in `main.ts`, is assigned after `mountTimeline`, and is cleared
by `disposeActive()`. No changes to `figures.ts`, `settings.ts`, `timeline.ts` or
`syntheticTimelineFigure.ts` are needed. Leave `getReplay` as-is for this task; when it is wired
later, preserve Demo relative-only metadata or let the synthetic fallback supply it. Until this
line is merged, the Settings button and Demo replay metadata are not visible in the deployed
app.

### Other figure exports in the bundled Demo

1. Open the Demo room as above (backend optional).
2. Open **Settings** and turn on **Figure mode**. The panels turn white, the 3D scene becomes a
   light print variant, and the cursor/hover/debug controls are hidden. Turning it off restores
   the live UI exactly.
3. Orbit with the mouse, or click a device to fly to it. The 2400×1350 export keeps the camera
   angle but changes the aspect to 16:9, so frame with that in mind.
4. Pause the Demo at the state for the figure.
5. Open **Settings → Figures** again and press the button for the export you need. The status line
   reports `Saved <file name>`.
6. Press **State JSON** immediately after a PNG so the two files describe the same moment.
7. Check the result: `file threatscope-*.png` must print the stated size; the PNG must not be
   black; the SVG must open in a browser and Inkscape.

The export buttons, in the order the modal builds them (`ui/settings.ts`):

| Button | File | Content |
|---|---|---|
| **Scene PNG · window** | `…-scene-<stamp>.png` | 3D view only, at window size × device pixel ratio (capped at 2) |
| **Scene PNG · 2400×1350** | `…-scene-2400x1350-<stamp>.png` | 3D view only, 16:9, pixel ratio 1 |
| **Scene + HUD PNG · window** | `…-scene-hud-<stamp>.png` | scene with the HUD panels painted on top, window size |
| **Scene + HUD PNG · 2400×1350** | `…-scene-hud-2400x1350-<stamp>.png` | same, HUD laid out for 1280×720 and scaled 1.875× |
| **Timeline SVG** | `…-timeline-<stamp>.svg` | vector timeline; **only shown once `getTimelineSvg` exists** (still pending; clones the on-screen SVG and is **not** the safe synthetic export) |
| **Synthetic timeline SVG** | `threatscope-synthetic-timeline.svg` | safe standalone vector of the bundled Demo only; **shown only while Demo is active and the coordinator hook is wired** |
| **State JSON** | `…-state-<stamp>.json` | `/api/state`, selected asset's `RiskState`, camera, settings, replay metadata (see limits below) |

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
| 6 | Synthetic timeline | Minimal room | bundled Demo, full 39-event fixture | — | relative offset chosen via Demo/scrub or `at=` | Synthetic timeline SVG (fixed filename; filters not applied; pending coordinator hook) |
| — | Reproduction data | any | any | the asset shown | — | State JSON, next to every figure above |

The generic **Timeline SVG** row remains pending the `getTimelineSvg`/replay integration in
`main.ts`; when it lands it serializes the on-screen timeline and can carry event/asset labels
and absolute clock times. Do not use it as the synthetic, non-identifying thesis timeline.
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
- **State file:** the JSON schema is `threatscope.figure-state/1`; it records `figure_mode`,
  `viewport`, `settings`, `camera`, `api_state`, `selected_asset`, `replay` and `errors`. In Demo
  with the coordinator hook wired, `replay` is only
  `{ source: "demo", position_ms, duration_ms, playing }`; it is `null` in Live/History. It never
  adds history/real identifiers. **Existing legacy fields** (`space`, `selected_asset`,
  `api_state`, etc.) remain as before and are not claimed to be privacy-safe by this synthetic
  SVG work.

Do **not** use `docs/images/ui/desktop-1440-room-asset-detail.png` as a print figure: despite its
name it is 800×500 px. It is a UI decision screenshot, not a 2400×1350 export.

## Current limits (checked in code)

- **Synthetic export is not on deployed main yet.** The code and tests exist in the frontend
  branch, but `main.ts` on `31be9d5` does not pass `getSyntheticTimelineFigure`; until the
  coordinator adds the one-line hook and the change is merged/deployed, the Settings button and
  synthetic `replay` metadata are absent on the deployed app. This document makes no claim that
  the feature is live.
- **Generic Timeline SVG is still pending.** `getTimelineSvg` is not wired; the existing button
  remains hidden. It is a DOM serializer of the live/history timeline (not standalone safe
  fixture data), so it must not be presented as privacy-safe or used for the demo timeline
  figure.
- **State JSON is not a privacy statement.** `exportState()` still calls `/api/state` and
  `/api/assets/<id>/risk`, and includes `space`, `selected_asset.asset_id`, `api_state`, camera
  pose and `errors`; it still records `replay: null` in Live/History (and on deployed main until
  the hook). Only the synthetic SVG and Demo replay metadata fields are scoped here. If
  `getReplay` is wired later, it must not add history/real identifiers in Demo.
- **Bloom is recorded but not rendered in the room.** `room.ts` creates the room's render context
  with `bloom: false`; the Settings toggle is persisted and written into the state file, but it
  does not change the room image. The legacy city scene is the only consumer of the setting.
- **Two live-feed subscriptions.** The room handler and the module-level
  `window.__threatscopeLive` handler both call `spawnArc`; each opens its own socket. As written,
  the same event is drawn twice while a room is open. This affects live-arc figures, not the
  bundled Demo or synthetic SVG. Not observed in this documentation pass; see
  [severity-encoding.md](severity-encoding.md#edge-cases-checked-in-code).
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
- `ui/figures.ts` owns file names, downloads, the SVG serializer (inlines styles) and the state
  file. `downloadBlob()` appends a temporary link, clicks it and revokes its blob URL after 10 s.
- `ui/syntheticTimelineFigure.ts` builds the standalone Demo timeline SVG and safe replay
  metadata from `demoScenario.json` only. `ui/timeline.ts` exposes
  `getSyntheticTimelineFigure()` only for the exact bundled Demo array and clears it on
  dispose/other modes. `ui/settings.ts` shows the synthetic note and button only when that
  snapshot exists.
- Figure mode = `body.figure-mode` (CSS in `styles/scene.css`) + `scene.setFigureMode()`.
