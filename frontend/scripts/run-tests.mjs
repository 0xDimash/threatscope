// Runs every src/**/*.test.ts. The tests are plain scripts that exit non-zero on failure, so each
// one is bundled with esbuild (already installed with vite) and piped into node. No test framework.
// Usage, from frontend/:  npm test   or   npm test -- timelineMath
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const filter = process.argv[2];

function findTests(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return findTests(path);
    return name.endsWith('.test.ts') ? [path] : [];
  });
}

const files = findTests(join(root, 'src'))
  .map((f) => relative(root, f))
  .filter((f) => !filter || f.includes(filter))
  .sort();

if (files.length === 0) {
  console.error(filter ? `no test file matches "${filter}"` : 'no test files found');
  process.exit(1);
}

const esbuild = join(root, 'node_modules', '.bin', 'esbuild');
const failed = [];

for (const file of files) {
  const bundle = spawnSync(esbuild, [file, '--bundle', '--loader:.md=text', '--platform=node', '--format=esm', '--log-level=error'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (bundle.status !== 0) {
    console.log(`FAIL ${file} (build)\n${bundle.stderr}`);
    failed.push(file);
    continue;
  }
  const run = spawnSync(process.execPath, ['--input-type=module'], {
    cwd: root,
    input: bundle.stdout,
    encoding: 'utf8',
  });
  if (run.status === 0) {
    console.log(`ok   ${file}`);
  } else {
    console.log(`FAIL ${file}\n${run.stdout}${run.stderr}`);
    failed.push(file);
  }
}

console.log(`\n${files.length - failed.length} of ${files.length} test files passed`);
process.exit(failed.length ? 1 : 0);
