# The 3D city scene

`frontend/src/scene` renders the Almaty city model: the ground, the eight districts, the two
rivers, the ring road, the Trans-Ili Alatau ridge on the horizon, and one mesh per asset.

![City model](images/city-model.png)

## Data flow

```
data/assets.json  →  frontend/src/main.ts  →  parseInventory()  →  createCityScene()
```

The scene never fetches anything. `main.ts` imports the shared inventory file, hands it to
`parseInventory()` (which validates it and degrades unknown values instead of throwing), and
passes the result to `createCityScene()`. Everything below `scene/` works on the parsed
`Asset[]` / `Link[]` only.

Asset positions come from `position` in `data/assets.json` — the scene never hardcodes a
coordinate for an asset. The city furniture (ground plate, rivers, ring road, ridge) is
decoration and lives in `scene/`.

## Modules

| Module | Responsibility |
|---|---|
| `index.ts` | assembles the scene, owns the render loop, resize handling, picking and stats |
| `renderer.ts` | WebGL renderer, post-processing chain (bloom → FXAA → output), sizing |
| `camera.ts` | perspective camera, orbit controls with damping, zoom limits, reset |
| `lights.ts` | ambient + key + fill + rim light rig |
| `environment.ts` | sky gradient environment map, exponential fog, starfield, horizon haze |
| `ground.ts` | ground plate with a canvas texture, grid, distant apron |
| `districts.ts` | district pads and outlines, placed from the `district` assets |
| `rivers.ts` | two river ribbons generated along a Catmull-Rom curve |
| `ringRoad.ts` | dashed ring road around the city |
| `ridge.ts` | Trans-Ili Alatau ridge, two merged peak rows on the horizon |
| `assetMeshes.ts` | mesh, glow, halo, shield shell and label per asset |
| `palette.ts` | colour, emissive and roughness per asset kind |
| `labels.ts` | cached canvas-texture sprite labels |
| `textures.ts` | canvas texture factories (glow, label, ground) |
| `shaders.ts` | fresnel shield shader |
| `inventory.ts` | validation of the raw inventory into `Asset[]` / `Link[]` |
| `types.ts` | public types of the scene API |

## Asset kinds

`kind` selects the mesh. Unknown kinds fall back to `service` instead of throwing.

| kind | mesh | colour |
|---|---|---|
| `scada` | cylinder (industrial tank) | amber |
| `server` | box (rack) | blue |
| `gateway` | octahedron | blue |
| `district` | sphere | teal |
| `db` | drum | violet |
| `service` | box with a canopy | light blue |
| `cctv` | mast with a camera head | orange |
| `external` | tetrahedron | red |

## API

```ts
const scene = createCityScene(canvas, { assets, links, bloom, labels, pixelRatio });

scene.start();
scene.getStats();      // { fps, frameMs, drawCalls, triangles, assets, labelCount }
scene.pick(x, y);      // asset id under the pointer, or null
scene.focusAsset(id);  // camera flies to an asset
scene.resetView();     // back to the default framing
scene.resize();        // re-reads the canvas size
scene.dispose();
```

Figure export (room scene, see [design/figures.md](design/figures.md)):

```ts
scene.captureFrame(2400, 1350);  // 2D canvas, rendered at pixel ratio 1; live view restored
scene.setFigureMode(true);       // light print variant, no hover highlight, no cursor
scene.getCameraPose();           // { position, target, fov } for the state file
```

## Performance

Measured in Chrome 157 on an Apple M4 GPU, 1600×813, production build, all 26 assets:

| metric | value |
|---|---|
| fps | 60.0 (16.7 ms per frame) |
| draw calls | 188 |
| triangles | 29 933 |

The frame budget is kept flat by sharing one geometry per asset kind, capping the pixel ratio
at 1.75, keeping the bloom pass at a fixed 512×512 resolution, and avoiding per-frame
allocations in the update loop.

### Room under load

Measured in the embedded Chromium 156 pane of the Claude desktop app on an Apple M4 GPU
(ANGLE Metal), 1024×768 at device pixel ratio 2, production build (`vite build`, served with
`vite preview`), the built-in room with 8 devices, local backend, `scene.getStats()` sampled every
2.5 s. Load was `python3 simulator/simulate.py` at the rates below; the simulator targets
inventory assets, most of which are not devices in the room, so the unknown-target marker was in
constant use.

