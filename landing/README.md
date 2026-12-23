# ThreatScope landing page

Static site for https://threatscope.dpdns.org. Vite, TypeScript and Three.js, separate from the
platform in `frontend/`. It makes no API calls.

```bash
npm install
npm run dev        # http://localhost:5180
npm run build      # typecheck, then dist/
```

- `src/data.ts` reads the recorded scenario and the inventory from `frontend/src/ui/demoScenario.json`
  and `data/assets.json`, so build it from a full checkout.
- `src/hero/` is the 3D city. It loads after the page is idle; `poster*.webp` shows until then, and
  stays when WebGL is missing or reduced motion is on.
- `src/captures/` holds real captures of the public app (`?replay=demo&at=<seconds>`), named by the
  replay second they show. The `-crop` files are crops of the same captures for small screens.
- The parts visitors can use: `src/room.ts` (attack or move a device), `src/risk.ts` (the platform's
  own risk formula), `src/mitre.ts`, `src/analysis.ts`, `src/flow.ts` (a log through the pipeline),
  `src/lanes.ts` (timeline) and `src/challenge.ts` (log or map). The constants in `risk.ts` copy
  `backend/app/services/risk.py` and `backend/app/ingest/base.py`; the samples in `flow.ts` are real
  parser output for `backend/tests/fixtures`. Change them together.
- Old app links (`#/space…` or `?replay=`) are forwarded to the app by the script at the top of
  `index.html`.
- Fixed-name files go in `public/`. `/assets/` is cached for a year, so only hashed files belong there.

Fonts: Geist and Geist Mono (SIL OFL, `src/fonts/OFL.txt`). Technology logos: Simple Icons (CC0);
they are trademarks of their owners.
