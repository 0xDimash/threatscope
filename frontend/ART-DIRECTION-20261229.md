# ThreatScope shell art direction — 2026-12-29

Branch `feat/threatscope-art-direction-20261229`, baseline `8dd29a9` (`main`). Scope is limited to
`frontend/src/styles/menu.css`, `shell.css`, `mobile.css`, a new `src/styles/designSystem.test.ts`
and this audit. No markup, routing, network, scene, module, backend, auth, dependency or CI files
were touched; `menu.ts`, `main.ts`, `shellHeader.ts`, `productGuide*`, `buildingPage.ts`,
`buildingDiscovery.ts`, `scene.css`, `panels.css`, `replay.css`, `timeline.css`, `whatsNew.css`,
`logImport.css`, `aiWorkspace.css` and `networkMap.css` are unchanged.

## Direction

**Warm graphite workbench.** Neutral warm-charcoal surfaces and hairline rules carry the layout;
the UI chrome no longer makes boxes for everything. Colour is reserved for meaning:

| Role | Token | Value | Where it appears |
|---|---|---|---|
| Primary action (neutral) | `--action` / `--action-ink` | `#efece3` / `#171715` | New space, Create space, Retry, inverted simulated badge |
| Keyboard focus | `--focus` | `#f3f1e9` | 2 px outline, 2 px offset on every control |
| Current / selected | `--accent` / `--accent-ink` | `#7cd9bd` / `#061b15` | Nav underline/bar, selected event bar, active replay tab underline, AI tab underline, switches |
| Synthetic provenance | `--synthetic` | `#e9b45c` | Building eyebrow/callout/stage tag, "Synthetic" nav/tool tags, dashed synthetic chip |
| Danger | `--danger` | `#ff8f7d` | Error text/borders, delete hover, vulnerable badges |
| Severity | `--sev-critical/high/medium/low/info` | `#ff6f61` `#f59e4b` `#e2c15c` `#9db4c9` `#a6a195` | Events dot/filter/timeline marks only |

`--action`, `--focus`, `--accent`, `--synthetic` and the severity tokens are all distinct values.
State is never colour alone: severity keeps shape (solid square / ring / dot) and a text label
(capitalised by CSS); connection chips keep solid / dashed / inverted shapes; synthetic chips are
dashed with words; simulated replay is an inverted cream badge; selected rows combine neutral tint
+ jade bar + `aria-current`.

Palette: `--bg-deep #0f0f0e`, `--bg #151513`, `--surface-1 #1c1c1a`, `--surface-2 #242320`,
`--surface-3 #2f2e2a`, `--border #34332f`, `--border-strong #7a756b`, `--text #f3f1e9`,
`--text-2 #c9c5ba`, `--text-3 #a6a195`. Legacy token names were kept so `aiWorkspace.css`,
`logImport.css` and the feature stylesheets keep resolving.

## Changes

1. **`72b4921` — tokens + workspace/navigation.** Warm-charcoal tokens; unboxed brand mark; flat
   sidebar rows (current = text weight + 2 px jade bar, no tile); hairline space rows without the
   repeated icon box; borderless 3-column Tools and Data-provenance sections; compact neutral-cream
   New space; on phones flat tabs with an underline bar (icons drop below 360 px so four tabs fit
   320 px), title + 44 px New space on one row with the subline beneath, full-width list rows with
   44 px edit/delete, squared status chip and footer.
2. **`dd37ca0` — header, dialogs, HUD, shell pages.** Flat top rail with underline section nav and
   text back link; dashed amber synthetic / neutral local provenance chips; dialogs on warm surface
   with hairline-separated rows, neutral cream primary buttons, jade switches, flat component list
   in the room builder; Building page without the blue callout (amber rule + tag, flat tree and
   event rows); Logs gradient removed, 6 px cards, mono labels; AI tabs flat underline instead of
   full-width filled blocks. Room HUD: warm translucent overlays, flat severity filter chips with
   shape+colour markers, severity dot colours with shape+text retained, neutral selected row +
   jade bar, neutral active replay mode + jade underline, inverted cream `SIMULATED · DEMO`,
   severity-coloured timeline marks with shapes retained, neutral secondary buttons. Desktop
   `--events-inset` positions in `panels.css`/`scene.css` untouched.
3. **Pass 3 (this commit) — QA refinements + tests/audit.** Focus ring kept inside the top rail
   (`outline-offset: -3px` on `.topbar-navitem`); AI read-only code blocks min-height 44 px;
   What's-new release `<summary>` rows 44 px in compact layout; mobile modal footer switched to
   `--ink-soft` (contrast 5.19 → 7+); new `designSystem.test.ts`; this audit.

## Measured contrast (computed from the tokens)

