import * as THREE from 'three';

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Pass 2: Extract bright HDR emitters (streetlamps, neon, headlights, cracks) with soft knee
const BRIGHT_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D tScene;
  uniform float uThreshold;
  uniform float uSoftKnee;

  varying vec2 vUv;

  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // Focus bloom on true high-intensity emitters (bulbs, neon, headlights, cracks) without hazing midtones
    float peak = mix(lum, max(col.r, max(col.g, col.b)), 0.55);

    float knee = uThreshold * uSoftKnee + 1e-4;
    float soft = clamp(peak - uThreshold + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / (4.0 * knee);
    float contrib = max(soft, peak - uThreshold) / max(peak, 1e-4);

    vec3 bright = max(col * contrib, vec3(0.0));
    gl_FragColor = vec4(bright, 1.0);
  }
`;

// Pass 3 & 4: Separable 9-tap Gaussian blur for silky amber halation
const BLUR_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D tInput;
  uniform vec2 uDirection;

  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.22702703;
    sum += texture2D(tInput, vUv + uDirection * 1.38461538).rgb * 0.31621622;
    sum += texture2D(tInput, vUv - uDirection * 1.38461538).rgb * 0.31621622;
    sum += texture2D(tInput, vUv + uDirection * 3.23076923).rgb * 0.07027027;
    sum += texture2D(tInput, vUv - uDirection * 3.23076923).rgb * 0.07027027;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// Pass 5: Scene + Bloom + Radial Speed Blur + Animated Crystalline Frost Vignette + ACES + Gamma
const COMPOSITE_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uTime;
  uniform float uFrostIntensity;
  uniform float uSpeedBlur;
  uniform float uBloomStrength;
  uniform vec2 uResolution;
  uniform vec2 uScreenWind;
  uniform float uWindStrength;
  uniform float uWindWarning;
  uniform float uEdgeWhiteout;
  uniform float uSprintChroma;
  uniform float uNearMissPulse;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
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
    for (int i = 0; i < 2; i++) {
      v += a * noise2(p);
      p = rot * p * 2.08 + vec2(13.7, 29.3);
      a *= 0.5;
    }
    return v * 1.333333;
  }

  // ACES Filmic Tone Mapping (Narkowicz approximation)
  vec3 acesToneMap(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 aspectCentered = vec2(centered.x * aspect, centered.y);
    float radialDist = length(aspectCentered);

    // 1. Subtle radial wind/speed blur stronger toward screen edges
    float blurAmt = clamp(uSpeedBlur, 0.0, 1.0);
    vec3 sceneColor;
    if (blurAmt > 0.005) {
      float edgeMask = smoothstep(0.18, 0.82, radialDist);
      vec2 stepDir = centered * (0.016 * blurAmt * edgeMask);
      vec3 acc = vec3(0.0);
      float wSum = 0.0;
      for (int i = 0; i < 6; i++) {
        float t = float(i) / 5.0;
        float w = 1.0 - t * 0.55;
        vec2 sampleUv = clamp(vUv - stepDir * t * 1.4, vec2(0.001), vec2(0.999));
        acc += texture2D(tScene, sampleUv).rgb * w;
        wSum += w;
      }
      sceneColor = acc / wSum;
    } else {
      sceneColor = texture2D(tScene, vUv).rgb;
    }

    // Subtle radial chromatic aberration ONLY during Scurry Sprint / Ramp Boost
    float chroma = clamp(uSprintChroma, 0.0, 1.0);
    if (chroma > 0.01) {
      float cAmt = chroma * 0.0042 * smoothstep(0.16, 0.88, radialDist);
      vec2 cOff = centered * cAmt;
      float rS = texture2D(tScene, clamp(vUv + cOff, vec2(0.001), vec2(0.999))).r;
      float bS = texture2D(tScene, clamp(vUv - cOff, vec2(0.001), vec2(0.999))).b;
      sceneColor = vec3(rS, sceneColor.g, bS);
    }

    // 2. Lush warm amber/neon/headlight bloom
    vec3 bloom = texture2D(tBloom, vUv).rgb;
    vec3 color = sceneColor + bloom * uBloomStrength;

    // 3. Soft organic lens mist & smoothstep-eased storm transitions (ZERO Voronoi cracks, zero hard jumps)
    float frost = smoothstep(0.0, 1.0, clamp(uFrostIntensity, 0.0, 1.0));
    float windStr = smoothstep(0.0, 1.0, clamp(uWindStrength, 0.0, 1.0));
    float windWarn = smoothstep(0.0, 1.0, clamp(uWindWarning, 0.0, 1.0));
    float windAny = max(windStr, windWarn * 0.45);

    float radialEdge = max(length(centered * vec2(1.78, 1.92)), max(abs(centered.x), abs(centered.y)) * 1.90);
    float vigBase = smoothstep(0.54, 1.18, radialEdge);
    // Subtle constant cozy nocturnal vignette
    color *= mix(1.0, 0.74, vigBase * 0.68);

    // Upwind lens direction: where wind blows FROM (-wDir)
    float wLen = length(uScreenWind);
    vec2 wDir = wLen > 1e-4 ? uScreenWind / wLen : vec2(1.0, 0.0);
    float upwind = wLen > 1e-4
      ? clamp(dot(normalize(centered + vec2(1e-4)), -wDir), 0.0, 1.0)
      : 0.0;
    float upwindBias = mix(1.0, mix(0.62, 1.42, upwind), clamp(windAny * 1.25, 0.0, 1.0));

    // Asymmetric directional blizzard mist sweeping from upwind screen edge (whisper during warning, lush in gust)
    if (windAny > 0.005 && radialEdge >= 0.34) {
      float upwindEdge = smoothstep(0.34, 1.08, radialEdge) * pow(upwind, 1.3);
      vec2 mistUv1 = aspectCentered * vec2(3.4, 4.8) - wDir * (uTime * (0.85 + windStr * 2.1));
      vec2 mistUv2 = aspectCentered * vec2(6.8, 9.2) - wDir * (uTime * (1.35 + windStr * 3.1)) + vec2(3.7, -2.1);
      float mist = fbm(mistUv1) * 0.65 + noise2(mistUv2) * 0.35;
      float mistMask = upwindEdge * smoothstep(0.18, 0.90, mist) * (windWarn * 0.24 + windStr * 0.44);
      vec3 mistColor = mix(vec3(0.54, 0.70, 0.94), vec3(0.78, 0.90, 1.06), windStr);
      color = mix(color, mistColor, clamp(mistMask, 0.0, 0.48));
    }

    // Soft organic frosted lens mist & blowing snow haze along outer viewport edges (zero cracked lines)
    if (frost > 0.005 && radialEdge >= 0.46) {
      vec2 drift = wDir * (uTime * (0.35 + windStr * 1.4));
      float softMist = fbm(aspectCentered * 3.8 - drift);
      float fineHaze = noise2(aspectCentered * 14.0 - wDir * (uTime * (0.9 + windStr * 2.4)));

      float edgeBand = smoothstep(0.56, 1.10, radialEdge + (softMist - 0.5) * 0.16 * frost + (upwindBias - 1.0) * 0.22);
      float frostMask = clamp(edgeBand * (0.52 + 0.48 * softMist), 0.0, 1.0) * frost * mix(1.0, upwindBias, 0.35);
      frostMask = clamp(frostMask, 0.0, 1.0);

      vec3 hazeColor = mix(vec3(0.46, 0.66, 0.94), vec3(0.84, 0.92, 1.06), fineHaze * 0.55 + 0.45 * softMist);
      color = mix(color, hazeColor, frostMask * 0.54);
    }

    // Soft powdery snow-whiteout veil at outer Manhattan void perimeter (ZERO Voronoi cracks!)
    float whiteout = smoothstep(0.0, 1.0, clamp(uEdgeWhiteout, 0.0, 1.0));
    if (whiteout > 0.01) {
      float wEdge = smoothstep(0.18, 0.96, radialEdge);
      float wNoise = fbm(aspectCentered * 2.8 - wDir * (uTime * 0.9)) * 0.7
        + noise2(aspectCentered * 8.5 + vec2(uTime * 0.4, -uTime * 0.25)) * 0.3;
      float wMask = clamp((wEdge * 0.85 + 0.22 * whiteout) * (0.68 + 0.42 * wNoise) * whiteout, 0.0, 0.84);
      vec3 whiteoutColor = vec3(0.70, 0.80, 0.94);
      color = mix(color, whiteoutColor, wMask);
    }

    // 4. Subtle cinematic warm-highlight / cool-shadow split grade + fierce winter squall cooling in gust
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    if (windStr > 0.01) {
      color = mix(color, vec3(luma), windStr * 0.20);
      color *= mix(vec3(1.0), vec3(0.93, 0.98, 1.07), windStr * 0.75);
    }
    color += vec3(-0.014, 0.004, 0.028) * (1.0 - smoothstep(0.0, 0.45, luma));
    color *= mix(vec3(0.97, 1.0, 1.04), vec3(1.05, 1.0, 0.94), smoothstep(0.32, 1.2, luma));

    // Adrenaline amber-red peripheral pulse when a speeding vehicle zooms right past you!
    float nm = clamp(uNearMissPulse, 0.0, 1.0);
    if (nm > 0.01) {
      float nmEdge = smoothstep(0.36, 1.08, radialEdge);
      vec3 nmColor = mix(vec3(1.0, 0.56, 0.12), vec3(1.0, 0.18, 0.24), 0.55);
      color = mix(color, color + nmColor * 0.62, nmEdge * nm * 0.85);
    }

    // 5. ACES filmic tone mapping + sRGB gamma
    color = acesToneMap(color * 1.02);
    color = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));

    // Subtle anti-banding dither for nocturnal sky gradients
    float dither = (hash21(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) / 255.0;
    color = clamp(color + dither, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
  }
`;

