# ThreatScope landing page

Static site for https://threatscope.dpdns.org. Vite, TypeScript and Three.js, separate from the
platform in `frontend/`. It makes no API calls.

```bash
npm install
npm run dev        # http://localhost:5180
npm test           # story track, log layout and translations
npm run build      # typecheck, then dist/
```

- `src/data.ts` reads the recorded scenario and the inventory from `frontend/src/ui/demoScenario.json`
  and `data/assets.json`, so build it from a full checkout.
- `src/story/` is the page: one 3D shot driven by scrolling. `track.ts` turns the scroll position into
  numbers (camera, incident clock, daylight), `log.ts` lays out the log page, `model.ts` places the
  buildings and wires, `scene.ts` draws them, `plates.ts` is the exploded log line, and `index.ts`
  connects it all to the page. The scene is a function of the scroll position and the clock, so
  scrolling back plays it backwards.
- With reduced motion the camera jumps from chapter to chapter instead of travelling. Without WebGL
  the page shows `src/stills/`. After changing the scene, run `npm run dev` and then
  `node scripts/stills.mjs` to take those pictures and the share images (`public/og*.jpg`) again.
  Building names are not in the pictures; their positions are saved in `src/stills/frames.json`.
- The page is in English (`/`), Russian (`/ru/`) and Kazakh (`/kk/`). `index.html` is the only page to
  edit: `vite.config.mjs` makes the other two from it with the text in `src/i18n/ru.ts` and `kk.ts`,
  which is keyed by the English sentence. After changing a sentence, change its key and translation in
  both files, or the build stops. Names on the buildings and text written by scripts are in
  `src/i18n/ui.ts`. Log lines stay in English in every language, as in a real log.
- On the dev server, `/?s=4.5` opens the page at that point of the story.
- `src/product/` holds the verified actual captures of the app with synthetic demo data used by
  the product section (selected captures from v0.13.0 or earlier): `tower-desktop`,
  `floor-plan-mobile`, `logs-sample`, `room-device-directory-mobile` (v0.13.0 Room devices dialog
  over a wholly fictional local Custom Synthetic Room fixture, 780×1688), `synthetic-floor` and
  `synthetic-figure`. `tower-mobile` and `network-search-mobile` are kept as approved earlier
  captures; the older map-search capture is no longer referenced by the page. `src/captures/`
  keeps earlier app captures (`?replay=demo&at=<seconds>`) untouched.
- The 13 risk points in "How one line becomes a picture" follow `backend/app/services/risk.py`.
  Change them together.
- Old app links (`#/space…` or `?replay=`) are forwarded to the app by the script at the top of
  `index.html`.
- Fixed-name files go in `public/`. `/assets/` is cached for a year, so only hashed files belong there.

Fonts: Archivo and Geist Mono, and Inter for Russian and Kazakh, because Archivo has no Cyrillic (all
SIL OFL, see `src/fonts/`).

## Optional sound

The speaker button loads `src/audio/city.mp3` on first use. This file combines an original Sound
(AudioGen) ambient recording, tactile effects and a glass chime. The music loops from 0.30 to
30.30 seconds with a two-second crossfade baked into the recording. The sound effects start at
31 seconds. Keep the offsets in `src/story/sound.ts` in sync with edits to this file.
`src/story/cues.ts` maps the scroll position and replay events to the sounds.
The soundtrack fades with the visible height of the city. Even an instant jump to the footer
leaves about two seconds of decay. Returning mid-fade keeps the loop in place. Muting or
hiding the tab silences it promptly. To check sync, scroll through the story and run the replay.
Listen for the first phishing and access events, four new destinations, data leaving and lockdown.
Each of the four explanation steps should click as its text lights up.
