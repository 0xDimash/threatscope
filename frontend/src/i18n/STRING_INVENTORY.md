# Current user-facing app string inventory and integration checklist

Snapshot of existing source on `feat/midnight-localization-20261229`. **Shell wiring is done** in
the second commit: shell nav/header/context/titles, provenance/status chips, Settings dialog and
its language selector, route loading/recovery views and not-found update EN/RU/KK live. Active
module content is intentionally left untouched on locale switch to preserve state. Menu static
copy, Building/Logs/AI page content, Room HUD/dialogs/scene, guide and release-note content are
still English pending module-owner integration. Counts are rough source-level groups, not an
exhaustive line count.

Rules for every integration PR:

- Add/consume typed keys from `frontend/src/i18n`; keep EN/RU/KK key parity
  (`npm test -- i18n/messages` must stay green).
- Render translated text with `textContent` (or `escapeHtml(t(...))` only in legacy
  `innerHTML` templates). Never translate user records, raw labels, inventory names, room
  titles, filenames, IDs/IPs, code snippets/commands/paths, or raw event fields.
- Use placeholders for dynamic values and plural keys for counts; do not concatenate translated
  fragments. Use `formatNumber` / plural `{ count }` instead of `toLocaleString('en-US')`.
- Subscribe/unsubscribe on re-render or route teardown; dispose the language switcher when its
  host is removed. No network/translation service calls.

## Route inventory

### 1. Workspace home (`#/`) — files: `ui/menu.ts`, `ui/shellRoutes.ts`, `ui/shellHeader.ts`, `ui/newSpace.ts`, `ui/spaces.ts`, `ui/notice.ts`, `ui/productGuide.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Brand tagline, workspace heading/subtitle, new space, Spaces/Tools headings, loading/empty, space count, room open/edit/delete aria + confirm, delete error | `menu.ts` | **Keys ready, not wired:** `app.tagline`, `workspace.*`, `nav.*`, `button.close`, `provenance.*` | `menu.ts` is outside this shell writer's owned files; menu static copy stays English until menu integration. Plural floor ready; replace ternary at `menu.ts:266`. |
| Sidebar nav, tool cards, active nav, route titles, page context/provenance | `shellRoutes.ts`, `shellHeader.ts`, `menu.ts` | **Wired:** `nav.*`, `nav.*Desc`, `route.*`, `context.*`, `provenance.*` | `NAV_ITEMS` uses locale-aware getters; workspace re-render updates nav/tool labels. Header/context/title update immediately. |
| Data provenance list and demo-inventory note | `menu.ts` | **Keys ready, not wired:** `provenance.dataTitle/rooms/roomsBody/building/buildingBody/logsAi/logsAiBody/demoInventory` | Still English in `menu.ts`; wire with menu owner. |
| Space editor modal (`newSpace.ts`): Edit/New space titles, aria labels, hints, component kind labels (`Rack`, `Switch`, `Monitor`…), save/create/loading/status/undo strings, validation/API errors | `newSpace.ts` (~80+ strings) | **Partial:** generic `button.save`, `workspace.newSpace`, `nav.backToWorkspace` only | P1: add keys for editor copy/kind labels/status messages; keep device names/IDs/bindings raw. |
| Saved-space offline/sync/delete errors and notices | `spaces.ts` | **Partial:** `workspace.roomMissing`, `workspace.deleteFailed` | P1: add keys for create/update/readable/offline/error strings; keep space titles raw. |
| Notices (`notice.ts`), first-run Guide trigger/panel | `notice.ts`, `productGuide.ts` | **Partial:** `button.guide` | P2: guide is long-form prose; translate after core shell. |

