import * as THREE from 'three';
import { createSnowballMaterial, updateSnowballUniforms } from '../shaders/snowball.js';
import { createBlizzardPoints, createGroundDriftPoints } from '../shaders/blizzardParticles.js';
import { createPostProcessor } from '../shaders/postProcess.js';
import { TrailMap } from './trailMap.js';
import { MouseRig } from './mouseRig.js';
import { WorldRenderer, buildPropMesh } from './worldRenderer.js';
import { SantaRenderer } from './santaRenderer.js';

const MAX_BURST_PARTICLES = 320;
const OPEN_WORLD_FOG_COLOR = 0x0a1528;
const OPEN_WORLD_FOG_DENSITY = 0.0092;

const _tmpQuat = new THREE.Quaternion();
const _tmpVec = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function shortestAngleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Orchestrates the Open-World Midtown Manhattan nocturnal blizzard scene,
 * interpolated 2nd-order snowball & mouse rig, 360° camera with dynamic FOV,
 * GPU blizzard snowfall, burst particle pool, and fullscreen post-processing.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;

    const width = Math.max(1, canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // PostProcessor applies ACES + gamma.

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(OPEN_WORLD_FOG_COLOR);
    this.scene.fog = new THREE.FogExp2(OPEN_WORLD_FOG_COLOR, OPEN_WORLD_FOG_DENSITY);

    this.camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 500);
    this.camera.position.set(0, 5.2, -220);

    this._initLightsAndSky();
    this._initSnowball();
    this._initBurstParticles();

    this.trailMap = new TrailMap(64, 512);
    this.mouseRig = new MouseRig();
    this.scene.add(this.mouseRig.group);

    this.worldRenderer = new WorldRenderer(this.scene, this.trailMap);
    this.santaRenderer = new SantaRenderer(this.scene);
    this.blizzard = createBlizzardPoints(5200, 40);
    this.scene.add(this.blizzard.points);
    this.groundDrift = createGroundDriftPoints(1800, 36);
    this.scene.add(this.groundDrift.points);

    this.postProcessor = createPostProcessor(this.renderer, width, height);

    this._camCurrentPos = new THREE.Vector3(0, 5.2, -220);
    this._camCurrentLook = new THREE.Vector3(0, 2.0, -206);
    this._smoothedYaw = Math.PI;
    this._smoothedPitch = 0.46;
    this._smoothedFov = 55;
    this._smoothedRoll = 0;
    this._smoothedWindStr = 0;
    this._smoothedWindWarn = 0;
    this._smoothedWindX = 1;
    this._smoothedWindZ = 0;
    this._smoothedFrost = 0;
    this._smoothedFogDensity = OPEN_WORLD_FOG_DENSITY;
    this._shakeAmount = 0;
    this._shatterFlash = 0;
    this._pickupPop = 0;
    this._squashY = 0;
    this._squashVel = 0;
    this._fleeSprayTimer = 0;
    this._stuckMeshes = new Map();
    this._firstFrame = true;
    this._steamTimer = 0;
  }

  _initLightsAndSky() {
    // Cozy blue moonlit ambient fill + subtle ground bounce.
    this.hemiLight = new THREE.HemisphereLight(0x6d93ca, 0x101c31, 0.72);
    this.scene.add(this.hemiLight);

    // Cool directional moonlight carving dramatic NYC skyline silhouettes.
    this.moonLight = new THREE.DirectionalLight(0xaacaff, 0.68);
    this.moonLight.position.set(-45, 72, -35);
    this.scene.add(this.moonLight);

    // Subtle twilight gradient sky dome sized generously for the 500m Midtown vista.
    const skyGeo = new THREE.SphereGeometry(420, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x050a18) },
        uMidColor: { value: new THREE.Color(0x0d1d38) },
        uHorizonColor: { value: new THREE.Color(0x1f3252) },
        uCityGlow: { value: new THREE.Color(0x4a312c) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uCityGlow;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, h));
          col = mix(col, uTopColor, smoothstep(0.20, 0.85, h));
          // Faint warm amber light-pollution glow rising off Midtown Manhattan (+Z horizon)
          float southGlow = smoothstep(-0.2, 0.9, vWorldDir.z) * (1.0 - smoothstep(0.0, 0.28, h));
          col += uCityGlow * southGlow * 0.42;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);
  }

  _initSnowball() {
    this.ballGroup = new THREE.Group();
    this.ballGroup.name = 'SnowballGroup';
    this.scene.add(this.ballGroup);

    this.snowballMat = createSnowballMaterial();
    const sphereGeo = new THREE.SphereGeometry(1, 48, 36);
    this.snowballMesh = new THREE.Mesh(sphereGeo, this.snowballMat);
    this.ballGroup.add(this.snowballMesh);

    this.stuckDebrisGroup = new THREE.Group();
    this.stuckDebrisGroup.name = 'StuckDebrisGroup';
    this.ballGroup.add(this.stuckDebrisGroup);
  }

  _initBurstParticles() {
    this._burstPositions = new Float32Array(MAX_BURST_PARTICLES * 3);
    this._burstColors = new Float32Array(MAX_BURST_PARTICLES * 3);
    this._burstSizes = new Float32Array(MAX_BURST_PARTICLES);
    this._burstAlphas = new Float32Array(MAX_BURST_PARTICLES);

    this._burstData = [];
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this._burstData.push({
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        baseSize: 0.15,
        gravity: 9.0,
      });
      this._burstAlphas[i] = 0;
      this._burstPositions[i * 3 + 1] = -999;
    }

    this._burstGeo = new THREE.BufferGeometry();
    this._burstGeo.setAttribute('position', new THREE.BufferAttribute(this._burstPositions, 3));
    this._burstGeo.setAttribute('aColor', new THREE.BufferAttribute(this._burstColors, 3));
    this._burstGeo.setAttribute('aSize', new THREE.BufferAttribute(this._burstSizes, 1));
    this._burstGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this._burstAlphas, 1));

    this._burstMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * 290.0 / max(0.5, -mv.z), 1.0, 46.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float mask = smoothstep(1.0, 0.25, d);
          gl_FragColor = vec4(vColor, mask * vAlpha);
        }
      `,
    });

    this.burstPoints = new THREE.Points(this._burstGeo, this._burstMat);
    this.burstPoints.frustumCulled = false;
    this.scene.add(this.burstPoints);
    this._burstCursor = 0;
  }

  _spawnBurst(
    x,
    y,
    z,
    count,
    { speed = 4.0, spread = 1.0, upward = 2.6, size = 0.22, life = 0.75, color = 0xdbeeff, gravity = 9.0 } = {}
  ) {
    const col = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const idx = this._burstCursor;
      this._burstCursor = (this._burstCursor + 1) % MAX_BURST_PARTICLES;

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85) * spread;
      this._burstPositions[idx * 3] = x + (Math.random() - 0.5) * 0.28;
      this._burstPositions[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.2;
      this._burstPositions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.28;

      this._burstColors[idx * 3] = col.r;
      this._burstColors[idx * 3 + 1] = col.g;
      this._burstColors[idx * 3 + 2] = col.b;

      const p = this._burstData[idx];
      p.active = true;
      p.vx = Math.cos(angle) * spd;
      p.vy = upward * (0.4 + Math.random() * 0.9);
      p.vz = Math.sin(angle) * spd;
      p.life = 0;
      p.maxLife = life * (0.65 + Math.random() * 0.65);
      p.baseSize = size * (0.65 + Math.random() * 0.75);
      p.gravity = gravity;
      this._burstSizes[idx] = p.baseSize;
      this._burstAlphas[idx] = 0.95;
    }
  }

  _updateBurstParticles(dt) {
    let anyActive = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const p = this._burstData[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._burstAlphas[i] = 0;
        continue;
      }
      p.vy -= p.gravity * dt;
      this._burstPositions[i * 3] += p.vx * dt;
      this._burstPositions[i * 3 + 1] += p.vy * dt;
      this._burstPositions[i * 3 + 2] += p.vz * dt;
      const t = p.life / p.maxLife;
      this._burstAlphas[i] = (1 - t) * 0.92;
      this._burstSizes[i] = p.baseSize * (1 - t * 0.35);
    }
    if (anyActive) {
      this._burstGeo.attributes.position.needsUpdate = true;
      this._burstGeo.attributes.aColor.needsUpdate = true;
      this._burstGeo.attributes.aSize.needsUpdate = true;
      this._burstGeo.attributes.aAlpha.needsUpdate = true;
    }
  }

  _syncStuckDebris(sim, ballRadius) {
    const stuckList = sim.stuckDebris || [];
    const seen = new Set();
    const r = ballRadius;

    for (const item of stuckList) {
      seen.add(item.id);
      let entry = this._stuckMeshes.get(item.id);
      if (!entry) {
        const mesh = buildPropMesh(item.kind, item.color, item.radius, item.height);
        this.stuckDebrisGroup.add(mesh);
        entry = { mesh, localDir: item.localDir || { x: 0, y: 1, z: 0 } };
        this._stuckMeshes.set(item.id, entry);
      }

      const d = entry.localDir;
      _tmpVec.set(d.x, d.y, d.z).normalize();
      entry.mesh.position.copy(_tmpVec).multiplyScalar(r * 0.86);
      _tmpQuat.setFromUnitVectors(_up, _tmpVec);
      entry.mesh.quaternion.copy(_tmpQuat);
    }

    for (const [id, entry] of this._stuckMeshes) {
      if (!seen.has(id)) {
        this.stuckDebrisGroup.remove(entry.mesh);
        this._stuckMeshes.delete(id);
      }
    }
  }

  _handleEvents(ball, events) {
    if (!events || events.length === 0) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'bump':
          this._shakeAmount = Math.max(this._shakeAmount, Math.min(0.45, 0.14 + (ev.severity || 0.5) * 0.25));
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.4, ball.z, 24, {
            speed: 4.5,
            upward: 2.8,
            size: 0.2 + ball.radius * 0.08,
            color: 0xe6f2ff,
          });
          break;
        case 'absorbed':
          this._shakeAmount = Math.max(this._shakeAmount, 0.08);
          this._pickupPop = Math.min(0.085, this._pickupPop + 0.055);
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.35, ball.z, 20, {
            speed: 3.4,
            upward: 2.4,
            size: 0.18 + ball.radius * 0.06,
            color: 0xffe8c2,
            life: 0.55,
          });
          break;
        case 'curbHop':
          this._shakeAmount = Math.max(this._shakeAmount, 0.06);
          this._spawnBurst(ball.x, ball.y - ball.radius * 0.6, ball.z, 12, {
            speed: 2.8,
            upward: 1.8,
            size: 0.16,
            color: 0xd0e6ff,
            life: 0.5,
          });
          break;
        case 'snowGlobe':
          this._shakeAmount = Math.max(this._shakeAmount, 0.22);
          this._pickupPop = Math.min(0.11, this._pickupPop + 0.08);
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.6, ball.z, 46, {
            speed: 5.8,
            upward: 4.5,
            size: 0.28 + ball.radius * 0.06,
            color: 0xffdf72,
            life: 1.05,
            gravity: 6.2,
          });
          break;
        case 'statueDiscovered':
          this._spawnBurst(
            ev.x ?? ball.x,
            (ev.y ?? ball.y) + 1.8,
            ev.z ?? ball.z,
            32,
            {
              speed: 3.6,
              upward: 4.2,
              size: 0.24,
              color: 0xffe58c,
              life: 0.95,
              gravity: 3.2,
            }
          );
          break;
        case 'statueAbsorbed':
          this._shakeAmount = Math.max(this._shakeAmount, 0.28);
          this._pickupPop = Math.min(0.13, this._pickupPop + 0.095);
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.6, ball.z, 68, {
            speed: 6.8,
            upward: 5.4,
            size: 0.3 + ball.radius * 0.08,
            color: 0x7ef7d4,
            life: 1.15,
            gravity: 5.5,
          });
          break;
        case 'santaAbsorbed':
          this._shakeAmount = Math.max(this._shakeAmount, 0.38);
          this._pickupPop = Math.min(0.14, this._pickupPop + 0.11);
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.7, ball.z, 92, {
            speed: 7.8,
            upward: 6.2,
            size: 0.36 + ball.radius * 0.08,
            color: 0xffd75e,
            life: 1.35,
            gravity: 5.0,
          });
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.65, ball.z, 48, {
            speed: 6.2,
            upward: 4.8,
            size: 0.32 + ball.radius * 0.06,
            color: 0xff4558,
            life: 1.1,
            gravity: 6.0,
          });
          break;
        case 'rampBoost':
          this._shakeAmount = Math.max(this._shakeAmount, 0.12);
          this._spawnBurst(ball.x, ball.y - ball.radius * 0.35, ball.z, 26, {
            speed: 4.8,
            upward: 2.6,
            size: 0.22 + ball.radius * 0.05,
            color: 0x7ef5ff,
            life: 0.65,
            gravity: 5.0,
          });
          break;
        case 'hop':
          this._squashY = Math.min(0.28, 0.22);
          this._squashVel = 0;
          this._spawnBurst(ball.x, ball.y - ball.radius * 0.85, ball.z, 18, {
            speed: 3.6,
            upward: 1.5,
            size: 0.2 + ball.radius * 0.06,
            color: ev.rampBoosted ? 0x7ef5ff : 0xeaf5ff,
            life: 0.55,
            gravity: 5.5,
          });
          break;
        case 'land': {
          const imp = ev.impact || 0.5;
          this._squashY = -Math.min(0.26, 0.14 + imp * 0.14);
          this._squashVel = 0;
          this._shakeAmount = Math.max(this._shakeAmount, 0.05 + imp * 0.08);
          this._spawnBurst(ball.x, ball.y - ball.radius * 0.88, ball.z, 24, {
            speed: 3.8 + imp * 2.0,
            upward: 2.0 + imp * 1.2,
            size: 0.18 + ball.radius * 0.07,
            color: 0xe6f2ff,
            life: 0.58,
            gravity: 7.5,
          });
          break;
        }
        case 'drift':
          this._spawnBurst(ball.x, ball.y - ball.radius * 0.8, ball.z, 8, {
            speed: 2.8 + (ev.intensity || 0.5) * 1.8,
            upward: 1.8,
            size: 0.16 + ball.radius * 0.05,
            color: 0xeaf5ff,
            life: 0.42,
            gravity: 6.2,
          });
          break;
        case 'shatter':
          this._shakeAmount = Math.max(this._shakeAmount, 0.65);
          this._shatterFlash = 1.0;
          this._spawnBurst(ball.x, ball.y + ball.radius * 0.3, ball.z, 190, {
            speed: 8.8,
            upward: 6.0,
            size: 0.32 + ball.radius * 0.14,
            life: 1.35,
            color: 0xdcf0ff,
            gravity: 11.0,
          });
          break;
        default:
          break;
      }
    }
  }

  /**
   * Synchronizes the Open-World NYC scene using interpolated simulation state
   * for buttery smooth 120/144 Hz display and full 360° camera control.
   *
   * @param {object} sim GameSimulation instance
   * @param {number} [dt=0.016] Frame delta seconds
   * @param {Array} [events=[]] Events emitted since last frame
   * @param {number} [camYaw=Math.PI] Unbounded 360° camera yaw (Math.PI faces South/+Z)
   * @param {number} [alpha=1.0] Fixed-timestep interpolation factor [0..1]
   * @param {number} [camPitch=0.46] Camera elevation pitch in rad [-0.20 (look up sky) .. +1.12 (top-down)]
   */
  sync(sim, dt = 0.016, events = [], camYaw = Math.PI, alpha = 1.0, camPitch = 0.46) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    const clampedAlpha = THREE.MathUtils.clamp(alpha, 0, 1);

    const interp = sim.getInterpolatedState ? sim.getInterpolatedState(clampedAlpha) : sim;
    const b = interp.ball || sim.ball;
    const mouse = interp.mouse || sim.mouse;
    const wind = interp.wind || sim.wind || { dirX: 1, dirZ: 0, strength: 0, warningLevel: 0 };
    const surface = interp.surface || sim.surface;

    const renderState = {
      ball: b,
      mouse,
      wind,
      surface,
      gameOver: sim.gameOver,
      failReason: sim.failReason,
      time: sim.time,
    };

    this._handleEvents(b, events);

    // Subtle mist puffs on salt/steam, snow-plow spray while bracing,
    // AND continuous powdery snow pickup flecks curling UP from ground while packing snow!
    const speed = Math.hypot(b.vx || 0, b.vz || 0);
    const onCleanSnow = !surface || surface.surface === 'snow' || surface.zone === 'park';
    if (surface && (surface.surface === 'steam' || surface.surface === 'salt') && !sim.gameOver) {
      this._steamTimer += safeDt;
      if (this._steamTimer > 0.09) {
        this._steamTimer = 0;
        this._spawnBurst(b.x, b.y - b.radius * 0.55, b.z, 2, {
          speed: 1.0,
          upward: 1.9,
          size: 0.24,
          life: 0.65,
          color: surface.surface === 'steam' ? 0xd9ecff : 0xffcca3,
          gravity: -0.8,
        });
      }
    } else if ((mouse.crouch || 0) > 0.45 && speed > 1.8 && !sim.gameOver) {
      this._steamTimer += safeDt;
      if (this._steamTimer > 0.06) {
        this._steamTimer = 0;
        this._spawnBurst(b.x, b.y - b.radius * 0.72, b.z, 3, {
          speed: 1.8,
          upward: 1.4,
          size: 0.16 + b.radius * 0.05,
          life: 0.42,
          color: 0xdceeff,
          gravity: 5.5,
        });
      }
    } else if (((b.snowAbsorbRate || 0) > 0.0005 || (onCleanSnow && speed > 0.7)) && !sim.gameOver) {
      this._steamTimer += safeDt;
      const emitInterval = Math.max(0.032, 0.085 - speed * 0.005);
      if (this._steamTimer >= emitInterval) {
        this._steamTimer = 0;
        const pCount = Math.min(5, Math.max(2, Math.floor(speed * 0.45 + b.radius * 0.5)));
        const rScale = 0.65 + b.radius * 0.42;
        this._spawnBurst(b.x, b.y - b.radius * 0.85, b.z, pCount, {
          speed: 1.2 + speed * 0.18,
          spread: rScale,
          upward: 2.1 + speed * 0.16,
          size: 0.14 + b.radius * 0.06,
          life: 0.48,
          color: 0xeaf5ff,
          gravity: 4.8,
        });
      }
    }

    // 1. Update rolling trail map (skip while airborne during a hop!).
    const onSnow = !surface || surface.surface === 'snow' || surface.zone === 'park';
    this.trailMap.update(b.x, b.z, b.radius, onSnow && b.grounded !== false && !sim.gameOver, safeDt);

    // Rapid snow rooster-tail spray while scurry-sprinting on the ground!
    if ((b.sprintLevel || 0) > 0.25 && b.grounded !== false && speed > 2.2 && !sim.gameOver) {
      this._spawnBurst(
        b.x - ((b.vx || 0) / Math.max(0.5, speed)) * b.radius * 0.85,
        b.y - b.radius * 0.72,
        b.z - ((b.vz || 0) / Math.max(0.5, speed)) * b.radius * 0.85,
        2,
        {
          speed: 2.2,
          upward: 2.4,
          size: 0.15 + b.radius * 0.05,
          life: 0.36,
          color: 0xf0f8ff,
          gravity: 5.8,
        }
      );
    }

    // 2. Sync static NYC world pools, vehicles, LED billboards, steam vents, and lights.
    const nearestLamps = this.worldRenderer.update(sim, safeDt, renderState);
    this.santaRenderer.update(sim, safeDt);

    // 3. Update snowball transform, quaternion, stuck debris, and custom shader.
    this.ballGroup.position.set(b.x, b.y, b.z);
    if (b.quat) {
      this.ballGroup.quaternion.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w);
    }
    const isShattered = sim.gameOver && sim.failReason === 'shattered';
    this.snowballMesh.visible = !isShattered;
    this._pickupPop = Math.max(0, this._pickupPop - safeDt * 0.32);
    // Spring-damped squash-and-stretch on hop takeoff & landing
    const springAcc = -this._squashY * 140 - this._squashVel * 14;
    this._squashVel += springAcc * safeDt;
    this._squashY = THREE.MathUtils.clamp(this._squashY + this._squashVel * safeDt, -0.32, 0.32);
    const baseR = Math.max(0.05, b.radius);
    const popS = 1 + this._pickupPop;
    const popY = 1 - this._pickupPop * 0.32;
    const sx = baseR * popS * (1 - this._squashY * 0.45);
    const sy = baseR * popY * (1 + this._squashY);
    this.snowballMesh.scale.set(sx, sy, sx);
    this._syncStuckDebris(sim, b.radius);

    const primaryLamp = nearestLamps.length > 0 ? nearestLamps[0] : { x: b.x + 5, y: 6.5, z: b.z + 3, color: 0xffb347 };
    updateSnowballUniforms(this.snowballMat, {
      time: sim.time,
      crackLevel: THREE.MathUtils.clamp(1 - (b.integrity ?? 1), 0, 1),
      wetness: THREE.MathUtils.clamp(b.wetness ?? 0, 0, 1),
      lampPos: primaryLamp,
      ballRadius: b.radius,
    });

    // 4. Update cozy 3D mouse rig with 2nd-order balance arrow & brace/crouch animation.
    this.mouseRig.update(renderState, safeDt);

    // Tire-spin white snow spray puffs behind nearby panicked fleeing cars!
    this._fleeSprayTimer += safeDt;
    if (this._fleeSprayTimer > 0.08 && sim.world?.vehicles) {
      this._fleeSprayTimer = 0;
      const vList = sim.world.vehicles;
      for (let i = 0; i < vList.length; i++) {
        const v = vList[i];
        if (!v.fleeing || v.absorbed) continue;
        const dx = v.x - b.x;
        const dz = v.z - b.z;
        if (dx * dx + dz * dz > 50 * 50) continue;
        const vy = (sim.world.getSurfaceInfo(v.x, v.z)?.height || 0) + 0.25;
        this._spawnBurst(v.x, vy, v.z, 2, {
          speed: 2.2,
          upward: 1.5,
          size: 0.28,
          life: 0.45,
          color: 0xe6f2ff,
          gravity: 4.5,
        });
      }
    }

    // 5. Spherical 360° yaw + pitch orbit camera scaling cleanly up to giant 12m diameter!
    const yawRate = 1 - Math.exp(-9.5 * safeDt);
    const pitchRate = 1 - Math.exp(-10.5 * safeDt);
    const clampedPitch = THREE.MathUtils.clamp(Number.isFinite(camPitch) ? camPitch : 0.46, -0.20, 1.12);
    this._smoothedYaw += shortestAngleDelta(this._smoothedYaw, camYaw) * yawRate;
    this._smoothedPitch += (clampedPitch - this._smoothedPitch) * pitchRate;

    const r = THREE.MathUtils.clamp(b.radius, 0.22, 6.2);
    const orbitDist = 5.0 + r * 4.45;
    const pitch = this._smoothedPitch;

    // Gentle skyline drift framing Empire State & Midtown lights on the idle start overlay.
    const isTitleIdle = sim.time < 0.05;
    const idleAngle = isTitleIdle ? Math.sin(performance.now() * 0.00028) * 0.14 : 0;
    const yaw = this._smoothedYaw + idleAngle;

    // Smooth continuous storm transitions (zero pops/snaps when entering or leaving gusts!)
    const rawWindStr = wind.strength || 0;
    const rawWindWarn = wind.warningLevel || 0;
    const wRawLen = Math.hypot(wind.dirX || 0, wind.dirZ || 0);
    const rawWnx = wRawLen > 1e-4 ? (wind.dirX || 0) / wRawLen : this._smoothedWindX;
    const rawWnz = wRawLen > 1e-4 ? (wind.dirZ || 0) / wRawLen : this._smoothedWindZ;

    const stormSmoothRate = 1 - Math.exp(-2.8 * safeDt);
    this._smoothedWindStr += (rawWindStr - this._smoothedWindStr) * stormSmoothRate;
    this._smoothedWindWarn += (rawWindWarn - this._smoothedWindWarn) * stormSmoothRate;
    if (rawWindStr > 0.004 || rawWindWarn > 0.004) {
      this._smoothedWindX += (rawWnx - this._smoothedWindX) * stormSmoothRate;
      this._smoothedWindZ += (rawWnz - this._smoothedWindZ) * stormSmoothRate;
    }

    const windStr = this._smoothedWindStr;
    const windWarn = this._smoothedWindWarn;
    const sWLen = Math.hypot(this._smoothedWindX, this._smoothedWindZ) || 1;
    const wnx = this._smoothedWindX / sWLen;
    const wnz = this._smoothedWindZ / sWLen;
    const windActive = windStr > 0.004 || windWarn > 0.004;

    const screenWindX = wnx * Math.cos(yaw) - wnz * Math.sin(yaw);
    const screenWindY = -wnx * Math.sin(yaw) - wnz * Math.cos(yaw);

    const boostFov = (sim.rampBoostTimer || 0) > 0 ? Math.min(5.5, (sim.rampBoostTimer || 0) * 2.4) : 0;
    const sprintFov = (b.sprintLevel || 0) * 3.8;
    const stormFovBoost = windStr * 3.5 + windWarn * 0.85;
    const targetFov = THREE.MathUtils.clamp(
      54 + (speed - 2.0) * 0.72 + Math.max(0, r - 2.0) * 1.1 + stormFovBoost + boostFov + sprintFov,
      54,
      74
    );
    this._smoothedFov += (targetFov - this._smoothedFov) * (1 - Math.exp(-5.0 * safeDt));
    if (Math.abs(this.camera.fov - this._smoothedFov) > 0.02) {
      this.camera.fov = this._smoothedFov;
      this.camera.updateProjectionMatrix();
    }

    // Smooth storm fog density.
    const targetFog = OPEN_WORLD_FOG_DENSITY + windStr * 0.0045 + windWarn * 0.0012;
    this._smoothedFogDensity += (targetFog - this._smoothedFogDensity) * stormSmoothRate;
    this.scene.fog.density = this._smoothedFogDensity;
    if (this.worldRenderer.snowGroundMat?.uniforms?.uFogDensity) {
      this.worldRenderer.snowGroundMat.uniforms.uFogDensity.value = this._smoothedFogDensity;
    }

    const stormLamps = nearestLamps.slice(0, 6);
    const effWindMag = Math.max(windStr, windWarn * 0.42);
    const effWindX = wnx * effWindMag;
    const effWindZ = wnz * effWindMag;
    this.blizzard.update({
      time: sim.time,
      dt: safeDt,
      focusX: b.x - Math.sin(yaw) * (6.5 + r * 1.0),
      focusY: b.y + 5.5 + r * 0.9,
      focusZ: b.z - Math.cos(yaw) * (6.5 + r * 1.0),
      windX: effWindX,
      windZ: effWindZ,
      gustStrength: windStr,
      warningLevel: windWarn,
      lamps: stormLamps,
    });
    this.groundDrift.update({
      time: sim.time,
      dt: safeDt,
      focusX: b.x - Math.sin(yaw) * (5.0 + r * 0.8),
      focusY: Math.max(0, b.y - r),
      focusZ: b.z - Math.cos(yaw) * (5.0 + r * 0.8),
      windX: effWindX,
      windZ: effWindZ,
      gustStrength: windStr,
      warningLevel: windWarn,
      lamps: stormLamps,
    });

    // 6. Update burst particles.
    this._updateBurstParticles(safeDt);

    // 7. Spherical camera positioning around pivot (supports pitch -0.20 look-up to +1.12 top-down!).
    const pivotY = b.y + r * 0.72;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const horizDist = orbitDist * cosP;
    const targetCamX = b.x + Math.sin(yaw) * horizDist;
    const targetCamZ = b.z + Math.cos(yaw) * horizDist;
    const groundAtCam = sim.world?.getSurfaceInfo ? (sim.world.getSurfaceInfo(targetCamX, targetCamZ)?.height || 0) : 0;
    const minCamY = Math.max(groundAtCam + 0.85, b.y - r + 0.75);
    const targetCamY = Math.max(minCamY, pivotY + orbitDist * sinP + (isTitleIdle ? 0.5 : 0));

    // Taper lookAhead to 0 when looking down (pitch > 0.55) to frame full balance ring;
    // lift lookY when pitching up (pitch < 0.25) to admire Santa & Midtown skyline!
    const topDownFactor = THREE.MathUtils.clamp((pitch - 0.55) / 0.52, 0, 1);
    const lookUpLift = pitch < 0.25 ? (0.25 - pitch) * (8.5 + r * 1.4) : 0;
    const baseLookAhead = (2.2 + r * 1.15 + (isTitleIdle ? 3.8 : 0)) * (1 - topDownFactor * 0.92);
    const targetLookX = b.x - Math.sin(yaw) * baseLookAhead;
    const targetLookY =
      b.y + r * THREE.MathUtils.lerp(1.05, 1.42, topDownFactor) + lookUpLift + (isTitleIdle ? 1.4 : 0.12);
    const targetLookZ = b.z - Math.cos(yaw) * baseLookAhead;

    if (this._firstFrame) {
      this._camCurrentPos.set(targetCamX, targetCamY, targetCamZ);
      this._camCurrentLook.set(targetLookX, targetLookY, targetLookZ);
      this._smoothedYaw = camYaw;
      this._smoothedPitch = clampedPitch;
      this._firstFrame = false;
    } else {
      const followRate = 1 - Math.exp(-8.5 * safeDt);
      this._camCurrentPos.x += (targetCamX - this._camCurrentPos.x) * followRate;
      this._camCurrentPos.y += (targetCamY - this._camCurrentPos.y) * followRate;
      this._camCurrentPos.z += (targetCamZ - this._camCurrentPos.z) * followRate;

      const lookRate = 1 - Math.exp(-12.0 * safeDt);
      this._camCurrentLook.x += (targetLookX - this._camCurrentLook.x) * lookRate;
      this._camCurrentLook.y += (targetLookY - this._camCurrentLook.y) * lookRate;
      this._camCurrentLook.z += (targetLookZ - this._camCurrentLook.z) * lookRate;
    }

    // Impact shake + subtle wind gust micro-tremor.
    this._shakeAmount = Math.max(0, this._shakeAmount - safeDt * 2.2);
    this._shatterFlash = Math.max(0, this._shatterFlash - safeDt * 1.6);
    const gustTremor = windStr * 0.026 * (1 - (mouse.crouch || 0) * 0.45);
    const totalShake = this._shakeAmount + gustTremor;
    const shakeX = (Math.random() - 0.5) * 2 * totalShake;
    const shakeY = (Math.random() - 0.5) * 2 * totalShake;

    this.camera.position.set(
      this._camCurrentPos.x + shakeX,
      Math.max(minCamY, this._camCurrentPos.y) + shakeY,
      this._camCurrentPos.z
    );
    this.camera.lookAt(this._camCurrentLook);
    // Natural subtle cinematic Dutch-tilt roll leaning smoothly with crosswind!
    const targetRoll = THREE.MathUtils.clamp(
      -screenWindX * Math.max(windStr, windWarn * 0.25) * 0.042 +
        Math.sin(sim.time * 2.3) * windStr * 0.006,
      -0.052,
      0.052
    );
    this._smoothedRoll += (targetRoll - this._smoothedRoll) * (1 - Math.exp(-4.5 * safeDt));
    this.camera.rotation.z += this._smoothedRoll;
    this.skyDome.position.copy(this.camera.position);

    // 8. Fullscreen post-processing (smoothed frost/wind mist — never snaps when calm resumes!).
    const balanceMag = Math.hypot(mouse.bx || 0, mouse.bz || 0);
    const integrityLoss = Math.max(0, 1 - (b.integrity ?? 1));
    const targetFrost =
      !windActive && integrityLoss < 0.04 && balanceMag < 0.72 && this._shatterFlash < 0.01
        ? 0.0
        : THREE.MathUtils.clamp(
            windStr * 0.4 +
              windWarn * 0.14 +
              integrityLoss * 0.42 +
              Math.max(0, balanceMag - 0.72) * 0.52 +
              this._shatterFlash * 0.45,
            0.0,
            1.0
          );
    this._smoothedFrost += (targetFrost - this._smoothedFrost) * stormSmoothRate;
    const finalFrost = this._smoothedFrost < 0.005 ? 0.0 : this._smoothedFrost;
    const speedBlur = THREE.MathUtils.clamp((speed - 5.8) / 15.0, 0, 0.65);
    const bloomStrength = 0.46 + windStr * 0.05 + this._shatterFlash * 0.25;

    this.postProcessor.render(this.scene, this.camera, {
      time: sim.time,
      frostIntensity: finalFrost,
      speedBlur,
      bloomStrength,
      screenWindX: windActive ? screenWindX : 0,
      screenWindY: windActive ? screenWindY : 0,
      windStrength: windStr,
      windWarning: windWarn,
      edgeWhiteout: sim.edgeWarning || 0,
    });
  }

  resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);
    this.postProcessor.setSize(w, h);
  }

  reset(sim) {
    this._firstFrame = true;
    this._smoothedYaw = Math.PI;
    this._smoothedPitch = 0.46;
    this._smoothedFov = 55;
    this._smoothedRoll = 0;
    this._smoothedWindStr = 0;
    this._smoothedWindWarn = 0;
    this._smoothedFrost = 0;
    this._smoothedFogDensity = OPEN_WORLD_FOG_DENSITY;
    this._shakeAmount = 0;
    this._shatterFlash = 0;
    this._pickupPop = 0;
    this._squashY = 0;
    this._squashVel = 0;
    this._fleeSprayTimer = 0;
    this._steamTimer = 0;

    for (const entry of this._stuckMeshes.values()) {
      this.stuckDebrisGroup.remove(entry.mesh);
    }
    this._stuckMeshes.clear();

    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this._burstData[i].active = false;
      this._burstAlphas[i] = 0;
    }
    this._burstGeo.attributes.aAlpha.needsUpdate = true;

    this.mouseRig.reset();
    this.worldRenderer.reset();
    this.santaRenderer.reset();
    this.trailMap.reset(sim?.ball?.x || 0, sim?.ball?.z || -214);
  }

  dispose() {
    this.worldRenderer.dispose();
    this.santaRenderer.dispose();
    this.mouseRig.dispose();
    this.trailMap.dispose();
    this.snowballMesh.geometry.dispose();
    this.snowballMat.dispose();
    this.skyDome.geometry.dispose();
    this.skyDome.material.dispose();
    this._burstGeo.dispose();
    this._burstMat.dispose();
    if (this.blizzard.points?.geometry) this.blizzard.points.geometry.dispose();
    if (this.blizzard.material) this.blizzard.material.dispose();
    if (this.groundDrift.points?.geometry) this.groundDrift.points.geometry.dispose();
    if (this.groundDrift.material) this.groundDrift.material.dispose();
    this.postProcessor.dispose();
    this.renderer.dispose();
  }
}