function createRenderTarget(width, height, type) {
  return new THREE.WebGLRenderTarget(Math.max(2, width), Math.max(2, height), {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    type,
    depthBuffer: true,
    stencilBuffer: false
  });
}

function createBloomTarget(width, height, type) {
  return new THREE.WebGLRenderTarget(Math.max(2, width), Math.max(2, height), {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    type,
    depthBuffer: false,
    stencilBuffer: false
  });
}

/**
 * Self-contained custom WebGLRenderTarget post-processing pipeline (zero external addon imports):
 * Scene -> Bright Threshold -> Separable Gaussian Bloom -> Composite (Frost Vignette, Speed Blur, ACES, Gamma).
 * @param {THREE.WebGLRenderer} renderer
 * @param {number} width
 * @param {number} height
 */
export function createPostProcessor(renderer, width, height) {
  const isWebGL2 = Boolean(renderer.capabilities && renderer.capabilities.isWebGL2);
  const hasHDR = isWebGL2
    ? Boolean(
        renderer.extensions.has('EXT_color_buffer_float') ||
          renderer.extensions.has('EXT_color_buffer_half_float')
      )
    : Boolean(
        renderer.extensions.has('OES_texture_half_float') &&
          renderer.extensions.has('EXT_color_buffer_half_float')
      );
  const rtType = hasHDR ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const pr = Math.min(renderer.getPixelRatio ? renderer.getPixelRatio() : 1, 2);
  const initialW = Math.max(2, Math.floor((width || 1280) * pr));
  const initialH = Math.max(2, Math.floor((height || 720) * pr));
  const bloomInitW = Math.max(2, Math.floor(initialW * 0.25));
  const bloomInitH = Math.max(2, Math.floor(initialH * 0.25));

  const sceneRT = createRenderTarget(initialW, initialH, rtType);
  const rtA = createBloomTarget(bloomInitW, bloomInitH, rtType);
  const rtB = createBloomTarget(bloomInitW, bloomInitH, rtType);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();

  const brightMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: sceneRT.texture },
      uThreshold: { value: hasHDR ? 1.12 : 0.82 },
      uSoftKnee: { value: 0.38 }
    },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: BRIGHT_FRAGMENT,
    depthTest: false,
    depthWrite: false
  });

  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtA.texture },
      uDirection: { value: new THREE.Vector2(1 / bloomInitW, 0) }
    },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    depthTest: false,
    depthWrite: false
  });

  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: sceneRT.texture },
      tBloom: { value: rtA.texture },
      uTime: { value: 0 },
      uFrostIntensity: { value: 0 },
      uSpeedBlur: { value: 0 },
      uBloomStrength: { value: 0.72 },
      uResolution: { value: new THREE.Vector2(initialW, initialH) },
      uScreenWind: { value: new THREE.Vector2(0, 0) },
      uWindStrength: { value: 0 },
      uWindWarning: { value: 0 },
      uEdgeWhiteout: { value: 0 },
      uSprintChroma: { value: 0 },
      uNearMissPulse: { value: 0 }
    },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: COMPOSITE_FRAGMENT,
    depthTest: false,
    depthWrite: false
  });

  const quadMesh = new THREE.Mesh(quadGeo, compositeMat);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  let bloomW = bloomInitW;
  let bloomH = bloomInitH;

  function setSize(w, h) {
    const ratio = Math.min(renderer.getPixelRatio ? renderer.getPixelRatio() : 1, 2);
    const pw = Math.max(2, Math.floor(w * ratio));
    const ph = Math.max(2, Math.floor(h * ratio));
    bloomW = Math.max(2, Math.floor(pw * 0.25));
    bloomH = Math.max(2, Math.floor(ph * 0.25));

    sceneRT.setSize(pw, ph);
    rtA.setSize(bloomW, bloomH);
    rtB.setSize(bloomW, bloomH);
    compositeMat.uniforms.uResolution.value.set(pw, ph);
  }

  function render(
    scene,
    camera,
    {
      time = 0,
      frostIntensity = 0,
      speedBlur = 0,
      bloomStrength = 0.72,
      screenWindX = 0,
      screenWindY = 0,
      windStrength = 0,
      windWarning = 0,
      edgeWhiteout = 0,
      sprintChroma = 0,
      nearMissPulse = 0
    } = {}
  ) {
    const prevTarget = renderer.getRenderTarget();

    // Pass 1: Render main 3D scene into offscreen RT
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    // Pass 2: Bright threshold extraction into quarter-res rtA
    brightMat.uniforms.tScene.value = sceneRT.texture;
    quadMesh.material = brightMat;
    renderer.setRenderTarget(rtA);
    renderer.clear();
    renderer.render(quadScene, orthoCam);

    // Pass 3 & 4: Dual-stride quarter-res separable H+V Gaussian blur (tight halo + wide dreamy halation)
    quadMesh.material = blurMat;

    blurMat.uniforms.tInput.value = rtA.texture;
    blurMat.uniforms.uDirection.value.set(1.25 / bloomW, 0);
    renderer.setRenderTarget(rtB);
    renderer.render(quadScene, orthoCam);

    blurMat.uniforms.tInput.value = rtB.texture;
    blurMat.uniforms.uDirection.value.set(0, 1.25 / bloomH);
    renderer.setRenderTarget(rtA);
    renderer.render(quadScene, orthoCam);

    blurMat.uniforms.tInput.value = rtA.texture;
    blurMat.uniforms.uDirection.value.set(2.85 / bloomW, 0);
    renderer.setRenderTarget(rtB);
    renderer.render(quadScene, orthoCam);

    blurMat.uniforms.tInput.value = rtB.texture;
    blurMat.uniforms.uDirection.value.set(0, 2.85 / bloomH);
    renderer.setRenderTarget(rtA);
    renderer.render(quadScene, orthoCam);

    // Pass 5: Final fullscreen composite to screen (or previous render target)
    compositeMat.uniforms.tScene.value = sceneRT.texture;
    compositeMat.uniforms.tBloom.value = rtA.texture;
    compositeMat.uniforms.uTime.value = time;
    compositeMat.uniforms.uFrostIntensity.value = THREE.MathUtils.clamp(frostIntensity, 0, 1);
    compositeMat.uniforms.uSpeedBlur.value = THREE.MathUtils.clamp(speedBlur, 0, 1);
    compositeMat.uniforms.uBloomStrength.value = Math.max(0, bloomStrength);
    compositeMat.uniforms.uScreenWind.value.set(screenWindX, screenWindY);
    compositeMat.uniforms.uWindStrength.value = THREE.MathUtils.clamp(windStrength, 0, 1);
    compositeMat.uniforms.uWindWarning.value = THREE.MathUtils.clamp(windWarning, 0, 1);
    compositeMat.uniforms.uEdgeWhiteout.value = THREE.MathUtils.clamp(edgeWhiteout, 0, 1);
    if (compositeMat.uniforms.uSprintChroma) {
      compositeMat.uniforms.uSprintChroma.value = THREE.MathUtils.clamp(sprintChroma, 0, 1);
    }
    if (compositeMat.uniforms.uNearMissPulse) {
      compositeMat.uniforms.uNearMissPulse.value = THREE.MathUtils.clamp(nearMissPulse, 0, 1);
    }

    quadMesh.material = compositeMat;
    renderer.setRenderTarget(prevTarget);
    renderer.render(quadScene, orthoCam);
  }

  function dispose() {
    sceneRT.dispose();
    rtA.dispose();
    rtB.dispose();
    quadGeo.dispose();
    brightMat.dispose();
    blurMat.dispose();
    compositeMat.dispose();
  }

  return { setSize, render, dispose };
}
