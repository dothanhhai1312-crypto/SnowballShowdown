import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uSeed;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec3 texCol = texture2D(uMap, vUv).rgb;
    float lum = dot(texCol, vec3(0.2126, 0.7152, 0.0722));

    // Subtle organic neon transformer buzz + occasional gentle flicker
    float buzz = 0.94 + 0.06 * sin(uTime * 11.0 + uSeed * 13.7);
    float microDip = smoothstep(0.96, 1.0, sin(uTime * 2.1 + uSeed * 7.3) * sin(uTime * 7.4 + uSeed * 3.1));
    float flicker = buzz * (1.0 - microDip * 0.22);

    // Delicate moving glass sheen scanline
    float scan = exp(-pow((fract(vUv.y - uTime * 0.35 + uSeed) - 0.5) * 10.0, 2.0)) * 0.24;

    // Hot white-tinted plasma core inside bright tubes + colored glass outer aura
    float core = smoothstep(0.45, 0.95, lum);
    vec3 col = mix(texCol * uColor * 1.15, mix(texCol, vec3(1.0, 0.97, 0.92), 0.35) * 1.38, core);
    col = (col + uColor * scan * (0.35 + core * 0.65)) * flicker;

    // Match nocturnal exp2 fog so distant signs integrate softly into the blizzard
    float fogDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(fogDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor * 0.88, 0.0, 1.0));

    gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.6)), 1.0);
  }
`;

/**
 * Creates an animated glowing neon tube ShaderMaterial wrapping an existing neon canvas texture.
 * @param {number|string|THREE.Color} colorHex
 * @param {THREE.Texture} texture
 * @param {number} [seed=0]
 * @returns {THREE.ShaderMaterial}
 */
export function createNeonTubeMaterial(colorHex, texture, seed = 0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uSeed: { value: seed },
      uFogColor: { value: new THREE.Color(0x0a1528) },
      uFogDensity: { value: 0.0092 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });
}

/**
 * Updates animation time for a neon tube shader material.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number }} params
 */
export function updateNeonTubeUniforms(material, { time = 0 } = {}) {
  if (!material || !material.uniforms) return;
  material.uniforms.uTime.value = time;
}
