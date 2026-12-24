import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 localPos = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
    #endif
    vec4 wp = modelMatrix * localPos;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uWindStrength;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uIsCrosswalk;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.32);
    return fract(p.x * p.y);
  }

  void main() {
    // Weathered snow-dusted paint edges
    float edgeX = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
    float edgeY = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    float paintWear = 0.78 + 0.22 * hash21(floor(vWorldPos.xz * 4.5));

    // Frost micro-glitter across reflective road marking paint
    vec2 gCell = floor(vWorldPos.xz * 18.0);
    float gRnd = hash21(gCell);
    float glitter = step(0.92, gRnd) * (0.5 + 0.5 * sin(uTime * 4.2 + gRnd * 40.0));

    // Subtle rhythmic amber-white crosswalk pulse so dangerous high-speed crossings catch the eye!
    float walkWave = 0.0;
    if (uIsCrosswalk > 0.5) {
      walkWave = 0.18 + 0.22 * (0.5 + 0.5 * sin(uTime * 3.1 - (vWorldPos.x + vWorldPos.z) * 0.22));
    }

    vec3 col = uColor * (1.0 + walkWave) + vec3(0.85, 0.94, 1.15) * glitter * 0.45;
    if (uIsCrosswalk > 0.5) {
      col += vec3(0.28, 0.20, 0.08) * walkWave * 0.45;
    }

    float fogDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(fogDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    float alpha = uOpacity * edgeX * edgeY * paintWear * (1.0 - fogFactor * 0.85) * (1.0 + walkWave * 0.45);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

/**
 * Creates a snow-dusted shimmering GLSL ShaderMaterial compatible with THREE.InstancedMesh
 * for Manhattan lane dashes and dangerous crosswalk bars.
 * @param {{ color?: number|string|THREE.Color, opacity?: number, isCrosswalk?: boolean }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createRoadMarkingMaterial({ color = 0xd9b355, opacity = 0.56, isCrosswalk = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWindStrength: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uIsCrosswalk: { value: isCrosswalk ? 1.0 : 0.0 },
      uFogColor: { value: new THREE.Color(0x0a1528) },
      uFogDensity: { value: 0.0092 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}

/**
 * Updates animation uniforms for road marking shader materials.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, windStrength?: number }} params
 */
export function updateRoadMarkingUniforms(material, { time = 0, windStrength = 0 } = {}) {
  if (!material || !material.uniforms) return;
  material.uniforms.uTime.value = time;
  material.uniforms.uWindStrength.value = THREE.MathUtils.clamp(windStrength, 0, 1);
}