| Pair | Ratio | Requirement |
|---|---|---|
| `text` on `bg` / `surface-3` | 16.17 / 12.02 | 4.5 (body 7+) |
| `text-2` on `bg` / `surface-3` | 10.60 / 7.88 | 4.5 |
| `text-3` on `bg` / `surface-1` / `surface-3` | 6.85 / 6.39 / 5.16 | 4.5 |
| `action-ink` on `action` | 15.33 | 4.5 |
| `accent-ink` on `accent` | 10.65 | 4.5 |
| `focus` on `bg` / `surface-1` / `bg-deep` | 16.17 / 15.09 / 16.96 | 3 non-text |
| `accent` on `bg` / `bg-deep` / `surface-1` | 10.90 / 11.43 / 10.17 | 3 non-text |
| `border-strong` on `surface-1` / `bg` / `bg-deep` | 3.73 / 3.99 / 4.19 | 3 non-text |
| `danger` on `surface-1` | 7.70 | 4.5 |
| `synthetic` on `surface-1` / `bg` | 9.06 / 9.71 | 4.5 |
| `sev-critical/high/medium/low/info` on `surface-1` | 6.26 / 8.03 / 9.77 / 7.97 / 5.79 | 3 non-text |
| Synthetic chip text `#f0c97e` on effective `#1c1810` | 11.25 | 4.5 |

Rendered-DOM audit (`audit.mjs`) sampled 2,124 visible text nodes across 31 views/states: lowest
observed rendered text contrast **6.10:1** (`bld-view-meta` "3 floors", 10 px mono on
`surface-2`), **0** text samples below 4.5:1. `designSystem.test.ts` locks these pairs and the
structural rules.

## Verification (local only, synthetic fixture)

Environment: Vite dev server on `127.0.0.1:18911` with `VITE_API_BASE=http://127.0.0.1:18912`;
throwaway local read-only fixture server (`frontend/tmp/fixture-server.mjs`, ignored) serving
`data/assets.json`, `contract/events.sample.json` and three synthetic rooms over GET + passive
`/ws/events`; every write method returns HTTP 405. No production API, real user logs, credentials
or external uploads. Headless Chrome via CDP helper (`frontend/tmp/cdp.mjs`). Local processes were
stopped at the end; `frontend/tmp/` and `dist/` are ignored and uncommitted.

- `npm run test` — **30 of 30 test files passed** (new `src/styles/designSystem.test.ts`).
- `npm run typecheck` — clean.
- `npm run build` — clean; only the pre-existing Vite chunk-size warning.
- `git diff --check` — clean.
- Visual audit `node tmp/audit.mjs after` — **127/127 checks passed**, 0 console errors beyond the
  fixture's expected `GET /api/demo/feed` 404:
  - Routes & states at 1440×900, 1024×768, 390×844, 320×700, 844×390: Workspace, Room (live rows,
    selected card, Demo replay), Building (synthetic), Logs (local), AI (local), Settings, New
    space, unknown-route fallback. All modules are present in this branch and mounted.
  - Contrast: 31 rendered views, minimum 6.10:1, 0 failures.
  - Compact tap targets ≥ 44 px for every visible control at 390, 320 and 844×390 (workspace,
    dialogs, Building, Logs, AI, Room live/events/card/replay/landscape). Exceptions documented
    below: room-builder grid cells and visually hidden checkbox inputs (wrapped by 56 px rows).
  - No horizontal overflow (`documentElement`, `#menu`, `#page`, `.modal`) at every view; 390/320
    topbars show back, title, provenance and Settings without overlap; 1024 room topbar clears.
  - Dialog keyboard path: Enter opens New space/Settings with focus inside, 40×Tab and 8×Shift+Tab
    never leave the dialog, Escape closes and returns focus to the opener; switch focus ring is
    2 px solid.
  - Workspace keyboard path: ≥ 8 tab stops, every stop renders a 2 px solid cream focus outline.
  - Layout semantics: room canvas width = 1440 − 350 (`--events-inset`), panel at right; 844×390
    rail/panel/scene are separate grid columns; Building custom/room view rows selectable.
  - Reduced motion: transitions 0 s and animations `none` on workspace rows/buttons/dialog and on
    room events/replay/panel/timeline/connection glyph.
  - Read-only: all observed API requests were `GET` (assets, spaces, state, risk, vulnerabilities,
    events via WS); no POST/PUT/PATCH/DELETE; fixture rejected 0 writes.
- Offline run (fixture stopped, `tmp/offline.mjs`): workspace falls back to the mock room;
  `OFFLINE · MOCK` stays an inverted cream chip; room shows "NO BACKEND STATE", non-blocking
  banner with cream Retry, "No events shown. The API is offline." and `LIVE · OFFLINE` badge;
  0 unexpected console errors.
- Figure/print mode (`tmp/extras.mjs`): panels return to white, all severity dots and timeline
  marks are black/grey monochrome, selected row light with black bar; toggled back off cleanly.
- Network map dialog opened from Room (monochrome, unchanged module stylesheet) — no console
  errors.
