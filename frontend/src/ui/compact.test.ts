/**
 * Guards the compact-layout breakpoint wiring. The CSS repeats COMPACT_QUERY in media queries, so
 * a stale 768/769 boundary would split the JS mode (compact under 900 px) from the layout.
 * Run from `frontend/`: npm test
 */
import { COMPACT_QUERY } from './compact';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const EXPECTED = '(max-width: 899px), (max-height: 500px) and (max-width: 950px)';
check('COMPACT_QUERY switches to compact below 900 px', COMPACT_QUERY === EXPECTED);

// Node test script only; declared locally because the app tsconfig intentionally ships no Node types.
type Fs = {
  readdirSync(path: string): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
  statSync(path: string): { isDirectory(): boolean };
};
const fs = (await import('node:' + 'fs')) as Fs;
const path = (await import('node:' + 'path')) as { join(...parts: string[]): string };
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();

function walk(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((name: string) => {
    const entry = path.join(dir, name);
    return fs.statSync(entry).isDirectory() ? walk(entry) : [entry];
  });
}

const sources = walk(path.join(cwd, 'src')).filter((file: string) => /\.(css|ts)$/.test(file) && !file.endsWith('.test.ts'));
const stale = sources.filter((file: string) => /(max-width:\s*768px|min-width:\s*769px)/.test(fs.readFileSync(file, 'utf8')));
check('no source still uses the old 768/769 compact boundary', stale.length === 0);
if (stale.length > 0) console.log(stale.join('\n'));

if (failures > 0) throw new Error(`${failures} compact breakpoint check(s) failed`);
console.log('all compact breakpoint checks passed');
