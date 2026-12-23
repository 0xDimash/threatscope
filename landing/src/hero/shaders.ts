/** GLSL for the hero city. Everything is unlit: depth comes from face shading, edges and fog. */

const RIPPLES = /* glsl */ `
  #define RIPPLES 6
  uniform vec4 uRipple[RIPPLES];      // xz centre, age in seconds, strength
  uniform vec3 uRippleColor[RIPPLES];
  vec3 ripples(vec2 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < RIPPLES; i++) {
      float age = uRipple[i].z;
      if (age < 0.0 || age > 2.6) continue;
      float d = distance(p, uRipple[i].xy);
      float ring = exp(-pow((d - age * 11.0) / 1.5, 2.0));
      float core = exp(-d * 0.45) * 0.7;
      sum += uRippleColor[i] * (ring + core) * uRipple[i].w * pow(1.0 - age / 2.6, 1.6);
    }
    return sum;
  }
  float cityFade(vec2 p) { return 1.0 - smoothstep(30.0, 58.0, length(p - vec2(0.0, -4.0))); }
`;

export const buildingVertex = /* glsl */ `
  attribute vec3 aSize;
  attribute vec3 aInfo;   // seed, role (0 filler, 1 inventory asset, 2 district pad), slot of heat
  attribute float aHeat;
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vNormalO;
  varying vec3 vWorld;
  varying vec3 vInfo;
  varying float vHeat;
  void main() {
    vLocal = (position + vec3(0.5)) * aSize;
    vSize = aSize;
    vNormalO = normal;
    vInfo = aInfo;
    vHeat = aHeat;
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const buildingFragment = /* glsl */ `
  uniform float uTime;
  ${RIPPLES}
  varying vec3 vLocal;
  varying vec3 vSize;
  varying vec3 vNormalO;
  varying vec3 vWorld;
  varying vec3 vInfo;
  varying float vHeat;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main() {
    float top = step(0.5, vNormalO.y);
    float side = step(0.5, abs(vNormalO.x));
    vec2 uv = mix(mix(vLocal.xy, vLocal.zy, side), vLocal.xz, top);
    vec2 size = mix(mix(vSize.xy, vSize.zy, side), vSize.xz, top);
    float asset = step(0.5, vInfo.y) * (1.0 - step(1.5, vInfo.y));
    float pad = step(1.5, vInfo.y);

    vec3 cyan = vec3(0.0, 0.9, 1.0);
    vec3 blue = vec3(0.145, 0.39, 0.92);
    vec3 purple = vec3(0.545, 0.36, 0.965);

    vec3 color = mix(mix(vec3(0.020, 0.031, 0.054), vec3(0.030, 0.046, 0.078), side), vec3(0.045, 0.068, 0.112), top);
    color *= 0.55 + 0.45 * clamp(vWorld.y / 5.0, 0.0, 1.0) + top * 0.25;
    color = mix(color, color * 1.9 + vec3(0.0, 0.02, 0.035), asset);

    // Lit windows on the walls.
    vec2 cell = vec2(0.46, 0.62);
    vec2 id = floor(uv / cell);
    vec2 f = fract(uv / cell);
    float inside = step(0.26, f.x) * step(f.x, 0.74) * step(0.34, f.y) * step(f.y, 0.62);
    float r = hash(vec3(id, vInfo.x * 91.0 + side));
    float lit = step(mix(0.80, 0.52, asset), r) * inside * (1.0 - top) * (1.0 - pad);
    float flicker = 0.75 + 0.25 * sin(uTime * (0.4 + r * 1.4) + r * 40.0);
    vec3 glass = mix(blue, cyan, step(0.45, fract(r * 7.3)));
    glass = mix(glass, purple, step(0.86, fract(r * 13.7)));
    vec3 threat = mix(vec3(1.0, 0.48, 0.18), vec3(1.0, 0.20, 0.27), clamp(vHeat - 0.4, 0.0, 1.0));
    float heat = clamp(vHeat, 0.0, 1.0);
    glass = mix(glass, threat, heat);
    color += glass * lit * flicker * mix(0.42, 0.85, asset);

    // Thin edge lines, constant width on screen.
    vec2 d = min(uv, size - uv);
    vec2 w = fwidth(uv) * 1.1;
    vec2 e = 1.0 - smoothstep(vec2(0.0), w, d);
    float edge = max(e.x, e.y);
    vec3 line = mix(vec3(0.10, 0.20, 0.34), mix(cyan, vec3(0.75, 0.97, 1.0), 0.25), asset);
    line = mix(line, blue * 0.9, pad);
    line = mix(line, threat, heat);
    color += line * edge * mix(0.58, 0.95, max(asset, heat)) * (0.6 + 0.4 * top);
    color += threat * heat * (0.10 + 0.12 * top) * (0.8 + 0.2 * sin(uTime * 3.0));

    color += ripples(vWorld.xz) * (0.14 + 0.5 * edge + 0.10 * top);
    float fade = cityFade(vWorld.xz);
    gl_FragColor = vec4(mix(vec3(0.0235, 0.0314, 0.051), color, fade), 1.0);
  }
