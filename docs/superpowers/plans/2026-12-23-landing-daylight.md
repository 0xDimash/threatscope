# Daylight Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the landing page with one scroll-driven 3D shot that explains ThreatScope.

**Architecture:** `track.ts` turns scroll into a story position `s`, and `s` into camera, clock, light and
city shape with pure functions. `scene.ts` draws any such state. `index.ts` connects scroll, captions,
explore controls and fallbacks.

**Tech Stack:** Vite, TypeScript, Three.js 0.169 (all already installed). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-23-landing-daylight-design.md`

## Global Constraints

- Work only in `landing/` and these two documents.
- Only the attack has colour, `#FF3D14`. Simulated data is always called simulated.
- Reduced motion, no WebGL, keyboard and 390 px phones each get the whole story.
- `npm run typecheck`, `npm test` and `npm run build` pass.

## Review Focus

- Reload in the middle of the page: the scene starts at that chapter, not at the log.
- Fast scrolling or jumping by anchor: the scene ends in the right state, no leftover wires.
- Resize or phone rotation mid-story: chapter positions are measured again.
- WebGL context missing or lost: text stays readable on a plain backdrop.
- Tab hidden or story off screen: the render loop stops.

### Task 1: Story track
**Files:** create `landing/src/story/track.ts`, `landing/src/story/track.test.ts`, `landing/scripts/run-tests.mjs`; modify `landing/package.json`
**Produces:** `storyAt(scrollY, viewport, chapters: {top,height}[]): number`, `clockAt(s): number`,
`nightAt(clock): number`, `riseAt(s): number`, `poseAt(s, phone): Pose`, `restAt(s): number`
- [ ] Tests: `s` rises with scroll and is clamped to 0..10; clock is -1 before chapter 2, 42 at 6.0, 8.6 at the end of the rewind; night is 0 at clock 20 and 1 at clock 48; the city is flat at 0 and 8.3 and standing at 2 and 9.5; poses are finite and continuous for every `s`
- [ ] Implement, run `npm test`, commit

### Task 2: Log page
**Files:** create `landing/src/story/log.ts` with `layoutLog(): {tokens, rows}` and `paintLog(ctx, scale)`; extend tests
- [ ] Tests: all 39 events are in the page; no two tokens overlap
- [ ] Implement, commit

### Task 3: Scene
**Files:** create `landing/src/story/scene.ts`, `landing/src/story/plates.ts`
**Produces:** `createStoryScene(options): Promise<StoryScene>` with `draw(state)`, `resize()`, `pick(x, y)`, `project(id)`
- [ ] Build model, wires, light, plates; look at every chapter at 1440 and 390; commit

### Task 4: Page
**Files:** rewrite `landing/index.html`, `landing/src/styles.css`, `landing/src/main.ts`, `landing/src/page.ts`; create `landing/src/story/index.ts`; delete the replaced modules
- [ ] Captions, clock strip, explore controls, end sections, fallbacks; commit

### Task 5: Check
- [ ] Each Review Focus line by hand in the browser; reduced motion; keyboard; console clean
- [ ] Update `landing/README.md`, 404 page and `og.jpg`; build; commit
