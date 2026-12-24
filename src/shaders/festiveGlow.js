import * as THREE from 'three';

const HALO_VERTEX = /* glsl */ `
  uniform float uSize;
  varying vec2 vUv;
  varying float vCamDist;

  void main() {
    vUv = uv;
    vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vCamDist = max(-mvCenter.z, 0.01);
    // Camera-facing billboard quad via view-space offset
    mvCenter.xy += position.xy * uSize;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const HALO_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uWindStrength;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vCamDist;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    if (d > 1.0) discard;

    float angle = atan(p.y, p.x);

    // Warm golden-amber core + soft exponential bloom glow
    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 5.2);

    // Anamorphic horizontal streak + 6-point crystalline winter starburst rays
    float anamorphic = exp(-p.y * p.y * 85.0) * exp(-abs(p.x) * 3.1) * 0.65;
    float rays6 = pow(max(0.0, cos(angle * 3.0 + uTime * 0.12)), 14.0) * exp(-d * 3.6) * 0.52;
    float twinkle = 0.88 + 0.12 * sin(uTime * (3.2 + uWindStrength * 5.0) + angle * 2.0);

    // Gentle distance fade so close camera never clips harshly and distant lamps stay crisp
    float nearFade = smoothstep(1.2, 4.5, vCamDist);
    float farFade = 1.0 - smoothstep(55.0, 95.0, vCamDist);

    float intensity = (core * 1.15 + halo * 0.42 + anamorphic + rays6) * twinkle;
    vec3 col = mix(uColor, vec3(1.0, 0.96, 0.86), clamp(core * 0.9 + anamorphic * 0.4, 0.0, 1.0));
    float alpha = clamp(intensity * uOpacity * nearFade * farFade, 0.0, 1.0);

    gl_FragColor = vec4(col * 1.25, alpha);
  }
`;

/**
 * Creates a camera-facing anamorphic 6-point starburst streetlamp halo ShaderMaterial.
 * @param {{ color?: number|string|THREE.Color, opacity?: number, size?: number }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createLampHaloMaterial({ color = 0xffbd5c, opacity = 0.62, size = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWindStrength: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uSize: { value: size },
    },
    vertexShader: HALO_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Updates animated uniforms for the streetlamp halo shader.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, windStrength?: number }} params
 */
export function updateLampHaloUniforms(material, { time = 0, windStrength = 0 } = {}) {
  if (!material || !material.uniforms) return;
  material.uniforms.uTime.value = time;
  material.uniforms.uWindStrength.value = THREE.MathUtils.clamp(windStrength, 0, 1);
}

const AURA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURA_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;

  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    // Dual expanding crystalline golden-aurora ripples hugging the ground
    float wave1 = fract(r * 1.4 - uTime * 0.28);
    float ring1 = exp(-pow((wave1 - 0.5) * 8.5, 2.0)) * (1.0 - r);
    float border = exp(-pow((r - 0.86) * 18.0, 2.0));
    float petals = 0.65 + 0.35 * sin(angle * 8.0 + uTime * 1.1);
    float centerGlow = exp(-r * r * 4.5) * 0.35;

    float edgeFade = smoothstep(1.0, 0.72, r);
    vec3 col = mix(uInnerColor, uOuterColor, r) * (1.1 + petals * 0.28);
    float alpha = clamp((ring1 * 0.52 + border * 0.58 * petals + centerGlow) * edgeFade, 0.0, 0.85);

    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Creates a subtle ground-hugging golden-aurora ripple disc for Discovery Statues.
 * @returns {THREE.ShaderMaterial}
 */
export function createStatueAuraMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInnerColor: { value: new THREE.Color(0xffe08a) },
      uOuterColor: { value: new THREE.Color(0x3ce6c6) },
    },
    vertexShader: AURA_VERTEX,
    fragmentShader: AURA_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

/**
 * Updates animation time for the statue base aura shader.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number }} params
 */
export function updateStatueAuraUniforms(material, { time = 0 } = {}) {
  if (!material || !material.uniforms) return;
  material.uniforms.uTime.value = time;
}
