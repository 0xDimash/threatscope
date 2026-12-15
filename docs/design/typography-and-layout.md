# Typography and layout

All type is system monospace. There is no `@font-face`, no webfont request and no font token
layer; the stacks are repeated in `frontend/src/styles/scene.css`, `menu.css` and `mobile.css`.
Sizes are CSS pixels as written in those stylesheets.

## Font stacks

| Surface | Stack | Where |
|---|---|---|
| HUD (banner, panel, detail, toggle, feed control, room label) | `'SF Mono', Consolas, Menlo, monospace` | `scene.css` 42, 84, 213, 310, 398, 422 |
| Phone dock and panels | `'SF Mono', Consolas, Menlo, monospace` (via `--mono` in the compact query) | `mobile.css` 19, 165 |
| Landing / menu | `'SF Mono', Consolas, 'JetBrains Mono', Menlo, monospace` | `menu.css` 10 |
| Top bar, settings modal | `'SF Mono', Consolas, Menlo, monospace` | `menu.css` 230, 283 |
| 3D device labels | `bold 76px "SF Mono", Consolas, monospace` painted into a 1024×192 canvas texture, then drawn as a sprite scaled 3.2×0.6 | `textures.ts` 30–43; `room.ts` 319 |

The menu stack is the only one that lists JetBrains Mono; it is a fallback, not a bundled font.
On macOS the first family (SF Mono) is expected; on Windows/Linux the render falls to Consolas,
Menlo or the generic monospace.

## Type scale

| Element | Selector | Size | Weight / tracking / case |
|---|---|---|---|
| Banner body | `.hud-banner` | 11.5 px (10 px ≤ 768) | normal |
| Threat level | `.hud-banner-level` | inherits 11.5 px | 700, `0.08em`, uppercase |
| Severity counts | `.hud-banner-counts` | inherits 11.5 px | normal, muted `#6b6f76` |
| Kill-chain chips | `.hud-kill` | 10 px (9 px ≤ 768) | `0.06em`, lowercase stage names |
| Panel title | `.hud-panel-title` | 12 px | `0.16em`, uppercase |
| Severity filters | `.hud-filter` | 10 px | `0.06em`, uppercase |
| Event type | `.hud-event-type` | 11.5 px | normal |
| Event target | `.hud-event-asset` | 10.5 px | normal, single line with ellipsis |
| Event time | `.hud-event-time` | 10 px | normal |
| Detail title | `.hud-detail-head strong` | 13 px | bold |
| Detail rows | `.hud-detail-row` | 11 px | normal |
| Tag chips | `.hud-tag` | 10 px / 16 px line-height | normal |
| Events toggle (phone) | `.hud-toggle` | 12 px base, 13 px in the dock | `0.08em`, uppercase |
| Dock buttons (phone) | `.dock-bar > button` | 13 px | normal, `0.08em`, uppercase |
| 3D label | canvas texture | 76 px in a 1024×192 texture | bold, white 10 px outline |
| Room label | `.room-label` | 11 px | `0.06em` |
| Feed control | `.feed-control` | 10 px | `0.08em`; label and unit uppercase |
| Feed buttons | `.feed-control button` | 10 px | normal |
| Top-bar button | `.topbar-btn` | 13 px (12 px ≤ 560) | normal |
| Top-bar title | `.topbar-title` | 12 px (10 px ≤ 560) | `0.16em`, uppercase |
| Wordmark | `.menu-wordmark` | `clamp(44px, 7vw, 88px)`; `clamp(30px, 9.5vw, 56px)` ≤ 900 | 700, `-0.02em` (`-0.03em` ≤ 900), line-height 1 |
| Menu status | `.menu-status` | 12 px | `0.06em` |
| Menu buttons | `.menu-new`, `.menu-settings-bottom` | 13 px | normal |
| Menu rows | `.menu-row` | 15 px | normal |
| Notice | `.menu-notice` | 13 px | normal |
| Modal title | `.modal-head h2` | 16 px | normal |
| Modal note | `.modal-note` | 12 px / 1.55 | normal |
| Settings row title | `.modal-row-text strong` | 13 px | normal |
| Settings row detail | `.modal-row-text span` | 11.5 px / 1.45 | normal |
| Section heading | `.modal-section h3` | 11 px | 600, `0.16em`, uppercase |
| Export button | `.export-btn` | 11.5 px | normal |
| Export status | `.export-status` | 11 px / 1.4 | normal |
| Modal footer | `.modal-foot` | 11 px | normal |
| Field label | `.field-label` | 11 px | `0.18em`, uppercase |
| Field input | `.field-input` | 15 px | normal |
| Option title / hint | `.option b` / `.option small` | 14 px / 12 px | 500 / normal |
| Dialog buttons | `.btn-ghost`, `.btn-solid` | 13 px | normal |
| Builder count | `.builder-count` | 11 px | `0.14em`, uppercase |
| Builder cell | `.cell` | 9 px | `0.06em` |

