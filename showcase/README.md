# ThreatScope showcase

A static website that presents the ThreatScope diploma project: overview, features, design case
study and technology. It is separate from the application. It does not import application code, call
the API, or take part in the project's Docker or CI setup.

## Preview and build

Needs Node 20 or newer. Run these from this folder (`showcase/`).

```bash
npm install
```

```bash
npm run dev
```

Opens on <http://localhost:5190> and reloads as you edit.

```bash
npm run build
```

Writes the finished site to `dist/`.

```bash
npm run preview
```

Serves `dist/` on <http://localhost:5191>. Use this one for a final look, because the content security
policy is only added to the built pages.

```bash
npm run check
```

Run after a build. It fails on broken links, missing media, images without alt text, unexpected
external hosts, and text that looks like a credential, an email address or a local path.

## Files

| Path | Contents |
|---|---|
| `index.html`, `features.html`, `design.html`, `technology.html` | The four pages |
| `partials/` | Shared head, header and footer |
| `src/styles.css` | All styles; colours are at the top |
| `src/home.js`, `explorer.js`, `lab.js`, `risk.js` | One small script per page |
| `src/scenario.json` | Trimmed copy of the app's recorded demo scenario |
| `public/media/` | Captures and the recording |

## Where the content comes from

- Facts were checked against `main` at `b94365a` and the pull requests open on 23 December 2026.
  The status lists, test counts and contributions need updating when the project moves on.
- Captures come from that commit, running locally with a throwaway database and synthetic events. The
  city image is `docs/images/city-model.png`.
- The arc values in `src/lab.js` copy `frontend/src/viz/roomArcs.ts`, and the calculator in
  `src/risk.js` copies `backend/app/services/risk.py`. If either changes, change it here too.
- Frame rates are quoted from `docs/scene.md`.
- The typeface is Archivo, under the SIL Open Font License (`src/fonts/OFL.txt`).

## Before publishing

The build uses relative paths, so `dist/` works at a domain root or in a subfolder. Social previews
need an absolute image address: once the domain is known, set `og:image` in `index.html` to the full URL.
