# Changelog

What changed in ThreatScope 3D, version by version. Newest first.

Numbers in brackets such as (#55) are pull requests in
[0xDimash/threatscope](https://github.com/0xDimash/threatscope/pulls).

## How versions work

ThreatScope is not 1.0 yet, so the numbers follow `0.MINOR.PATCH`:

| Part | Goes up when | Example |
|---|---|---|
| `MINOR` | a sprint ships new things you can see or use | 0.4.0 → 0.5.0 |
| `PATCH` | a release contains only fixes, no new features | 0.5.0 → 0.5.1 |
| `1.0.0` | the diploma defence version, once auth and deployment are in | — |

Each version has the same four headings, and a heading is left out when it is empty:

- **Added** — new things you can use
- **Changed** — something that already existed now works differently
- **Fixed** — a bug that is gone
- **Removed** — something that was taken out

### Releasing a version

1. Rename the `Unreleased` heading to the new version and date, and open a fresh `Unreleased` above it.
2. Set the same number in `frontend/package.json`, `backend/pyproject.toml` and the `version=` in
   `backend/app/main.py`. All three say the same current release number.
3. Tag the merge commit: `git tag -a v0.13.0 -m "0.13.0" <commit> && git push origin v0.13.0`.

Versions 0.1.0 to 0.3.0 below were assigned afterwards, one per sprint. They are not git tags yet;
earlier headings give the commit to tag. 0.4.0 and later are tagged normally on their merge
commits after merge, not retroactively assigned.

---

## Unreleased

---

## 0.22.8 — 2026-12-30

**Clearer Room scene labels**

### Changed

- Improve legibility of the existing screen-sized Room device and context pills using larger, cleaner interface typography and a bounded source texture. Preserve device anchors, collision layout, screen height, scene geometry and replay behavior. In Field’s tall desktop layout, reserve the threat header above the canvas so context labels are never behind the banner; keep Restore Events clear of the offline warning when the device inspector is open.

---

## 0.22.7 — 2026-12-30

**Consistent appearance across document tools**

### Changed

- Logs and AI use the existing Light, Dark or System appearance preference across all four design layouts. Light document tools reuse the Overview palette and preserve readable severity, controls and privacy notices.
- Keep the spatial City, Building and Room scenes and the shell navigation palette unchanged. Settings accurately describes which surfaces follow appearance.

---

## 0.22.6 — 2026-12-30

**Clear room editing and localized device search**

### Fixed

- Give immediate, accessible feedback for invalid room names in the existing editor. Keep the field’s accessible name stable, preserve keyboard submit and local editing, and use the same validation limits.
- Translate device kind labels in the Room directory and allow search by localized or English kind names, preserving human names, keyboard selection and identifier redaction.

---

## 0.22.5 — 2026-12-30

**Reachable Settings and consistent product tools**

### Changed

- Keep the existing Settings control reachable next to the brand on portrait phones in all four layouts; use consistent 44px topbar action controls and keyboard focus across desktop routes.
- Improve initial chooser focus visibility and concise EN/RU/KK layout labels. Widen the shared AI integration reference with actual existing command/fact sections and safe wrapping, keeping exact copy, tabs and privacy guidance.
- Make landing action labels consistent (“Open app”), shorten the redundant scroll cue, and preserve the existing story, caveats, language routes and seasonal presentation.

---

## 0.22.4 — 2026-12-30

**Safe Room scene and replay workbench**

### Changed

- Distinguish the Room presentations without replacing the shared scene: Field uses a tall-desktop lower Events/timeline/replay workbench that reserves the actual occupied height, Atlas/Plain/Desk keep the canonical side rail with restrained presentation differences.
- Preserve the full scene at shorter desktop/mobile sizes, reserve an open device detail card column, reclaim tray width when Events collapses, keep exact saved width and H hide/reveal behavior, and provide 44px touch controls on coarse-pointer desktop.

---

## 0.22.3 — 2026-12-30

**Aligned City map labels and spatial controls**

### Changed

- Keep City stage proportions matched to its actual SVG viewBox in the Plain, Field and Desk desktop layouts so building labels remain anchored to the real synthetic buildings during fit, zoom, pan and selection.
- Preserve compact accurate event context and scrollable ledger; improve Building room/floor context geometry and desktop controls to 44px, keeping existing 40-floor model, locale and 3D/2D navigation intact.

---

## 0.22.2 — 2026-12-30

**Distinct local Logs workspaces**

### Changed

- Give local Logs import distinct, purposeful presentations across four layouts: Plain focused one-column form/results, Field wider source controls and results, Desk master/detail with the existing formats and privacy reference, Atlas familiar balanced workflow.
- Keep all actual controls, local-only parsing, provenance, redaction, export and results unchanged. Layout presentation follows the canonical Settings choice without rebuilding imported data; Desk initially opens its existing format/privacy disclosure on desktop and preserves user control.

---

## 0.22.1 — 2026-12-30

**Compact Guide and reachable playback**

### Changed

- Compact the visual Guide: remove redundant eyebrows, shorten the existing privacy caveat, keep all five topics and detailed disclosures, and bring playback controls next to the genuine animated scene on wide or short displays.
- On narrow screens, align the opened Guide to the viewport, group all controls at 44px minimum, and expand the Desk sheet so Play, Previous, Next and Restart are reachable on every layout. Preserve keyboard focus, reduced motion, local-only behavior and locale settings.

---

## 0.22.0 — 2026-12-30

**Four selectable interface layouts**

### Added

- Add four selectable app layouts: Atlas reference dashboard, Plain task-first, Field spatial-first and Desk analyst workbench. First-session chooser uses actual synthetic workspace previews; switch at any time from Settings without rebuilding the route or discarding selection/replay state.
- Adapt shared Workspace, City, Building, Room, Logs and AI presentations without duplicating data or functionality. Preserve truthful demo provenance, separate appearance/language settings, responsive keyboard/touch controls, and compact short-landscape navigation.

---

## 0.21.14 — 2026-12-30

**Genuine workspace inventory detail**

### Changed

- Add a factual, compact device-type breakdown derived from all loaded room components, omitted for unknown/empty layouts; compact views keep it collapsed by default and preserve real room actions.
- Keep provenance next to the lower dashboard band and remove duplicate native/custom navigation hover labels.

---

## 0.21.13 — 2026-12-30

**Reference-fidelity workspace composition**

### Changed

- Replace stacked workspace cards with the reference's single horizontal visual-and-inventory row and aligned lower room table/guide split. Use a white inset surface, icon-only desktop rail, flat pastel surfaces, compact guide action and actual inventory counts.
- Remove duplicate tool cards while keeping all navigation routes, concise accurate provenance, mobile reflow, localized labels and appearance preferences. Keep the room table factual and all custom room actions accessible.

---

## 0.21.12 — 2026-12-30

**Reference dashboard and workspace appearance**

### Changed

- Rebuild the Workspace overview with a charcoal navigation rail, rounded reference-light work surface, actual axonometric room preview, genuine room/device/device-kind totals and a room table with accessible actions.
- Add a localized Light/Dark/System Workspace appearance preference, reference-light by default, and accurate conditional room-data provenance. Preserve the dedicated dark investigation scenes, local tool privacy and all existing navigation and room editing.

---

## 0.21.11 — 2026-12-30

**Precise compact Room controls**

### Changed

- Compact Timeline selects the visible mark nearest the pointer when touch hit areas overlap, keeping exact event/cluster semantics and keyboard navigation.
- The live offline Events dock stays inside short portrait screens; long event content remains scrollable.
- Compact selected-device close and minimize controls have 44 px touch targets, and closing returns focus to the triggering control.

---

## 0.21.10 — 2026-12-30

**Replay dock keeps the Room scene clear**

### Changed

- Desktop Room replay controls dock below Events rather than covering the center of the 3D scene. The Events panel adjusts to the measured replay height in EN/RU/KK, leaving device hit areas accessible.
- Preserve compact/tablet layout, Timeline behavior, event/replay controls, selected detail, keyboard focus, read-only exports and figure view.

---

## 0.21.9 — 2026-12-30

**Grounded Room visualization**

### Changed

- Room 3D scene uses a warm graphite stage, visible room shell, drafting grid and distinguishable device materials consistent with Building, on the same synthetic geometry.
- Merged the existing floor grid into efficient line sets to reduce draw calls and triangles. Preserved camera framing, device picking, evidence paths/severity, figure export and 2D/no-WebGL fallback.

---

## 0.21.8 — 2026-12-30

**Clear navigation and readable tool controls**

### Changed

- Compact Workspace navigation fits all five destinations at 320 px in EN/RU/KK, including full accessible labels; desktop shell removes redundant provenance and page-kind labels while retaining truthful warnings.
- Short-landscape Building keeps model and floor selections readable, with useful scene space and 44 px controls.
- AI setup commands wrap to fit narrow screens while copying the original command exactly. Tool privacy/status treatments are simpler and Logs keyboard focus remains visible.

---

## 0.21.7 — 2026-12-30

**Room timeline and map stay in view**

### Changed

- Compact Room Timeline now scrolls all six stages without clipping marks and keeps its dock visible when the offline notice is present.
- Selecting a device already visible in the Network Map preserves its nearest neighbors at the current readable zoom instead of recentering unnecessarily.
- Retained clear demo/offline warnings, all existing navigation and 44px touch targets.

---

## 0.21.6 — 2026-12-30

**Grounded Building visualization**

### Changed

- Grounded Aster Tower’s synthetic overview with a restrained site datum, true floor elevation ruler, warm graphite stage and legible material contrast.
- Kept the existing 40-floor model, evidence path and 3D picking, floor jumps, camera framing, 2D fallback and reduced-motion behavior unchanged.

---

## 0.21.5 — 2026-12-30

**Calmer Building and tools workflows**

### Changed

- **Building.** Compact evidence rows with visible severity shapes and localized labels, cleaner selected-target hierarchy and concise 2D notes. Keep validated path counts and synthetic provenance, all 40 floors and model controls.
- **Logs and AI.** Compact source/review/counts-only workflow, conditional cancel/discard, shorter read-only setup guide with optional details. Import parsing/export/privacy and external-client safety warnings unchanged.

---

## 0.21.4 — 2026-12-30

**Full City map in short landscape**

### Changed

- **City, short landscape.** Fit the full synthetic campus map in the first screen, with filters and legend beside it and usable map controls. Portrait and desktop layout and all camera/selection/navigation behavior are unchanged.

---

## 0.21.3 — 2026-12-30

**Calmer visual Workspace and City**

### Changed

- **Workspace.** Lead with the room visual and clearer City/Building navigation; deduplicate the Logs and AI destinations and keep detailed provenance in a disclosure.
- **City.** Compact title, counts and filters, more prominent map and event ledger, with responsive EN/RU/KK labels and synthetic provenance preserved.

---

## 0.21.2 — 2026-12-29

**Calmer Room replay controls**

### Changed

- **Replay panel.** Flat mode and speed controls, compact explicit demo badge, clearer active state, consistent typography and tighter mobile layout. All playback, timeline, settings, focus and provenance behavior is retained.

---

## 0.21.1 — 2026-12-29

**Cleaner Workspace and more compact controls**

### Changed

- **Workspace.** A consistent column grid, flat tool ledger and less duplicate navigation on compact screens. Existing room actions and previews remain available.
- **Log review.** Four filters fit into a compact two-column grid on phones, and identical source context is stated once instead of repeated on every row. Record values and local-only review are unchanged.
- **Building and City.** Calmer inspector typography and less redundant demo labeling, with the explicit fictional-data warning retained. City shows the selected relationship in a compact strip, and the existing floor link sits beside its selector.

---

## 0.21.0 — 2026-12-29

**Explore City with a bounded map camera**

### Added

- **City zoom, pan and Fit.** Explore the fictional campus at up to 2.5× with accessible 44px controls, keyboard arrows when the map is focused, mouse/pen background drag and explicit touch pan buttons. Fit restores the full map without changing the event filters, selection or Aster floor. Returning from the selected floor also restores the in-memory map camera. Ordinary page scrolling and browser zoom remain available.

---

## 0.20.1 — 2026-12-29

**Preserve open Workspace help during loading**

### Fixed

- **Slow Workspace loading.** The initial space list refresh waits while Guide, an editor or a dialog owns the interface, preserving the active walkthrough step and unsaved input. Closing the relevant UI refreshes the settled room list, focus and scroll without another request; leaving the route cancels deferred work.

---

## 0.20.0 — 2026-12-29

**Direct City-to-office floor navigation**

### Added

- **City → Aster Tower.** The inspector’s existing action opens the selected fictional Aster floor directly from L0 through L39, with a validated shareable hash route and the same floor in 3D or the floor-plan fallback. Returning to City restores its relationship, filters and floor selection. City event data does not transfer into Building evidence.

---

## 0.19.2 — 2026-12-29

**Consistent multilingual investigation and guidance**

### Fixed

- **Localized interface.** Event investigation controls and fixed warnings, 2D Building continuation and known severity labels, and Guide instructions now better match the selected English, Russian or Kazakh interface. Fixed inconsistent terminology and count grammar in City, editor, Logs and AI. Raw records, backend content, reports and synthetic evidence interpretation remain unchanged.
- **Narrow Room banner.** Longer localized labels wrap without causing horizontal scrolling at 320px; normal phone, landscape and desktop layouts retain their existing geometry.

---

## 0.19.1 — 2026-12-29

**Task-first compact views and readable Room HUD**

### Fixed

- **Room editor.** Cancel and Create/Save remain visible while the grid and device details scroll. Existing layout coordinates, identities and asset bindings are preserved unless explicitly edited.
- **Building and Logs.** Compact Building prioritizes scene, target and search, retaining important visible evidence and recovery feedback and synthetic provenance. Explicit successful local log review focuses its results heading, with reduced-motion support and cancellation on discard or leaving.
- **Room HUD.** Stage labels remain high contrast, with separate accessible progress meters on desktop instead of text opacity. Known risk labels and fixed interface notices are localized; raw records and server content remain unchanged.

---

## 0.19.0 — 2026-12-29

**Clearer Workspace previews and navigation**

### Changed

- **Workspace illustrations.** The local schematic previews distinguish known placed device kinds with restrained, high-contrast details, frame dense or boundary layouts safely, and show generic geometry for unknown types. They use existing layout data only and do not indicate connection status. The Building tool thumbnail now depicts a stylized fictional high-rise.

### Fixed

- **Compact navigation.** The five destinations retain readable, unbroken localized labels, visible icons and 44px touch targets, with keyboard focus and horizontal scrolling when necessary.

---

## 0.18.2 — 2026-12-29

**More map space in landscape**

### Fixed

- **City in short landscape windows.** The map starts higher, with compact title and provenance, two labelled native filter controls and reset focus on the visible control. Portrait and ordinary desktop layout, map selection, relationships and route memory are unchanged.

---

## 0.18.1 — 2026-12-29

**Faster initial app loading**

### Changed

- **Workspace Guide.** Download the optional guide and its translations only when requested. The localized trigger remains immediately available, with loading, retry and cancellation states; the guide continues to support keyboard navigation and reduced motion.

---

## 0.18.0 — 2026-12-29

**Map-first compact City and localized room editor**

### Changed

- **City on phones.** At narrow widths the category and time filters use two compact native selectors with their existing values and counts. The map appears sooner without changing selection, reset, keyboard access, illustrated direction, Office navigation or browser-session memory. Desktop filter chips remain available.
- **Room editor and offline status.** New and Edit Space controls, validation, known action errors and connection banner are localized for English, Russian and Kazakh. Switching the interface language does not auto-save or alter typed titles, placed device IDs, asset bindings, coordinates, selection or undo state.

---

## 0.17.0 — 2026-12-29

**Fictional City view and multilingual app**

### Added

- **City workspace.** Northspar is an invented eight-building campus with 23 authored synthetic event records. Category and time-window filters reveal logical relationships; selecting a record highlights its direction with a static reduced-motion alternative. Pick a fictional site or floor and inspect its recorded context. Aster links to the existing Office model; no floor or event is transferred, and returning to City restores the chosen event, filter and floor in this browser session only. The City has no backend or live telemetry and its logical lines are not physical routes or proof of cause.
- **English, Russian and Kazakh.** Settings offers a native language selector, saved as a UI preference. Workspace, City, Building, Room controls, Guide, Logs, AI, Network Map and recovery copy are translated; existing room names, record fields, commands/paths, raw identifiers and canonical fictional model labels stay unchanged. Switching language preserves active views, filters and local evidence rather than reloading the app.

### Changed

- **Visual navigation.** Workspace includes a City campus illustration and a fifth navigation destination; the optional Guide's City steps now open the real fictional City route. City loads only when opened, with no city data requests, and small-screen navigation retains accessible targets.

---


## 0.16.0 — 2026-12-29

**Forty-floor fictional high-rise and visual building controls**

### Added

- **Aster Tower now spans 40 floors.** The fictional L0–L39 model comprises 240 rooms, 316 placed devices and 315 depicted links, with six explicitly synthetic fixture events. The original lower-floor identities and Meridian House three-floor alternative remain. These are invented demo buildings, not real facility plans, inventories or observed events.
- **Fast floor navigation.** A single native floor selector above the viewport, Overview and previous/next controls let users jump directly to any floor. The current-floor tree and search retain room/device selection and explicit illustrative fixture paths.

### Changed

- **More scene, less prose.** The Building layout gives the 3D canvas and 2D plan more space, uses a compact graphite toolbar and flattened inspector, keeps clear synthetic provenance and avoids redundant floor controls. Detailed floor geometry is allocated on focus, with lightweight overview massing; 2D fallback and local synthetic SVG export remain available.

---

## 0.15.1 — 2026-12-29

**Compact Room dock and map readability**

### Fixed

- **Room layout on small screens.** Replay, Events and Timeline stay in their intended dock/sheet instead of floating over the scene after lazy styles load. Compact controls and keyboard focus remain usable after direct navigation and returning from another page.
- **Network Map contrast and narrow layout.** Dark and light diagram lines, nodes and focus indicators have stronger non-text contrast. A one-column layout fits narrow 320px stages without horizontally clipping device nodes. Existing search, reveal, pan, zoom and selection continue to work.

---

## 0.15.0 — 2026-12-29

**Visual step-by-step guide**

### Added

- **Optional animated micro-demos.** Open Guide in Workspace to see illustrated instructions for opening or creating a room, exploring a fictional building, reviewing local Logs, or using recorded Demo replay. Playback starts paused and has manual steps, Play/Pause and Restart. The city concept is explicitly a preview until the actual City workspace is available.
- **Accessible, lightweight learning.** The visual guide loads only on request, respects reduced motion with static step frames, supports keyboard and touch, and disposes playback when closed or leaving the page. Existing detailed privacy, provenance and setup help remains in closed disclosures. No app data, AI calls, uploads or storage are involved.

---

## 0.14.0 — 2026-12-29

**Visual workspace and compact review**

### Added

- **Workspace previews.** A lightweight original room illustration uses the already loaded component coordinates. Saved layouts with unavailable coordinates show an illustrative silhouette rather than invented positions. A featured room, compact room list and restrained building preview make navigation visual without loading the 3D renderer or requesting new data.
- **Local review breakdown.** Imported unique records drive severity and event-type summaries; existing filters, paging, local privacy and redacted export behavior are unchanged.

### Changed

- **Less, clearer copy.** Workspace emphasizes real spaces, links and counts. Logs places review data ahead of supplementary privacy details; AI keeps a concise guide-only status and makes detailed prerequisites available on demand without hiding essential setup warnings.

---

## 0.13.0 — 2026-12-29

**Placed Room device navigator**

### Added

- **Room devices.** A native, keyboard- and touch-accessible device directory lists only the devices already placed in the current Room layout, separate from the network-wide Network Map. Search visible device kinds and loaded human-readable names; duplicate names have stable layout ordinals, unbound devices and unavailable names/bindings are labeled honestly, and raw identifiers or IP literals are never substituted for a name. Choosing a row focuses the exact placed component in the existing 3D scene and opens its ordinary asset card, including unbound devices and distinct components that share an asset binding.
- **Bounded and local.** The dialog uses the current in-memory room layout and already loaded inventory/risk values, with up to 64 displayed rows and honest filtering/empty states. Opening, searching and focusing through it needs no new API request, network topology query, WebSocket, storage or persistence. Ordinary pointer selection shares the same component focus path and retains its existing risk refresh. The action is available only while the Room 3D scene is usable and is hidden in figure mode; route change and graphics interruption close the dialog cleanly.

### Fixed

- **Compact dialog keyboard ownership.** Escape closes an open native Room devices or Map dialog without closing the underlying compact dock; ordinary dock Escape still works when no dialog is open.

---

## 0.12.1 — 2026-12-29

**Route integrity and keyboard accessibility fixes**

### Fixed

- **Room route lifecycle.** Leaving a room dismisses its route-scoped dialogs using their cleanup paths; old Room overlays no longer block the workspace. A space editor left during an explicitly requested save no longer stays open or redirects the new route when the request settles. Explicit event exports are bound to the originating room and replay context, so abandoned requests cannot download a file or display a stale notice after navigation. Older inventory, risk and state responses no longer overwrite a newer room session. Logs keeps its cached-only behavior.
- **Building mode intent.** The currently available 3D renderer remains active while the deferred floor plan loads; choosing 3D again cancels the pending switch, preserving the user's latest intent. Busy status is explicit and renderer/model/floor/evidence state is preserved. The compact 2D heading clears the mode controls.
- **Keyboard map navigation and narrow workspace.** Focused network nodes are panned into view without changing zoom or selection, so Tab and Shift+Tab do not strand focus outside the visible map. The 320px workspace heading and action row reflow without loss of text, and the brand link's accessible name includes its visible tagline.
- **Light schematic focus contrast.** The focus indicator on the 2D schematic and associated room/device controls is visible in both light and dark schemes.

---

## 0.12.0 — 2026-12-29

**Responsive map details and bounded local evidence review**

### Added

- **Adaptive compact Network Map details.** The native 44px details disclosure reclaims map
  space when no device is selected, opens for selected details/evidence unless explicitly
  collapsed, and preserves zoom, map anchor and a visible selected node on resize. Compact
  landscape uses a split view when expanded; desktop is unchanged. Local synthetic browser
  measurements: map stage height 390×844 increased from 329px to 687px collapsed, and
  844×390 from 148px to 285px collapsed. Search, layers, pan/zoom/touch and keyboard remain.
- **Local log event-type filter.** Choose from the existing normalized visible event types only;
  combines with severity, source format and asset-link filters. No raw field search, network
  or storage changes; the redacted aggregate remains full unique imported counts.

### Changed

- **Bounded local log review.** A fixed 200-row Previous/Next pager above and below the records
  keeps exact matching ranges, keyboard/touch focus and synchronized edge states. In a
  synthetic 5,000-record headless-Chrome test, mounted rows fell 5,000 → 200 and elements
  about 120,127 → 4,953 after visiting the last page. Filtering resets to page 1; explicit
  local counts-only summary still covers all unique imported records, regardless of filter
  or page. No parser, backend or persistence change.
- **Honest empty map.** Missing layer links say no links are recorded, rather than prompting a
  developer command or implying a connection exists.

---

## 0.11.0 — 2026-12-29

**Print-ready synthetic office floor figures**

### Added

- **Synthetic floor SVG.** In Building → Floor plan, choose a floor or room in fictional
  Aster Tower or Meridian House and explicitly choose **Download floor SVG**. The standalone
  print-friendly vector reconstructs the exact bundled model with legible room numbers/names,
  generic device symbols and selected room/device type when applicable. A validated active
  synthetic fixture can show the model's depicted floor-level route segments and text-only
  cross-floor continuation. It is labeled fictional, not observed telemetry, not a real
  facility plan and not proof of causation. No raw internal identifiers, logs, IPs, timestamps,
  external references or scripts. No backend requests or persistent storage, including when
  WebGL is unavailable; overview asks you to choose a floor. Existing Room synthetic timeline
  export and non-redacted current-room export warnings are unchanged.

---

## 0.10.0 — 2026-12-29

**Accessible office floor plans and network-map search**

### Added

- **2D synthetic office schematic.** Switch between the existing 3D view and accessible floor
  plan for Aster Tower or Meridian House. The plan uses the same fictional model geometry,
  floor, room, device and explicit evidence fixture; native room/device controls and numbered
  compact markers support keyboard and touch. Model-only depicted cable segments are projected
  onto the selected floor with text-only cross-floor continuation, not inferred causal or
  real facility routes.
- **Useful fallback without WebGL.** If the optional 3D renderer fails to start or recover,
  the floor plan works without a WebGL canvas; it preserves selected model, floor, room, device
  and explicit synthetic evidence on transition. 3D and schematic modules remain deferred
  from unrelated cold routes.
- **Room Network Map search.** Search loaded device names and types, inspect matches, and reveal
  selected nodes at readable scale on the active logical/physical layer. Native controls for
  keyboard and touch, honest empty/duplicate states, bounds-aware zoom, and no additional
  API request or persistence. No search of IPs, tags, interfaces or raw identifiers.

### Changed

- **More accurate first-use guide.** Correct Demo playback vs History-only time windows, add
  the meaningful paused 32-second Demo link, current floor navigation, Logs redacted aggregate
  caution, synthetic timeline figure workflow, current-room export privacy and graphics recovery.
  Updated product documentation to distinguish the verified prototype from historical audit notes.

---

## 0.9.1 — 2026-12-29

**Reliable current-room figure downloads and Building graphics recovery**

### Changed

- **Clear figure privacy scope.** The local current-room PNG, on-screen Timeline SVG and State
  JSON exports are labeled not redacted. State JSON includes current backend state and the
  selected asset risk when available, plus Demo relative replay metadata when applicable; it is
  not synthetic-only. An explicit confirmation precedes its existing read-only requests and
  download. The separately labeled bundled synthetic timeline SVG stays fixture-only.

### Fixed

- **Stale export cancellation.** Capture current room, scene, selected asset, camera and replay
  snapshot at click time; reject after a route, scene, selection, mode or graphics interruption
  invalidates it. Do not request risk after a stale state read, or download obsolete JSON/PNG.
- **Diagnostic privacy.** State JSON errors contain a fixed request category and numeric HTTP
  status or generic network failure, not arbitrary server error bodies, exception details or
  repeated identifiers. Existing raw current-room data fields remain non-redacted.
- **Building graphics recovery.** Native WebGL context loss pauses its render loop and shows
  an accessible interruption notice; a restored context resumes the same synthetic scene,
  floor, camera, selected device and evidence fixture. After an approximately eight-second
  timeout it offers explicit Reload or Back with no automatic retry. Switching the model or
  leaving the route disposes the interrupted renderer and ignores stale callbacks.

---

## 0.9.0 — 2026-12-29

**Synthetic thesis timeline and Room graphics recovery**

### Added

- **Safe synthetic diploma timeline SVG.** **Settings → Figures** offers **Synthetic timeline SVG**
  only while the exact bundled recorded Demo timeline is loaded, never in Live or History. It
  downloads the fixed local filename `threatscope-synthetic-timeline.svg` without network or
  storage: a white, print-friendly vector with shape-coded severities, kill-chain stage labels,
  relative replay position and duration, and the provenance
  `Fictional recorded demo · not observed telemetry`. It exports the full demo and states that
  timeline filters are not applied. It contains no event IDs, hosts, IPs, raw fields, absolute
  times, external references or scripts.
- **Demo-only relative replay metadata in State JSON.** Existing State JSON export adds relative
  Demo replay metadata (`source`, `position_ms`, `duration_ms`, `playing`) only while the
  verified bundled Demo timeline is active. Other existing fields are unchanged and remain not
  privacy-safe.

### Changed

- **Taller office focused-floor view.** Compact focused floors are framed more plan-like with
  tighter safe margins and an exact floor-fit box, filling more of the usable viewport (about
  68.7% of viewport height, up from 40.8%, in a scoped 390-px DPR-2 measurement). Meridian House
  remains selectable alongside Aster Tower.
- **Sharper scene labels and concise synthetic provenance.** Building labels use larger,
  higher-contrast pills with compact room names and clearer spacing; the building page states
  succinctly that the model and its fixtures are fictional and illustrative, not live or
  observed. The illustrative cable path remains visible.
- **Safe bundled Demo figure guide.** `docs/design/figures.md` now generates thesis figures from
  the bundled synthetic Demo with `?replay=demo`, explicitly avoiding database reset and
  live-ingest commands, and documents the synthetic timeline SVG checks and limits.

### Fixed

- **Room graphics context-loss recovery.** A real WebGL context loss no longer leaves a blank
  room, render loop or feed running. The interrupted view pauses non-live replay, stops the room
  and global feeds and resumes the same renderer/scene if the context is restored; otherwise it
  disposes after a timeout and offers explicit Reload and Back actions with no auto-reload.
  Exports are refused from interrupted or stale room views. Building-view context loss remains
  a separate future task.

---

## 0.8.0 — 2026-12-29

**Lossless room editor with explicit move and draft undo**

### Added

- **Accessible device list and exact layout details.** The room editor lists and selects every
  stored device record with its kind, id, exact x/z coordinates, row/column or off-grid
  position and binding, and makes shared-slot and off-grid states visible in the list, grid and
  selection panel. Grid counts, inventory and validation status are shown explicitly.
- **Explicit move and one-level draft undo.** **Move selected** moves only the selected record
  after confirmation; **Cancel move** or Escape leaves its coordinates untouched, and an
  occupied destination is refused with the occupant named. Identity, binding, ordering and
  co-located records are preserved. **Remove selected** and **Clear all devices** act on the
  draft and offer one-level **Undo**; failed saves show the server reason and keep the draft.
- **Keyboard grid navigation and validation status.** Arrow keys, Home/End,
  Ctrl/Cmd+Home/End and Enter/Space operate the grid with roving tabindex, alongside the
  existing focus trap and Escape close.

### Fixed

- **Name-only and binding-only edits no longer drop or snap room devices.** Saving an unrelated
  change preserves stacked, boundary and off-grid records (including up to 64 and zero
  records) in order, and no longer snaps valid coordinates to grid centres or rounds valid
  precision to two decimals; invalid values are still clamped. No new server contract or API:
  verified with synthetic intercepted payloads, not production writes.

---

## 0.7.0 — 2026-12-29

**Aster Tower high-rise and resilient loading**

### Added

- **Fictional Aster Tower high-rise.** The synthetic office now defaults to an explicitly
  fictional ten-floor tower with 60 rooms, 67 devices, 66 modeled cable links and four synthetic
  fixtures. It is not a real facility, floor plan or telemetry source; no real facility plans or
  telemetry are used.
- **Meridian House remains selectable.** The original three-floor synthetic office is still
  available from the synthetic model selector instead of replacing it.
- **Near-canvas floor navigation.** An elevator-like floor picker beside the scene shows the
  current floor/room, direct floor choices, previous/next controls and an overview toggle, with
  keyboard access and screen-reader labels. Desktop starts at the tower overview; compact and
  coarse-pointer layouts start focused on L0.
- **Building search across overview, floor, room and device.** Search covers floors, rooms and
  devices in the active model, with type/floor filters, keyboard result navigation and device
  focus.
- **Accessible loading and recovery for deferred views.** Deferred Room, room UI, Logs and AI
  loads show explicit loading states with **Back to workspace** and **Escape**; leaving prevents late
  loads from mounting. Missing, download-failed, invalid and mount-failed modules get distinct recovery
  copy.

### Changed

- **Synthetic evidence boundaries remain explicit.** Tower and Meridian evidence paths are
  labeled as fictional modeled topology, not live observation or proof of causation. Imported
  logs remain separate local previews and do not establish physical incident movement.
- **Concise, truthful Logs and AI copy.** Workspace and page descriptions state that Logs only
  previews local files and redacted counts without sending them, and AI is a guide to external
  skills and MCP setup rather than an in-browser AI service.
- **Product guide and direction updated.** `docs/design/product-workflow-guide.md` distinguishes
  the 0.7 Aster Tower default from the historical 0.4 Meridian House verification, and
  `docs/design/product-direction-20261229.md` records implemented and remaining work.

### Fixed

- **Distinct failure states instead of a generic blank page.** Room download failure, missing
  WebGL and 3D scene-start failure now show different recovery messages and actions, without
  leaking raw errors; Logs and AI loading failures likewise distinguish download from startup
  problems.

---

## 0.6.1 — 2026-12-29

**Warm graphite visual polish**

### Changed

- **Warm graphite and jade semantic tokens.** Surfaces, borders and text use restrained
  warm-charcoal tones; jade marks current and selected state, cream is reserved for primary
  actions, and severity and provenance keep shape and text labels alongside colour.
- **Flatter typographic shell and tool pages.** Navigation, workspace rows, cards and dividers
  rely on type hierarchy and hairline rules across the shell header, dialogs and room HUD, and
  Logs, AI and Building pages share the same flat cards, tabs, rules and focus treatment.
- **Hosted metrics versus local log import clarification.** Documentation now states that local
  log import and the redacted summary never send files or records, while the hosted site may
  separately load static assets and emit hosting-platform page performance metrics; it no
  longer implies the hosted page makes zero network requests.

### Fixed

- **Compact and landscape accessibility.** Compact and landscape layouts use 44 px tap targets
  for visible controls (the documented 36 px room-builder grid cells remain above the 24 px
  minimum), keep top-rail focus rings inside their bounds, trap and restore dialog focus, avoid
  horizontal overflow, and disable transitions and animations under reduced motion.
- **Contrast and readability.** Core token pairs and 31 rendered views pass contrast checks
  (lowest rendered text 6.10:1, no text samples below 4.5:1), read-only AI code blocks and
  What's-new summary rows reach 44 px in compact layouts, and the mobile modal footer contrast
  reaches 7:1. Verified in `frontend/ART-DIRECTION-20261229.md`.

---

## 0.6.0 — 2026-12-29

**Redacted log summary and lazy room UI**

### Added

- **Local redacted aggregate summary download.** A review result can download a fixed-schema JSON
  summary (`threatscope.log-review-summary.v1`) to the fixed filename
  `threatscope-log-summary.json`. It contains only aggregate counts, fixed categories and
  provenance. It includes no raw records, hosts, IP addresses, asset names or IDs, filenames,
  paths or times. The summary is built locally in the tab with no network request or storage, and
  sharing is manual; aggregate counts may still be sensitive if shared.

### Changed

- **Room interface loaded only for rooms.** Controls and dialogs used only by the room view are
  now loaded on demand. Workspace, Logs and AI pages no longer load the room UI cluster or create
  room runtime. The 3D renderer was already deferred to rooms.

---

## 0.5.0 — 2026-12-29

**Workspace guide and office search**

### Added

- **Workspace guide.** An optional inline guide in the Workspace header walks through the local
  synthetic workflow. It is closed by default, opens by pointer or keyboard, and returns focus
  on close.
- **Office building search.** Search 94 synthetic model records across floors, rooms and devices,
  with floor and kind filters, keyboard result navigation and focusable results.

### Changed

- **Local-only workflow documentation and provenance.** The workflow guide and verification notes
  distinguish historical checks from the current baseline, document cached-only log matching and
  no direct-route requests, and clarify that external AI clients have their own pricing and data
  policies.
- **Faster local workspace startup.** The 3D renderer is loaded only when a Room or Building
  opens. Workspace, Logs and AI do not download the Three.js bundle or start WebGL.

---

## 0.4.0 — 2026-12-29

**Product workspace and local evidence** (sprint 4).

### Added

- **Drill-down timeline.** A panel under the room with one row per kill-chain stage and a mark for
  each event. The playhead follows the replay and can be dragged. Clicking a mark highlights its
  arc and device and shows the time, type, severity, source and target, and the MITRE technique
  (#55)
- **Connection states in the HUD.** The HUD says whether the feed is live, reconnecting or offline,
  and shows a message when the API is unreachable or a request fails (#56)
- **Version and release notes in the app.** Settings has a "What's new" section with the current
  version and what changed in each one, and the app home screen (the workspace home inside the
  app, not the public landing website) shows the version. Both are read from this file, so the
  number can no longer drift from it (#65)
- **Hide and resize HUD panels**, with enter animations (#58)
- **Syslog and Windows Event sources** can now be posted to `/api/ingest`. The parsers existed
  since 0.3.0 but were not registered (#59)
- **Timeline demo scenario.** The recorded scenario mixes Zeek, Suricata, syslog and Windows Event
  events and covers every kill-chain stage (#61)
- **Phone layout.** One dock bar, Easy mode and a per-attack filter in the timeline (#62)
- **Network map and attack path.** Physical and logical views, a calculated likely attack path per
  event (not an observed path), device model, interface and VLAN details, and known CVEs with
  patch status (#69)
- **Incident exports and guidance.** CSV and JSON event export, a Markdown report per event, and
  danger level with first actions from built-in rules; optional Claude analysis stays off by
  default (#69)
- **Parser evaluation benchmark.** A reproducible 73-record synthetic corpus and per-source,
  per-event-type classification metrics for Zeek, Suricata, syslog and Windows Event (#70)
- **Synthetic office building.** A fictional three-floor office can be explored by floor, room and
  device. Explicit modeled demo cable routes show synthetic event evidence and are labelled as
  fictional, not observed or guaranteed real paths
- **Local log preview.** Bounded files are reviewed in browser memory only: up to 2 MiB, 5,000
  records and 16,384 characters per line for normalized JSON, Suricata, Zeek notice and RFC 5424
  syslog. Files are not uploaded, stored or ingested, and cannot change live scenes or risk scores
- **AI skills and MCP guidance.** A local workspace documents the existing read tools and four
  Agent Skills with read-only configuration snippets. The page does not connect to an AI service
  or MCP server and does not enable writes
- **Unified workspace shell.** Workspace home and routes for rooms, the office building, local logs
  and AI guidance, with compact layouts below 900 px and touch-safe controls
- **Accessibility and dialog navigation.** Clear labels, focus-trapped dialogs with focus return,
  keyboard-accessible controls and reduced-motion behavior (#77)
- **Russian and Kazakh landing.** English, Russian and Kazakh pages with a language menu,
  translated metadata, share images and `hreflang`/sitemap entries; the app remains English-only
  (#76, #77)
- **Seasonal landing decoration.** Winter garland and snow appear only from 20 December to 7
  January and respect reduced motion (#77)

### Changed

- **Arc cap.** At most 48 arcs are on screen. Past that, the oldest fade out first, so the newest
  events stay readable and the frame cost stops growing with the event rate (#57)
- **60 fps numbers** for the room are measured in a standalone browser and written down in
  `docs/scene.md` (#57)
- **Ingest authentication.** `POST /api/ingest*` requires a bearer token (#45)
- **Landing story.** The landing page tells one recorded attack as a scroll-driven 3D city, with
  reduced-motion and no-WebGL fallbacks (#75)
- **Resource lifecycle.** Room geometries, materials and textures, and HUD/menu listeners are
  disposed or cancelled when views are rebuilt or left. Building camera and animation state is
  disposed or cancelled when the building view is left.

### Fixed

- Every arc was drawn twice because the feed was opened twice. Draw calls at 10 events per second
  dropped from 138 to 99 (#57)
- **Simulator authentication.** The simulator now sends the ingest bearer token (#60)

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
