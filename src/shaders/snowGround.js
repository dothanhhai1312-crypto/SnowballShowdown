import * as THREE from 'three';

const MAX_GROUND_LAMPS = 8;

const VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uTrailMap;
  uniform vec2 uTrailCenter;
  uniform float uTrailSize;
  uniform float uTrailDepth;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vTrailUv;
  varying float vTrailMask;
  varying float vTrailDepth;
  varying vec3 vZoneColor;

  void main() {
    #if defined( USE_COLOR_ALPHA )
      vZoneColor = color.rgb;
    #elif defined( USE_COLOR )
      vZoneColor = color;
    #else
      vZoneColor = vec3(0.22, 0.31, 0.50);
    #endif

    vec4 worldPos = modelMatrix * vec4(position, 1.0);

    // Map world XZ around uTrailCenter into trail CanvasTexture UV (flipY = true: +Z -> v decreases)
    vec2 rel = (worldPos.xz - uTrailCenter) / max(uTrailSize, 1.0);
    vec2 trailUv = vec2(rel.x + 0.5, 0.5 - rel.y);

    // Softly fade trail influence at the edges of the sliding square to prevent seams
    float edgeDist = max(abs(rel.x), abs(rel.y));
    float trailMask = 1.0 - smoothstep(0.42, 0.495, edgeDist);

    float sampleVal = 0.0;
    if (trailMask > 0.001) {
      sampleVal = texture2D(uTrailMap, clamp(trailUv, 0.0, 1.0)).r * trailMask;
    }

    // Depress snow height along rolled tracks
    worldPos.y -= sampleVal * uTrailDepth;

    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(1e-5));
    vTrailUv = trailUv;
    vTrailMask = trailMask;
    vTrailDepth = sampleVal;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uTrailMap;
  uniform vec2 uTrailCenter;
  uniform float uTrailSize;
  uniform float uTrailDepth;
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uFogDensity;
  uniform vec3 uFogColor;
  uniform vec3 uMoonDir;
  uniform vec3 uBallPos;
  uniform float uBallRadius;

  uniform vec3 uLampPositions[8];
  uniform vec3 uLampColors[8];
  uniform int uLampCount;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vTrailUv;
  varying float vTrailMask;
  varying float vTrailDepth;
  varying vec3 vZoneColor;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.32);
    return fract(p.x * p.y);
  }

  vec3 hash23(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yzz) * p3.zyx);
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
    for (int i = 0; i < 2; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(19.2, 7.8);
      a *= 0.5;
    }
    return v * 1.333333;
  }

  void main() {
    vec2 wxz = vWorldPos.xz;
    vec3 baseN = normalize(vWorldNormal + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));

    // Recompute high-resolution trail depression and slope normal in fragment shader
    float trail = vTrailDepth;
    vec3 trailNormalOffset = vec3(0.0);
    float rimHighlight = 0.0;

    if (vTrailMask > 0.001) {
      vec2 clampedUv = clamp(vTrailUv, 0.002, 0.998);
      float tC = texture2D(uTrailMap, clampedUv).r * vTrailMask;
      float texStep = 1.0 / 256.0;
      float tL = texture2D(uTrailMap, clamp(vTrailUv - vec2(texStep, 0.0), 0.0, 1.0)).r * vTrailMask;
      float tR = texture2D(uTrailMap, clamp(vTrailUv + vec2(texStep, 0.0), 0.0, 1.0)).r * vTrailMask;
      // Note v decreases when +Z increases
      float tU = texture2D(uTrailMap, clamp(vTrailUv + vec2(0.0, texStep), 0.0, 1.0)).r * vTrailMask;
      float tD = texture2D(uTrailMap, clamp(vTrailUv - vec2(0.0, texStep), 0.0, 1.0)).r * vTrailMask;

      trail = tC;
      // Normal points into the slope of the groove
      float gradX = (tR - tL) * 4.2;
      float gradZ = (tD - tU) * 4.2;
      trailNormalOffset = vec3(gradX, 0.0, gradZ);

      // Subtle pushed-snow berm ring right at groove edges
      float avgNeighbor = (tL + tR + tU + tD) * 0.25;
      rimHighlight = clamp((avgNeighbor - tC) * 4.5, 0.0, 1.0);
    }

    // Subtle wind-swept snowdrift ripples
    float driftLarge = fbm(wxz * 0.16);
    float driftRipple = noise2(wxz * vec2(0.65, 1.35) + vec2(driftLarge * 1.4, 0.0));
    float fineSnow = noise2(wxz * 3.8);

    // Subtle blowing surface snow ribbons driven by uWindStrength
    vec2 blowUv = wxz * vec2(0.28, 0.14) - vec2(uTime * (0.9 + uWindStrength * 2.4), uTime * 0.18);
    float blowingPowder = smoothstep(0.55, 0.92, fbm(blowUv)) * (0.15 + 0.85 * uWindStrength);

    // Perturb ground normal with snowdrifts + carved trail groove
    vec3 driftSlope = vec3(
      (noise2((wxz + vec2(0.25, 0.0)) * 0.55) - noise2((wxz - vec2(0.25, 0.0)) * 0.55)) * 0.22,
      0.0,
      (noise2((wxz + vec2(0.0, 0.25)) * 0.55) - noise2((wxz - vec2(0.0, 0.25)) * 0.55)) * 0.22
    );
    vec3 N = normalize(baseN + driftSlope + trailNormalOffset);

    // Zone/surface color from vertexColors attribute (terrain tiles MUST attach Float32 'color' attribute)
    vec3 zoneCol = clamp(vZoneColor, vec3(0.02), vec3(1.0));
    float zoneLuma = dot(zoneCol, vec3(0.2126, 0.7152, 0.0722));
    float warmth = zoneCol.r - zoneCol.b;

    // Detect surface archetypes smoothly from vertex color tint
    // 1) Dark warm-brown salted slush (distinct from bright crimson TKTS steps)
    float saltMask = smoothstep(0.03, 0.13, warmth) * smoothstep(0.46, 0.22, zoneCol.r);
    // 2) Frozen blue-cyan ice rinks (Wollman Rink & Rockefeller Rink)
    float rinkMask = smoothstep(0.08, 0.22, zoneCol.b - zoneCol.r)
      * smoothstep(0.03, 0.13, zoneCol.g - zoneCol.r)
      * smoothstep(0.20, 0.42, zoneCol.b);
    // 3) Dark neutral Manhattan asphalt road
    float roadMask = smoothstep(0.24, 0.10, zoneLuma) * (1.0 - saltMask) * (1.0 - rinkMask);
    // 4) Saturated accent ramps (e.g. crimson TKTS red steps / golden Rockefeller steps)
    float accentMask = smoothstep(0.18, 0.36, abs(zoneCol.r - zoneCol.g) + abs(zoneCol.r - zoneCol.b))
      * smoothstep(0.25, 0.45, zoneCol.r);

    // Base albedo modulated by procedural snowdrift undulation
    float snowMix = clamp(driftLarge * 0.55 + driftRipple * 0.3 + fineSnow * 0.15, 0.0, 1.0);
    float driftShade = mix(0.76, 1.24, smoothstep(0.15, 0.85, snowMix));
    vec3 albedo = zoneCol * mix(driftShade, 0.92 + 0.16 * fineSnow, clamp(rinkMask + accentMask, 0.0, 1.0));

    // Subtle snow dusting along dark asphalt roads
    float roadDust = smoothstep(0.54, 0.90, driftLarge * 0.72 + fineSnow * 0.28) * roadMask;
    albedo = mix(albedo, vec3(0.20, 0.28, 0.44), roadDust * 0.42);

    // Mottled gritty melting slush & white salt crystals on salted areas (no flat brown ovals!)
    if (saltMask > 0.01) {
      float slushPatch = fbm(wxz * 1.45 + vec2(3.7, 9.2));
      float grit = noise2(wxz * 9.5);
      float saltGrain = step(0.84, noise2(wxz * 28.0 + vec2(grit * 1.7, -slushPatch)));
      vec3 slushDark = vec3(0.10, 0.08, 0.07);
      vec3 slushWarm = vec3(0.24, 0.17, 0.12);
      vec3 saltAlbedo = mix(slushDark, slushWarm, smoothstep(0.22, 0.78, slushPatch * 0.7 + grit * 0.3));
      saltAlbedo = mix(saltAlbedo, vec3(0.62, 0.64, 0.68), saltGrain * 0.65);
      albedo = mix(albedo, saltAlbedo, saltMask * 0.92);
    }

    // Subtle carved skate-arc etching + deep sub-surface cyan frost veins on frozen ice rinks
    float skateEtch = 0.0;
    if (rinkMask > 0.01) {
      skateEtch = smoothstep(0.72, 0.96, noise2(wxz * vec2(2.8, 5.4) + vec2(driftLarge * 2.2, 0.0)));
      float subVein = smoothstep(0.55, 0.92, fbm(wxz * 0.65 + vec2(driftLarge * 0.8, -driftLarge * 0.5)));
      vec3 deepIce = mix(albedo * vec3(0.78, 0.94, 1.18), vec3(0.32, 0.72, 0.98), subVein * 0.45);
      albedo = mix(albedo, deepIce, rinkMask * 0.65);
      albedo = mix(albedo, albedo * vec3(1.18, 1.24, 1.32), skateEtch * rinkMask * 0.55);
    }

    // Animated downhill winter-energy shimmer wave on Sled Boost Ramps
    if (accentMask > 0.02) {
      float rampWave = smoothstep(0.58, 0.98, sin(wxz.y * 1.15 - uTime * 5.2 + driftLarge * 1.2));
      albedo += vec3(0.18, 0.52, 0.72) * rampWave * accentMask * 0.35;
    }

    // Darker blue-shadowed recessed trail groove with crisp pushed-snow rim lip
    vec3 grooveColor = mix(vec3(0.03, 0.07, 0.18), zoneCol * 0.34, clamp(accentMask + saltMask * 0.7, 0.0, 1.0));
    float grooveAO = smoothstep(0.03, 0.68, trail);
    float grooveStrength = mix(0.84, 0.42, rinkMask);
    albedo = mix(albedo, grooveColor, grooveAO * grooveStrength);
    albedo += vec3(0.09, 0.13, 0.22) * rimHighlight * 0.65 * (1.0 - rinkMask * 0.6);

    // Slight blowing powder sheen drifting across surface in wind gusts
    albedo = mix(albedo, vec3(0.46, 0.58, 0.78), blowingPowder * 0.14 * (1.0 - saltMask * 0.65));

    // Ambient nocturnal sky bounce + directional moonlight
    vec3 moonDir = normalize(uMoonDir);
    float moonDiff = clamp((dot(N, moonDir) + 0.34) / 1.34, 0.0, 1.0);
    vec3 lighting = vec3(0.14, 0.21, 0.36) + vec3(0.28, 0.40, 0.65) * moonDiff * 0.65;

    // Delicate pinpoint view-dependent micro-glitter crystals (soft circular dots, no blocky squares)
    float glitDistFade = 1.0 - smoothstep(10.0, 36.0, length(cameraPosition - vWorldPos));

    vec2 gUvA = wxz * 38.0;
    vec2 cellA = floor(gUvA);
    vec2 fracA = fract(gUvA);
    vec3 gRnd = hash23(cellA);
    float dotA = 1.0 - smoothstep(0.03, 0.22, length(fracA - (0.2 + 0.6 * gRnd.xy)));

    vec2 gUvB = wxz * 68.0 + vec2(17.3, 9.1);
    vec2 cellB = floor(gUvB);
    vec2 fracB = fract(gUvB);
    vec3 gRndB = hash23(cellB);
    float dotB = 1.0 - smoothstep(0.03, 0.24, length(fracB - (0.2 + 0.6 * gRndB.xy)));

    vec3 sparkleN = normalize(N + (gRnd - 0.5) * 0.85);
    vec3 sparkleNB = normalize(N + (gRndB - 0.5) * 0.9);
    float glitterSuppress = (1.0 - grooveAO * 0.55) * (1.0 - saltMask * 0.72) * (1.0 - roadMask * 0.48);
    float sparkGate = step(0.76, gRnd.z) * dotA * glitDistFade * glitterSuppress;
    float sparkGateB = step(0.80, gRndB.z) * dotB * glitDistFade * glitterSuppress;

    vec3 sparkle = vec3(0.68, 0.84, 1.15)
      * (pow(max(dot(sparkleN, normalize(moonDir + V)), 0.0), 36.0) * sparkGate * 0.38);

    // Glossy moonlight reflection on frozen rinks & wet salted slush
    float glossAmt = rinkMask * 0.72 + saltMask * 0.42 + roadMask * 0.14;
    if (glossAmt > 0.01) {
      float moonGloss = pow(max(dot(N, normalize(moonDir + V)), 0.0), mix(26.0, 72.0, rinkMask));
      sparkle += mix(vec3(0.55, 0.78, 1.10), vec3(0.72, 0.66, 0.58), saltMask) * moonGloss * glossAmt * 0.65;
    }

    // Up to 8 closest warm amber streetlamps casting distinct cozy pools over deep-blue snow
    for (int i = 0; i < 8; i++) {
      if (i >= uLampCount) break;
      vec3 lp = uLampPositions[i];
      vec3 lc = uLampColors[i];

      vec3 toLamp = lp - vWorldPos;
      float distSq = dot(toLamp, toLamp);
      float dist = sqrt(max(distSq, 1e-4));
      vec3 L = toLamp / dist;

      // Tight downward streetlamp cone shaping so amber pools contrast sharply with dark blue snow
      float coneDot = clamp(L.y, 0.0, 1.0);
      float conePool = smoothstep(0.30, 0.84, coneDot);
      float atten = (1.0 / (1.0 + 0.048 * distSq)) * (0.14 + 0.96 * conePool);
      float ndl = clamp(dot(N, L), 0.0, 1.0);

      // Trail groove floor stays deep-shadowed while rim lip catches warm side-light
      float grooveShadow = mix(1.0, 0.36, grooveAO * (1.0 - rimHighlight * 0.85));
      lighting += lc * ndl * atten * 1.05 * grooveShadow;

      // Delicate warm pinpoint crystal sparkles inside amber lamp cones
      vec3 H = normalize(L + V);
      float spA = pow(max(dot(sparkleN, H), 0.0), 30.0) * sparkGate;
      float spB = pow(max(dot(sparkleNB, H), 0.0), 42.0) * sparkGateB;
      sparkle += lc * (spA * 1.1 + spB * 1.35) * atten * 2.1;

      // Glossy amber sheen on frozen rinks, wet slush, and compacted snowball tracks
      float trackSheen = pow(max(dot(N, H), 0.0), 28.0) * grooveAO * atten * 0.22;
      float wetSheen = pow(max(dot(N, H), 0.0), mix(24.0, 68.0, rinkMask)) * glossAmt * atten * 0.85;
      // Elongated anisotropic amber streetlight reflection streaks across wet Manhattan asphalt
      float roadStreak = roadMask * pow(max(dot(N, normalize(vec3(L.x, L.y * 0.45, L.z) + V)), 0.0), 18.0) * atten * 0.55;
      sparkle += lc * (trackSheen + wetSheen + roadStreak);
    }

    // Real-time soft contact & airborne drop shadow directly beneath the snowball
    float airLift = max(0.0, uBallPos.y - vWorldPos.y - uBallRadius);
    vec2 ballDeltaXZ = vWorldPos.xz - uBallPos.xz;
    float shadowRad = max(0.28, uBallRadius * (1.06 + min(airLift, 3.0) * 0.14));
    float shadowDist = length(ballDeltaXZ) / shadowRad;
    float shadowCore = (1.0 - smoothstep(0.18, 1.05, shadowDist));
    float shadowFade = 1.0 / (1.0 + airLift * 0.52);
    float shadowStrength = shadowCore * shadowCore * 0.56 * shadowFade;
    lighting *= (1.0 - shadowStrength);

    // Smoothly dissolve outer perimeter beyond Manhattan island into endless nocturnal blizzard void
    float voidX = smoothstep(206.0, 234.0, abs(vWorldPos.x));
    float voidZ = smoothstep(236.0, 256.0, abs(vWorldPos.z));
    float voidFade = clamp(max(voidX, voidZ), 0.0, 1.0);
    float islandMask = 1.0 - voidFade;

    vec3 color = albedo * lighting + sparkle * islandMask;

    // Subtle crisp icy rim along trail grooves so deformation reads clearly between lamps
    color += vec3(0.05, 0.10, 0.20) * rimHighlight * 0.55 * (1.0 - rinkMask * 0.6) * islandMask;

    // Exponential squared distance blizzard fog matching nocturnal #0b1629 + seamless void abyss fade
    float fogDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(fogDist * uFogDensity, 2.0));
    float totalFog = clamp(max(fogFactor, voidFade), 0.0, 1.0);
    color = mix(color, uFogColor, totalFog);

    gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
  }