### 2. Room workspace (`#/space/:id`) — files: `main.ts`, `ui/roomWorkspace.ts`, `ui/hud.ts`, `ui/panels.ts`, `ui/timeline.ts`, `ui/replay.ts`, `ui/feedControl.ts`, `ui/roomDirectory.ts`, `ui/roomDirectoryPanel.ts`, `ui/networkMap.ts`, `ui/networkPane.ts`, `ui/deviceDetails.ts`, `ui/investigation.ts`, `ui/figures.ts`, `ui/figureExportState.ts`, `ui/assetInfo.ts`, `scene/labels.ts`, `scene/room.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Header devices/map/settings labels, back link, connection chip, synthetic/local provenance | `shellHeader.ts`, `connectionState.ts` | **Keys ready:** `nav.*`, `status.connected/reconnecting/connecting/offlineMock` + hints/empty event states | Wire when shell/header writer is done. |
| HUD selected asset, event export menu, severity filters, threat level, details/CVE/map buttons, card close/minimise | `hud.ts`, `assetInfo.ts` | **Partial:** `button.*`, `severity.*`, `status.unknownType` | P1: add keys for HUD labels (`Selected asset`, `Export events as …`, `No events match…`, `Show all severities`, `Threat: …`, card actions). Keep asset names/types/raw values unchanged. |
| Panels drag/collapse/show labels; timeline title/scopes/controls/empty/capped notes; replay Live/Demo/History, speed, scrub, badges, statuses, errors | `panels.ts`, `timeline.ts`, `replay.ts` | **Partial:** `button.play/pause`, `status.noReplayEvents/noHistoryEvents/noEventsPlayed`, `status.noEvents*` | P1: add keys for remaining aria labels, scope names, window/badge templates, cap/error strings; counts via plural/Intl. |
| Room devices directory dialog (`Room devices`, search/clear/focus/empty/truncated) and binding labels | `roomDirectory.ts`, `roomDirectoryPanel.ts` | **Partial:** `nav.devices`, `nav.devicesAria`, `button.clear` | P1: add directory keys; keep `Bound · name unavailable`, `Unbound`, `Binding unavailable` as keys (fixed UI states) but asset names/component IDs raw. |
| Network map dialog: layer tabs, search, empty/no-match, layer legends, device facts (Model/Version/Address/VLAN/Open CVEs), cables/talks-to, zoom, attack path/loading/error | `networkMap.ts`, `networkPane.ts` | **Partial:** `nav.map/nav.mapAria`, `button.retry` | P1/P2: add map keys; counts/open-CVE status labels via keys; keep IP/MAC/VLAN values raw. |
| Device details modal fields/hints/validation/save, interfaces, NVD CVE messages | `deviceDetails.ts` | **Partial:** `button.save` | P1: add form keys; keep device databank values/CVE text raw (NVD data). |
| Investigation / figures / exports notices & confirmations | `investigation.ts`, `figures.ts`, `figureExportState.ts` | **Partial:** `settings.figures`, `settings.figureMode*` | P1/P2: long notices; keep copyright/notices accurate; translate carefully. |
| Scene labels, room banners, notices from `main.ts` (device details error, map error, risk stale, space missing) | `main.ts`, `scene/labels.ts` | **Partial:** `workspace.deviceDetailsError/mapError/roomMissing`, `status.*` | P2: scene label strings/ARIA; do not translate asset/device names. |

### 3. Building (`#/building`) — files: `ui/buildingPage.ts`, `ui/buildingData.ts`, `ui/buildingDiscovery.ts`, `ui/buildingFloorPicker.ts`, `ui/buildingSchematic.ts`, `ui/buildingSearch.ts`, `ui/buildingSchematicLayout.ts`, `scene/building.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Page chrome: eyebrow/title, intro, fixture callout, Selected target, View, Whole building, Synthetic events, Clear evidence, View scene, 3D/Floor plan labels, Synthetic model/Fictional, tower/meridian options, variant note, modes aria | `buildingPage.ts` | **Keys ready:** `building.*` (most static chrome) | P0 shell integration; replace template literals with `textContent`/keys. |
| Find in building: title/hint/input label/placeholder/type/floor filters/reset/result summaries/no-results announcements | `buildingDiscovery.ts` | **Partial:** `building.findTitle/findHint/findInput/searchPlaceholder/typeFilter/allTypes/kind*/reset/findNoMatches` | P1: add keys for result count/empty/filter announcements and keyboard help. Keep floor/room/device model names raw. |
| Floor picker: Floor navigation, Go to floor, Floors, All floors/Whole building, overview/previous/next labels, empty, view announcements/errors | `buildingFloorPicker.ts`, `buildingData.ts` | **Partial:** `building.floorNav/goToFloor/floors/allFloors/wholeBuilding/overview/noFloors` | P1: add keys for prev/next/announcements; plural counts via `building.roomsCount/devicesCount/floorsCount`. |
| Schematic floor plan: section/region labels, floor directory, device picker headings/counts, route panel legend, export status, fallback | `buildingSchematic.ts` | **Partial:** `building.exportFloorSvg/exportSaved/exportFailed/fallback*` | P1: add keys for schematic aria/legend/export errors; keep room/device names raw. |
| Fallback/notice states, graphics interrupted/lost panel, retry/floor-plan actions, scene status announcements, empty states | `buildingPage.ts`, `buildingData.ts` | **Partial:** `building.fallback*Title/fallbackNoTelemetry/notice*Title/noticeWebglText/retry3d/graphics*Title/Body/noFloorsOrRooms/noEvents/noFloorsHint/openFloorPlan` | P0/P1: fill remaining body/note/source/announcement keys; some fallback body/note still needs keys. |
| Scene-internal labels/fixture strings | `scene/building.ts`, `buildingLabels.ts` | **Not covered** | P2: coordinate with building-scene writer; fixture/model labels stay raw. |

