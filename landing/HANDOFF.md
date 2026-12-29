# Landing refresh handoff — 29 December 2026

Branch: `feat/threatscope-landing-refresh-20261229` (local commits only; nothing pushed or deployed).
Scope: `landing/` only. Runtime app, backend, contracts and deployment were not touched.

## Exact changes

- **Verified product images** — `landing/src/product/` contains the only new assets, encoded locally
  with ffmpeg/libwebp from the four supplied synthetic PNG captures (the PNGs remain only in the
  ignored `tmp/landing-refresh/`):
  - `tower-desktop.webp` (1024×768, 54 kB) from `actual-tower-desktop.png`
  - `tower-mobile.webp` (390×844, 33 kB) from `actual-tower-mobile.png`
  - `logs-sample.webp` (1440×900, 47 kB) from `actual-logs-sample.png`
  - `synthetic-figure.webp` (1200×740, 29 kB) from `actual-synthetic-figure.png`
- **`landing/index.html`**
  - Corrected title/description/OG/Twitter metadata to a diploma-project workspace for simulated
    security incidents, with no live-telemetry or attack-spread claim.
  - Reframed the animated city as an explanatory story about a fictional, simulated incident;
    corrected captions, headline, intro and play label so they distinguish the story from the
    modeled app and do not claim observed causation or live telemetry.
  - Refreshed the hero entry panel to the four exact app routes with concise v0.9 labels, added a
    visible mobile `Skip story` header link and kept the keyboard skip link and in-hero overview link.
  - Replaced the stale overview/app/who/under content with a compact editorial overview, a
    restrained full-bleed dark graphite/jade **Inside the app** section using the four verified
    screenshots (lazy-loaded, sized, localised alt/captions noting the English UI), explicit
    Aster Tower/Meridian House/Logs/Room replay/AI and MCP/Synthetic timeline SVG facts, and
    real 0.9.0 → 0.6.0 release notes drawn from `CHANGELOG.md`.
- **`landing/src/styles.css`** — new editorial product layout (graphite `#151513`, surfaces
  `#0f0f0e`, jade `#7cd9bd`), responsive single-column layouts, mobile hero fit and nav fit at
  320 px, trimmed story chapter heights (2325vh → 1710vh, about 26% shorter), preserved winter
  rules, reduced-motion rules, focus treatment and anchor offsets.
- **`landing/src/i18n/ru.ts`, `kk.ts`** — full Russian and Kazakh translations for every new or
  changed sentence, alt text, caption and metadata value; `ui.ts` play label updated in all three
  languages. Translation pipeline (`index.html` canonical source, keyed dictionaries, `pages.ts`)
  unchanged.
- **`landing/src/landing.test.ts`** — updated route/statement checks for the new explicit
  synthetic/local copy, added assertions for lazy/sized/alt product images, the visible mobile
  skip link, and no unexpected external resources.
- **`landing/README.md`** — documents `src/product/` and notes that `src/captures/` is preserved.

Unchanged and verified by hash/status: `src/audio/city.mp3`, `src/stills/`, `src/captures/`,
`src/fonts/`, `public/` (including original OG images), `404.html`, `winter.ts`/`winter.test.ts`,
all story scene/track/sound/cues files, `vite.config.mjs`, and the original logo SVG.

## Verification

- `cd landing && npm test` → 7/7 test files passed.
- `cd landing && npm run typecheck` → clean.
- `cd landing && npm run build` → clean; hashed product WebP assets in `dist/`.
- Isolated local headless Chrome against the dev server and the production preview:
  **153/153 checks passed**.
  - EN/RU/KK at 1440×900, 1024×768, 390×844, 320×568, 320×844 and 844×390 landscape: no
    horizontal overflow, opening hero starts below nav and ends inside the viewport; screenshots
    reviewed in ignored `tmp/landing-refresh/shots-final/`.
  - Keyboard: first Tab reaches skip link, then brand, then Overview; skip link visible on focus;
    language menu opens with three locale links, Escape closes it, actual RU and KK links navigate
    with correct `lang`, canonical, `og:url`, `og:image` and `og:locale`.
  - Mobile visible `Skip story` link jumps to `#overview` below the fixed nav.
  - All four app links verified exact (`#/building`, `?replay=demo#/space/room`, `#/logs`, `#/ai`);
    explore strip/range enable and `Play the story` toggles to `Pause`.
  - No external network requests or console errors; product images are `loading="lazy"` and load
    when scrolled into view in the production build.
  - Slow network: meaningful hero and all four links are present before the 3D chunk arrives; the
    story later reaches live or fallback.
  - Static fallbacks: no-WebGL falls back to still pictures without errors; JS-disabled HTML keeps
    hero, four entries and all product content.
  - Reduced motion: story remains live, winter snow/garland layers present, flake/bulb/frost
    animations disabled. Date override confirms winter on 2027-01-07 and absent on 2027-01-08
    (unit test also still covers 20 Dec – 7 Jan).

## Remaining issues / notes

- Live production/deployment verification was not performed (no push/deploy authorised).
- Product screenshots are the supplied 1× captures. They are sharp at their natural and displayed
  sizes but will upscale on high-DPR displays; a future 2× capture would need new verified images.
- The animated story is still a ten-chapter scroll (trimmed to 1710vh); it is intentionally
  skippable on mobile and via the first keyboard link.
- Older `src/captures/` images are kept as approved assets but are no longer referenced by the page.
- Only headless Chrome on macOS was exercised; physical iOS/Android and Safari/Firefox were not.
  Optional audio playback was not toggled during verification to keep the existing audio untouched,
  but the audio file checksum and sound code are unchanged.
