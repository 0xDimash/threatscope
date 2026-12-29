/**
 * Thesis figure export: scene PNG, scene + HUD PNG, timeline SVG, state JSON, and figure mode.
 *
 * Everything is built from the live app — no new dependencies. The scene is rendered by the
 * scene itself (`captureFrame`), the HUD is painted on top by `domPainter`, and the files are
 * handed to the browser as downloads.
 */
import { fetchAssetRisk, fetchState } from '../data';
import type { CityScene } from '../scene/types';
import { paintDom } from './domPainter';
import { readSetting } from './settings';
import {
  assertFigureIdentity, collectFigureState, snapshotValue,
  type FigureIdentity, type FigureStateSnapshot,
} from './figureExportState';
import {
  SYNTHETIC_TIMELINE_FILE_NAME, buildSyntheticTimelineSvg, syntheticReplayMetadata,
  type SyntheticTimelineSnapshot,
} from './syntheticTimelineFigure';

/** Fixed print size: 16:9 at pixel ratio 1. */
export const PRINT_SIZE = { width: 2400, height: 1350 } as const;
/**
 * The HUD is laid out for a 1280×720 window when exporting at the fixed size, so the panels sit
 * where they would on a laptop screen whatever the real window looks like (scale 1.875).
 */
const PRINT_HUD_VIEWPORT = { width: 1280, height: 720 } as const;
const MAX_VIEWPORT_PIXEL_RATIO = 2;

export type SceneExportSize = 'viewport' | 'print';

export interface FigureDeps {
  getScene(): CityScene | null;
  getSpaceId(): string | null;
  getHudHost(): HTMLElement | null;
  getSelectedAssetId(): string | null;
  /** Replay position for the state file. Not available until the replay controls exist. */
  getReplay?(): unknown;
  /** The timeline panel's root `<svg>`, or null when there is no timeline. */
  getTimelineSvg?(): SVGSVGElement | null;
  /**
   * Snapshot of the bundled Synthetic Demo timeline, or null when not showing that exact Demo.
   * Read again at click time so a stale Demo export cannot outlive a mode change or room exit.
   */
  getSyntheticTimelineFigure?(): SyntheticTimelineSnapshot | null;
}

export interface FigureTools {
  isFigureMode(): boolean;
  setFigureMode(on: boolean): void;
  hasTimeline(): boolean;
  /** Each export resolves with the downloaded file name. */
  exportScene(options: { hud: boolean; size: SceneExportSize }): Promise<string>;
  exportTimelineSvg(): Promise<string>;
  /** True only while the bundled Synthetic Demo timeline snapshot is available. */
  hasSyntheticTimeline(): boolean;
  /** Safe standalone SVG of the bundled Synthetic Demo only; fixed file name. */
  exportSyntheticTimelineSvg(): Promise<string>;
  exportState(): Promise<string>;
}

export function figureFileName(space: string, view: string, extension: string, now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  const safeSpace = space.replace(/[^\w-]+/g, '-') || 'space';
  return `threatscope-${safeSpace}-${view}-${stamp}.${extension}`;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed.'))), 'image/png');
  });
}

/** HUD parts that are controls or debug aids, not part of a figure. */
function isChrome(element: HTMLElement): boolean {
  return element.classList.contains('feed-control') || element.classList.contains('hud-toggle');
}

/** Lays #hud out as if the window were `viewport` CSS px, runs `fn`, and puts the styles back. */
function withVirtualViewport<T>(host: HTMLElement, viewport: { width: number; height: number }, fn: () => T): T {
  const previous = host.getAttribute('style');
  // A transform makes `position: fixed` children resolve against the host instead of the window.
  host.style.cssText += `;inset:auto;top:0;left:0;right:auto;bottom:auto;width:${viewport.width}px;height:${viewport.height}px;transform:translateZ(0)`;
  try {
    return fn();
  } finally {
    if (previous === null) host.removeAttribute('style');
    else host.setAttribute('style', previous);
  }
}

const SVG_PRESENTATION = [
  'fill', 'fill-opacity', 'stroke', 'stroke-opacity', 'stroke-width', 'stroke-dasharray', 'stroke-linecap',
  'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor',
  'dominant-baseline', 'text-transform',
] as const;

/** A standalone copy of an on-screen `<svg>`: namespace, size, and styles inlined from CSS. */
export function serializeSvg(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const box = svg.getBoundingClientRect();
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (!clone.getAttribute('width')) clone.setAttribute('width', String(Math.round(box.width)));
  if (!clone.getAttribute('height')) clone.setAttribute('height', String(Math.round(box.height)));
  if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${Math.round(box.width)} ${Math.round(box.height)}`);

  const source = [svg, ...Array.from(svg.querySelectorAll('*'))];
  const target = [clone, ...Array.from(clone.querySelectorAll('*'))];
  source.forEach((original, index) => {
    const copy = target[index] as SVGElement | undefined;
    if (!copy || !(original instanceof SVGElement)) return;
    const computed = getComputedStyle(original);
    for (const property of SVG_PRESENTATION) {
      const value = computed.getPropertyValue(property);
      if (value) copy.style.setProperty(property, value);
    }
    copy.removeAttribute('class');
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}\n`;
}

