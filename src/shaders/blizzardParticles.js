import * as THREE from 'three';

const MAX_BLIZZARD_LAMPS = 6;

const BLIZZARD_VERTEX = /* glsl */ `
  attribute vec3 aSeed;

  uniform float uTime;
  uniform float uBoxSize;
  uniform vec3 uFocusPos;
  uniform vec2 uWindVec;
  uniform float uGustStrength;
  uniform vec3 uSnowScroll;
  uniform vec3 uSnowVel;
  uniform float uPixelRatio;
  uniform vec3 uLampPositions[6];
  uniform vec3 uLampColors[6];
  uniform int uLampCount;

  varying float vAlpha;
  varying vec3 vTint;
  varying float vStreakAngle;
  varying float vStreakAmount;

  void main() {
    float phase = aSeed.x * 6.2831853;
    float speed = 0.65 + aSeed.y * 0.9;
    float sizeFactor = 0.55 + aSeed.z * 1.45;

    // Continuous integrated scroll (zero rewind/jumping when wind speed or direction changes!)
    float speedMult = 0.65 + 0.70 * aSeed.y;
    vec3 baseVel = uSnowVel * speedMult;

    // Sinusoidal turbulent vortex eddies (multi-frequency cross-swirl so gusts dance organically)
    float eddyRate = 0.85 + aSeed.y * 1.45 + uGustStrength * 1.35;
    float eddyAmp = 0.92 + uGustStrength * 1.85;
    float t1 = uTime * eddyRate + phase;
    float t2 = uTime * (eddyRate * 1.73) + phase * 2.1 + aSeed.z * 4.0;
    vec3 swirl = vec3(
      sin(t1) * eddyAmp + cos(t2) * eddyAmp * 0.36,
      cos(t1 * 0.82 + phase * 0.6) * (0.42 + uGustStrength * 0.55) + sin(t2 * 0.9) * 0.18,
      cos(t1) * eddyAmp + sin(t2) * eddyAmp * 0.36
    );
    // Eddy instantaneous velocity tangent adds authentic slant variation between swirling flakes
    vec3 eddyVel = vec3(
      cos(t1) * eddyAmp * 0.65 - sin(t2) * eddyAmp * 0.25,
      -sin(t1 * 0.82 + phase * 0.6) * 0.28,
      -sin(t1) * eddyAmp * 0.65 + cos(t2) * eddyAmp * 0.25
    ) * (0.65 + 0.5 * uGustStrength);

    vec3 rawPos = position + uSnowScroll * speedMult + swirl;
    float halfBox = uBoxSize * 0.5;

    // Seamless modulo wrap in a 3D box centered around uFocusPos
    vec3 wrappedRel = mod(rawPos - uFocusPos + halfBox, uBoxSize) - halfBox;
    vec3 worldPos = wrappedRel + uFocusPos;

    // Soft box edge fade so particles never pop in/out
    vec3 edgeNorm = abs(wrappedRel) / max(halfBox, 0.001);
    float edgeDist = max(edgeNorm.x, max(edgeNorm.y, edgeNorm.z));
    float boxFade = 1.0 - smoothstep(0.74, 1.0, edgeDist);

    // Warm amber glow when snowflake passes near nearby streetlamps
    vec3 lampLight = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      if (i >= uLampCount) break;
      vec3 d = worldPos - uLampPositions[i];
      d.y = d.y * 0.55 + 1.4;
      float distSq = dot(d, d);
      float glow = 1.0 / (1.0 + distSq * 0.055);
      lampLight += uLampColors[i] * glow;
    }

    vec3 coolSnow = vec3(0.68, 0.82, 1.0);
    float lampIntensity = clamp(length(lampLight), 0.0, 2.2);
    vTint = mix(coolSnow, lampLight * 1.45 + coolSnow * 0.25, clamp(lampIntensity * 0.72, 0.0, 0.92));

    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    float camDist = max(-mvPosition.z, 0.01);

    // Fade flakes right next to camera lens to avoid giant white blobs
    float nearFade = smoothstep(0.8, 2.8, camDist);
    float farFade = 1.0 - smoothstep(uBoxSize * 0.42, uBoxSize * 0.72, camDist);

    vAlpha = boxFade * nearFade * farFade * (0.48 + 0.42 * aSeed.z + lampIntensity * 0.35);

    // Project instantaneous velocity into view space for exact velocity-aligned streak angle
    vec3 instVel = baseVel + eddyVel;
    vec3 windView = (viewMatrix * vec4(instVel.x, instVel.y, instVel.z, 0.0)).xyz;
    vec2 dir2 = windView.xy;
    float windLen = length(uWindVec);
    vStreakAngle = length(dir2) > 0.001 ? atan(dir2.y, dir2.x) : -0.7854;
    vStreakAmount = clamp(uGustStrength * 0.88 + clamp(windLen - 0.28, 0.0, 1.0) * 0.32, 0.0, 1.0);

    float pointSize = (68.0 * sizeFactor * (1.0 + vStreakAmount * 1.15) * uPixelRatio) / max(camDist, 1.2);
    gl_PointSize = clamp(pointSize, 1.6, 34.0);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BLIZZARD_FRAGMENT = /* glsl */ `
  precision highp float;

  varying float vAlpha;
  varying vec3 vTint;
  varying float vStreakAngle;
  varying float vStreakAmount;

  void main() {
    vec2 centered = gl_PointCoord - 0.5;
    // gl_PointCoord.y points downward while view-space y points upward
    centered.y = -centered.y;

    // Rotate sprite frame into exact velocity-aligned direction
    float ca = cos(-vStreakAngle);
    float sa = sin(-vStreakAngle);
    vec2 aligned = vec2(
      centered.x * ca - centered.y * sa,
      centered.x * sa + centered.y * ca
    );

    // Calm: soft round bokeh snowflake; Gust: sleek tapered wind-aligned blizzard streak
    float stretch = mix(1.0, 4.2, vStreakAmount);
    vec2 warped = vec2(aligned.x, aligned.y * stretch);

    float r = length(warped);
    if (r > 0.5) discard;

    float soft = 1.0 - smoothstep(mix(0.10, 0.05, vStreakAmount), 0.5, r);
    float core = exp(-r * r * mix(14.0, 20.0, vStreakAmount));
    float alpha = (soft * 0.52 + core * 0.78) * vAlpha;

    // Crisp crystalline highlight core
    vec3 col = vTint * (0.9 + core * 0.68);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

/**
 * Creates a GPU-animated blizzard snowfall Points object wrapping seamlessly around a focus position.
 * @param {number} [count=4200]
 * @param {number} [boxSize=48]
 */
export function createBlizzardPoints(count = 4200, boxSize = 48) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  // Deterministic pseudo-random distribution so initial frame is crisp and balanced
  let s = 133791;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = rand() * boxSize;
    positions[i3 + 1] = rand() * boxSize;
    positions[i3 + 2] = rand() * boxSize;

    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const lampPositions = Array.from({ length: MAX_BLIZZARD_LAMPS }, () => new THREE.Vector3(9999, 9999, 9999));
  const lampColors = Array.from({ length: MAX_BLIZZARD_LAMPS }, () => new THREE.Color(0xffb347));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBoxSize: { value: boxSize },
      uFocusPos: { value: new THREE.Vector3(0, 2, 0) },
      uWindVec: { value: new THREE.Vector2(0.4, 0.15) },
      uGustStrength: { value: 0 },
      uSnowScroll: { value: new THREE.Vector3(0, 0, 0) },
      uSnowVel: { value: new THREE.Vector3(1.2, -2.4, 0.45) },
      uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
      uLampPositions: { value: lampPositions },
      uLampColors: { value: lampColors },
      uLampCount: { value: 0 }
    },
    vertexShader: BLIZZARD_VERTEX,
    fragmentShader: BLIZZARD_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  // Integrated continuous scroll state (prevents any rewind/snapping when wind changes)
  const snowScroll = new THREE.Vector3(0, 0, 0);
  let prevTime = null;
  let initialized = false;
  let currWindX = 0.25;
  let currWindZ = 0.1;
  let currEffective = 0;

  const update = ({
    time = 0,
    dt,
    focusX = 0,
    focusY = 2,
    focusZ = 0,
    windX = 0.25,
    windZ = 0.1,
    gustStrength = 0,
    warningLevel = 0,
    lamps = []
  } = {}) => {
    const u = material.uniforms;
    let stepDt = dt;
    if (stepDt === undefined || stepDt === null || !Number.isFinite(stepDt)) {
      stepDt = prevTime === null ? 0 : Math.min(0.05, Math.max(0, time - prevTime));
    } else {
      stepDt = Math.min(0.05, Math.max(0, stepDt));
    }
    prevTime = time;

    const effectiveWind = Math.max(0, Math.min(1, Math.max(gustStrength, warningLevel * 0.42)));
    const smooth = initialized && stepDt > 0 ? 1.0 - Math.exp(-3.2 * stepDt) : 1.0;
    initialized = true;
    currWindX += (windX - currWindX) * smooth;
    currWindZ += (windZ - currWindZ) * smooth;
    currEffective += (effectiveWind - currEffective) * smooth;

    const gustBoost = 1.0 + currEffective * 3.35;
    const gustHorzSpeed = 3.2 * gustBoost;
    const fallSpeed = 2.4 * (1.0 + currEffective * 0.30);

    snowScroll.x += currWindX * gustHorzSpeed * stepDt;
    snowScroll.y -= fallSpeed * stepDt;
    snowScroll.z += currWindZ * gustHorzSpeed * stepDt;

    u.uTime.value = time;
    u.uFocusPos.value.set(focusX, focusY, focusZ);
    u.uWindVec.value.set(currWindX, currWindZ);
    u.uGustStrength.value = currEffective;
    u.uSnowScroll.value.copy(snowScroll);
    u.uSnowVel.value.set(currWindX * gustHorzSpeed, -fallSpeed, currWindZ * gustHorzSpeed);
    if (typeof window !== 'undefined') {
      u.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    }

    const countLamps = Math.min(Array.isArray(lamps) ? lamps.length : 0, MAX_BLIZZARD_LAMPS);
    u.uLampCount.value = countLamps;
    for (let i = 0; i < MAX_BLIZZARD_LAMPS; i++) {
      if (i < countLamps && lamps[i]) {
        const l = lamps[i];
        u.uLampPositions.value[i].set(l.x ?? 0, l.y ?? 5, l.z ?? 0);
        u.uLampColors.value[i].set(l.color !== undefined ? l.color : 0xffb347);
      } else {
        u.uLampPositions.value[i].set(9999, 9999, 9999);
        u.uLampColors.value[i].setRGB(0, 0, 0);
      }
    }
  };

  return { points, material, update };
}