### 4. Logs (`#/logs`) — files: `import/logImport.ts`, `import/types.ts`, `import/parse.ts`, `import/validate.ts`, `import/redactedSummary.ts`, `import/filters.ts`, `import/paging.ts`, `ui/routeRecovery.ts`, `ui/modulePages.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Page header/lede, source card, upload/sample/discard buttons, format auto-detect, status, guide summary, review title, scope note, error title, export card/button/copy | `logImport.ts` | **Keys ready:** most `logs.*` (title/lede/buttons/status/export/error) | P0 shell integration; format guide paragraph bodies still need keys. |
| Filters, table headers, clear/previous/next, range/page status, empty states, footer, source badges, loading/error statuses | `logImport.ts` | **Keys ready:** `logs.filterRecords/sourceSeverity/eventType/sourceFormat/assetLink/clearFilters/previous/next/record/timeUtc/severitySource/sourceAsset/destinationAsset/empty*/footer/source*/reading/loadingSample/discarded/cancelled/fileTooLarge/fileReadError/parseError/showingRange/pageStatus/recordsCount` | P0/P1: replace hardcoded English and `toLocaleString('en-US')`; `Row N`, `Sensor:` labels need keys. Keep record fields, sensor names, filenames, asset names/IDs raw. |
| Format guide titles/bodies, parser validation messages, asset match subs (`Matched by…`, `Ambiguous (n)`, `Candidates:`, `Not stated`, `Unmapped`, `No exact local asset match`), stats labels, skipped reasons, issue messages, invalid-row truncation note, review-ready message, export hint | `logImport.ts`, `types.ts`, `parse.ts`, `validate.ts`, `redactedSummary.ts` | **Partial:** table/empty/export headings; long details not yet keyed | P1/P2: add keys for fixed labels/reasons; parser error details that quote file-specific data must keep raw values as placeholders/plain text. Export file name/schema stays fixed English. |
| Module loading/recovery views for Logs | `routeRecovery.ts`, `modulePages.ts` | **Partial:** `logs.loading`, `status.moduleMissingLogsTitle/Body`, `status.moduleFailedLogsTitle/Body`, `status.checkConnection`, `status.localSource`, `status.nothingChanged` | P0/P1: add keys for remaining failures (`invalid`, `mount-error`, `not-open`) and general room recovery states. |

### 5. AI (`#/ai`) — files: `ui/aiWorkspace.ts`, `ui/aiWorkspaceData.ts`, `ui/routeRecovery.ts`, `ui/modulePages.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Title, intro, status line, privacy prefix/brief, safety summary/rows labels, tabs label/names, Copy/Copied/copy-unavailable, preview label/note, not-included/failed titles, local source | `aiWorkspace.ts`, `aiWorkspaceData.ts`, `routeRecovery.ts` | **Keys ready:** `ai.*` (shell + common states) and related `status.*` | P0/P1 foundation wiring; integrate after AI writer finishes. |
| Long-form skills/MCP/example content: skill names/summaries/steps/limits/warnings, tool descriptions/cautions, setup snippets/notes, prompts, safety details, sample preview facts/tables, workflow bullets | `aiWorkspaceData.ts` (~150+ lines) | **Not covered** | P2: needs careful native review; keep commands, file paths, tool names, JSON snippets verbatim and untranslated. |
| Failure/loading variants (`missing`/`load-error`/`invalid`/`mount-error`/not-open) | `routeRecovery.ts` | **Partial:** `ai.loading`, `ai.notIncludedTitle`, `ai.failedTitle`, `ai.sourceLabel` | P1: add remaining recovery body/note/source keys; reuse `status.checkConnection`, `status.nothingChanged`. |

