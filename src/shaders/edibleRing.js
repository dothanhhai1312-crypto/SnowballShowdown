import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vLocalXZ;

  void main() {
    vUv = uv;
    vLocalXZ = position.xz;

    vec4 localPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * localPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uMintColor;
  uniform vec3 uGoldColor;

  varying vec2 vUv;
  varying vec2 vLocalXZ;

  void main() {
    float r = length(vLocalXZ);
    float angle = atan(vLocalXZ.y, vLocalXZ.x);

    // Smooth radial ring profile matching RingGeometry(0.76, 1.0)
    float radial = smoothstep(0.72, 0.80, r) * smoothstep(1.02, 0.94, r);
    float innerEdge = exp(-pow((r - 0.81) * 28.0, 2.0));
    float outerSoft = smoothstep(1.0, 0.78, r);

    // Rotating dashed crystalline arcs
    float spin = angle + uTime * 1.45;
    float dashes = 0.55 + 0.45 * sin(spin * 6.0);
    float crispArc = smoothstep(0.18, 0.82, sin(spin * 6.0));
    float shimmerWave = 0.5 + 0.5 * sin(angle * 2.0 - uTime * 2.8);

    // Breathing mint-to-gold harmonic glow
    float breathe = 0.84 + 0.16 * sin(uTime * 4.4);
    vec3 col = mix(uMintColor, uGoldColor, shimmerWave * 0.58 + innerEdge * 0.35);
    col *= 1.15 + crispArc * 0.55 + innerEdge * 0.75;

    float alpha = (radial * dashes * 0.62 + innerEdge * 0.48 + outerSoft * 0.08 * crispArc) * breathe;
    if (alpha <= 0.01) discard;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

/**
 * Creates a rotating crystalline GLSL ShaderMaterial compatible with THREE.InstancedMesh
 * for Tasty Planet-style absorbable pickup ground rings.
 * @returns {THREE.ShaderMaterial}
 */
export function createEdibleRingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMintColor: { value: new THREE.Color(0x5ef7c2) },
      uGoldColor: { value: new THREE.Color(0xffd76a) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
}

/**
 * Updates animation time for the instanced edible ring shader.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number }} params
 */
export function updateEdibleRingUniforms(material, { time = 0 } = {}) {
  if (!material || !material.uniforms) return;
  material.uniforms.uTime.value = time;
}