| load | fps | ms per frame | draw calls | triangles |
|---|---|---|---|---|
| idle, no events | 36 | 27.8 | 56 | 974 |
| `make simulate` (`--rate 2`) | 31 (31.0–34.6) | 28.9–32.2 | 64–98 | 1 694–4 590 |
| `--rate 10` | 31 (31.0–31.6) | 31.7–32.2 | 72–76 | 2 406–2 766 |

These are **not comparable with the 60 fps city figure above**. In this pane the idle room already
runs at 36 fps and an unrelated page's `requestAnimationFrame` loop ran at 31–36 fps while the
scene was open, so the frame pacing is capped by the pane and `frameMs` is wall-clock time between
frames, not render cost. What the table does show is that arcs cost little: going from idle to ten
events per second adds about 20 draw calls and 1 800 triangles and does not move the fps beyond the
pane's own limit. A 60 fps reading needs a standalone browser window; it was not measured here.

### Room at 60 fps, standalone Chrome

The embedded pane above caps frame pacing, so the room was re-measured in a standalone window:
Chrome 158 (headed) on a MacBook Air, Apple M4, driven over the DevTools protocol. Production build
(`vite build` + `vite preview`), the built-in 8-device room, local backend, `scene.getStats()` every
0.5 s for 12 s plus a page-side `requestAnimationFrame` counter. `make simulate`'s generator
(`simulator/simulate.py --rate N`) was the load. "Replay" is `?replay=demo` after the scenario has
started; "timeline open" is the drill-down timeline docked with its marks drawn.

`fps` is pinned to the display refresh, so it cannot show headroom; **CPU ms/frame** is the page's
main-thread time per frame (Chrome `TaskDuration`), which is what grows when a scene gets heavier
(GPU time is not visible from the page). The budget at 60 fps is 16.7 ms.

| device | scenario | fps (min) | ms/frame | CPU ms/frame | draw calls | triangles |
|---|---|---|---|---|---|---|
| laptop, 1440×813 @1× | idle | 60 (60) | 16.7 | 1.2 | 56 | 974 |
| laptop | `--rate 2` | 60 (60) | 16.7 | 1.3 | 67 | 1 867 |
| laptop | `--rate 10` | 60 (59.9) | 16.7 | 1.3 | 99 | 4 909 |
| laptop | `--rate 50` (stress) | 60 (60) | 16.7 | 1.8 | 164 | 11 302 |
| laptop | replay running | 60 (59.9) | 16.7 | 1.6 | 59 | 1 270 |
| laptop | replay + timeline open | 60 (59.9) | 16.7 | 1.4 | 59 | 1 270 |
| phone emulation, 390×844 @3×, 4× CPU throttle | idle | 60 (59.9) | 16.7 | 0.3 | 56 | 974 |
| phone emulation | `--rate 2` | 60 (59.9) | 16.7 | 1.1 | 67 | 1 877 |
| phone emulation | `--rate 10` | 60 (59.9) | 16.7 | 1.9 | 102 | 5 228 |
| phone emulation | `--rate 50` (stress) | 60 (59.9) | 16.7 | 5.3 | 164 | 11 310 |
| phone emulation | replay running | 60 (59.9) | 16.7 | 0.9 | 59 | 1 270 |
| phone emulation | replay + timeline open (sheet) | 60 (59.9) | 16.7 | 2.7 | 59 | 1 278 |

The laptop holds 60 fps at 10 events/s, and at 50/s.

**Not measured on a real phone.** No phone was available to this session. The "phone emulation"
rows are the same laptop GPU with a 390×844 viewport at device pixel ratio 3 (canvas 877×1899) and
the main thread slowed 4×. They show the CPU side and the pixel-ratio cost scale well, but they say
nothing about a phone GPU. The timeline row was measured on the timeline branch build, before the
arc changes below; the timeline adds no draw calls to the scene (it is DOM/SVG).

