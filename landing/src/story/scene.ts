/**
 * An architect's model of the city, drawn for any point of the story. It holds no animation state:
 * `draw` takes a position and a clock and shows that moment, forwards or backwards.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Fog, Group,
  HemisphereLight, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
  QuadraticBezierCurve3, RGBADepthPacking, RedFormat, Scene, SphereGeometry, TubeGeometry, Vector3, WebGLRenderer,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { EVENTS, type Severity } from '../data';
import { PAGE, paintLog, type Token } from './log';
import { LANDMARKS, PINS, landmarkBlocks, landmarkIndex, roofOf, streets, wires, wordBlocks } from './model';
import { createPlates } from './plates';
import { BEFORE, dayAt, liftAt, lockAt, nightAt, openAt, poseAt, revealAt, riseAt, smooth } from './track';

export interface Moment {
  s: number;
  clock: number;
  /** Extra camera angles from the visitor, in degrees. */
  turn: number;
  tilt: number;
}
export interface StoryScene {
  draw(moment: Moment): void;
  resize(width: number, height: number, ratio: number): void;
  /** Screen position above a building, from the last drawn frame. */
  locate(id: string): { x: number; y: number };
  pick(x: number, y: number): string | null;
  /** Current background as a CSS colour. */
  readonly sky: string;
  dispose(): void;
}

export const THREAT = 0xff3d14;
const HEAT: Record<Severity, number> = { info: 0, low: 0, medium: 0.16, high: 0.3, critical: 0.5 };
const SEGMENTS = 72;
const breathe = (): Promise<void> => new Promise((done) => setTimeout(done));

const DAY = { sun: new Color(0xfffaf2), high: new Color(0xe6eef6), low: new Color(0xc6ccd4) };
const DUSK = { sun: new Color(0xff9a5c), high: new Color(0xf3d3c4), low: new Color(0xb98f8e) };
const NIGHT = { sun: new Color(0x7f9bea), high: new Color(0x4a5f9e), low: new Color(0x1d2646) };
const TABLE = new Color(0xe3e8ed);

