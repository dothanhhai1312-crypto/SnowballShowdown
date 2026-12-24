import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position + vec3(1e-5));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uWindStrength;
  uniform vec3 uMoonDir;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uCityGlow;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = rot * p * 2.05 + vec2(11.3, 7.1);
      a *= 0.5;
    }
    return v * 1.14;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);
    float t = uTime;

    // 1. Deep nocturnal navy zenith -> twilight horizon gradient
    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
    col = mix(col, uTopColor, smoothstep(0.18, 0.86, h));

    // Warm amber Midtown Manhattan light-pollution glow rising off +Z horizon
    float southGlow = smoothstep(-0.25, 0.92, dir.z) * (1.0 - smoothstep(0.0, 0.30, h));
    col += uCityGlow * southGlow * 0.46;

    // Subtle cool cyan northern horizon sheen behind Central Park
    float northGlow = smoothstep(-0.15, 0.85, -dir.z) * (1.0 - smoothstep(0.0, 0.22, h));
    col += vec3(0.08, 0.19, 0.32) * northGlow * 0.32;

    // 2. High-altitude drifting moonlit winter clouds (kept subtle so stars & aurora shine)
    vec2 cloudUv = dir.xz / max(h + 0.22, 0.22);
    float cloudNoise = fbm(cloudUv * 1.15 + vec2(t * (0.012 + uWindStrength * 0.025), t * 0.006));
    float cloudMask = smoothstep(0.46, 0.82, cloudNoise) * smoothstep(0.03, 0.28, h) * (1.0 - smoothstep(0.68, 0.98, h));

    // 3. Dual-layer twinkling starfield (fades near horizon and behind thick clouds)
    if (h > 0.04) {
      float starVis = smoothstep(0.04, 0.26, h) * (1.0 - cloudMask * 0.72);
      vec2 sUv1 = dir.xz / (h + 0.35) * 95.0;
      vec2 cell1 = floor(sUv1);
      vec2 f1 = fract(sUv1) - 0.5;
      float r1 = hash21(cell1);
      float sPos1 = length(f1 - (vec2(hash21(cell1 + 3.1), hash21(cell1 + 7.7)) - 0.5) * 0.55);
      float star1 = step(0.968, r1) * smoothstep(0.14, 0.015, sPos1);
      float tw1 = 0.62 + 0.38 * sin(t * (2.2 + r1 * 4.5) + r1 * 62.8);

      vec2 sUv2 = dir.xz / (h + 0.28) * 165.0 + vec2(17.4, -9.2);
      vec2 cell2 = floor(sUv2);
      vec2 f2 = fract(sUv2) - 0.5;
      float r2 = hash21(cell2);
      float sPos2 = length(f2 - (vec2(hash21(cell2 + 1.9), hash21(cell2 + 5.3)) - 0.5) * 0.55);
      float star2 = step(0.974, r2) * smoothstep(0.13, 0.02, sPos2);
      float tw2 = 0.55 + 0.45 * sin(t * (3.1 + r2 * 5.2) + r2 * 91.3);

      vec3 starTint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.94, 0.80), hash21(cell1 + 11.4));
      col += starTint * (star1 * tw1 * 1.15 + star2 * tw2 * 0.65) * starVis;
    }

    // 4. Animated Aurora Borealis ribbons rippling softly overhead
    float auroraBand = smoothstep(0.10, 0.34, h) * (1.0 - smoothstep(0.58, 0.94, h));
    if (auroraBand > 0.005) {
      float az = atan(dir.x, -dir.z);
      float speed = 0.24 + uWindStrength * 0.16;

      float warp1 = fbm(vec2(az * 1.8 + t * speed * 0.18, h * 3.2 - t * 0.05));
      float wave1 = sin(az * 2.6 + warp1 * 4.6 + t * speed * 0.55);
      float ribbon1 = exp(-pow((h - (0.30 + wave1 * 0.075)) * 12.5, 2.0));
      float rays1 = 0.52 + 0.48 * noise2(vec2(az * 18.0 + warp1 * 3.0, t * 0.22 + h * 1.8));
      float curtain1 = ribbon1 * rays1 * smoothstep(-0.35, 0.65, cos(az * 0.85));

      float warp2 = fbm(vec2(az * 2.4 - t * speed * 0.14 + 4.2, h * 2.8 + t * 0.04));
      float wave2 = sin(az * 3.3 - warp2 * 4.2 - t * speed * 0.42 + 1.4);
      float ribbon2 = exp(-pow((h - (0.40 + wave2 * 0.08)) * 14.0, 2.0));
      float rays2 = 0.50 + 0.50 * noise2(vec2(az * 22.0 - warp2 * 3.4, -t * 0.18 + h * 2.1));
      float curtain2 = ribbon2 * rays2 * smoothstep(-0.5, 0.55, sin(az * 0.7 + 0.9));

      vec3 emerald = vec3(0.08, 0.88, 0.58);
      vec3 icyCyan = vec3(0.14, 0.72, 1.00);
      vec3 holidayMagenta = vec3(0.68, 0.22, 0.86);

      vec3 aCol1 = mix(emerald, icyCyan, smoothstep(0.24, 0.46, h));
      aCol1 = mix(aCol1, holidayMagenta, smoothstep(0.42, 0.60, h) * 0.62);
      vec3 aCol2 = mix(icyCyan, holidayMagenta, smoothstep(0.32, 0.54, h) * 0.72);

      float shimmer = 0.78 + 0.22 * sin(t * 0.75 + az * 1.5);
      col += (aCol1 * curtain1 * 0.46 + aCol2 * curtain2 * 0.30) * auroraBand * shimmer;
    }

    // 5. Full Winter Moon disk + soft multi-ring atmospheric ice halo
    vec3 moonDir = normalize(uMoonDir);
    float mDot = max(dot(dir, moonDir), 0.0);
    float moonDisk = smoothstep(0.99835, 0.99895, mDot);
    float moonCrater = 0.92 + 0.08 * fbm(dir.xy * 42.0 + dir.z * 28.0);
    float moonGlow = pow(mDot, 28.0) * 0.28 + pow(mDot, 160.0) * 0.68;
    float moonRingDist = abs(acos(clamp(mDot, -1.0, 1.0)) - 0.165);
    float moonIceHalo = exp(-moonRingDist * moonRingDist * 480.0) * 0.14;

    col += vec3(0.55, 0.75, 1.05) * (moonGlow + moonIceHalo) * (1.0 - cloudMask * 0.45);
    col = mix(col, vec3(1.18, 1.24, 1.38) * moonCrater, moonDisk * (1.0 - cloudMask * 0.55));

    // Composite drifting moonlit winter clouds softly over sky & stars
    vec3 cloudColor = mix(vec3(0.11, 0.18, 0.32), vec3(0.34, 0.46, 0.66), pow(mDot, 4.0) * 0.75 + southGlow * 0.45);
    col = mix(col, cloudColor, cloudMask * 0.42);

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

/**
 * Creates the custom GLSL nocturnal winter sky dome with animated Aurora Borealis,
 * twinkling dual-layer starfield, drifting clouds, and a glowing ice-halo winter moon.
 * @returns {THREE.ShaderMaterial}
 */
export function createWinterSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uWindStrength: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(-0.42, 0.48, -0.77).normalize() },
      uTopColor: { value: new THREE.Color(0x040916) },
      uMidColor: { value: new THREE.Color(0x0b1a34) },
      uHorizonColor: { value: new THREE.Color(0x1b2e4d) },
      uCityGlow: { value: new THREE.Color(0x4f322a) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });
}

/**
 * Updates animation uniforms for the winter sky shader.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, windStrength?: number, moonDir?: THREE.Vector3|{x:number,y:number,z:number} }} params
 */
export function updateWinterSkyUniforms(material, { time = 0, windStrength = 0, moonDir } = {}) {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;
  u.uTime.value = time;
  u.uWindStrength.value = THREE.MathUtils.clamp(windStrength, 0, 1);
  if (moonDir) {
    u.uMoonDir.value.set(moonDir.x, moonDir.y, moonDir.z).normalize();
  }
}