**What changed.** At 60 fps there was no frame to rescue on this laptop, but the numbers showed a
real offender: **every arc was drawn twice** (`main.ts` opened a second `connectFeed` that also
called `spawnArc`, on top of the room's own feed), so draw calls and triangles were double what the
events justified. Before and after, same harness:

| scenario | draw calls before → after | triangles before → after | CPU ms/frame before → after (laptop / phone emu.) |
|---|---|---|---|
| `--rate 10` | 138 → 99 | 8 695 → 4 909 | 1.4 → 1.3 / 3.0 → 1.9 |
| `--rate 50` | 347 → 164 | 28 892 → 11 302 | 2.3 → 1.8 / 7.6 → 5.3 |

- The global feed no longer spawns arcs for a room (other templates still use it).
- **Arc cap.** At most `MAX_ARCS` (48) arcs are on screen. A new arc over the cap makes the oldest
  ones fade out in 0.35 s instead of living their full 2.6 s, so the newest events stay readable and
  draw calls stop growing with the event rate. Past the cap the room briefly holds the cap plus the
  arcs still fading (about 0.35 s of the event rate).
- **Reuse.** The packet cube geometry (one per severity) and packet material are shared, and line
  materials go back to a per-severity pool instead of being rebuilt for every arc.
- A **pixel-ratio cap for phones** was not added: the room already caps at 1.5 and the emulated
  phone held 60 fps with 5 ms of main-thread time at 50 events/s. Add a lower cap only if a real
  phone measures below 60.

![Room at 50 events per second, arcs capped](images/ui/desktop-1440-room-arcs-capped.png)
![Phone, same load](images/ui/phone-390-room-arcs-capped.png)

### Phone grid layout (re-measured 2026-12-14)

Re-run on the final build of the phone grid layout (dock bar, one panel in its own grid cell, Easy
mode) with the per-attack timeline filter. Same method as above: Chrome 158 (headed) driven over the
DevTools protocol, production build served with `vite preview`, 390×844 at device pixel ratio 3, main
thread slowed 4×, `scene.getStats()` every 0.5 s for 12 s plus a page-side `requestAnimationFrame`
counter. Load was `simulate.py --rate N`. The backend ran with `DEMO_FEED=1`, so the "idle" row
includes the demo feed's occasional arcs (56–67 draw calls instead of a flat 56).

| scenario (phone emulation) | fps (min) | ms/frame | CPU ms/frame | draw calls | triangles |
|---|---|---|---|---|---|
| idle (demo feed on) | 60 (59.9) | 16.7 | 1.1 | 56–67 | 974–1 878 |
| `--rate 10` | 60 (59.9) | 16.6 | 1.7 | 108–111 | 5 802–6 150 |
| `--rate 50` (stress) | 60 (60) | 16.7 | 2.8 | 164–166 | 11 310–11 646 |
| replay + timeline open (dock panel) | 60 (59.9) | 16.6 | 1.5 | 58–61 | 1 154–1 502 |

The phone-emulation rows hold 60 fps under load and the timeline panel adds no draw calls. They are
still **not a real phone**: same laptop GPU, only the viewport, pixel ratio and CPU speed differ.

**Laptop rows were not re-measured.** A re-run on this machine gave frame counts that disagreed with
the scene's own fps (the window was throttled by the OS while another app was in front), so those
numbers are not reported. The laptop table above stands.

## Room arcs: unmapped destinations

An event whose `dst.asset_id` is not a device in the room used to be hashed onto an arbitrary
device, so the arc landed on something that was not attacked. That guess is gone
(`viz/arcEndpoints.ts` resolves endpoints, `viz/roomArcs.ts` draws them):

| `src.asset_id` | `dst.asset_id` | arc |
|---|---|---|
| in the room | in the room | device → device |
| not in the room, or `null` | in the room | outside the room (`EXTERNAL_ORIGIN`) → device |
| any | not in the room, or `null` | source → **unknown-target marker** |

The marker is a hollow diamond on the floor at a fixed point near the room edge, drawn in the same
monochrome as the arcs (it follows `setColor()`, so the print look recolours it). It is visible only
while an arc is heading for it. Severity still selects width, opacity, dash and packet size; there
is no colour.

![Arc ending at the unknown-target marker](images/ui/room-unmapped-arc.png)

**Decision.** Draw the arc to a marker instead of only counting unmapped events in the HUD. The
backend rejects `asset_id`s that are not in the inventory, so an unmapped destination is a real
asset that this room does not contain, and the arc shows that something outside the layout was hit
while still reading as an attack. A counter alone would make most of the demo feed invisible in the
room. A HUD counter can be added later without changing this.

## Room timeline

A panel docked at the bottom of the room (on phones, opened from **Timeline** in the bottom dock
bar or landscape rail) shows how an attack unfolded. It appears while a replay is loaded (Demo
or History) and is hidden in Live, because the axis is the replay window.

| Module | Responsibility |
|---|---|
| `ui/timeline.ts` | the panel: SVG plot, playhead, drill-down, detail row, keyboard |
| `ui/timeline.css` | layout, phone dock panel, mark styles |
| `viz/timelineMath.ts` | rows, offsets, count-badge aggregation, stepping (pure, `timelineMath.test.ts`) |
| `viz/killChain.ts` | event type → stage row; **mirror of `backend/app/services/kill_chain.py`**, keep in sync |

![Timeline, desktop: one c2 event selected](images/ui/desktop-1440-timeline.png)
![Timeline filtered to Municipal DC](images/ui/desktop-1440-timeline-asset.png)
![Phone, dock bar with replay controls and timeline panel](../images/ui/phone-390-grid-replay-detail.png)

- **Rows:** reconnaissance, initial access, c2, exploitation, lateral movement, impact, plus `other`
  for a type the table does not map (shown only when used).
- **Marks:** severity is size, fill and outline, never colour; see
  [design/severity-encoding.md](design/severity-encoding.md). Dense stretches become a count pill.
- **Playhead:** follows the replay position. Dragging anywhere on the plot (or the playhead)
  scrubs the replay; the replay's own bar keeps working.
- **Drill-down:** clicking a device in the room or an event row filters the timeline to that asset
  (the API's `asset_id` filter matches the destination). In History it asks the API with
  `asset_id`, `from`, `to` and follows `next_cursor`; the offline Demo is filtered locally. **All
  assets** returns to the full view.
- **Selecting a mark:** pauses and seeks the replay to that moment, redraws the event's arc and
  highlights the device it hit, and shows time, type, severity, source → destination, MITRE id and
  name, and the description. `←` / `→` step between events, `Esc` clears the selection.
- **Limits:** at most 2 000 events are drawn (the newest); the panel says so when it caps. The
  replay itself still caps at 3 000.
- **Kill-chain order of the recorded scenario:** the rows fill by event type, so they only fill in
  stage order if the scenario does. `frontend/src/ui/demoScenario.json` (generated by
  `simulator/demo_scenario.py`) currently first shows `exploitation` (ransomware, event 27) after
  `lateral_movement` (14) and `impact` (22). That is the scenario's job (sprint 4, task 4), not the
  timeline's; every stage is present.

### Cost with the timeline open

Measured in a standalone Chrome 158 window on a MacBook Air (Apple M4, Retina), production build,
1249×772 CSS px at device pixel ratio 2 (canvas 2811×1737), local backend, 14 s sample of
`scene.getStats()` plus a page-side `requestAnimationFrame` count, demo scenario replaying with the
timeline on screen:

| metric | value |
|---|---|
| fps | 60 (59–60), 16.7 ms per frame |
| draw calls | 59 (max 61) |
| triangles | 1 259 (max 1 502) |

The timeline is DOM/SVG outside the WebGL frame, so it adds no draw calls; the playhead moves with
one `transform` per replay tick and marks are rebuilt only on load, filter or resize.

## Connection and failure states

The HUD banner carries a status chip. State is shown by words, a glyph and the outline style, never
by colour alone (the UI is monochrome):

| State | Chip | Outline | When |
|---|---|---|---|
| live | `● LIVE` | solid | the `/ws/events` socket is open |
| reconnecting | `◐ RECONNECTING` (pulses) | dashed | the socket is down and retrying; the numbers and arcs on screen are the last known ones, so they are dimmed |
| offline | `× OFFLINE · MOCK` | inverted block | the socket has been down 5 s or more **and** the API probe got no answer |

Rules live in `ui/connectionState.ts` (pure, tested in `connectionState.test.ts`); `ui/connection.ts`
holds the monitor that feeds them. The monitor probes the API every 2 s while the socket is down.
Any HTTP answer, even a 500, counts as the API being up: a sick server is "reconnecting", not
"offline". The same link state drives the Menu status line, the replay bar badge
(`LIVE · RECONNECTING`, `LIVE · OFFLINE`) and the events panel.

- **API unreachable.** A non-blocking banner under the HUD says the data is the offline mock and
  offers **Retry**. It disappears by itself when the API answers. On a phone it sits below the HUD and
  the dev threat-rate selector.
- **Recovery.** Nothing to press: the socket keeps its capped backoff (0.5 s to 8 s). When it
  reopens, the room refetches state and the events list, and the chip returns to live.
- **Empty space.** A space with no events yet shows "No events yet. They appear here as they arrive."; while the feed is reconnecting or the API is
  offline the text says so instead, so a frozen screen never reads as a quiet network.
- **Spaces API errors** (`ui/spaces.ts`, texts in `ui/apiMessages.ts`). Every failure produces a
  visible, non-blocking notice; none is only a console line.

| Response | Notice |
|---|---|
| network error / timeout | a new space is kept on this device and says so ("cached on this device, will sync on the next load"); update and delete say "Backend offline ... not saved / not deleted; try again" |
| 404 | "That space no longer exists on the server." |
| 409 | "The server already has a space with that id." |
| 422 | "The server rejected this layout: <detail>" |
| 5xx | "The server had a problem (HTTP 5xx) ... Nothing was changed; try again in a moment." |
| 401 / 403 / 429 / other | a sentence naming the status |
| unreadable body | "The server sent a response this app could not read. Nothing was changed." |

Offline edits to a space that lives on the server (update, delete) now report an error instead of
silently changing only the local copy, so the list cannot drift from the server unnoticed.

Measured with a real backend killed and restarted under the Room (`make` backend, headed Chrome over
CDP): chip says `RECONNECTING` within 100 ms of the kill, `OFFLINE · MOCK` with the banner after
about 6 s, and `LIVE` again about 3.5 s after the backend comes back, with no reload.

![Live](images/ui/desktop-1440-conn-live.png)
![Reconnecting](images/ui/desktop-1440-conn-reconnecting.png)
![Offline](images/ui/desktop-1440-conn-offline.png)
![Phone, offline](images/ui/phone-390-conn-offline.png)

## Panels: hide, resize, motion

The HUD has several panels at once (Events, asset card, replay bar, timeline, banner). They can be
tidied without leaving the room:

| Control | What it does |
|---|---|
| `›` in the Events head | hides the Events panel; a small **‹ Events** tab under the banner brings it back |
| drag the Events panel's left edge | resizes it, 240 to 560 px, never more than 45% of the window; double-click or `Home` resets, `←` / `→` on the focused edge move it in 16 px steps |
| `–` on the asset card | shrinks the card to its title row; it opens expanded for a different asset |
| `▾` on the timeline | collapses it (already there) |
| `H` | hides every panel for a clean view of the scene; `H` again, or the **Show panels · H** pill, restores them. Ignored while typing and while a dialog is open |

The banner, timeline and replay bar follow the Events panel: it publishes `--events-w` and
`--events-inset` on the root, so hiding or widening the panel gives the others the space (or takes
it) with a short slide. The width and the hidden state are saved in `localStorage`
(`threatscope.hud.events`); a saved width is clamped again when the window shrinks. Event filters now
sit on their own row under the title, so the head no longer crowds at narrow widths.

On phones the panels are opened from one **dock bar** in fixed order **Replay**, **Timeline**,
**Events** (bottom row in portrait, 116 px left rail in landscape). Only one panel is open at a
time; opening another closes the first, and `Esc` closes the open panel. Each panel takes its own
grid cell, so the 3D view is resized instead of covered: Events and Replay are capped at `34dvh`,
Timeline at `42dvh`, and with an asset card open the panels drop to `28dvh`. The desktop collapse
button and resize edge are not shown there.

The dock and the finger-sized layout (`ui/dock.ts`, `ui/compact.ts`, `styles/mobile.css`) are on
by default whenever `(max-width: 768px), (max-height: 500px) and (max-width: 950px)` matches.
**Easy mode** is also on by default there (and off on desktop): it hides the secondary controls —
History and the replay window/speed/scrub rows, Events severity filters, the timeline attack
filter, and the asset card's minimise button. Toggle it in Settings → Easy mode; the choice is
saved as `ts.settings.easy` and applies without a reload.

![Phone grid layout, one dock bar](images/ui/phone-390-grid-dock.png)
![Phone, replay controls and asset card in dock panels](images/ui/phone-390-grid-replay-detail.png)

Motion: the banner and asset card fade in from above/below, the Events panel slides in from the
right, the timeline and replay bar rise in, new event rows ease in, and panels slide away rather
than vanish. Durations are 0.22 to 0.4 s. With `prefers-reduced-motion` every animation and
transition here is off, and the panels still work the same. Nothing animates during a drag.

![Default](images/ui/desktop-1440-panels-default.png)
![Events panel hidden, tab under the banner](images/ui/desktop-1440-panels-events-hidden.png)
![Events panel dragged wider, banner and timeline follow](images/ui/desktop-1440-panels-events-wider.png)
![All panels hidden with H](images/ui/desktop-1440-panels-all-hidden.png)
![Phone: events sheet, earlier overlay layout](images/ui/phone-390-panels-events.png)

Code: `ui/panelLayout.ts` (pure limits, tested in `panelLayout.test.ts`), `ui/panels.ts` (controls),
`ui/panels.css` (layout variables and motion).

## Next

Link conduits, attack arcs and event-driven risk states belong to `frontend/src/viz` and
consume `RiskState` once the backend exposes it.