`;

export const groundVertex = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vXZ = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const groundFragment = /* glsl */ `
  ${RIPPLES}
  varying vec2 vXZ;
  float grid(vec2 p, float step_) {
    vec2 g = abs(fract(p / step_ - 0.5) - 0.5) * step_;
    vec2 w = fwidth(p) * 0.9;
    vec2 l = 1.0 - smoothstep(vec2(0.0), w, g);
    return max(l.x, l.y);
  }
  void main() {
    vec3 bg = vec3(0.0235, 0.0314, 0.051);
    float fade = cityFade(vXZ);
    vec3 color = bg + vec3(0.02, 0.06, 0.13) * grid(vXZ, 4.0) + vec3(0.02, 0.07, 0.15) * grid(vXZ, 16.0);
    color += vec3(0.0, 0.035, 0.07) * exp(-length(vXZ - vec2(0.0, 2.0)) * 0.055);
    color += ripples(vXZ) * (0.16 + 0.55 * grid(vXZ, 4.0));
    gl_FragColor = vec4(mix(bg, color, fade), 1.0);
  }
`;

export const linkVertex = /* glsl */ `
  attribute vec3 aFlow;  // distance along the route, half-width coordinate, phase
  varying vec3 vFlow;
  varying vec2 vXZ;
  void main() {
    vFlow = aFlow;
    vXZ = position.xz;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

export const linkFragment = /* glsl */ `
  uniform float uTime;
  ${RIPPLES}
  varying vec3 vFlow;
  varying vec2 vXZ;
  void main() {
    float across = 1.0 - smoothstep(0.35, 1.0, abs(vFlow.y));
    float s = fract((vFlow.x - uTime * 5.0) / 15.0 + vFlow.z);
    float packet = smoothstep(0.90, 0.985, s) * (1.0 - smoothstep(0.985, 1.0, s));
    vec3 color = vec3(0.02, 0.36, 0.56) * 0.75 + vec3(0.35, 0.95, 1.0) * packet * 1.7;
    color += ripples(vXZ) * 0.6;
    gl_FragColor = vec4(color, across * (0.55 + packet) * cityFade(vXZ));
  }
`;

export const arcVertex = /* glsl */ `
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uC;
  uniform float uRadius;
  varying float vT;
  varying vec3 vN;
  varying vec3 vView;
  vec3 bezier(float t) { float k = 1.0 - t; return k * k * uA + 2.0 * k * t * uB + t * t * uC; }
  void main() {
    // The source mesh is a unit tube: y is 0..1 along the arc, xz is the unit circle.
    float t = position.y;
    vec3 p = bezier(t);
    vec3 tangent = normalize(2.0 * (1.0 - t) * (uB - uA) + 2.0 * t * (uC - uB));
    vec3 sideways = normalize(cross(tangent, vec3(0.0, 1.0, 0.01)));
    vec3 up = cross(sideways, tangent);
    vec3 n = sideways * position.x + up * position.z;
    vT = t;
    vec4 view = viewMatrix * vec4(p + n * uRadius, 1.0);
    vN = normalize(mat3(viewMatrix) * n);
    vView = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`;

export const arcFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uHead;
  uniform float uFade;
  uniform float uSoft;
  uniform float uDash;
  varying float vT;
  varying vec3 vN;
  varying vec3 vView;
  void main() {
    if (vT > uHead) discard;
    float dash = mix(1.0, step(0.42, fract(vT * 26.0)), uDash);
    float trail = 0.42 + 0.58 * smoothstep(uHead - 0.35, uHead, vT);
    float facing = max(dot(vN, vView), 0.0);
    float body = mix(1.0, pow(facing, 2.2), uSoft);
    float alpha = trail * uFade * body * dash * mix(1.0, 0.34, uSoft);
    gl_FragColor = vec4(uColor * mix(1.25, 1.0, uSoft), alpha);
  }
`;