`;

function createFallbackTrailTexture() {
  const data = new Uint8Array([0, 0, 0, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates the nocturnal sparkling snow ground shader with real-time trail depression
 * and per-vertex zone/surface color support (terrain geometry MUST attach a Float32 'color' attribute).
 * @param {THREE.Texture} trailTexture
 * @param {{ trailSize?: number, trailDepth?: number, fogColor?: number, fogDensity?: number }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createSnowGroundMaterial(
  trailTexture,
  { trailSize = 64, trailDepth = 0.14, fogColor = 0x0b1629, fogDensity = 0.0092 } = {}
) {
  const lampPositions = Array.from(
    { length: MAX_GROUND_LAMPS },
    () => new THREE.Vector3(9999, 9999, 9999)
  );
  const lampColors = Array.from(
    { length: MAX_GROUND_LAMPS },
    () => new THREE.Color(0xffb347)
  );

  return new THREE.ShaderMaterial({
    uniforms: {
      uTrailMap: { value: trailTexture || createFallbackTrailTexture() },
      uTrailCenter: { value: new THREE.Vector2(0, 0) },
      uTrailSize: { value: trailSize },
      uTrailDepth: { value: trailDepth },
      uTime: { value: 0 },
      uWindStrength: { value: 0 },
      uFogDensity: { value: fogDensity },
      uFogColor: { value: new THREE.Color(fogColor) },
      uMoonDir: { value: new THREE.Vector3(-0.42, 0.78, -0.46).normalize() },
      uBallPos: { value: new THREE.Vector3(0, 0.42, -214) },
      uBallRadius: { value: 0.42 },
      uLampPositions: { value: lampPositions },
      uLampColors: { value: lampColors },
      uLampCount: { value: 0 }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    vertexColors: true
  });
}

/**
 * Updates trail center, time, blizzard fog, and up to 8 closest streetlamps on the snow ground material.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, trailCenterX?: number, trailCenterZ?: number, trailSize?: number, lamps?: Array<{x:number,y:number,z:number,color?:number|string|THREE.Color}>, windStrength?: number, fogDensity?: number }} params
 */
export function updateSnowGroundUniforms(
  material,
  {
    time = 0,
    trailCenterX = 0,
    trailCenterZ = 0,
    trailSize,
    lamps = [],
    windStrength = 0,
    fogDensity = 0.0092,
    ballPos,
    ballRadius
  } = {}
) {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;
  u.uTime.value = time;
  u.uTrailCenter.value.set(trailCenterX, trailCenterZ);
  if (trailSize !== undefined) {
    u.uTrailSize.value = trailSize;
  }
  u.uWindStrength.value = windStrength;
  u.uFogDensity.value = fogDensity;
  if (ballPos && u.uBallPos) {
    u.uBallPos.value.set(ballPos.x ?? 0, ballPos.y ?? 0.42, ballPos.z ?? -214);
  }
  if (ballRadius !== undefined && u.uBallRadius) {
    u.uBallRadius.value = Math.max(0.15, ballRadius);
  }

  const count = Math.min(Array.isArray(lamps) ? lamps.length : 0, MAX_GROUND_LAMPS);
  u.uLampCount.value = count;
  for (let i = 0; i < MAX_GROUND_LAMPS; i++) {
    if (i < count && lamps[i]) {
      const lamp = lamps[i];
      u.uLampPositions.value[i].set(lamp.x ?? 0, lamp.y ?? 5.5, lamp.z ?? 0);
      u.uLampColors.value[i].set(lamp.color !== undefined ? lamp.color : 0xffb347);
    } else {
      u.uLampPositions.value[i].set(9999, 9999, 9999);
      u.uLampColors.value[i].setRGB(0, 0, 0);
    }
  }
}
