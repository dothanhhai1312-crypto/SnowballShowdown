import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(1e-5));
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uTint;
  uniform float uStyle;
  uniform float uSeed;
  uniform vec3 uAuroraTint;
  uniform float uWindStrength;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uMoonDir;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float hash11(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
  }

  void main() {
    vec3 N = normalize(vWorldNormal + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    float t = uTime;

    // Snow-dusted roof / horizontal setback ledges
    float topSnow = smoothstep(0.60, 0.90, N.y);

    // World-space planar coordinates per vertical wall face (crisp floor grids at any box size)
    vec2 wallPos = abs(N.x) > abs(N.z)
      ? vec2(vWorldPos.z, vWorldPos.y)
      : vec2(vWorldPos.x, vWorldPos.y);

    // Slight building-face seed offset so opposing faces don't mirror identically
    float faceSeed = uSeed * 13.7 + (abs(N.x) > abs(N.z) ? 3.1 : 7.9) + (N.x + N.z > 0.0 ? 0.0 : 19.3);

    // Style split: 0 = dense modern glass curtain wall, 1 = taller warm Art Deco setbacks
    float isArtDeco = step(0.5, uStyle);
    vec2 cellSize = mix(vec2(2.65, 3.35), vec2(3.15, 4.45), isArtDeco);

    vec2 gridCoord = wallPos / cellSize;
    vec2 cellId = floor(gridCoord);
    vec2 cellUv = fract(gridCoord);

    // Window pane cutout (thin steel mullions for glass; thicker limestone piers for Art Deco)
    float padX = mix(0.11, 0.22, isArtDeco);
    float padYBot = mix(0.15, 0.16, isArtDeco);
    float padYTop = mix(0.12, 0.18, isArtDeco);
    float paneMask = smoothstep(padX - 0.02, padX + 0.02, cellUv.x)
      * smoothstep(1.0 - padX + 0.02, 1.0 - padX - 0.02, cellUv.x)
      * smoothstep(padYBot - 0.02, padYBot + 0.02, cellUv.y)
      * smoothstep(1.0 - padYTop + 0.02, 1.0 - padYTop - 0.02, cellUv.y);

    // Don't draw windows on ground-level lobby plinth base directly below 2.5m
    float aboveBase = smoothstep(2.0, 3.2, vWorldPos.y);
    float wallSideMask = 1.0 - topSnow;
    paneMask *= aboveBase * wallSideMask;

    // Subtle per-floor spandrel band variation
    float floorRand = hash11(cellId.y + faceSeed);
    float winRand = hash21(cellId + vec2(faceSeed, faceSeed * 0.37));
    float winRand2 = hash21(cellId * 1.37 + vec2(17.3, faceSeed * 0.61));

    // Occupancy threshold: glass towers denser & brighter, Art Deco warmer & selective
    float litProb = mix(0.46, 0.60, isArtDeco) + (floorRand - 0.5) * 0.26;
    // Slight ground-lobby warmth
    float isLit = step(litProb, winRand);
    // Gentle twinkling occupancy pulse (alive midnight Manhattan, zero strobe)
    float twinkle = 0.86 + 0.14 * sin(t * (0.45 + winRand2 * 1.35) + winRand * 62.83);
    float slowSwitch = smoothstep(0.06, 0.18, sin(t * 0.06 + winRand * 31.4) * 0.5 + 0.5);
    float litStrength = isLit * twinkle * mix(0.75, 1.0, slowSwitch);

    // Warm apartment/office interior palette vs occasional cool cyan TV/monitor pane
    vec3 warmAmber = vec3(1.00, 0.72, 0.34);
    vec3 cozyPeach = vec3(1.00, 0.58, 0.28);
    vec3 ivoryOffice = vec3(1.00, 0.88, 0.68);
    vec3 coolScreen = vec3(0.44, 0.78, 1.00);

    vec3 winColor = mix(warmAmber, ivoryOffice, smoothstep(0.25, 0.85, winRand2));
    winColor = mix(winColor, cozyPeach, smoothstep(0.72, 0.96, winRand2) * 0.6);
    float coolChance = mix(0.18, 0.05, isArtDeco);
    winColor = mix(winColor, coolScreen, step(1.0 - coolChance, winRand2) * 0.82);

    // Interior vertical shade / blinds silhouette inside lit windows
    float blindLine = smoothstep(0.58, 0.82, winRand2) * 0.38 + 0.22;
    float interiorGrad = mix(0.68, 1.16, smoothstep(padYBot, 1.0 - padYTop, cellUv.y));
    float blindShade = mix(1.0, 0.52, step(1.0 - blindLine, cellUv.y));
    vec3 litPane = winColor * interiorGrad * blindShade * litStrength;

    // Subtle Art Deco vertical pier shadow & warm golden setback uplighting
    float decoPier = isArtDeco * smoothstep(0.18, 0.02, min(cellUv.x, 1.0 - cellUv.x)) * 0.16;
    float decoUplight = isArtDeco * smoothstep(0.0, 0.28, fract(vWorldPos.y / 18.0)) * (1.0 - smoothstep(0.28, 0.9, fract(vWorldPos.y / 18.0)));

    // Nocturnal facade base lighting (moonlight + cozy dark sky hemisphere)
    vec3 moonDir = normalize(uMoonDir);
    float moonDiff = clamp((dot(N, moonDir) + 0.35) / 1.35, 0.0, 1.0);
    float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 baseLighting = mix(vec3(0.09, 0.13, 0.24), vec3(0.22, 0.32, 0.52), hemi)
      + vec3(0.22, 0.34, 0.56) * moonDiff * 0.52;

    // Subtle icy aurora + skylight Fresnel glass reflection
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.0);
    float reflStrength = mix(0.58, 0.20, isArtDeco);
    float skyRipple = 0.65 + 0.35 * sin(vWorldPos.y * 0.08 + vWorldPos.x * 0.05 + t * (0.35 + uWindStrength * 0.4));
    vec3 auroraRefl = mix(vec3(0.14, 0.32, 0.58), uAuroraTint, 0.48 * skyRipple) * fresnel * reflStrength;
    // Glass dark unlit panes still catch shimmering sky & aurora sheen
    vec3 unlitGlassRefl = mix(vec3(0.06, 0.13, 0.25), uAuroraTint * 0.55, clamp(fresnel * 1.15 + 0.18 * skyRipple, 0.0, 1.0)) * (1.0 - isArtDeco * 0.65);

    vec3 facadeCol = uTint * (baseLighting + decoPier * vec3(0.08, 0.10, 0.16));
    facadeCol += vec3(0.32, 0.22, 0.10) * decoUplight * 0.28 * wallSideMask;

    // Compose glass reflection & glowing interior windows (modest HDR 1.1..1.45 for crisp clean bloom)
    vec3 paneComposite = mix(unlitGlassRefl, litPane * mix(1.18, 1.32, isArtDeco), clamp(litStrength * 1.25, 0.0, 1.0));
    facadeCol = mix(facadeCol, paneComposite, paneMask);
    facadeCol += auroraRefl * (0.45 + 0.55 * paneMask) * wallSideMask;

    // Subtle ground-level warm streetlamp bounce rising softly up lower floors
    float streetBounce = (1.0 - smoothstep(0.0, 18.0, vWorldPos.y)) * wallSideMask;
    facadeCol += vec3(0.28, 0.17, 0.07) * streetBounce * 0.38;

    // Soft nocturnal snow blanket dusting top ledges & roofs
    vec3 roofSnow = vec3(0.36, 0.48, 0.72) * (0.65 + 0.45 * moonDiff);
    vec3 color = mix(facadeCol, roofSnow, topSnow);

    // Subtle crisp icy rim silhouette near skyline roofs
    float topEdgeGlow = smoothstep(0.55, 0.98, fresnel) * smoothstep(20.0, 65.0, vWorldPos.y);
    color += uAuroraTint * topEdgeGlow * 0.18;

    // Exponential-squared blizzard fog matching #0a1528
    float fogDist = length(cameraPosition - vWorldPos);
    float fd = fogDist * uFogDensity;
    float fogFactor = 1.0 - exp(-(fd * fd));
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

    // Keep HDR peaks modest so skyline bloom stays rich and never washes out
    gl_FragColor = vec4(clamp(color, vec3(0.0), vec3(1.55)), 1.0);
  }
