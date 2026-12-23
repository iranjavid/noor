/** World-sized round stars. Distant ones keep a readable minimum size, so no name ever disappears. */
export const starVertex = `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aIndex;
  uniform float uSelected;
  uniform float uTime;
  uniform float uFocal;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vSelected;
  varying float vPower;
  varying float vFlare;
  void main() {
    vColor = aColor;
    vSelected = abs(aIndex - uSelected) < 0.5 ? 1.0 : 0.0;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    float depth = max(0.05, -view.z);
    float bright = smoothstep(0.32, 0.42, aSize);
    vFlare = max(bright, vSelected);
    float size = aSize * uFocal / depth * (1.0 + bright * 0.7 + vSelected * 1.2);
    gl_PointSize = clamp(size, 3.2 * uPixelRatio, 58.0 * uPixelRatio * (1.0 + vSelected));
    float twinkle = 0.88 + 0.12 * sin(uTime * (0.5 + aPhase * 1.4) + aPhase * 60.0);
    vPower = twinkle * mix(smoothstep(0.1, 0.9, depth), 1.0, vSelected) * (1.15 + vSelected * 0.6);
  }
`;

export const starFragment = `
  varying vec3 vColor;
  varying float vSelected;
  varying float vPower;
  varying float vFlare;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float d = length(p);
    if (d > 1.0) discard;
    // Flared stars use a smaller disc inside a larger sprite, leaving room for the rays.
    float r = d * (1.0 + vFlare * 0.7);
    float edge = 1.0 - smoothstep(0.6, 1.0, d);
    float core = 1.0 - smoothstep(0.1, 0.44, r);
    float halo = exp(-r * r * 4.6) * edge;
    vec2 q = abs(p);
    float rays = (exp(-q.x * 26.0) * exp(-q.y * 3.2) + exp(-q.y * 26.0) * exp(-q.x * 3.2)) * edge * vFlare;
    vec3 tint = mix(vColor, vec3(1.0, 0.72, 0.34), vSelected);
    vec3 light = mix(tint, vec3(1.0, 0.98, 0.95), 0.74) * core + tint * halo * 0.62 + mix(tint, vec3(1.0), 0.4) * rays * 0.55;
    gl_FragColor = vec4(light * vPower, 1.0);
  }
`;

/** Star dust, sized in screen pixels and fading out before the camera reaches it. */
export const dustVertex = `
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying vec3 vColor;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = aSize * uPixelRatio;
    vColor = aColor * smoothstep(5.0, 17.0, -view.z);
  }
`;

export const dustFragment = `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(vColor * (1.0 - smoothstep(0.35, 1.0, d)), 1.0);
  }
`;

export const glowVertex = `
  attribute vec3 aCenter;
  attribute vec3 aColor;
  attribute float aRadius;
  varying vec3 vColor;
  varying vec2 vPlane;
  void main() {
    vPlane = position.xy;
    vec4 view = modelViewMatrix * vec4(aCenter, 1.0);
    vColor = aColor * smoothstep(aRadius * 0.3, aRadius * 2.4, -view.z);
    view.xy += position.xy * aRadius;
    gl_Position = projectionMatrix * view;
  }
`;

export const glowFragment = `
  varying vec3 vColor;
  varying vec2 vPlane;
  void main() {
    float d = dot(vPlane, vPlane);
    float rim = 1.0 - min(d, 1.0);
    gl_FragColor = vec4(vColor * exp(-d * 2.0) * rim * rim * 0.058, 1.0);
  }
`;

/** Shows the gas painted once by diskFragment; costs a single texture read per pixel. */
export const sheetVertex = `
  varying vec2 vUv;
  varying float vNear;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNear = -view.z;
    gl_Position = projectionMatrix * view;
  }
`;

export const sheetFragment = `
  uniform sampler2D uGas;
  varying vec2 vUv;
  varying float vNear;
  void main() {
    gl_FragColor = vec4(texture2D(uGas, vUv).rgb * smoothstep(0.3, 5.0, vNear), 1.0);
  }
`;

/** Lays the low-resolution clouds under the stars. */
export const cloudFragment = `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  void main() {
    gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0);
  }
`;

export const diskVertex = `
  varying vec2 vPlace;
  void main() {
    vPlace = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Gas along the two arms: noise is sampled in unwound spiral space, so filaments follow the curve. */
export const diskFragment = `
  varying vec2 vPlace;
  float hash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float sum = 0.0;
    float gain = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += gain * noise(p);
      p = p * 2.07 + 11.3;
      gain *= 0.5;
    }
    return sum;
  }
  vec3 ramp(float r) {
    vec3 c = mix(vec3(1.0, 0.8, 0.5), vec3(1.0, 0.5, 0.15), smoothstep(0.0, 2.0, r));
    c = mix(c, vec3(1.0, 0.15, 0.4), smoothstep(1.8, 4.0, r));
    c = mix(c, vec3(0.45, 0.11, 0.9), smoothstep(4.0, 6.8, r));
    c = mix(c, vec3(0.13, 0.14, 0.95), smoothstep(6.6, 9.6, r));
    return mix(c, vec3(0.04, 0.24, 1.0), smoothstep(9.4, 12.5, r));
  }
  void main() {
    vec2 p = vec2(vPlace.x, vPlace.y / 0.74);
    float r = length(p);
    if (r > 19.0) discard;
    float turn = atan(p.y, p.x) - 4.5 * log(max(r, 0.35));
    vec3 q = vec3(cos(turn) * 1.7, sin(turn) * 1.7, log(max(r, 0.35)) * 3.4);
    float warp = fbm(q * 1.3 + 4.0);
    float cloud = fbm(q * 2.1 + warp * 1.5);
    float fine = fbm(q * vec3(6.5, 6.5, 4.0) + warp * 2.0);
    float arm = pow(abs(cos(turn + (warp - 0.47) * 0.9)), 5.0);
    float filament = pow(max(0.0, 1.0 - abs(cloud - 0.48) * 6.0), 2.5);
    float lane = smoothstep(0.5, 0.68, fine) * smoothstep(0.36, 0.56, cloud);
    float fade = smoothstep(0.4, 2.2, r) * (1.0 - smoothstep(9.0, 17.5, r));
    float light = arm * (0.07 + smoothstep(0.3, 0.7, cloud) * 0.32 + filament * 0.2) * (0.55 + fine * 0.95);
    light *= 1.0 - lane * 0.6;
    light += smoothstep(0.42, 0.75, cloud) * 0.018;
    gl_FragColor = vec4(ramp(r) * light * fade, 1.0);
  }
`;

export const screenVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Film finish: lens fringe, filmic shoulder, vignette, fade and dithering grain. */
export const finishFragment = `
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform float uFade;
  uniform float uExposure;
  varying vec2 vUv;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  vec3 toSrgb(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  void main() {
    vec2 offset = vUv - 0.5;
    float edge = dot(offset, offset);
    vec2 fringe = offset * edge * 0.006;
    vec3 light = vec3(
      texture2D(tDiffuse, vUv - fringe).r,
      texture2D(tDiffuse, vUv).g,
      texture2D(tDiffuse, vUv + fringe).b
    ) * uExposure;
    float peak = max(light.r, max(light.g, light.b));
    light = mix(light, vec3(peak), smoothstep(1.2, 7.0, peak) * 0.75);
    vec3 color = 1.0 - exp(-light);
    color *= 1.0 - smoothstep(0.16, 0.62, edge) * 0.55;
    color = toSrgb(color * uFade);
    color += (hash(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.018;
    gl_FragColor = vec4(color, 1.0);
  }
`;
