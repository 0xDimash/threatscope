import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { PAGES, translate } from './src/i18n/pages.ts';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const languages = Object.keys(PAGES);
const made = (lang) => translate(readFileSync(at('index.html'), 'utf8'), lang);

/** Serves /ru/ and /kk/, which exist only as index.html and a translation. */
/** @type {import('vite').Plugin} */
const translations = {
  name: 'translations',
  enforce: 'pre',
  resolveId: (id) => (languages.some((l) => id === at(`${l}/index.html`)) ? id : null),
  load(id) {
    const lang = languages.find((l) => id === at(`${l}/index.html`));
    if (!lang) return null;
    this.addWatchFile(at('index.html'));
    return made(lang);
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const lang = languages.find((l) => url.pathname === `/${l}/` || url.pathname === `/${l}`);
      if (!lang) return next();
      if (!url.pathname.endsWith('/')) {
        res.writeHead(302, { location: `/${lang}/${url.search}` });
        return res.end();
      }
      server.transformIndexHtml(`/${lang}/index.html`, made(lang), req.originalUrl).then(
        (html) => { res.setHeader('content-type', 'text/html'); res.end(html); },
        next,
      );
    });
  },
};

export default defineConfig({
  plugins: [translations],
  server: { port: 5180, fs: { allow: ['..'] } },
  preview: { port: 4180 },
  build: {
    target: 'es2021',
    // The 3D chunk is loaded on demand, after first paint.
    chunkSizeWarningLimit: 600,
    rollupOptions: { input: { main: 'index.html', notFound: '404.html', ...Object.fromEntries(languages.map((l) => [l, at(`${l}/index.html`)])) } },
  },
});
