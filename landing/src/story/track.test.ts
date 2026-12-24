import { BEFORE, clockAt, END, nightAt, openAt, poseAt, restAt, revealAt, riseAt, scrollAt, storyAt, storyVolume, layerCount } from './track';

const check = (ok: boolean, what: string): void => {
  if (!ok) throw new Error(what);
};
const near = (a: number, b: number, what: string): void => check(Math.abs(a - b) < 0.01, `${what}: ${a}, expected ${b}`);

// Ten chapters of 2200 px in a 1000 px window.
const chapters = Array.from({ length: 10 }, (_, i) => ({ top: i * 2200, height: 2200 }));
near(storyAt(0, 1000, chapters), 0, 'the page starts the story');
near(storyAt(-200, 1000, chapters), 0, 'overscroll at the top stays at the start');
near(storyAt(1200, 1000, chapters), 0.6, 'the hold ends when the caption starts to leave');
near(storyAt(2200, 1000, chapters), 1, 'the next chapter starts where its caption lands');
near(storyAt(1e6, 1000, chapters), END, 'scrolling past the story stays at its end');
for (let y = 0, last = -1; y < 24000; y += 50) {
  const s = storyAt(y, 1000, chapters);
  check(s >= last, `the story never moves back while scrolling down (y ${y})`);
  last = s;
}
// A chapter no taller than the window has no hold, and must not divide by zero.
for (const s of [0, 0.3, 0.6, 0.85, 1, 4.6, 5.5, 8.99, END]) {
  near(storyAt(scrollAt(s, 700, chapters), 700, chapters), s, `scrollAt finds ${s} again`);
}
check(Number.isFinite(storyAt(500, 1000, [{ top: 0, height: 1000 }, { top: 1000, height: 900 }])), 'short chapters are finite');

near(clockAt(0), BEFORE, 'no incident over the log');
near(clockAt(1.5), BEFORE, 'no incident while the city is introduced');
near(clockAt(6), 42, 'ransomware is about to start');
near(clockAt(7.6), 8.1, 'the rewind ends just after the first email');
near(clockAt(8.4), BEFORE, 'no incident while the line is explained');
check(clockAt(7.3) < clockAt(7.1), 'the rewind runs backwards');

near(nightAt(20), 0, 'day while the attacker gets in');
near(nightAt(48), 1, 'night while the city is locked');

near(riseAt(0), 0, 'the log is flat');
near(riseAt(2), 1, 'the city stands');
near(riseAt(8.3), 0, 'the city lies down for the explanation');
near(riseAt(9.3), 1, 'the city stands again to explore');
near(revealAt(0), 0, 'the attack is hidden at first');
near(revealAt(0.6), 1, 'the attack is marked before the camera tips');
near(openAt(8), 0, 'the line is whole');
near(openAt(8.6), 1, 'the line is fully apart');

near(restAt(3.1), 3.6, 'reduced motion shows the end of the chapter');
near(restAt(3.95), 4.6, 'and moves on before the next caption lands');

for (const phone of [false, true]) {
  let last = poseAt(0, phone);
  for (let s = 0; s <= END + 0.001; s += 0.005) {
    const pose = poseAt(s, phone);
    for (const [key, value] of Object.entries(pose)) {
      check(Number.isFinite(value), `${key} is finite at ${s}`);
      check(Math.abs(value - last[key as keyof typeof pose]) < 6, `${key} does not jump at ${s.toFixed(3)}`);
    }
    check(pose.el > 5 && pose.el < 90, `the camera stays above ground at ${s}`);
    last = pose;
  }
}

for (const height of [390, 844, 900]) {
  near(storyVolume(2 * height, height), 1, 'full volume in the city');
  near(storyVolume(height * 0.5, height), 0.5, 'half volume target halfway out');
  near(storyVolume(-10, height), 0, 'silent below the story');
  for (let bottom = 0; bottom < height; bottom++) {
    check(storyVolume(bottom, height) <= storyVolume(bottom + 1, height), 'continuous exit');
  }
}
for (const [s, count] of [[7.88, 0], [8, 1], [8.16, 2], [8.27, 3], [8.4, 4]]) {
  near(layerCount(s), count, 'visible explanation steps at ' + s);
}