The 9–11 px range is deliberate instrument chrome, not body copy. If the thesis quotes this UI at
page size, quote the 2400×1350 figure exports rather than the 11 px screen typography.

## HUD composition

The canvas and HUD are fixed, full-viewport layers (`#scene`, `#hud`); the top bar and menu sit
above them.

| Layer | Element | Position / size | z-index |
|---|---|---|---|
| 3D canvas | `#scene` | `inset: 0`, 100 % × 100 % | auto |
| HUD root | `#hud` | `inset: 0`, `pointer-events: none` | auto |
| Threat banner | `.hud-banner` | `top: 58px; left: 18px; right: 360px`; padding 8×14; radius 6 | 15 |
| Event panel | `.hud-panel` | `top: 58px; right: 18px; bottom: 18px; width: 320px` | 15 |
| Detail card | `.hud-detail` | `bottom: 18px; left: 18px; width: 300px`; padding 12×14; radius 6 | 15 |
| Mobile toggle | `.hud-toggle` | `bottom: 18px; right: 18px`; hidden above 768; moves into the dock bar on the phone layout | 16 |
| Phone dock bar | `.dock-bar` | `display: contents` on desktop; bottom grid row (portrait) or 116 px left rail (landscape) on a phone | — |
| Demo feed control | `.feed-control` | `top: 100px`, horizontally centred | 16 |
| Top bar | `#topbar` | `top: 0; left/right: 0`; padding 14×18 | 20 |
| Landing | `#menu` | `inset: 0` | 20 |
| Settings backdrop | `.modal-backdrop` | `inset: 0` | 40 |

`#hud` ignores pointer events; the panel, detail card and toggle re-enable them. The banner stays
click-through.

### Desktop 1440×900

![Desktop room at 1440 by 900](../images/ui/desktop-1440-room.png)

At 1440 px the event panel occupies x = 1102…1422 (320 px wide, 18 px from the right). The banner
ends at x = 1080, leaving a 22 px gap before the panel. The detail card, when open, occupies
x = 18…318 at the bottom left. The threat banner shows the level, the five counts and the six
kill-chain stages; the kills are dropped below 1100 px and the counts below 900 px.

