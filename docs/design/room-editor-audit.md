# Room editor integrity audit — 2026-12-29

Scope: the room editor dialog (`frontend/src/ui/newSpace.ts`), a new pure layout model and
tests, a scoped builder stylesheet, and the minimal coordinate-normalisation fix it needed.
No API/contract/backend/scene/data changes. All verification ran against disposable local
synthetic fixtures (`127.0.0.1:18931` Vite, `127.0.0.1:18932` in-memory save mock); no
production endpoint was called.

## Confirmed P1 defect (before)

Synthetic fixture `space-p1-fixture` (stored by the local fixture API):

```json
{
  "name": "P1 Synthetic Fixture",
  "components": [
    {"id":"rack-keep","kind":"rack","x":-4,"z":-3,"asset_id":"asset-rack"},
    {"id":"switch-stack","kind":"switch","x":-4,"z":-3,"asset_id":"asset-switch"},
    {"id":"edge-cam","kind":"cam","x":6,"z":5,"asset_id":null},
    {"id":"off-center-nas","kind":"nas","x":1.234,"z":-2.345,"asset_id":"asset-nas"}
  ]
}
```

Editing only the title and pressing **Save changes** sent this PUT payload:

```json
{
  "name": "P1 Synthetic Fixture Renamed",
  "components": [
    {"id":"switch-stack","kind":"switch","x":-3.75,"z":-2.5,"asset_id":"asset-switch"},
    {"id":"off-center-nas","kind":"nas","x":0.75,"z":-2.5,"asset_id":"asset-nas"}
  ]
}
```

Reproduced data loss in one unrelated save:

- `rack-keep` was overwritten by `switch-stack` in a `Map<slot, Placed>` keyed by rounded grid cell.
- `edge-cam` at legal boundary `x=6, z=5` rounded to column 8, failed the range check and vanished.
- `off-center-nas` at `x=1.234, z=-2.345` was reconstructed to the cell centre, and the
  persistence normaliser also rounded it to two decimals.
- The 48-cell grid could not represent the API's 0..64 component range; stacked slots collapsed.
- No Move action, no device list, no undo/confirmation, truncated 4-character cell labels, no
  inventory loading/error status, and unconfirmed Clear/Remove silently removed draft devices.

Screenshot: `docs/images/ui/room-editor-before-1440.png` (only 2 of 4 devices present).

## What changed

- **`frontend/src/ui/roomEditorModel.ts`** — pure immutable editor state separates ordered
  `RoomComponent` records from `placements` (`id -> slot | null`).
  - Loads preserve exact ids, kinds, asset bindings and x/z, including co-located, boundary and
    non-centre values; nothing is deduplicated or clamped by grid mapping.
  - Boundary `+6/+5` maps to the edge slot; true outside-room coordinates remain kept with a
    `null` placement and an off-grid warning instead of being displaced.
  - Serialization returns records in original order with exact untouched coordinates.
  - Adding to an occupied slot is refused; max 64 is enforced; zero components is valid.
  - Explicit Move updates only the selected record's x/z to the destination slot centre after a
    move-mode activation. Occupied destinations are refused with the occupant named; moving to
    the current slot/cancel leaves original values untouched; ids, kinds, bindings and ordering
    are preserved, and co-located neighbours stay put.
- **`frontend/src/ui/newSpace.ts`** — dialog rebuilt on the model:
  - Device picker lists every stored record with full kind, id, exact x/z, row/column or
    off-grid, binding and shared-slot/off-grid flags; grid cells show non-truncated short kind
    names, multi-device badges and honest counts (`N devices · M bound · shared slots · off-grid`).
  - Selected-device panel shows name, id, exact coordinates/row-column, binding and notes
    (exact saved position, shared slot, off-grid, stale binding, move mode).
  - Explicit **Move selected** / **Cancel move** with Escape cancelling move mode instead of
    closing the dialog; collision refusal is visible and keeps move mode active.
  - **Remove selected** and **Clear all devices** take a draft snapshot and show one-level
    **Undo** with the removed count; every other mutation clears undo.
  - Inventory loading/ready/error text; unknown saved bindings stay visible/selectable and are
    explained in the selection panel. Save failures show the server reason and keep the draft.
  - Save button shows progress text and locks controls during the request; failure restores
    state; only success closes and reports.
  - Roving-tabindex grid keyboard support: arrows, Home/End, Ctrl/Cmd+Home/End, native
    Enter/Space activation; existing Tab trap/Escape close retained.