- Production bundle preview (`vite preview` on `127.0.0.1:18913`, `tmp/preview-check.mjs`):
  AI tab computed style transparent + jade inset underline 0 px radius at 1440 and 390 (44 px
  tall); Logs card `background-image: none`, `#1c1c1a`, 6 px radius; room panel
  `rgba(20,20,18,0.97)`, canvas width 1090; workspace 3 rows, cream New space, no overflow; 390
  room events sheet and dock underline correct.

## Screenshots (local, ignored: `frontend/tmp/art-direction/`)

Baseline set (`before2-*`) was captured from the exact `8dd29a9` stylesheets with the same local
fixture (3 spaces, live event rows); the `after-*` set is the final branch state.

| View | Before | After |
|---|---|---|
| Workspace 1440 | `before2-1440-workspace.png` | `after-1440-workspace.png` |
| Workspace 1024 | `before2-1024-workspace.png` | `after-1024-workspace.png` |
| Workspace 390 | `before2-390-workspace.png` | `after-390-workspace.png`, `after-390-workspace-full.png` |
| Workspace 320 | `before2-320-workspace.png` | `after-320-workspace.png` |
| Workspace 844×390 | `before2-844x390-workspace.png` | `after-844x390-workspace.png` |
| Room live/events 1440 | `before2-1440-room-events.png` | `after-1440-room-events.png` |
| Room replay 1440 | `before2-1440-room-replay.png` | `after-1440-room-replay.png` |
| Room 1024 | `before2-1024-room.png` | `after-1024-room.png` |
| Room 390 / 320 | `before2-390-room.png`, `before2-320-room.png` | `after-390-room.png`, `after-320-room.png` |
| Room events 390 / 844×390 | `before2-390-room-events.png`, `before2-844x390-room-events.png` | `after-390-room-events.png`, `after-844x390-room-events.png` |
| Room replay 390 | `before2-390-room-replay.png` | `after-390-room-replay.png` |
| Building 1440 / 1024 / 390 / 844×390 | `before2-1440-building.png`, `before2-1024-building.png`, `before2-390-building.png`, `before2-844x390-building.png` | `after-1440-building.png`, `after-1024-building.png`, `after-390-building.png`, `after-844x390-building.png` |
| Logs 1440 / 1024 / 390 / 320 | `before2-1440-logs.png`, `before2-1024-logs.png`, `before2-390-logs.png`, `before2-320-logs.png` | `after-1440-logs.png`, `after-1024-logs.png`, `after-390-logs.png`, `after-320-logs.png` |
| AI 1440 / 1024 / 390 / 320 | `before2-1440-ai.png`, `before2-1024-ai.png`, `before2-390-ai.png`, `before2-320-ai.png` | `after-1440-ai.png`, `after-1024-ai.png`, `after-390-ai.png`, `after-320-ai.png` |
| Settings 1440 / 390 | `before2-1440-settings.png`, `before2-390-settings.png` | `after-1440-settings.png`, `after-390-settings.png` |
| New space 1440 / 390 / 320 | `before2-1440-new-space.png`, `before2-390-new-space.png` | `after-1440-new-space.png`, `after-390-new-space.png`, `after-320-new-space.png` |
| Extra states | — | `after-1440-room-figure.png`, `after-1440-network-map.png`, `after-offline-1440-workspace.png`, `after-offline-1440-room.png`, `after-prod-390-room-events.png` |

All captures were visually inspected; the automated report is `frontend/tmp/qa-report-after.json`
(ignored).

## Limitations / handoff notes

- **Worker stylesheets**: `logImport.css` and `aiWorkspace.css` keep `#8cc2ff` only as the
  var-fallback in `var(--accent, #8cc2ff)`; since `--accent` is defined on `:root`, the jade token
  wins and no conflict exists. Their remaining card borders, table, and copy-block internals are
  module-owned and were only touched through shell overrides (flat card background/radius, tab
  fill, min-height 44 px code blocks). `networkMap.css` keeps its own black/white dialog styling.
- **3D scene backgrounds** are rendered by scene/module code (`scene.css` / `building.ts`), not by
  these stylesheets; the room canvas clear colour stays black and Building keeps its blue-grey
  model styling.
- **Builder grid cells** in compact New space remain 36 px tall (8 columns at 320 px cannot fit
  44 px cells); they stay above the WCAG 2.2 AA 24 px minimum and are labelled. All other visible
  compact controls measured ≥ 44 px.
- **Easy mode on phones** is the existing default and hides severity filters on compact layouts;
  filter styling was audited on desktop full mode. No behaviour changed.
- **Markup unchanged, no change required.** `menu.ts` still renders decorative `.wk-room-icon`
  nodes and the `.wk-logo` wrapper; CSS hides/restyles them. If a markup pass is ever desired,
  dropping the hidden room-icon span from `spaceRow()` is optional cleanup, not needed for this
  design.
- `frontend/UX-AUDIT-20261229.md` / `PRODUCT-SHELL-20261229.md` still describe the old blue
  palette; docs owner can update them. This note records the visual wave only.
