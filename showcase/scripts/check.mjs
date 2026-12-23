/** Checks the built site: internal links and media exist, images have alt text, nothing private or third-party slipped in. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
if (!existsSync(dist)) throw new Error('Run "npm run build" first.');

const ALLOWED_HOSTS = ['app.threatscope.dpdns.org', 'github.com'];
const PRIVATE = [/bearer\s+\S+/i, /\b(token|password|secret|api[_-]?key)\s*[:=]/i, /\/Users\//, /-----BEGIN/, /[\w.+-]+@[\w-]+\.\w{2,}/, /\b192\.168\.\d+\.\d+/];
const problems = [];
const files = readdirSync(dist, { recursive: true }).map(String);
const pages = files.filter((f) => f.endsWith('.html'));

for (const file of files.filter((f) => /\.(html|js|css|svg)$/.test(f))) {
  const text = readFileSync(join(dist, file), 'utf8');
  for (const pattern of PRIVATE) if (pattern.test(text)) problems.push(`${file}: matches ${pattern}`);
}
for (const page of pages) {
  const html = readFileSync(join(dist, page), 'utf8');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) problems.push(`${page}: needs exactly one h1`);
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) if (!/\salt="[^"]+"/.test(tag)) problems.push(`${page}: image without alt text`);
  const refs = [...html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)].map((m) => m[1]);
  for (const [, set] of html.matchAll(/srcset="([^"]+)"/g)) refs.push(...set.split(',').map((s) => s.trim().split(/\s+/)[0]));
  for (const ref of refs) {
    if (/^https?:/.test(ref)) {
      if (!ALLOWED_HOSTS.includes(new URL(ref).host)) problems.push(`${page}: unexpected host in ${ref}`);
      continue;
    }
    const [path, hash] = ref.split('#');
    if (path && !existsSync(join(dist, path))) problems.push(`${page}: missing ${ref}`);
    if (hash) {
      const target = path ? readFileSync(join(dist, path), 'utf8') : html;
      if (!(path ? target.includes(`id="${hash}"`) : ids.has(hash))) problems.push(`${page}: no element for ${ref}`);
    }
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${pages.length} pages checked: links, media, alt text and private data are fine.`);
