import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const PAGES = ['index', 'features', 'design', 'technology'];
const partial = (name) => readFileSync(resolve(__dirname, 'partials', `${name}.html`), 'utf8');

/** Everything is served from the site itself, so the policy can stay strict. */
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'";

/** Shared head, header and footer, plus the CSP tag (build only: the dev server injects inline styles). */
function shell() {
  let building = false;
  return {
    name: 'showcase-shell',
    configResolved(config) {
      building = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const page = ctx.path.replace(/^\//, '').replace(/\.html$/, '') || 'index';
        const header = partial('header').replace(`data-page="${page}"`, `data-page="${page}" aria-current="page"`);
        const csp = building ? `<meta http-equiv="Content-Security-Policy" content="${CSP}" />` : '';
        return html
          .replace('<!-- @head -->', csp + partial('head'))
          .replace('<!-- @header -->', header)
          .replace('<!-- @footer -->', partial('footer'));
      },
    },
  };
}

export default defineConfig({
  base: './', // works from a domain root or any subfolder
  plugins: [shell()],
  build: {
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: Object.fromEntries(PAGES.map((p) => [p, resolve(__dirname, `${p}.html`)])),
    },
  },
});
