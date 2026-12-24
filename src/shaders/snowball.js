import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uCrackLevel;
  uniform float uBallRadius;

  varying vec3 vLocalPos;
  varying vec3 vLocalNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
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
    vec3 dir = normalize(position + vec3(1e-5));
    // Subtle packed-snow lumpiness that spins with the ball
    float lump = (noise3(dir * 3.8) - 0.5) * 0.028 + (noise3(dir * 8.2 + 5.1) - 0.5) * 0.012;
    vec3 displaced = position + normal * (lump * length(position));

    vLocalPos = dir;
    vLocalNormal = normalize(normal + vec3(1e-5));

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(1e-5));

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uCrackLevel;
  uniform float uWetness;
  uniform vec3 uLampPos;
  uniform vec3 uLampColor;
  uniform vec3 uMoonDir;
  uniform float uBallRadius;
  uniform float uSprintLevel;
  uniform float uLandPulse;
  uniform float uAirHeight;

  varying vec3 vLocalPos;
  varying vec3 vLocalNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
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

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.07 + vec3(3.1, 7.4, 1.9);
      a *= 0.5;
    }
    return v;
  }

  // 3D Voronoi cell edge distance (F2 - F1) for natural fracture webs
  vec2 voronoiEdge3D(vec3 p) {
    vec3 n = floor(p);
    vec3 f = fract(p);

    float md1 = 8.0;
    float md2 = 8.0;

    for (int k = -1; k <= 1; k++) {
      for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
          vec3 g = vec3(float(i), float(j), float(k));
          vec3 o = hash33(n + g);
          vec3 r = g + o - f;
          float d = dot(r, r);
          if (d < md1) {
            md2 = md1;
            md1 = d;
          } else if (d < md2) {
            md2 = d;
          }
        }
      }
    }
    return vec2(sqrt(md1), sqrt(md2) - sqrt(md1));
  }

  void main() {
    vec3 localDir = normalize(vLocalPos + vec3(1e-5));
    vec3 N = normalize(vWorldNormal + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));

    // Scale noise gently with ball size so huge balls still look snowy & detailed
    float sizeScale = clamp(uBallRadius / 0.42, 0.75, 2.8);

    // 1. Procedural 3D snow grain + normal perturbation
    float macroSnow = fbm3(localDir * (4.2 + sizeScale * 0.6));
    float fineGrain = noise3(localDir * (22.0 + sizeScale * 4.0));
    float microGrain = noise3(localDir * 52.0);

    // Perturb world normal slightly with local 3D snow relief
    float eps = 0.04;
    float gx = noise3((localDir + vec3(eps, 0.0, 0.0)) * 14.0) - noise3((localDir - vec3(eps, 0.0, 0.0)) * 14.0);
    float gy = noise3((localDir + vec3(0.0, eps, 0.0)) * 14.0) - noise3((localDir - vec3(0.0, eps, 0.0)) * 14.0);
    float gz = noise3((localDir + vec3(0.0, 0.0, eps)) * 14.0) - noise3((localDir - vec3(0.0, 0.0, eps)) * 14.0);
    N = normalize(N + vec3(gx, gy, gz) * (0.28 * (1.0 - uWetness * 0.55)));

    // 2. Base albedo — crisp nocturnal blue-white packed snow
    vec3 snowFresh = vec3(0.84, 0.90, 0.98);
    vec3 snowShadowTint = vec3(0.45, 0.58, 0.80);
    vec3 albedo = mix(snowShadowTint, snowFresh, smoothstep(0.22, 0.82, macroSnow * 0.78 + fineGrain * 0.22));

    // Subtle icy blue-gray slush patches when wet
    float wetMask = clamp(uWetness * (0.72 + 0.45 * macroSnow), 0.0, 1.0);
    vec3 wetAlbedo = mix(vec3(0.32, 0.37, 0.46), vec3(0.46, 0.43, 0.41), 0.35);
    albedo = mix(albedo, wetAlbedo, wetMask * 0.72);

    // 3. Lighting: Ambient moonlight + closest warm amber streetlamp
    vec3 moonDir = normalize(uMoonDir);
    float moonWrap = clamp((dot(N, moonDir) + 0.45) / 1.45, 0.0, 1.0);
    float moonSpec = pow(max(dot(N, normalize(moonDir + V)), 0.0), mix(18.0, 78.0, wetMask));

    vec3 toLamp = uLampPos - vWorldPos;
    float lampDist = length(toLamp);
    vec3 lampDir = toLamp / max(lampDist, 1e-4);
    float lampAtten = 1.0 / (1.0 + 0.018 * lampDist * lampDist);
    float lampWrap = clamp((dot(N, lampDir) + 0.38) / 1.38, 0.0, 1.0);
    float lampSpec = pow(max(dot(N, normalize(lampDir + V)), 0.0), mix(22.0, 96.0, wetMask));

    // Cozy nocturnal sky hemisphere ambient
    float hemi = N.y * 0.5 + 0.5;
    vec3 ambient = mix(vec3(0.08, 0.13, 0.24), vec3(0.24, 0.34, 0.54), hemi);

    // Fake Subsurface Scattering (soft translucent glow through packed snow edges)
    float sssMoon = pow(clamp(dot(-moonDir, V) * 0.5 + 0.5, 0.0, 1.0), 2.4) * (0.35 + 0.65 * (1.0 - max(dot(N, V), 0.0)));
    float sssLamp = pow(clamp(dot(-lampDir, V) * 0.5 + 0.5, 0.0, 1.0), 2.2) * lampAtten;
    vec3 sssColor = vec3(0.22, 0.52, 0.78) * sssMoon * 0.36
                  + vec3(1.0, 0.64, 0.32) * sssLamp * 0.55;

    // Warm/cold dual rim lighting for strong silhouette readability against night snow
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.0);
    float coldRimMask = clamp(dot(N, moonDir) * 0.5 + 0.65, 0.0, 1.0);
    float warmRimMask = clamp(dot(N, lampDir) * 0.6 + 0.45, 0.0, 1.0);
    vec3 rimLight = vec3(0.45, 0.74, 1.15) * fresnel * coldRimMask * 0.62
                  + uLampColor * fresnel * warmRimMask * (0.45 + 1.15 * lampAtten);

    // Iridescent ice-crystal thin-film pearlescence along grazing rims
    float iriPhase = ndv * 5.2 + macroSnow * 2.6 + localDir.y * 1.4 + uTime * 0.35;
    vec3 iriTint = 0.5 + 0.5 * cos(iriPhase + vec3(0.0, 2.094, 4.188));
    vec3 icePearl = mix(vec3(0.45, 0.85, 1.15), iriTint, 0.58) * fresnel * (1.0 - wetMask * 0.6) * 0.48;
    rimLight += icePearl;

    // Scurry Sprint frost-energy rim glow
    if (uSprintLevel > 0.01) {
      float sprintBand = smoothstep(0.0, 1.0, uSprintLevel);
      vec3 sprintGlow = mix(vec3(0.28, 0.92, 1.45), vec3(0.85, 0.96, 1.65), fresnel);
      rimLight += sprintGlow * pow(1.0 - ndv, 2.2) * sprintBand * 0.85;
    }

    // Hop Landing frost ripple wave sweeping upward across the snowball
    if (uLandPulse > 0.01) {
      float normY = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
      float wavePos = 1.0 - uLandPulse;
      float ripple = exp(-pow((normY - wavePos) * 7.5, 2.0)) * uLandPulse;
      rimLight += vec3(0.68, 0.94, 1.35) * ripple * 0.92;
    }

    // Wet/warm melt sheen (glossy specular + faint warm thermal rim)
    vec3 wetSheen = (vec3(0.68, 0.84, 1.1) * moonSpec * 0.85
                   + uLampColor * lampSpec * (0.9 + 1.4 * lampAtten)) * wetMask;
    vec3 drySheen = vec3(0.7, 0.82, 1.0) * moonSpec * 0.14
                  + uLampColor * lampSpec * lampAtten * 0.28;

    vec3 color = albedo * (ambient + vec3(0.44, 0.58, 0.85) * moonWrap * 0.78 + uLampColor * lampWrap * lampAtten * 1.45);
    color += sssColor * (1.0 - wetMask * 0.45);
    color += rimLight;
    color += drySheen + wetSheen;

    // Warm steam/salt thermal melt tint near bottom/edges when wetness is high
    float meltTintMask = smoothstep(0.1, 0.9, uWetness) * (1.0 - hemi * 0.45);
    color += vec3(0.32, 0.16, 0.07) * meltTintMask * (0.45 + 0.55 * fresnel);

    // 4. Micro-sparkle ice crystals rotating with the snowball
    vec3 sparkCell = floor(localDir * 36.0);
    vec3 sparkRnd = hash33(sparkCell);
    float sparkAlign = pow(max(dot(normalize(N + (sparkRnd - 0.5) * 0.9), normalize(lampDir + V)), 0.0), 36.0);
    float sparkAlignMoon = pow(max(dot(normalize(N + (sparkRnd - 0.5) * 0.9), normalize(moonDir + V)), 0.0), 42.0);
    float sparkMask = step(0.84, sparkRnd.z) * (1.0 - wetMask * 0.75);
    float sparkBoost = 1.35 + uSprintLevel * 0.95 + clamp(uAirHeight * 0.2, 0.0, 0.4);
    color += (uLampColor * sparkAlign * (0.6 + 1.8 * lampAtten) + vec3(0.85, 0.95, 1.25) * sparkAlignMoon * 0.8) * sparkMask * sparkBoost;

    // 5. Procedural glowing fracture / crack web controlled by uCrackLevel (0..1)
    float crackLvl = clamp(uCrackLevel, 0.0, 1.0);
    if (crackLvl > 0.01) {
      vec3 warped = localDir * 3.1 + (fbm3(localDir * 7.5) - 0.5) * 0.52;
      vec2 vPrimary = voronoiEdge3D(warped);
      vec2 vSecondary = voronoiEdge3D(warped * 2.15 + vec3(2.3, -1.7, 4.1));

      float primaryWidth = mix(0.012, 0.115, crackLvl);
      float secondaryWidth = mix(0.0, 0.072, smoothstep(0.28, 1.0, crackLvl));

      float crackA = 1.0 - smoothstep(0.0, primaryWidth, vPrimary.y);
      float crackB = (1.0 - smoothstep(0.0, secondaryWidth, vSecondary.y)) * smoothstep(0.22, 0.75, crackLvl);
      float crackMask = clamp(max(crackA, crackB * 0.85), 0.0, 1.0);

      // Deep dark crevice border
      float creviceWidth = primaryWidth * 2.1;
      float creviceAO = 1.0 - smoothstep(0.0, creviceWidth, vPrimary.y);
      color = mix(color, color * vec3(0.22, 0.34, 0.55), creviceAO * crackLvl * 0.78);

      // Pulsing fracture glow: icy-cyan at moderate damage -> blazing amber-red at high stress
      float stress = smoothstep(0.45, 0.95, crackLvl);
      float pulse = 0.78 + 0.22 * sin(uTime * mix(3.5, 11.0, stress) + vPrimary.x * 8.0);
      vec3 cyanCrack = vec3(0.20, 0.92, 1.35);
      vec3 hotCrack = vec3(1.85, 0.42, 0.16);
      vec3 crackGlow = mix(cyanCrack, hotCrack, stress) * pulse;

      // Narrow bright center core inside the dark fracture
      float innerCore = 1.0 - smoothstep(0.0, primaryWidth * 0.55, vPrimary.y);
      color = mix(color, vec3(0.05, 0.08, 0.15), crackMask * 0.72);
      color += crackGlow * (innerCore * 1.15 + crackMask * 0.55) * smoothstep(0.05, 0.45, crackLvl);
    }

    // Fine snow powder micro-variation
    color *= 0.94 + 0.12 * microGrain;

    gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
  }