The screenshot is the live (dark) look. It is a 1440×900 PNG and predates the kill-chain chips
(they landed in #31, after this capture); the current live banner also renders them at this
width.

### Phone 390×844

On a phone the page is a CSS grid and every piece has its own cell, so no panel can cover the 3D
view. The 3D view is resized when a panel opens. The compact query is
`(max-width: 768px), (max-height: 500px) and (max-width: 950px)`; it matches `COMPACT_QUERY` in
`ui/compact.ts`, and `styles/mobile.css` is imported last so its rules win over the per-feature CSS.

Portrait grid areas:

```
top / banner / notice / feed / scene / card / dock / bar
```

- The **dock bar** (`.dock-bar`, `grid-area: bar`) holds the three panel buttons in fixed order
  **Replay**, **Timeline**, **Events**; each button is at least 44 px tall (`--tap: 44px`), 8 px
  apart, with the active one inverted (white background, black text). On desktop the bar is
  `display: contents` and the buttons are hidden; the panels float as before.
- **One panel is open at a time.** Replay, Timeline and Events share the `dock` cell and announce
  themselves through the `dock:open` event (`ui/dock.ts`); opening one closes the others. `Esc`
  closes the open panel (unless a dialog or text field owns the key).
- Max heights: Events and Replay `34dvh`, Timeline `42dvh` (six kill-chain rows); with an asset
  card showing (`body.has-card`), panels shrink to `28dvh` and the card to `18dvh`. The card sits
  in its own `card` cell (`26dvh` normally). Panels scroll inside their cell.
- Touch targets and secondary text are sized for a phone: minimum 44 px for buttons, inputs and
  event rows; secondary text uses `--ink-soft: #b9bdc4` on the near-black panel.
- The detail card is no longer absolutely positioned over the scene; it takes the `card` row above
  the dock and scrolls.

![Phone grid layout, one dock bar](../images/ui/phone-390-grid-dock.png)
![Phone, replay controls and asset card in dock panels](../images/ui/phone-390-grid-replay-detail.png)

The earlier bottom-sheet captures (`phone-390-room.png`, `phone-390-sheet.png`) predate this grid
layout and show the previous overlay implementation.

### Phone landscape 844×390

The compact query also matches short landscape screens (`max-height: 500px` and `max-width: 950px`).
The grid becomes three columns:

- a 116 px left **rail** (`grid-area: rail`) holding the same Replay / Timeline / Events buttons
  stacked vertically;
- the open panel in the middle column and the 3D view in the right column; with a panel open
  (`body.dock-open`), the panel column takes `calc(50vw - 116px)` so the panel and 3D view split the
  width;
- top bar, banner, notice and feed control span the full width above.

The **Easy mode** default also applies to landscape phones because `isCompact()` uses the same
query.

![Phone landscape at 844 by 390, earlier side-panel capture](../images/ui/phone-844x390-room.png)

### Easy mode

Easy mode is a class on `<body>`: `ui-easy`. It is on by default on a compact screen and off by
default on a desktop. Read `isEasy()` in `ui/uiMode.ts` (stored key `ts.settings.easy`). The
Settings switch shows the default when nothing has been chosen and stores an explicit choice as
`"true"` / `"false"`.

`styles/easy.css` hides the secondary controls with `display: none !important`:

- replay: History mode, window buttons, speed buttons, scrub slider and note;
- Events severity filters (`.hud-filters`);
- timeline attack filter (`.tl-attack`);
- the detail card's minimise button (`.hud-detail-min`).

Turning Easy mode off in Settings restores the full set without a reload; on a screen that changes
between compact and desktop, an unset choice follows the new size.

## Breakpoints

These are the media queries in the stylesheets (core HUD, menu, phone layout and per-feature CSS).
There is no `1440` and no `390` query: those numbers are the capture widths of the screenshots, not
breakpoints. The compact query in `mobile.css` is the same one as `ui/compact.ts`.

| Query | File | Effect |
|---|---|---|
| `max-width: 1100px` | `scene.css`, `replay.css`, `timeline.css` | Hide `.hud-banner-kill`; keep counts on one line; narrow replay/timeline details. |
| `max-width: 900px` | `scene.css`, `menu.css` | Hide `.hud-banner-counts`; landing becomes one column; brand border moves; settings button at 18 px. |
| `max-width: 768px`, `(max-height: 500px) and (max-width: 950px)` | `scene.css`, `mobile.css`, `panels.css`, `timeline.css`, `connection.css`, `replay.css` | Phone layout: grid page, dock bar, one open panel in its own cell, 44 px touch targets, detail card in a grid row, feed/status stacked. `mobile.css` loads last and overrides the earlier phone rules. |
| `max-height: 500px` and `max-width: 950px` | `mobile.css` | Landscape phone: 116 px button rail, panel and 3D view side by side, two-column menu. |
| `max-width: 900px` | `menu.css` | Landing becomes one column (not compact-only). |
| `max-width: 620px` | `menu.css` | Space builder becomes one column; palette wraps to rows at 46 % width. |
| `max-width: 560px` | `menu.css` | Top bar padding 10×12; buttons 8×12 at 12 px; title 10 px with `0.1em`. |
| `max-width: 430px` | `menu.css` | Hide `.topbar-title`. |
| `hover: hover` | `mobile.css` | Dock button hover border only on hover-capable devices. |
| `prefers-reduced-motion: reduce` | `panels.css`, `connection.css` | Disable panel and connection animations. |

## Shape and spacing tokens (as written)

There is no spacing scale. The recurring values are:

- **Radii:** 4 px (filter chips, feed buttons), 6 px (banner, panel, detail, menu-new,
  settings-bottom, export button), 8 px (top-bar buttons, modal rows, field input, option rows,
  dialog buttons), 10 px (modal, builder grid), 999 px (switch track).
- **Borders:** 1 px everywhere; HUD dividers are a 1 px `#1a1a1a` element.
- **HUD padding:** banner 8×14; panel head 10×12; panel list 6×0; detail 12×14; event row 8×12.
- **Panel width:** 320 px side panel, 300 px detail card, 360 px reserved on the banner's right
  (320 + 18 + 22 gap).

## What is not there

- Focus-visible styling is limited to the phone dock buttons (`.dock-bar > button:focus-visible`);
  everything else relies on the browser default. The HUD is not a keyboard-first surface.
- No responsive type scale beyond the wordmark and the compact / 560 px top-bar steps.
- Reduced motion is handled in `panels.css` and `connection.css` (`prefers-reduced-motion: reduce`);
  the focus camera animation and a few other transitions still run.
- No dark/light theme system. “Live” and “figure mode” are the two looks, and figure mode is a
  class plus a scene call, not a CSS theme.
