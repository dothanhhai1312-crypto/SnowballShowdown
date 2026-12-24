import * as THREE from 'three';

const MAX_PINE_LAMPS = 4;

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uWindVec;
  uniform float uWindStrength;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;

    vec4 baseWorld = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      baseWorld = instanceMatrix * baseWorld;
    #endif
    vec4 worldPos = modelMatrix * baseWorld;

    // Gentle organic winter wind sway strongest toward the pine tip
    float tipWeight = smoothstep(-0.8, 1.8, position.y);
    float phase = worldPos.x * 0.27 + worldPos.z * 0.31;
    float sway = sin(uTime * (1.8 + uWindStrength * 2.8) + phase) * (0.08 + uWindStrength * 0.26);
    float gustLean = 0.08 + uWindStrength * 0.32;
    worldPos.xz += uWindVec * (gustLean + sway) * tipWeight;

    vec3 localNorm = normal;
    #ifdef USE_INSTANCING
      localNorm = mat3(instanceMatrix) * localNorm;
    #endif
    vWorldNormal = normalize(mat3(modelMatrix) * localNorm + vec3(1e-5));
    vWorldPos = worldPos.xyz;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uMoonDir;
  uniform vec3 uLampPositions[4];
  uniform vec3 uLampColors[4];
  uniform int uLampCount;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i);
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
  }

  void main() {
    vec3 N = normalize(vWorldNormal + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 moonDir = normalize(uMoonDir);

    // Rich nocturnal pine needle tone with fine procedural clump shading
    float needles = noise3(vWorldPos * 3.4);
    float fineClump = noise3(vWorldPos * 9.0 + 4.2);
    vec3 pineDark = vec3(0.04, 0.14, 0.10);
    vec3 pineRich = vec3(0.09, 0.27, 0.19);
    vec3 albedo = mix(pineDark, pineRich, needles * 0.65 + fineClump * 0.35);

    // Upward-facing frosted snow accumulation across pine boughs
    float snowMask = smoothstep(0.32, 0.72, N.y + (needles - 0.5) * 0.38);
    vec3 snowCol = vec3(0.76, 0.86, 0.98);
    albedo = mix(albedo, snowCol, snowMask * 0.84);

    // Ambient moonlight + cool aurora grazing rim highlight
    float moonDiff = clamp((dot(N, moonDir) + 0.42) / 1.42, 0.0, 1.0);
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    vec3 lighting = vec3(0.18, 0.26, 0.42) + vec3(0.34, 0.48, 0.76) * moonDiff * 0.72;
    vec3 col = albedo * lighting + vec3(0.14, 0.58, 0.68) * rim * 0.38;

    // Warm streetlamp bounce from closest lamps
    for (int i = 0; i < 4; i++) {
      if (i >= uLampCount) break;
      vec3 toL = uLampPositions[i] - vWorldPos;
      float dSq = dot(toL, toL);
      vec3 L = toL / max(sqrt(dSq), 1e-4);
      float atten = 1.0 / (1.0 + 0.032 * dSq);
      float ndl = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
      col += albedo * uLampColors[i] * ndl * atten * 0.95;
    }

    // Twinkling multi-colored holiday fairy lights dotted procedurally across branches!
    vec3 lightCell = floor(vWorldPos * 2.2);
    float rnd = hash31(lightCell);
    vec3 f = fract(vWorldPos * 2.2) - 0.5;
    float dotDist = length(f - (vec3(hash31(lightCell + 1.3), hash31(lightCell + 2.7), hash31(lightCell + 4.1)) - 0.5) * 0.5);
    float bulb = step(0.83, rnd) * smoothstep(0.18, 0.04, dotDist);
    float twinkle = 0.62 + 0.38 * sin(uTime * (2.6 + rnd * 4.5) + rnd * 40.0);
    vec3 fairyCol = rnd < 0.875
      ? vec3(1.35, 0.95, 0.32)
      : rnd < 0.92
        ? vec3(1.38, 0.24, 0.34)
        : rnd < 0.96
          ? vec3(0.28, 1.15, 1.35)
          : vec3(0.32, 1.28, 0.62);
    col += fairyCol * bulb * twinkle * (0.45 + 0.55 * (1.0 - snowMask * 0.5));

    // Nocturnal exp2 blizzard fog matching #0a1528
    float fogDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(fogDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

/**
 * Creates a wind-swaying snow-frosted pine shader with twinkling fairy lights
 * compatible with THREE.InstancedMesh.
 * @returns {THREE.ShaderMaterial}
 */
export function createPineSnowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWindVec: { value: new THREE.Vector2(1.0, 0.0) },
      uWindStrength: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0a1528) },
      uFogDensity: { value: 0.0092 },
      uMoonDir: { value: new THREE.Vector3(-0.42, 0.78, -0.46).normalize() },
      uLampPositions: {
        value: Array.from({ length: MAX_PINE_LAMPS }, () => new THREE.Vector3(9999, 9999, 9999)),
      },
      uLampColors: {
        value: Array.from({ length: MAX_PINE_LAMPS }, () => new THREE.Color(0xffb347)),
      },
      uLampCount: { value: 0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });
}

/**
 * Updates animation uniforms for the instanced pine snow shader.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, windX?: number, windZ?: number, windStrength?: number, lamps?: Array }} params
 */
export function updatePineSnowUniforms(
  material,
  { time = 0, windX = 1, windZ = 0, windStrength = 0, lamps = [] } = {}
) {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;
  u.uTime.value = time;
  u.uWindVec.value.set(windX, windZ);
  u.uWindStrength.value = THREE.MathUtils.clamp(windStrength, 0, 1);

  const count = Math.min(Array.isArray(lamps) ? lamps.length : 0, MAX_PINE_LAMPS);
  u.uLampCount.value = count;
  for (let i = 0; i < MAX_PINE_LAMPS; i++) {
    if (i < count && lamps[i]) {
      const l = lamps[i];
      u.uLampPositions.value[i].set(l.x ?? 0, l.y ?? 5.5, l.z ?? 0);
      u.uLampColors.value[i].set(l.color !== undefined ? l.color : 0xffb347);
    } else {
      u.uLampPositions.value[i].set(9999, 9999, 9999);
      u.uLampColors.value[i].setRGB(0, 0, 0);
    }
  }
}