### 6. Settings modal and shared dialogs — files: `ui/settings.ts`, `ui/figureExportState.ts`, `ui/whatsNew.ts`, `ui/changelog.ts`, `ui/newSpace.ts`, `ui/deviceDetails.ts`, `ui/dom.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Settings dialog title/close/note, Bloom/Labels/Easy rows and descriptions, language row, Figures/figure mode, footer, What's new heading | `settings.ts`, `whatsNew.ts` | **Wired:** `settings.*`, `locale.*`, `button.close` | Native accessible language row added in Settings; copy updates in place and keeps checkboxes/figures state. `whatsNew.ts` release content stays English. |
| Figure export buttons, confirmation panel/copy, cancel/download statuses, synthetic timeline notes, state JSON warnings | `settings.ts`, `figureExportState.ts` | **Wired in settings:** `settings.figureNotice`, `syntheticTimelineNote`, `scenePng*`, `sceneHud*`, `timelineSvg`, `syntheticTimelineSvg`, `stateJson`, `stateConfirm*`, `statusSaved`, `statusFailed`, `stateCancelled` | Dictionary keys mirror the unowned constants in `figureExportState.ts`; keep them in sync if those notices change. Unknown thrown error text stays raw. |
| Release notes: "What's new" groups/items, `Unreleased`, `in progress`, dates, version line, changelog prose | `whatsNew.ts`, `changelog.ts`, root `CHANGELOG.md` | **Partial:** heading/footer wired; release content remains English | P2: `CHANGELOG.md` is repository content; don't machine-translate or hot-translate in browser. Only localize UI framing unless localized changelog sources are added. |

### 7. Global recovery, connection, not found, provenance — files: `ui/modulePages.ts`, `ui/routeRecovery.ts`, `ui/connectionState.ts`, `ui/connection.ts`, `ui/apiMessages.ts`, `ui/notice.ts`, `ui/shellModules.ts`

| String group | Current source | Dictionary status | Notes |
|---|---|---|---|
| Route titles/contexts, module loading/failure views, not-found page | `shellRoutes.ts`, `modulePages.ts`, `routeRecovery.ts` | **Wired:** `route.*`, `context.*`, `status.*` room/module loading/failure/not-found keys, `nav.*Destinations` | Shell views repaint in place on locale change; mounted Logs/AI modules are not remounted. |
| Connection chip labels/hints, offline banner text/retry/reconnected notice, empty event/replay texts | `connectionState.ts`, `connection.ts`, `shellHeader.ts` | **Partial:** shell header chip wired; `connectionState`/`connection` and menu/HUD copies remain English | P1: wire offline banner/retry/reconnected and replay empty/badge copy in a later module PR. |
| API status/failure sentences (`describeStatus`, `describeFailure`) | `apiMessages.ts` | **Not covered** | P1: add templates for 404/409/422/401/403/429/5xx/transport with `{what}`/`{status}`/`{detail}`; keep server detail as placeholder text, no translation of server values. |
| Space editor/device dialog validation & API errors, notices | `newSpace.ts`, `spaces.ts`, `deviceDetails.ts`, `main.ts` | **Partial** (`workspace.*`, generic buttons) | P1/P2: add fixed error keys; never translate raw server detail blindly. |

### 8. Guides, changelog, city scene (later wave) — files: `ui/productGuide.ts`, `ui/whatsNew.ts`, `ui/changelog.ts`, `scene/*`, `viz/*`

- **P2 long-form:** first-run Guide (~40 paragraphs across synthetic office, map search, replay,
  logs, AI/MCP, figures, provenance/empty/offline) and release notes. These are prose-heavy;
  schedule native RU/KK review, keep link snippets/commands/paths verbatim.
- **P2 scene/3D labels:** any canvas/3D text (asset names come from data and must stay unchanged;
  fixed scene labels/ARIA can be localized after building/city writers finish). No rendered UI
  files were touched in this foundation change.

## Prioritized mapping checklist for coordinator

### P0 — shell wiring status (this wave)

- [x] `main.ts`: explicit `initI18n()`, boot status, localized route titles/header contexts,
      safe workspace re-render on locale change (skips open guide/dialog/unsaved editor), focus
      handoff after Settings closes.
- [x] `settings.ts` + `shellHeader.ts` / `languageSwitcher`: native accessible language select
      in Settings (`ts.ui.locale` guarded, `document.lang`, default English), in-place localized
      Settings/header/status, disposal, no rebuild of open Room/Building on language change.
- [x] `shellRoutes.ts`: localized getter-based nav/tool labels/descriptions/tags, route titles,
      page contexts.
