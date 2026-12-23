# ThreatScope landing page

Static site for https://threatscope.dpdns.org. Vite, TypeScript and Three.js, separate from the
platform in `frontend/`. It makes no API calls.

```bash
npm install
npm run dev        # http://localhost:5180
npm test           # story track and log layout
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
  `node scripts/stills.mjs` to take those pictures and `public/og.jpg` again.
- On the dev server, `/?s=4.5` opens the page at that point of the story.
- `src/captures/` holds real captures of the public app (`?replay=demo&at=<seconds>`), named by the
  replay second they show. The page uses `room-40` and its `-crop` for small screens.
- The 13 risk points in "How one line becomes a picture" follow `backend/app/services/risk.py`.
  Change them together.
- Old app links (`#/space…` or `?replay=`) are forwarded to the app by the script at the top of
  `index.html`.
- Fixed-name files go in `public/`. `/assets/` is cached for a year, so only hashed files belong there.

Fonts: Archivo and Geist Mono (SIL OFL, see `src/fonts/`).