`;

function toNumericSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed;
  const s = String(seed ?? 0);
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 997) / 100;
}

/**
 * Creates a procedural nocturnal NYC skyscraper facade ShaderMaterial with crisp world-space
 * window grids, aurora Fresnel glass reflection, snow-dusted ledges, and exponential-squared fog.
 * @param {{ style?: 'glass'|'artdeco', tint?: number|string|THREE.Color, seed?: number|string }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createSkyscraperWindowMaterial({
  style = 'glass',
  tint = 0x1a2a44,
  seed = 0
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(tint) },
      uStyle: { value: style === 'artdeco' ? 1.0 : 0.0 },
      uSeed: { value: toNumericSeed(seed) },
      uAuroraTint: { value: new THREE.Color(0x3ce6c6) },
      uWindStrength: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a1528) },
      uFogDensity: { value: 0.0092 },
      uMoonDir: { value: new THREE.Vector3(-0.42, 0.48, -0.77).normalize() }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER
  });
}

/**
 * Updates animated time, optional aurora reflection tint, and wind shimmer for skyscraper windows.
 * @param {THREE.ShaderMaterial} mat
 * @param {{ time?: number, auroraTint?: number|string|THREE.Color, windStrength?: number }} [params]
 */
export function updateSkyscraperWindowUniforms(
  mat,
  { time = 0, auroraTint, windStrength = 0 } = {}
) {
  if (!mat || !mat.uniforms) return;
  const u = mat.uniforms;
  u.uTime.value = time;
  u.uWindStrength.value = THREE.MathUtils.clamp(windStrength, 0, 1);
  if (auroraTint !== undefined) {
    u.uAuroraTint.value.set(auroraTint);
  }
}