export async function createStoryScene(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, tokens: Token[], phone: () => boolean): Promise<StoryScene> {
  const renderer = new WebGLRenderer({ canvas, context, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const sky = new Color();
  const fog = new Fog(0, 100, 400);
  scene.background = sky;
  scene.fog = fog;
  const camera = new PerspectiveCamera(28, 1, 2, 1400);
  const sun = new DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone() ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 70, bottom: -70, near: 10, far: 320 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  const ambient = new HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(sun, sun.target, ambient);

  // ---- The page as a texture --------------------------------------------------------------------
  const page = document.createElement('canvas');
  page.width = Math.min(renderer.capabilities.maxTextureSize, phone() ? 3072 : 4096);
  page.height = Math.round((page.width * PAGE.depth) / PAGE.width);
  {
    const g = page.getContext('2d')!;
    const scale = page.width / PAGE.width;
    g.fillStyle = '#000';
    g.fillRect(0, 0, page.width, page.height);
    g.setTransform(scale, 0, 0, scale, page.width / 2, page.height / 2);
    paintLog(g, tokens, '#fff');
  }
  const pageTexture = new CanvasTexture(page);
  pageTexture.format = RedFormat;
  pageTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  pageTexture.minFilter = LinearMipmapLinearFilter;
  await breathe();

  const words = wordBlocks(tokens);

  // Soft contact shade where walls meet the board, painted small so filtering blurs it.
  const contact = document.createElement('canvas');
  contact.width = PAGE.width * 4;
  contact.height = PAGE.depth * 4;
  {
    const g = contact.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, contact.width, contact.height);
    g.setTransform(4, 0, 0, 4, contact.width / 2, contact.height / 2);
    g.shadowColor = 'rgb(0 0 0 / .9)';
    g.fillStyle = 'rgb(0 0 0 / .55)';
    for (const b of words) {
      if (!b.h) continue;
      g.shadowBlur = 2 + b.h * 1.4;
      g.fillRect(b.x, b.z - PAGE.word / 2, b.w, PAGE.word);
    }
    g.shadowBlur = 14;
    for (const b of landmarkBlocks) if (b.y < 0.01) g.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  }
  const contactTexture = new CanvasTexture(contact);
  contactTexture.minFilter = LinearFilter;

  // ---- Plaster ----------------------------------------------------------------------------------
  const shared = {
    uPage: { value: pageTexture },
    uContact: { value: contactTexture },
    uRise: { value: 0 },
    uReveal: { value: 0 },
    uNight: { value: 0 },
    uLock: { value: 0 },
    uHeat: { value: new Float32Array(LANDMARKS.length) },
    uThreat: { value: new Color(THREAT) },
    uCentre: { value: new Vector3(LANDMARKS[landmarkIndex.get('asset-municipal-dc')!].x, 0, LANDMARKS[landmarkIndex.get('asset-municipal-dc')!].z) },
  };
  /** Buildings grow out of the flat page in a wave from the middle. */
  const growVertex = /* glsl */ `
    attribute vec4 aInfo; // seed, landmark index or -1, attack line, 1 for words
    uniform float uRise;
    varying vec4 vInfo;
    varying vec3 vAt;
    varying vec3 vFace;
    varying float vUp;
    float grow(vec2 at) {
      float start = clamp(length(at) / 95.0, 0.0, 1.0) * 0.55 + aInfo.x * 0.08;
      float t = clamp((uRise - start) / 0.37, 0.0, 1.0);
      return t * t * (3.0 - 2.0 * t);
    }`;
  const growBody = /* glsl */ `
    vec3 transformed = vec3(position);
    {
      float r = grow(instanceMatrix[3].xz);
      float h = instanceMatrix[1][1];
      float base = instanceMatrix[3][1];
      float y = (base + position.y * h) * r;
      y += aInfo.w > 0.5 ? position.y * (0.02 + 0.03 * uRise) : -0.1 * (1.0 - r);
      transformed.y = (y - base) / h;
      vInfo = aInfo;
      vAt = vec3(instanceMatrix * vec4(transformed, 1.0));
      vFace = normal;
      vUp = r;
    }`;
  const patchPlaster = (shader: WebGLProgramParametersWithUniforms): void => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${growVertex}`)
      .replace('#include <begin_vertex>', growBody);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uPage;
        uniform float uReveal, uNight, uLock;
        uniform float uHeat[${LANDMARKS.length}];
        uniform vec3 uThreat, uCentre;
        varying vec4 vInfo;
        varying vec3 vAt;
        varying vec3 vFace;
        varying float vUp;
        float hash(vec3 p) { p = fract(p * vec3(.1031, .11369, .13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 glow = vec3(0.0);
        float heat = vInfo.y > -0.5 ? uHeat[int(vInfo.y + 0.5)] : 0.0;
        if (vFace.y > 0.5) {
          if (vInfo.w > 0.5) {
            float ink = texture2D(uPage, vec2(vAt.x / ${PAGE.width.toFixed(1)} + 0.5, 0.5 - vAt.z / ${PAGE.depth.toFixed(1)})).r;
            float mark = vInfo.z * uReveal;
            diffuseColor.rgb = mix(diffuseColor.rgb, uThreat, mark);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.028, 0.04, 0.06), vec3(1.0), mark), pow(ink, 0.36) * 0.95);
          }
        } else if (vFace.y > -0.5) {
          // Walls: darker towards the street, with small windows that are lit after dark.
          diffuseColor.rgb *= mix(1.0, 0.72 + 0.28 * smoothstep(0.0, 3.2, vAt.y), vUp);
          vec2 wall = vec2(abs(vFace.x) > 0.5 ? vAt.z : vAt.x, vAt.y) / vec2(0.52, 0.72);
          vec2 cell = floor(wall);
          vec2 in_ = abs(fract(wall) - 0.5);
          float sharp = 1.0 - smoothstep(0.25, 0.7, max(fwidth(wall.x), fwidth(wall.y)));
          float pane = step(in_.x, 0.26) * step(in_.y, 0.3) * vUp;
          float pick = hash(vec3(cell, vInfo.x * 91.0 + vFace.x * 3.0 + vFace.z * 7.0));
          if (vInfo.w < 0.5) diffuseColor.rgb *= 1.0 - 0.13 * mix(0.31, pane, sharp) * (1.0 - uNight);
          float wave = length(vAt.xz - uCentre.xz) / 62.0 + pick * 0.18;
          float on = step(pick, 0.46) * (1.0 - smoothstep(-0.02, 0.02, uLock * 1.25 - wave));
          glow = vec3(1.0, 0.6, 0.26) * mix(0.14, pane, sharp) * on * uNight * 1.5;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, uThreat, min(1.0, heat));
        glow = mix(glow, uThreat * (0.12 + 0.5 * uNight), min(1.0, heat));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow;');
  };
  const plaster = new MeshLambertMaterial({ color: 0xf4f6f8 });
  plaster.onBeforeCompile = patchPlaster;
  const plasterDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  plasterDepth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${growVertex}`)
      .replace('#include <begin_vertex>', growBody);
  };

  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const buildings = new InstancedMesh(box, plaster, words.length + landmarkBlocks.length);
  {
    const info = new Float32Array(buildings.count * 4);
    const m = new Matrix4();
    words.forEach((b, i) => {
      buildings.setMatrixAt(i, m.makeScale(b.w, Math.max(b.h, 0.001), PAGE.word).setPosition(b.x + b.w / 2, 0, b.z));
      info.set([b.seed, -1, b.event >= 0 ? 1 : 0, 1], i * 4);
    });
    landmarkBlocks.forEach((b, j) => {
      const i = words.length + j;
      buildings.setMatrixAt(i, m.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z));
      info.set([0.5, b.asset, 0, 0], i * 4);
    });
    box.setAttribute('aInfo', new InstancedBufferAttribute(info, 4));
  }
  buildings.customDepthMaterial = plasterDepth;
  buildings.castShadow = buildings.receiveShadow = true;
  buildings.frustumCulled = false;
  scene.add(buildings);
  await breathe();

  const boardMaterial = new MeshLambertMaterial({ color: 0xf4f6f8 });
  boardMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = vec3(modelMatrix * vec4(position, 1.0));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nuniform sampler2D uContact;\nuniform float uRise;')
      .replace('#include <color_fragment>', /* glsl */ `
        vec2 at = vec2(vAt.x / ${PAGE.width.toFixed(1)} + 0.5, 0.5 - vAt.z / ${PAGE.depth.toFixed(1)});
        if (vAt.y > -0.01 && at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0)
          diffuseColor.rgb *= mix(1.0, 0.45 + 0.55 * texture2D(uContact, at).r, smoothstep(0.2, 1.0, uRise));`);
  };
  const board = new Mesh(new BoxGeometry(PAGE.width + 5, 2.4, PAGE.depth + 5).translate(0, -1.2, 0), boardMaterial);
  board.receiveShadow = board.castShadow = true;
  const table = new Mesh(new PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2).translate(0, -2.4, 0), new MeshLambertMaterial({ color: TABLE }));
  table.receiveShadow = true;
  scene.add(board, table);

  // ---- Streets ----------------------------------------------------------------------------------
  const streetMaterial = new MeshBasicMaterial({ color: 0x7c8896, transparent: true, depthWrite: false });
  {
    const at: number[] = [];
    for (const { a, b } of streets) {
      const w = 0.1;
      const [x0, x1] = [Math.min(a.x, b.x) - w, Math.max(a.x, b.x) + w];
      const [z0, z1] = [Math.min(a.z, b.z) - w, Math.max(a.z, b.z) + w];
      at.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    const lines = new Mesh(geometry, streetMaterial);
    lines.position.y = 0.09;
    scene.add(lines);
  }

  // ---- The attack: bent wire, the only colour on the board ----------------------------------------
  const threat = new MeshLambertMaterial({ color: THREAT, emissive: THREAT, emissiveIntensity: 0.25 });
  const ball = new SphereGeometry(1, 20, 14);
  const attack = new Group();
  scene.add(attack);
  const strands = wires.map((wire) => {
    const curve = new QuadraticBezierCurve3(
      new Vector3(wire.from.x, wire.from.y, wire.from.z),
      new Vector3(wire.mid.x, wire.mid.y, wire.mid.z),
      new Vector3(wire.to.x, wire.to.y, wire.to.z),
    );
    const tube = new Mesh(new TubeGeometry(curve, SEGMENTS, wire.radius, 8), threat);
    const tip = new Mesh(ball, threat);
    tube.castShadow = tip.castShadow = true;
    tube.frustumCulled = false;
    attack.add(tube, tip);
    return { wire, curve, tube, tip };
  });
  const stem = new CylinderGeometry(0.07, 0.07, 1, 6).translate(0, -0.5, 0);
  const pins = new Group();
  for (const p of PINS) {
    const head = new Mesh(ball, threat);
    head.scale.setScalar(1.1);
    head.position.set(p.x, p.y, p.z);
    const leg = new Mesh(stem, new MeshLambertMaterial({ color: 0x39424d }));
    leg.scale.y = p.y + 2.4;
    leg.position.copy(head.position);
    head.castShadow = leg.castShadow = true;
    pins.add(head, leg);
  }
  scene.add(pins);
  // Records on their way out: small sheets sliding along the outgoing wires.
  const outgoing = strands.filter((s) => s.wire.leaves);
  const SHEETS = 9;
  const sheets = new InstancedMesh(new BoxGeometry(2.1, 0.07, 1.5), new MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.22 }), outgoing.length * SHEETS);
  sheets.castShadow = true;
  sheets.frustumCulled = false;
  scene.add(sheets);

  const plates = createPlates(renderer);
  scene.add(plates.group);
  await breathe();

  // ---- Drawing ----------------------------------------------------------------------------------
  let width = 1;
  let height = 1;
  const eye = new Vector3();
  const v = new Vector3();
  const matrix = new Matrix4();
  const mixed = new Color();
  const radians = Math.PI / 180;

  function light(clock: number): void {
    const day = dayAt(clock);
    const warm = smooth(0.55, 0.92, day);
    const night = nightAt(clock);
    const moon = night > 0.5;
    ambient.color.copy(DAY.high).lerp(DUSK.high, warm).lerp(NIGHT.high, night);
    ambient.groundColor.copy(DAY.low).lerp(DUSK.low, warm).lerp(NIGHT.low, night);
    ambient.intensity = 1.38 + 0.72 * warm - 1.72 * night;
    sun.color.copy(moon ? NIGHT.sun : mixed.copy(DAY.sun).lerp(DUSK.sun, warm));
    sun.intensity = moon ? 0.62 * (night * 2 - 1) : (2.75 + 0.9 * warm) * (1 - night * 2);
    const az = (moon ? -40 : 72 - day * 150) * radians;
    const el = (moon ? 42 : 43 - 31 * day * day) * radians;
    sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(150);
    // The backdrop is the colour the table has in this light, so the table has no visible edge.
    sky.copy(ambient.color).multiplyScalar(ambient.intensity);
    sky.add(mixed.copy(sun.color).multiplyScalar(sun.intensity * Math.sin(el))).multiply(TABLE).multiplyScalar(1 / Math.PI);
    sky.setRGB(Math.min(1, sky.r), Math.min(1, sky.g), Math.min(1, sky.b));
    fog.color.copy(sky);
    shared.uNight.value = night;
    shared.uLock.value = lockAt(clock);
    threat.emissiveIntensity = 0.25 + 0.55 * night;
    streetMaterial.color.setHex(0x7c8896).lerp(mixed.setHex(0x33416e), night);
  }

  function draw({ s, clock, turn, tilt }: Moment): void {
    light(clock);
    const rise = riseAt(s);
    shared.uRise.value = rise;
    shared.uReveal.value = revealAt(s);
    streetMaterial.opacity = smooth(0.4, 1, rise) * 0.8;

    const heat = shared.uHeat.value.fill(0);
    EVENTS.forEach((e) => {
      const i = landmarkIndex.get(e.dstAsset)!;
      heat[i] = Math.min(1, heat[i] + HEAT[e.severity] * smooth(e.t - 0.15, e.t + 0.5, clock));
    });
    for (const { wire, curve, tube, tip } of strands) {
      const p = smooth(wire.at - 1.1, wire.at, clock);
      tube.visible = tip.visible = p > 0 && rise > 0.99;
      if (!tube.visible) continue;
      tube.geometry.setDrawRange(0, Math.floor(p * SEGMENTS) * 48);
      curve.getPoint(p, tip.position);
      tip.scale.setScalar(wire.radius * (p < 1 ? 3.2 : 2.4));
    }
    pins.visible = clock > BEFORE && rise > 0.99;
    let n = 0;
    for (const { wire, curve } of outgoing) {
      for (let j = 0; j < SHEETS; j++) {
        const p = (clock - wire.at) / 5 + 0.02 - j * 0.075;
        const on = p > 0.02 && p < 0.98 && rise > 0.99;
        if (on) curve.getPoint(p, v);
        matrix.makeRotationY(j * 0.7 + p * 5).scale(eye.setScalar(on ? 1 : 0)).setPosition(on ? v : eye.set(0, -50, 0));
        sheets.setMatrixAt(n++, matrix);
      }
    }
    sheets.instanceMatrix.needsUpdate = true;
    plates.update(liftAt(s), openAt(s));

    const small = phone();
    const pose = poseAt(s, small);
    const az = (pose.az + turn) * radians;
    const el = Math.min(89.9, Math.max(8, pose.el + tilt)) * radians;
    // Poses are composed for 16:10; step back on narrower landscape windows.
    const dist = pose.dist * (small ? Math.max(1, 0.5 / camera.aspect) : Math.max(1, 1.45 / camera.aspect));
    eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist);
    camera.position.set(pose.x, pose.y, pose.z).add(eye);
    camera.lookAt(pose.x, pose.y, pose.z);
    if (small) camera.setViewOffset(width, height, 0, pose.shift * height * 0.17, width, height);
    else camera.setViewOffset(width, height, -pose.shift * width * 0.15, 0, width, height);
    fog.near = dist * 1.05;
    fog.far = dist * 2.4 + 160;
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  const onScreen = (at: Vector3): { x: number; y: number } => {
    at.project(camera);
    return { x: (at.x * 0.5 + 0.5) * width, y: (-at.y * 0.5 + 0.5) * height };
  };
  const locate = (id: string): { x: number; y: number } => {
    const roof = roofOf(id);
    return onScreen(v.set(roof.x, roof.y + 1, roof.z));
  };

  await renderer.compileAsync(scene, camera);
  return {
    draw,
    resize(w, h, ratio) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    locate,
    pick(px, py) {
      let best: string | null = null;
      let near = 34;
      for (const a of LANDMARKS) {
        const top = locate(a.id);
        const foot = onScreen(v.set(a.x, 0, a.z));
        const [dx, dy] = [foot.x - top.x, foot.y - top.y];
        const t = Math.min(1, Math.max(0, ((px - top.x) * dx + (py - top.y) * dy) / (dx * dx + dy * dy || 1)));
        const gap = Math.hypot(px - top.x - t * dx, py - top.y - t * dy);
        if (gap < near) { near = gap; best = a.id; }
      }
      return best;
    },
    get sky() { return `#${sky.getHexString()}`; },
    dispose: () => renderer.dispose(),
  };
}
