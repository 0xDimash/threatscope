import { EVENTS } from '../data';
import { layoutLog, PAGE } from './log';

const check = (ok: boolean, what: string): void => {
  if (!ok) throw new Error(what);
};
const { tokens, lines } = layoutLog();

check(new Set(tokens.filter((t) => t.event >= 0).map((t) => t.event)).size === EVENTS.length, 'every recorded event has a line');
check(lines > EVENTS.length * 2, 'the attack is a minority of the page');
for (const row of new Set(tokens.map((t) => t.z))) {
  const line = tokens.filter((t) => t.z === row).sort((a, b) => a.x - b.x);
  line.forEach((t, i) => {
    check(t.x >= -PAGE.width / 2 && t.x + t.w <= PAGE.width / 2, `"${t.text}" stays on the page`);
    if (i) check(line[i - 1].x + line[i - 1].w <= t.x + 1e-6, `"${line[i - 1].text}" and "${t.text}" do not overlap`);
  });
}
check(JSON.stringify(layoutLog().tokens) === JSON.stringify(tokens), 'the page is the same on every visit');
