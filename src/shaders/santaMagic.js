import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying float vCamDist;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vCamDist = max(-mvPos.z, 0.01);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;
  varying float vCamDist;

  float hash11(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float t = uTime;

    // 1. Soft radiant magical core & translucent outer aura
    float core = exp(-r * r * 14.0);
    float halo = exp(-r * r * 4.2);

    // 2. Rotating 4-point primary starburst + counter-rotating 8-point crystalline rays
    float rays4 = pow(max(0.0, cos(angle * 2.0 - t * 0.65)), 18.0) * exp(-r * 2.8);
    float rays8 = pow(max(0.0, cos(angle * 4.0 + t * 0.42 + 0.785)), 24.0) * exp(-r * 3.5) * 0.65;

    // 3. Animated twinkling stardust motes orbiting softly outward from center
    float dust = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float seed = hash11(fi * 17.3 + 4.1);
      float orbitSpeed = 0.6 + seed * 0.9;
      float theta = fi * 1.0471975 + t * orbitSpeed * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0);
      float rad = 0.24 + fract(t * (0.18 + seed * 0.14) + seed) * 0.58;
      vec2 motePos = vec2(cos(theta), sin(theta)) * rad;
      float md = length(p - motePos);
      float twinkle = 0.55 + 0.45 * sin(t * (5.2 + seed * 4.5) + fi * 2.1);
      dust += exp(-md * md * 220.0) * twinkle * (1.0 - smoothstep(0.55, 0.95, rad));
    }

    // Smooth color shimmer between warm golden starlight (colorA) and aurora emerald (colorB)
    float shimmerMix = 0.5 + 0.5 * sin(t * 1.35 + angle * 2.0 - r * 3.2);
    vec3 auraTint = mix(uColorA, uColorB, clamp(r * 0.68 + shimmerMix * 0.32, 0.0, 1.0));
    vec3 col = mix(auraTint, vec3(1.0, 0.97, 0.88), clamp(core * 0.92 + rays4 * 0.45, 0.0, 1.0));

    float pulse = 0.88 + 0.12 * sin(t * 2.8);
    float edgeFade = smoothstep(1.0, 0.62, r);
    float nearFade = smoothstep(0.35, 1.6, vCamDist);

    float intensity = (core * 1.12 + halo * 0.34 + rays4 * 0.72 + rays8 * 0.50 + dust * 0.95) * pulse;
    float alpha = clamp(intensity * edgeFade * nearFade * 0.88, 0.0, 1.0);

    // Modest HDR peak (~1.38) for silky golden/emerald bloom
    gl_FragColor = vec4(col * 1.32, alpha);
  }
`;

/**
 * Creates an additive starburst/stardust magic shimmer ShaderMaterial for the Rockefeller
 * Christmas Tree star halo, Santa's sleigh aura, and dropped gift sparkles.
 * @param {{ colorA?: number|string|THREE.Color, colorB?: number|string|THREE.Color }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createMagicSparkleMaterial({
  colorA = 0xffe08a,
  colorB = 0x5ef7c2
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) }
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
 * Updates animation time on a magic sparkle material.
 * @param {THREE.ShaderMaterial} mat
 * @param {{ time?: number }} [params]
 */
export function updateMagicSparkleUniforms(mat, { time = 0 } = {}) {
  if (!mat || !mat.uniforms) return;
  mat.uniforms.uTime.value = time;
}
