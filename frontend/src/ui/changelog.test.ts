/**
 * Tests for the changelog parser. Plain script that exits non-zero on failure, same style as
 * replayMath.test.ts. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/ui/changelog.test.ts --bundle --platform=node --format=esm --loader:.md=text | node --input-type=module
 */
import changelogFile from '../../../CHANGELOG.md';
import { currentVersion, hasUnreleased, inlineTokens, parseChangelog } from './changelog';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}\n     got      ${a}\n     expected ${e}`);
  }
}

const SAMPLE = `# Changelog

Intro text.

## How versions work

### Releasing a version

1. Do the thing.

---

## Unreleased

Work on \`main\` since 0.3.0.

### Added

- **Timeline.** A panel under the room
  that spans two lines (#55)
- Plain item (#56)

### In review (not on \`main\` yet)

- Phone layout (#62)

---

## 0.3.0 — 2026-12-02

**Persistent spaces and replay** (sprint 3). Commit to tag: \`d7c8c7d\`.

### Fixed

- A bug is gone (#48)

## 0.1.0 — 2026-11-11

**Skeleton** (sprint 1).

### Added

- Skeleton (#9)
`;

const parsed = parseChangelog(SAMPLE);
check('sections before the first release are ignored', parsed.map((r) => r.version), [null, '0.3.0', '0.1.0']);
check('release dates', parsed.map((r) => r.date), [null, '2026-12-02', '2026-11-11']);
check('release titles', parsed.map((r) => r.title), [null, 'Persistent spaces and replay', 'Skeleton']);
check('unreleased note is the first plain paragraph', parsed[0].note, 'Work on `main` since 0.3.0.');
check('released versions carry no note', parsed[1].note, null);
check('groups keep their headings and order', parsed[0].groups.map((g) => g.heading), ['Added', 'In review (not on `main` yet)']);
check('wrapped bullet lines join into one item', parsed[0].groups[0].items, ['**Timeline.** A panel under the room that spans two lines (#55)', 'Plain item (#56)']);
check('numbered steps are not changelog items', parsed.some((r) => r.groups.some((g) => g.items.some((i) => i.includes('Do the thing')))), false);

check('current version is the newest released one', currentVersion(parsed, '0.0.0'), '0.3.0');
check('unreleased with items is reported', hasUnreleased(parsed), true);
check('unreleased without items is not', hasUnreleased(parseChangelog('## Unreleased\n\nNothing yet.\n\n## 0.1.0 — 2026-11-11\n')), false);
const emptyUnreleased = parseChangelog('## Unreleased\n\n## 0.1.0 — 2026-11-11\n');
check('fresh empty unreleased is not reported', hasUnreleased(emptyUnreleased), false);
check('fresh empty unreleased skips to latest release', currentVersion(emptyUnreleased, '0.0.0'), '0.1.0');
check('empty input falls back', currentVersion(parseChangelog(''), '0.1.0'), '0.1.0');
check('garbage input does not throw', parseChangelog('\u0000## ## ###\n- - -\n').length, 0);

check('inline: bold, code and text', inlineTokens('**Room.** Uses `scene.ts` now (#5)'), [
  { kind: 'strong', text: 'Room.' },
  { kind: 'text', text: ' Uses ' },
  { kind: 'code', text: 'scene.ts' },
  { kind: 'text', text: ' now (#5)' },
]);
check('inline: unclosed markers stay as text', inlineTokens('a **b and `c'), [{ kind: 'text', text: 'a **b and `c' }]);
check('inline: markup is never interpreted', inlineTokens('<img src=x onerror=alert(1)>'), [{ kind: 'text', text: '<img src=x onerror=alert(1)>' }]);

// The real file must parse into the shape the app relies on.
const real = parseChangelog(changelogFile);
const released = real.filter((r) => r.version !== null);
check('real changelog starts with Unreleased', real[0]?.version, null);
check('fresh unreleased is not reported by the real file', hasUnreleased(real), false);
check('real changelog has a released version', /^\d+\.\d+\.\d+$/.test(currentVersion(real, '')), true);
check('real changelog latest version', currentVersion(real, ''), '0.9.1');
check('real changelog latest title and date', [released[0]?.title, released[0]?.date], ['Reliable current-room figure downloads and Building graphics recovery', '2026-12-29']);
check('every released version has a date', released.every((r) => r.date !== null), true);
check('every released version has at least one group', released.every((r) => r.groups.length > 0), true);
check('versions are newest first', released.map((r) => r.version), [...released.map((r) => r.version as string)].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })));

if (failures > 0) {
  throw new Error(`${failures} changelog test(s) failed`);
}
console.log('all passed');