export function createFigureTools(deps: FigureDeps): FigureTools {
  let figureMode = false;
  let figureModeRevision = 0;

  interface LiveCapture {
    identity: FigureIdentity;
    scene: CityScene | null;
    synthetic: SyntheticTimelineSnapshot | null;
  }

  function captureLive(): LiveCapture {
    const scene = deps.getScene();
    const synthetic = deps.getSyntheticTimelineFigure?.() ?? null;
    const activeReplay = document.querySelector<HTMLElement>('.replay-mode[aria-pressed="true"]');
    const identity: FigureIdentity = {
      route: document.body.dataset.route ?? null,
      scene,
      spaceId: deps.getSpaceId(),
      selectedAssetId: deps.getSelectedAssetId(),
      figureMode,
      figureModeRevision,
      replayMode: activeReplay?.dataset.mode ?? null,
      syntheticSource: synthetic?.source === 'demo' ? 'demo' : null,
    };
    return { identity, scene, synthetic };
  }

  function assertLive(identity: FigureIdentity): void {
    assertFigureIdentity(identity, captureLive().identity);
  }

  function applyFigureMode(): void {
    document.body.classList.toggle('figure-mode', figureMode);
    deps.getScene()?.setFigureMode?.(figureMode);
  }

  return {
    isFigureMode: () => figureMode,
    setFigureMode(on: boolean): void {
      if (on !== figureMode) figureModeRevision += 1;
      figureMode = on;
      applyFigureMode();
    },
    hasTimeline: () => (deps.getTimelineSvg?.() ?? null) !== null,
    hasSyntheticTimeline: () => (deps.getSyntheticTimelineFigure?.() ?? null)?.source === 'demo',

    async exportScene({ hud, size }): Promise<string> {
      const live = captureLive();
      const scene = live.scene;
      if (!scene?.captureFrame) throw new Error('Open a room first — there is no scene to export.');
      const now = new Date();
      const space = live.identity.spaceId ?? 'space';
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_VIEWPORT_PIXEL_RATIO);
      const pixels =
        size === 'print'
          ? { width: PRINT_SIZE.width, height: PRINT_SIZE.height }
          : { width: Math.round(viewport.width * ratio), height: Math.round(viewport.height * ratio) };

      // Render and copy in one synchronous run: the WebGL buffer is gone after this task.
      const frame = scene.captureFrame(pixels.width, pixels.height);
      const hudHost = deps.getHudHost();
      if (hud && hudHost) {
        const ctx = frame.getContext('2d');
        if (!ctx) throw new Error('2D canvas is not available.');
        const paint = (cssWidth: number): void =>
          paintDom(ctx, hudHost, { left: 0, top: 0, scale: pixels.width / cssWidth, skip: isChrome });
        if (size === 'print') {
          withVirtualViewport(hudHost, PRINT_HUD_VIEWPORT, () => paint(PRINT_HUD_VIEWPORT.width));
        } else {
          paint(viewport.width);
        }
      }

      assertLive(live.identity);
      const blob = await canvasToBlob(frame);
      assertLive(live.identity);
      const view = `${hud ? 'scene-hud' : 'scene'}${size === 'print' ? `-${PRINT_SIZE.width}x${PRINT_SIZE.height}` : ''}`;
      const fileName = figureFileName(space, view, 'png', now);
      downloadBlob(blob, fileName);
      return fileName;
    },

    async exportTimelineSvg(): Promise<string> {
      const live = captureLive();
      const svg = deps.getTimelineSvg?.() ?? null;
      if (!svg) throw new Error('There is no timeline to export.');
      const fileName = figureFileName(live.identity.spaceId ?? 'space', 'timeline', 'svg', new Date());
      const xml = serializeSvg(svg);
      assertLive(live.identity);
      downloadBlob(new Blob([xml], { type: 'image/svg+xml' }), fileName);
      return fileName;
    },

    async exportSyntheticTimelineSvg(): Promise<string> {
      const live = captureLive();
      const snapshot = live.synthetic;
      if (!snapshot || snapshot.source !== 'demo') {
        throw new Error('Synthetic timeline export is only available while the bundled Demo is showing.');
      }
      const svg = buildSyntheticTimelineSvg(snapshot);
      assertLive(live.identity);
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), SYNTHETIC_TIMELINE_FILE_NAME);
      return SYNTHETIC_TIMELINE_FILE_NAME;
    },

    async exportState(): Promise<string> {
      const live = captureLive();
      const scene = live.scene;
      if (!scene) throw new Error('Open a working room before exporting its state.');
      const now = new Date();
      const identity = live.identity;
      const syntheticReplay = syntheticReplayMetadata(live.synthetic);
      const snapshot: FigureStateSnapshot = {
        exportedAt: now.toISOString(),
        space: identity.spaceId ?? 'space',
        figureMode: identity.figureMode,
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          device_pixel_ratio: window.devicePixelRatio || 1,
        },
        settings: { bloom: readSetting('bloom', true), labels: readSetting('labels', true) },
        camera: snapshotValue(scene.getCameraPose?.() ?? null),
        replay: snapshotValue(deps.getReplay?.() ?? syntheticReplay),
        selectedAssetId: identity.selectedAssetId,
      };
      const payload = await collectFigureState({
        identity,
        snapshot,
        currentIdentity: () => captureLive().identity,
        fetchState: () => fetchState(),
        fetchAssetRisk: (assetId) => fetchAssetRisk(assetId),
      });
      assertLive(identity);
      const fileName = figureFileName(snapshot.space, 'state', 'json', now);
      downloadBlob(new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' }), fileName);
      return fileName;
    },
  };
}
