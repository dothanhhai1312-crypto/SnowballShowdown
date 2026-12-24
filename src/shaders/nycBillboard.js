import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(1e-5));
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uSeed;
  uniform float uPalette;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Returns 3 vibrant neon hues per Times Square palette index (0..3)
  void getPaletteColors(float idx, out vec3 cA, out vec3 cB, out vec3 cC) {
    if (idx < 0.5) {
      // 0: Hot magenta / electric cyan / gold
      cA = vec3(1.00, 0.16, 0.58);
      cB = vec3(0.10, 0.88, 1.00);
      cC = vec3(1.00, 0.78, 0.20);
    } else if (idx < 1.5) {
      // 1: Electric blue / neon lime / crisp white
      cA = vec3(0.14, 0.45, 1.00);
      cB = vec3(0.42, 1.00, 0.28);
      cC = vec3(0.92, 0.96, 1.00);
    } else if (idx < 2.5) {
      // 2: Warm amber / crimson / violet
      cA = vec3(1.00, 0.56, 0.10);
      cB = vec3(1.00, 0.14, 0.26);
      cC = vec3(0.62, 0.22, 1.00);
    } else {
      // 3: Gold / ruby red / emerald holiday glow
      cA = vec3(1.00, 0.78, 0.18);
      cB = vec3(0.98, 0.16, 0.22);
      cC = vec3(0.16, 0.88, 0.44);
    }
  }

  void main() {
    vec2 uv = clamp(vUv, 0.0, 1.0);
    float t = uTime * (0.75 + 0.35 * fract(uSeed * 3.17)) + uSeed * 19.3;

    vec3 cA;
    vec3 cB;
    vec3 cC;
    getPaletteColors(uPalette, cA, cB, cC);

    // Subtle dark steel bezel framing the LED wall
    float borderX = smoothstep(0.0, 0.035, uv.x) * smoothstep(1.0, 0.965, uv.x);
    float borderY = smoothstep(0.0, 0.05, uv.y) * smoothstep(1.0, 0.95, uv.y);
    float screenMask = borderX * borderY;

    // 1. Kinetic dark-tinted background gradient with drifting diagonal light ribbons
    vec3 bg = mix(cA, cB, uv.x * 0.65 + 0.35 * sin(t * 0.45 + uv.y * 2.2)) * 0.24;
    float diagCoord = uv.x * 2.4 + uv.y * 1.1 - t * 0.55;
    float ribbonA = smoothstep(0.62, 0.98, sin(diagCoord * 3.14159));
    float ribbonB = smoothstep(0.70, 0.99, sin((uv.x * 3.6 - uv.y * 1.8 + t * 0.42) * 3.14159));
    vec3 col = bg + cA * ribbonA * 0.88 + cB * ribbonB * 0.72;

    // 2. Layout pattern chosen deterministically by uSeed (gives real variety across Times Square)
    float layoutMode = fract(uSeed * 7.13);
    if (layoutMode < 0.34) {
      // Bold stacked ad panels + glowing headline bars + sweeping highlight
      float panelRow = floor(uv.y * 4.0);
      vec2 pUv = vec2(uv.x, fract(uv.y * 4.0));
      float barX = step(0.08, pUv.x) * step(pUv.x, 0.35 + 0.55 * hash21(vec2(panelRow + uSeed, floor(t * 0.4))));
      float barY = step(0.22, pUv.y) * step(pUv.y, 0.78);
      vec3 panelCol = panelRow < 1.5 ? cC : (panelRow < 2.5 ? cB : cA);
      col = mix(col, panelCol * 1.25, barX * barY * 0.82);

      // Right-side animated circular brand emblem
      vec2 badgeUv = (uv - vec2(0.76, 0.5)) * vec2(1.0, 0.85);
      float bd = length(badgeUv);
      float ring = smoothstep(0.20, 0.17, bd) * smoothstep(0.11, 0.14, bd);
      float pulseCore = smoothstep(0.10 + 0.02 * sin(t * 4.0), 0.04, bd);
      col += cC * (ring * 1.45 + pulseCore * 1.15);
    } else if (layoutMode < 0.68) {
      // Kinetic geometric skyline / equalizer bars + ticker marquee
      float cols = 14.0;
      float colIdx = floor(uv.x * cols);
      float colFrac = fract(uv.x * cols);
      float h = 0.25 + 0.65 * abs(sin(t * 1.4 + colIdx * 0.75 + uSeed * 5.0));
      float barMask = step(0.14, colFrac) * step(colFrac, 0.86) * smoothstep(h, h - 0.04, uv.y - 0.18);
      vec3 barCol = mix(cB, cC, clamp(uv.y * 1.2, 0.0, 1.0));
      col = mix(col, barCol * 1.38, barMask * step(0.18, uv.y) * 0.88);

      // Bright scrolling headline ribbon across top
      float topBand = step(0.76, uv.y) * step(uv.y, 0.90);
      float ticker = step(0.25, fract(uv.x * 7.0 - t * 0.85));
      col = mix(col, mix(cA, cC, ticker) * 1.45, topBand * 0.9);
    } else {
      // Bold diagonal geometric blocks + radiant pulsing burst
      vec2 cUv = uv - vec2(0.5 + 0.12 * sin(t * 0.6), 0.5);
      float r = length(cUv * vec2(1.1, 1.0));
      float burst = smoothstep(0.45, 0.08, r) * (0.75 + 0.25 * sin(r * 24.0 - t * 4.2));
      col += cC * burst * 1.35;

      // Crisp horizontal glowing frame bars (marquee aesthetic)
      float frameBand = step(0.12, abs(uv.y - 0.5)) * step(abs(uv.y - 0.5), 0.28);
      float chevron = smoothstep(0.55, 0.95, sin((uv.x * 10.0 + abs(uv.y - 0.5) * 6.0 - t * 2.2) * 3.14159));
      col += mix(cA, cB, uv.x) * frameBand * chevron * 0.92;
    }

    // 3. Sweeping cinematic scanline pulse across the whole screen
    float sweepDist = (fract(uv.y - t * 0.22) - 0.5) * 9.0;
    float sweep = exp(-sweepDist * sweepDist);
    col += mix(cB, vec3(1.0), 0.5) * sweep * 0.48;

    // Subtle crisp animated ticker dot band along very bottom edge
    float tickerBand = step(0.05, uv.y) * step(uv.y, 0.12);
    float dotStrip = smoothstep(0.35, 0.75, sin((uv.x * 26.0 - t * 4.5) * 3.14159));
    col = mix(col, cC * 1.65, tickerBand * dotStrip * 0.85);

    // 4. Fine LED subpixel dot-matrix grid (smoothly faded at distance to avoid moire)
    float camDist = length(cameraPosition - vWorldPos);
    float gridFade = 1.0 - smoothstep(18.0, 95.0, camDist);
    vec2 ledCell = fract(uv * vec2(72.0, 42.0)) - 0.5;
    float ledDot = 1.0 - smoothstep(0.28, 0.49, length(ledCell));
    col *= mix(1.0, 0.74 + 0.40 * ledDot, gridFade * 0.65);

    // 5. HDR emissive output (1.2 - 1.9 on peaks) so post-process Bloom creates lush Times Square halos
    vec3 N = normalize(vWorldNormal + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    float angleBoost = 0.84 + 0.26 * clamp(abs(dot(N, V)), 0.0, 1.0);
    float flicker = 0.95 + 0.05 * sin(t * 9.5 + uSeed * 40.0);

    vec3 emissive = col * 1.28 * angleBoost * flicker;
    emissive = mix(vec3(0.04, 0.05, 0.09), emissive, screenMask);

    gl_FragColor = vec4(clamp(emissive, vec3(0.0), vec3(2.2)), 1.0);
  }
`;

/**
 * Creates an animated Times Square HDR LED billboard ShaderMaterial.
 * @param {{ seed?: number, palette?: number }} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createBillboardMaterial({ seed = 0, palette = 0 } = {}) {
  const safePalette = ((Math.floor(palette) % 4) + 4) % 4;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uPalette: { value: safePalette }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER
  });
}

/**
 * Updates animation time on a billboard material.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number }} params
 */
export function updateBillboardUniforms(material, { time = 0 } = {}) {
  if (!material || !material.uniforms) return;
  material.uniforms.uTime.value = time;
}