- [x] `routeRecovery.ts` / `modulePages.ts`: localized room/module loading & failure copy,
      not-found page, destination links; views repaint in place; mounted Logs/AI modules are not
      remounted.
- [ ] `menu.ts` static copy (workspace title/subtitle/new space/spaces/tools/loading/empty/
      space count, open/edit/delete aria + confirm, provenance list, provenance note) — not owned
      by this shell writer; nav/tool labels already come from localized `NAV_ITEMS`.
- [ ] `menu.ts` guide button/panel and other unowned global copy when its owner integrates.
- [ ] `buildingPage.ts` + `buildingData.ts`: static chrome, fallback titles/notes, notice
      titles, empty states, actions; keep model/room/device names raw.
- [ ] `import/logImport.ts`: header/lede/source card/buttons/status/guide summary/review/footer/
      filters/table headers/pager/empty/error/export card; replace `toLocaleString('en-US')`.
- [ ] `aiWorkspace.ts`: title/intro/status/privacy/safety summary+tabs labels/copy states/
      preview labels; keep code/snippet blocks untouched.

### P1 — state, dialogs, mocks, and high-traffic room/building controls

- [ ] `connectionState.ts` / `connection.ts`: chip labels/hints, empty/replay texts, offline
      banner/retry/reconnected strings (counts via Intl).
- [ ] `apiMessages.ts`: add/translate status/failure templates; pass `{status}`, `{what}`,
      server detail as params/plain text.
- [ ] `spaces.ts` + `newSpace.ts` + `notice.ts`: create/update/delete/validation/offline
      notices, editor labels/hints/status messages, component kind labels; keep titles/IDs/
      bindings raw.
- [ ] `hud.ts`, `panels.ts`, `timeline.ts`, `replay.ts`, `feedControl.ts`: visible labels,
      aria labels, empty/capped/error states; use plural keys for event counts.
- [ ] `roomDirectoryPanel.ts` / `roomDirectory.ts`: dialog labels, search/empty/truncation,
      binding labels (fixed UI states; names/IDs raw).
- [ ] `networkMap.ts` / `networkPane.ts` / `deviceDetails.ts`: dialog/section labels, search,
      facts labels, CVE status text, form labels/hints/validation, save messages; keep
      addresses/versions/CVE IDs raw.
- [ ] `buildingDiscovery.ts` / `buildingFloorPicker.ts` / `buildingSchematic.ts`: remaining
      hints/announcements/filter summaries/schematic legend/export errors; use building plural
      keys.
- [ ] `logImport.ts` + `import/*`: format guide paragraphs, parser/validation messages (fixed
      portions; raw values as placeholders), match sublabels/stats/skipped reasons; keep raw
      records/filenames/hosts/IPs untouched. Add tests proving exported redacted summary and
      imported record labels remain unchanged in all locales.
- [ ] `routeRecovery.ts`: complete remaining module/room recovery copy and source lines.

### P2 — long-form review, guides, figures, scene

- [ ] `aiWorkspaceData.ts`: skills/tools/prompts/setup copy after AI writer lands; commands,
      paths, tool names and JSON untouched; native RU/KK review.
- [ ] `figureExportState.ts` / `settings.ts` figure export section: notices, confirm panel,
      statuses; keep warning semantics exact.
- [ ] `productGuide.ts`: full guide prose; fix snippets/links.
- [ ] `whatsNew.ts` / `changelog.ts`: only UI framing unless localized CHANGELOG source exists.
- [ ] `scene/labels.ts` / 3D fixed labels: after scene/city writers land; never translate
      model/asset/room/device data labels.

## Integration verification checklist (per wired module)

- [ ] Switch EN→RU→KK through the real UI: page text, aria-labels, `document.lang` change; no
      console errors; layout holds at 320/390/desktop (including Russian/Kazakh longer text).
- [ ] Reload keeps `ts.ui.locale`; clearing/blocking localStorage returns to English without
  throwing.
- [ ] Raw imported records, asset/device names, room titles, filenames, IDs/IPs, commands remain
  unchanged in all locales; no raw value goes through `t()`.
- [ ] `npm test -- i18n/messages` enforces key/placeholder parity for any added keys;
  `npm run typecheck`, `npm test`, `npm run build` green.
- [ ] Subscribe/unsubscribe cleanup checked when navigating routes/menus/dialogs repeatedly.
- [ ] Update this inventory when a module is wired; mark full coverage only after actual UI
  verification.
