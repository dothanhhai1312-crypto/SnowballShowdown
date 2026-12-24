import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform vec2 uWind;
  uniform float uGust;
  uniform float uIsHeadlight;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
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
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * valueNoise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal + vec3(0.0, 1e-5, 0.0));
    if (!gl_FrontFacing) {
      N = -N;
    }

    vec3 toCam = cameraPosition - vWorldPos;
    float camDist = length(toCam);
    vec3 V = toCam / max(camDist, 1e-4);

    // View-dependent Fresnel soft edge falloff so cone silhouettes vanish smoothly
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnelPower = mix(1.9, 1.55, uIsHeadlight);
    float edgeFade = pow(ndv, fresnelPower);
    float coreGlow = pow(ndv, 4.2) * 0.45;

    // Axial attenuation: Three.js ConeGeometry has vUv.y = 1 at apex, 0 at base
    float t = clamp(vUv.y, 0.0, 1.0);
    float topCapFade = smoothstep(1.0, 0.87, t);
    float baseFade = smoothstep(0.0, 0.19, t);
    float axialFalloff = pow(t, mix(1.3, 1.65, uIsHeadlight)) * topCapFade * baseFade;

    // Animated 2D wind-drifting snow fog noise inside the light volume (visibly drifts even in gentle breeze/warning)
    float windMag = length(uWind);
    float breezeFactor = clamp(max(uGust, smoothstep(0.08, 0.45, windMag) * 0.55), 0.0, 1.0);
    vec2 windDrift = uWind * (0.95 + uGust * 1.15);
    vec2 noiseUvA = vWorldPos.xy * 0.34 + vec2(vWorldPos.z * 0.21, 0.0) - windDrift * uTime * 0.58;
    vec2 noiseUvB = vUv * vec2(5.5, 3.0) - vec2(windDrift.x * 0.38 + windDrift.y * 0.24 + 0.06, -0.35 - breezeFactor * 0.45) * uTime;

    float fogA = fbm(noiseUvA + vec2(0.0, uTime * 0.18));
    float fogB = valueNoise(noiseUvB * 2.1 + vec2(fogA * 1.4, -uTime * 0.55));
    float blizzardStreaks = mix(0.62, 1.28, fogA * 0.65 + fogB * 0.35);

    // Emphasize diagonal blowing snow filaments during both early breeze and gusts
    float gustStreak = valueNoise(vec2(vUv.x * 9.0 - (windDrift.x + windDrift.y * 0.5) * uTime * 1.45, vUv.y * 2.6 + uTime * 0.9));
    blizzardStreaks += (gustStreak - 0.5) * (0.16 + 0.40 * breezeFactor);

    // Subtle hotspot near the lamp bulb / headlight lens
    float bulbBoost = pow(t, 5.0) * topCapFade * mix(0.9, 1.4, uIsHeadlight);

    // Gentle fade when camera is right next to/inside the cone
    float nearCamFade = smoothstep(0.35, 2.2, camDist);

    // Warm-to-slightly-cooler beam core tint for crisp HDR bloom pickup
    vec3 coreTint = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.98, 0.94), uIsHeadlight);
    vec3 beamColor = mix(uColor, uColor * coreTint * 1.35, clamp(coreGlow + bulbBoost * 0.6, 0.0, 1.0));
    beamColor *= mix(1.05, 1.35, uIsHeadlight);

    float density = (edgeFade + coreGlow) * axialFalloff * blizzardStreaks + bulbBoost * edgeFade * 0.55;
    float alpha = clamp(density * uOpacity * nearCamFade, 0.0, 1.0);

    gl_FragColor = vec4(beamColor, alpha);
  }
`;

/**
 * Creates a soft additive volumetric cone ShaderMaterial for streetlamps and headlights.
 * @param {{ color?: number|string|THREE.Color, opacity?: number, isHeadlight?: boolean }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createVolumetricConeMaterial({
  color = 0xffb347,
  opacity = 0.28,
  isHeadlight = false
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uWind: { value: new THREE.Vector2(0.15, 0.05) },
      uGust: { value: 0 },
      uIsHeadlight: { value: isHeadlight ? 1.0 : 0.0 }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/**
 * Updates animated time and blizzard wind uniforms for a volumetric cone material.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, windX?: number, windZ?: number, gustStrength?: number }} params
 */
export function updateVolumetricUniforms(
  material,
  { time = 0, windX = 0, windZ = 0, gustStrength = 0 } = {}
) {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;
  u.uTime.value = time;
  u.uWind.value.set(windX, windZ);
  u.uGust.value = gustStrength;
}