- **`frontend/src/ui/roomBuilder.css`** — scoped under `.room-builder-modal`, no global
  menu/mobile/shell edits. Non-grid controls ≥44px; grid cells 32–40px (≥24px) with responsive
  two-column palette and phone/landscape layouts.
- **`frontend/src/ui/spaces.ts`** — one-line fix: valid in-range coordinates are no longer
  rounded to 2 decimals during persistence normalisation (clamp still bounds invalid values).
  Required for exact preservation of values like `1.234`; no API/contract change.
- **`frontend/src/ui/roomEditorModel.test.ts`** — pure checks for ordered preservation,
  stacked/boundary/off-grid/overflow/max-64/zero, selection, binding-only edits, occupancy and
  cancel safety, serialization copies, counts and input immutability.

## After verification

All checks green against the exact local fixture host:

- `cd frontend && npm test`, `npm run typecheck`, `npm run build`; `git diff --check`.
- P1 title-only PUT after: all 4 original records deep-equal in order, including
  `rack-keep x=-4,z=-3`, `switch-stack x=-4,z=-3`, `edge-cam x=6,z=5`,
  `off-center-nas x=1.234,z=-2.345`; only name changed.
- Binding-only remap changed only `off-center-nas.asset_id` while preserving all coordinates
  and order.
- Explicit move PUT changed only `edge-cam` to `x=-2.25,z=-4.17`; id, null binding and order
  stayed intact. Cancel and refused occupied-slot move left `x=6,z=5` unchanged.
- Overflow fixture: 52 records shown/listable/selectable with `52 devices`, `52 / 64`,
  shared-slot counts; title-only PUT preserved all 52 exact records in order.
- Create flow: 4 template devices, add/bind two devices, Remove → Undo restores exact record
  order/binding/coords, Clear 6 → Undo restores all 6, POST sends 6 ordered records.
- Stale binding `asset-retired` stayed visible as `(not in inventory)`; save returned 422
  `unknown asset_id: asset-retired`, modal/draft untouched, payload unchanged.
- Responsive matrix (1440x900, 1024x768, 390x844, 320x568, 844x390): no page/modal horizontal
  overflow, real 8-column grid, cells ≥24px, visible non-grid controls ≥44px. Pointer, touch
  taps and keyboard flows passed (arrows/Home/End, Enter, Space, Escape cancel/close, Tab trap).
- Unit suite (`roomEditorModel`): all checks passed; no real API or backend calls.

Evidence screenshots (synthetic fixtures only):

- `docs/images/ui/room-editor-after-1440.png` — preserved 4 records, shared badge, list, hints
- `docs/images/ui/room-editor-after-stacked-1440.png` — co-located selection and exact notes
- `docs/images/ui/room-editor-after-move-1440.png` / `room-editor-after-move-refused-1440.png`
- `docs/images/ui/room-editor-after-overflow-1440.png` — 52-device count/list
- `docs/images/ui/room-editor-after-stale-binding-1440.png` / `room-editor-after-stale-error-1440.png`
- `docs/images/ui/room-editor-after-1024.png`, `room-editor-after-390-selected.png`,
  `room-editor-after-320-grid.png`, `room-editor-after-844x390.png`

## Limits / notes

- Backend/API limits stay unchanged (`0..64` components, x `-6..6`, z `-5..5`); only records
  already accepted or local drafts are shown. Stale bindings remain visible but the real API can
  still reject a save containing an unknown asset (surfaced without draft corruption).
- Undo is one level per Remove/Clear; there is no multi-step history or swap-on-collision by
  design (occupied destination is refused explicitly).
- Shared-slot layout is retained as stored; the grid displays multi-device badges and relies on
  the device list for per-record selection.