`;

/**
 * Creates the multi-layer GLSL ShaderMaterial for the rolling snowball.
 * @returns {THREE.ShaderMaterial}
 */
export function createSnowballMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCrackLevel: { value: 0 },
      uWetness: { value: 0 },
      uLampPos: { value: new THREE.Vector3(4, 6, 0) },
      uLampColor: { value: new THREE.Color(0xffb347) },
      uMoonDir: { value: new THREE.Vector3(-0.42, 0.78, -0.46).normalize() },
      uBallRadius: { value: 0.42 },
      uSprintLevel: { value: 0 },
      uLandPulse: { value: 0 },
      uAirHeight: { value: 0 }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER
  });
}

/**
 * Updates animated uniforms for the snowball material.
 * @param {THREE.ShaderMaterial} material
 * @param {{ time?: number, crackLevel?: number, wetness?: number, lampPos?: {x:number,y:number,z:number}, ballRadius?: number }} params
 */
export function updateSnowballUniforms(
  material,
  {
    time = 0,
    crackLevel = 0,
    wetness = 0,
    lampPos = { x: 4, y: 6, z: 0 },
    ballRadius = 0.42,
    sprintLevel = 0,
    landPulse = 0,
    airHeight = 0
  } = {}
) {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;
  u.uTime.value = time;
  u.uCrackLevel.value = THREE.MathUtils.clamp(crackLevel, 0, 1);
  u.uWetness.value = THREE.MathUtils.clamp(wetness, 0, 1);
  if (lampPos) {
    u.uLampPos.value.set(lampPos.x ?? 4, lampPos.y ?? 6, lampPos.z ?? 0);
    if (lampPos.color !== undefined) {
      u.uLampColor.value.set(lampPos.color);
    }
  }
  u.uBallRadius.value = Math.max(0.1, ballRadius);
  if (u.uSprintLevel) u.uSprintLevel.value = THREE.MathUtils.clamp(sprintLevel, 0, 1);
  if (u.uLandPulse) u.uLandPulse.value = THREE.MathUtils.clamp(landPulse, 0, 1);
  if (u.uAirHeight) u.uAirHeight.value = Math.max(0, airHeight);
}