const GROUND_DRIFT_VERTEX = /* glsl */ `
  attribute vec3 aSeed;

  uniform float uTime;
  uniform float uBoxSize;
  uniform vec3 uFocusPos;
  uniform vec2 uWindVec;
  uniform float uGustStrength;
  uniform float uWarningLevel;
  uniform vec2 uDriftScroll;
  uniform vec2 uDriftVel;
  uniform float uPixelRatio;
  uniform vec3 uLampPositions[6];
  uniform vec3 uLampColors[6];
  uniform int uLampCount;

  varying float vAlpha;
  varying vec3 vTint;
  varying float vStreakAngle;
  varying float vStreakAmount;

  void main() {
    float phase = aSeed.x * 6.2831853;
    float speed = 0.7 + aSeed.y * 0.95;
    float sizeFactor = 0.55 + aSeed.z * 0.95;
    float intensity = clamp(max(uGustStrength, uWarningLevel * 0.45), 0.0, 1.0);

    // Continuous integrated ground-drift scroll (zero rewind/jumping when wind shifts!)
    vec2 driftXZ = uDriftScroll * (0.75 + 0.5 * aSeed.y);

    float wave = sin(uTime * (2.2 + aSeed.y * 1.8) + phase);
    vec3 rawPos = vec3(
      position.x + driftXZ.x,
      position.y + wave * (0.14 + intensity * 0.28),
      position.z + driftXZ.y
    );

    float halfBox = uBoxSize * 0.5;
    vec2 relXZ = mod(rawPos.xz - uFocusPos.xz + halfBox, uBoxSize) - halfBox;
    float relY = mod(rawPos.y, 3.15) + 0.05;
    vec3 worldPos = vec3(uFocusPos.x + relXZ.x, uFocusPos.y + relY, uFocusPos.z + relXZ.y);

    float edgeXZ = max(abs(relXZ.x), abs(relXZ.y)) / max(halfBox, 0.001);
    float boxFade = 1.0 - smoothstep(0.68, 1.0, edgeXZ);
    float heightFade = 1.0 - smoothstep(1.1, 3.15, relY);

    vec3 lampLight = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      if (i >= uLampCount) break;
      vec3 d = worldPos - uLampPositions[i];
      d.y = d.y * 0.45 + 1.2;
      float distSq = dot(d, d);
      lampLight += uLampColors[i] * (1.0 / (1.0 + distSq * 0.055));
    }

    vec3 coolDust = vec3(0.76, 0.86, 1.0);
    float lampPower = clamp(length(lampLight), 0.0, 2.0);
    vTint = mix(coolDust, lampLight * 1.35 + coolDust * 0.25, clamp(lampPower * 0.68, 0.0, 0.9));

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    float camDist = max(-mvPos.z, 0.01);
    float nearFade = smoothstep(0.9, 2.8, camDist);
    float farFade = 1.0 - smoothstep(uBoxSize * 0.36, uBoxSize * 0.68, camDist);

    // Subtle whisper when calm, crisp powdery blowing snow in warning/gust
    float baseOpacity = mix(0.04, 0.68, intensity);
    vAlpha = boxFade * heightFade * nearFade * farFade * baseOpacity * (0.45 + 0.55 * aSeed.z + lampPower * 0.25);

    vec2 velXZ = uDriftVel * (0.75 + 0.5 * aSeed.y);
    vec3 velWorld = vec3(velXZ.x, wave * 0.6, velXZ.y);
    vec3 velView = (viewMatrix * vec4(velWorld, 0.0)).xyz;
    vStreakAngle = length(velView.xy) > 0.001 ? atan(velView.y, velView.x) : 0.0;
    vStreakAmount = clamp(intensity * 0.95, 0.0, 1.0);

    float ptSize = (42.0 * sizeFactor * (1.0 + vStreakAmount * 1.35) * uPixelRatio) / max(camDist, 1.2);
    gl_PointSize = clamp(ptSize, 1.4, 24.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

/**
 * Pure GPU ground-skimming snow-dust particle layer (ZERO ribbon/blob geometry).
 * Nearly invisible in calm weather, builds organically during warning breeze and gusts.
 * @param {number} [count=1800]
 * @param {number} [boxSize=36]
 */
export function createGroundDriftPoints(count = 1800, boxSize = 36) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = rand() * boxSize;
    positions[i3 + 1] = rand() * 3.1;
    positions[i3 + 2] = rand() * boxSize;
    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const lampPositions = Array.from({ length: MAX_BLIZZARD_LAMPS }, () => new THREE.Vector3(9999, 9999, 9999));
  const lampColors = Array.from({ length: MAX_BLIZZARD_LAMPS }, () => new THREE.Color(0xffb347));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBoxSize: { value: boxSize },
      uFocusPos: { value: new THREE.Vector3(0, 0, 0) },
      uWindVec: { value: new THREE.Vector2(1.0, 0.0) },
      uGustStrength: { value: 0 },
      uWarningLevel: { value: 0 },
      uDriftScroll: { value: new THREE.Vector2(0, 0) },
      uDriftVel: { value: new THREE.Vector2(2.8, 0) },
      uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2) },
      uLampPositions: { value: lampPositions },
      uLampColors: { value: lampColors },
      uLampCount: { value: 0 }
    },
    vertexShader: GROUND_DRIFT_VERTEX,
    fragmentShader: BLIZZARD_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  // Integrated continuous ground-drift scroll state (prevents rewinding when wind turns)
  const driftScroll = new THREE.Vector2(0, 0);
  let prevTime = null;
  let initialized = false;
  let currWindX = 1.0;
  let currWindZ = 0.0;
  let lastDirX = 1.0;
  let lastDirZ = 0.0;
  let currGust = 0;
  let currWarn = 0;

  const update = ({
    time = 0,
    dt,
    focusX = 0,
    focusY = 0,
    focusZ = 0,
    windX = 1.0,
    windZ = 0.0,
    gustStrength = 0,
    warningLevel = 0,
    lamps = []
  } = {}) => {
    const u = material.uniforms;
    let stepDt = dt;
    if (stepDt === undefined || stepDt === null || !Number.isFinite(stepDt)) {
      stepDt = prevTime === null ? 0 : Math.min(0.05, Math.max(0, time - prevTime));
    } else {
      stepDt = Math.min(0.05, Math.max(0, stepDt));
    }
    prevTime = time;

    const smooth = initialized && stepDt > 0 ? 1.0 - Math.exp(-3.2 * stepDt) : 1.0;
    initialized = true;
    currWindX += (windX - currWindX) * smooth;
    currWindZ += (windZ - currWindZ) * smooth;
    currGust += (Math.max(0, Math.min(1, gustStrength)) - currGust) * smooth;
    currWarn += (Math.max(0, Math.min(1, warningLevel)) - currWarn) * smooth;

    const wLen = Math.hypot(currWindX, currWindZ);
    if (wLen > 1e-4) {
      const targetDirX = currWindX / wLen;
      const targetDirZ = currWindZ / wLen;
      const dirBlend = Math.min(1, wLen / 0.25);
      lastDirX = lastDirX * (1 - dirBlend) + targetDirX * dirBlend;
      lastDirZ = lastDirZ * (1 - dirBlend) + targetDirZ * dirBlend;
      const lLen = Math.hypot(lastDirX, lastDirZ);
      if (lLen > 1e-4) {
        lastDirX /= lLen;
        lastDirZ /= lLen;
      }
    }

    const driftSpeed = 6.2 * (0.45 + currGust * 2.15 + currWarn * 0.55);
    const velX = lastDirX * driftSpeed;
    const velZ = lastDirZ * driftSpeed;

    driftScroll.x += velX * stepDt;
    driftScroll.y += velZ * stepDt;

    u.uTime.value = time;
    u.uFocusPos.value.set(focusX, focusY, focusZ);
    u.uWindVec.value.set(currWindX, currWindZ);
    u.uGustStrength.value = currGust;
    u.uWarningLevel.value = currWarn;
    u.uDriftScroll.value.copy(driftScroll);
    u.uDriftVel.value.set(velX, velZ);
    if (typeof window !== 'undefined') {
      u.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    }

    const countLamps = Math.min(Array.isArray(lamps) ? lamps.length : 0, MAX_BLIZZARD_LAMPS);
    u.uLampCount.value = countLamps;
    for (let i = 0; i < MAX_BLIZZARD_LAMPS; i++) {
      if (i < countLamps && lamps[i]) {
        const l = lamps[i];
        u.uLampPositions.value[i].set(l.x ?? 0, l.y ?? 5, l.z ?? 0);
        u.uLampColors.value[i].set(l.color !== undefined ? l.color : 0xffb347);
      } else {
        u.uLampPositions.value[i].set(9999, 9999, 9999);
        u.uLampColors.value[i].setRGB(0, 0, 0);
      }
    }
  };

  return { points, material, update };
}

const STEAM_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec2 uWindVec;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    float heightFactor = clamp(uv.y, 0.0, 1.0);
    float bend = heightFactor * heightFactor;

    vec3 displaced = position;
    // Gently billow and lean upper steam plume with the wind
    displaced.x += uWindVec.x * bend * 1.15 + sin(uTime * 1.9 + uv.y * 5.2 + position.z * 2.0) * 0.14 * heightFactor;
    displaced.z += uWindVec.y * bend * 1.15 + cos(uTime * 1.6 + uv.y * 4.5 + position.x * 2.0) * 0.14 * heightFactor;

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(1e-5));

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const STEAM_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec2 uWindVec;
  uniform vec3 uColor;
  uniform vec3 uWarmTint;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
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
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.05 + vec2(11.3, 27.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal + vec3(1e-5));
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));

    // Works nicely on both cylinder/cone plumes (Fresnel) and billboard quads
    float fresnel = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 1.35);
    float sideFade = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
    float horizontalSoft = mix(fresnel, min(fresnel, sideFade), 0.35);

    // Rising wispy turbulence scrolling upward
    vec2 flowUv = vec2(vUv.x * 3.8 + uWindVec.x * uTime * 0.12, vUv.y * 2.6 - uTime * 0.72);
    float wispA = fbm(flowUv);
    float wispB = fbm(flowUv * 1.9 + vec2(wispA * 1.6, -uTime * 0.5));
    float wisps = smoothstep(0.24, 0.82, wispA * 0.55 + wispB * 0.45);

    // Smooth ground contact and dispersing top
    float verticalMask = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
    float alpha = wisps * verticalMask * horizontalSoft * uOpacity;

    // Reflect warm amber streetlamp glow across the wispy steam ridges
    float warmMix = clamp(vUv.y * 0.65 + wispB * 0.45, 0.0, 1.0);
    vec3 col = mix(uColor, uWarmTint, warmMix * 0.52);
    // Faint warm underground grate bounce right at the base
    col += vec3(0.65, 0.32, 0.12) * (1.0 - smoothstep(0.0, 0.28, vUv.y)) * 0.55;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

/**
 * Creates a rising wispy volumetric steam plume material reflecting warm amber streetlamps.
 * Updated via material.uniforms.uTime and material.uniforms.uWindVec.
 * @returns {THREE.ShaderMaterial}
 */
export function createSteamPlumeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWindVec: { value: new THREE.Vector2(0.15, 0.05) },
      uColor: { value: new THREE.Color(0xcbdaf0) },
      uWarmTint: { value: new THREE.Color(0xffb561) },
      uOpacity: { value: 0.44 }
    },
    vertexShader: STEAM_VERTEX,
    fragmentShader: STEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending
  });
}
