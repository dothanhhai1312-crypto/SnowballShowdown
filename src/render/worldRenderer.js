import * as THREE from 'three';
import { createVolumetricConeMaterial, updateVolumetricUniforms } from '../shaders/volumetricLight.js';
import { createSnowGroundMaterial, updateSnowGroundUniforms } from '../shaders/snowGround.js';
import { createSteamPlumeMaterial } from '../shaders/blizzardParticles.js';
import { createBillboardMaterial, updateBillboardUniforms } from '../shaders/nycBillboard.js';
import { createSkyscraperWindowMaterial, updateSkyscraperWindowUniforms } from '../shaders/buildingGlass.js';
import { createMagicSparkleMaterial, updateMagicSparkleUniforms } from '../shaders/santaMagic.js';
import { createPineSnowMaterial, updatePineSnowUniforms } from '../shaders/pineSnow.js';
import { createNeonTubeMaterial, updateNeonTubeUniforms } from '../shaders/neonSign.js';
import { createRoadMarkingMaterial, updateRoadMarkingUniforms } from '../shaders/roadMarking.js';
import { createEdibleRingMaterial, updateEdibleRingUniforms } from '../shaders/edibleRing.js';
import {
  createLampHaloMaterial,
  updateLampHaloUniforms,
  createStatueAuraMaterial,
  updateStatueAuraUniforms,
} from '../shaders/festiveGlow.js';
import { CONFIG } from '../sim/config.js';

const MAX_POINT_LIGHTS = 8;
const MAX_LAMP_CONES = 10;
const MAX_SHADER_LAMPS = 8;
const TERRAIN_GRID = 4; // 4x4 = 16 static tiles covering 480m x 520m Midtown NYC
const PROP_CELL_SIZE = 32;
const PROP_CULL_RADIUS = 56;
const PROP_CULL_RADIUS_SQ = PROP_CULL_RADIUS * PROP_CULL_RADIUS;
const VENT_CULL_RADIUS_SQ = 105 * 105;
const VEHICLE_CULL_RADIUS_SQ = 125 * 125;
const TL_CULL_RADIUS_SQ = 120 * 120;
const LAMP_QUERY_RADIUS = 80;
const MAX_EDIBLE_RINGS = 48;
const EDIBLE_RING_RADIUS_SQ = 24 * 24;
const _zeroMat4 = new THREE.Matrix4().makeScale(0, 0, 0);

const _tmpColor = new THREE.Color();
const _tmpMat4 = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

/**
 * Generates a stylized glowing window facade texture by architectural style.
 */
function createBuildingFacadeTexture(variant, style = 'brick') {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  let seed = (variant + 1) * 9187 + style.length * 419;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const palettes = {
    artdeco: ['#2d2f3c', '#3c3a44'],
    limestone: ['#3a3634', '#4a433d'],
    glass: ['#132036', '#1b2d4a'],
    brownstone: ['#322320', '#412e28'],
    brick: ['#2c2226', '#3a2b2e'],
  };
  const [darkCol, midCol] = palettes[style] || palettes.brick;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, darkCol);
  grad.addColorStop(1, midCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Architectural vertical piers for Art Deco & glass skyscrapers.
  if (style === 'artdeco' || style === 'glass') {
    ctx.fillStyle = 'rgba(12, 18, 30, 0.35)';
    for (let x = 0; x < w; x += 32) {
      ctx.fillRect(x, 0, 6, h);
    }
  } else {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.25)';
    for (let y = 0; y < h; y += 24) {
      ctx.fillRect(0, y, w, 2);
    }
  }

  // Ground-floor warm illuminated storefront windows.
  ctx.fillStyle = '#121826';
  ctx.fillRect(0, h - 64, w, 64);
  for (let sx = 14; sx < w - 26; sx += 118) {
    const lit = rand() > 0.16;
    ctx.fillStyle = lit ? '#ffbe66' : '#1f2940';
    ctx.fillRect(sx, h - 50, 96, 38);
    if (lit) {
      const sg = ctx.createLinearGradient(sx, h - 50, sx, h - 12);
      sg.addColorStop(0, '#ffe8b8');
      sg.addColorStop(1, '#e89038');
      ctx.fillStyle = sg;
      ctx.fillRect(sx + 4, h - 46, 88, 30);
    }
    ctx.fillStyle = '#b9d1ee';
    ctx.fillRect(sx - 4, h - 55, 104, 5);
  }

  // Upper floor office/apartment windows.
  const cols = style === 'glass' ? 6 : 4;
  const rows = style === 'artdeco' ? 7 : 5;
  const padX = 16;
  const cellW = (w - padX * 2) / cols;
  const startY = 18;
  const cellH = (h - 90) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = padX + c * cellW + 6;
      const wy = startY + r * cellH + 6;
      const ww = cellW - 12;
      const wh = cellH - 12;

      ctx.fillStyle = '#0c1220';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      const roll = rand();
      if (roll < 0.36) {
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, roll < 0.14 ? '#ffe4a8' : '#ffc266');
        wg.addColorStop(1, '#e08636');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
      } else if (roll < 0.48) {
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, '#8cc8ff');
        wg.addColorStop(1, '#3b6ca8');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
      } else {
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, '#18243b');
        wg.addColorStop(1, '#101829');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
      }

      if (style !== 'glass') {
        ctx.fillStyle = '#182133';
        ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      }
      ctx.fillStyle = 'rgba(190, 214, 244, 0.72)';
      ctx.fillRect(wx - 2, wy + wh, ww + 4, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a stylized glowing neon shop emblem texture.
 */
function createNeonSignTexture(colorHex, iconIndex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const col = new THREE.Color(colorHex).getStyle();

  ctx.fillStyle = '#0d1321';
  ctx.fillRect(0, 0, 128, 64);

  ctx.strokeStyle = col;
  ctx.shadowColor = col;
  ctx.shadowBlur = 12;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 112, 48);

  ctx.fillStyle = col;
  const mod = Math.abs((iconIndex ?? 0) | 0) % 3;
  if (mod === 0) {
    ctx.fillRect(26, 28, 22, 18);
    ctx.strokeRect(48, 31, 7, 10);
    ctx.fillRect(66, 24, 38, 6);
    ctx.fillRect(66, 36, 26, 6);
  } else if (mod === 1) {
    ctx.beginPath();
    ctx.arc(38, 32, 13, 0.35, Math.PI * 1.75);
    ctx.stroke();
    ctx.fillRect(62, 22, 40, 6);
    ctx.fillRect(62, 34, 30, 6);
  } else {
    ctx.beginPath();
    ctx.moveTo(36, 19);
    ctx.lineTo(48, 32);
    ctx.lineTo(36, 45);
    ctx.lineTo(24, 32);
    ctx.closePath();
    ctx.stroke();
    ctx.fillRect(62, 23, 42, 6);
    ctx.fillRect(62, 35, 34, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a cast-iron slatted grate texture with warm ConEd underground glow.
 */
function createGrateTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, '#ff9445');
  grad.addColorStop(0.55, '#5b2b17');
  grad.addColorStop(1, '#1a1a22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#20242f';
  for (let i = 0; i < size; i += 14) {
    ctx.fillRect(0, i, size, 7);
  }
  ctx.fillRect(0, 0, 12, size);
  ctx.fillRect(size - 12, 0, 12, size);
  ctx.fillRect(60, 0, 8, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a stylized 3D prop mesh by kind (all 10 NYC Katamari debris kinds).
 * Shared between world props and stuck debris on the rolling snowball.
 */
export function buildPropMesh(kind, color = 0xc95a42, radius = 0.25, height = 0.45) {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(color);

  const mainMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.62,
    metalness: kind === 'can' || kind === 'trashbin' || kind === 'hotdogcart' ? 0.52 : 0.12,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xd9e8fb,
    roughness: 0.88,
    metalness: 0.0,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x242834,
    roughness: 0.72,
    metalness: 0.25,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.5,
    emissive: 0x2a3345,
    emissiveIntensity: 0.25,
  });

  switch (kind) {
    case 'can': {
      const r = Math.max(0.08, radius * 0.65);
      const h = Math.max(0.19, height * 0.88);
      const silverMat = new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.22, metalness: 0.88 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mainMat);
      body.rotation.z = Math.PI * 0.43;
      body.position.y = r;
      group.add(body);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, h * 0.38, 12), stripeMat);
      band.rotation.z = Math.PI * 0.43;
      band.position.y = r;
      group.add(band);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, h * 0.1, 12), silverMat);
      lid.rotation.z = Math.PI * 0.43;
      lid.position.set(-Math.sin(Math.PI * 0.43) * h * 0.46, r + Math.cos(Math.PI * 0.43) * h * 0.46, 0);
      group.add(lid);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, r * 0.08, 6, 12), darkMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(-Math.sin(Math.PI * 0.43) * h * 0.5, r + Math.cos(Math.PI * 0.43) * h * 0.5, 0);
      group.add(rim);
      break;
    }
    case 'bottle': {
      // Glossy emerald-green / amber glass bottle lying naturally on snow.
      const r = Math.max(0.068, radius * 0.65);
      const h = Math.max(0.28, height);
      const glassMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.92,
      });
      const bGrp = new THREE.Group();
      bGrp.position.y = r;
      bGrp.rotation.z = Math.PI * 0.45;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.98, h * 0.54, 12), glassMat);
      bGrp.add(body);
      const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r, h * 0.18, 12), glassMat);
      shoulder.position.y = h * 0.36;
      bGrp.add(shoulder);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.42, h * 0.22, 10), glassMat);
      neck.position.y = h * 0.54;
      bGrp.add(neck);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.4, r * 0.4, h * 0.08, 10),
        new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.25, metalness: 0.85 })
      );
      cap.position.y = h * 0.66;
      bGrp.add(cap);
      const label = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, h * 0.24, 12), stripeMat);
      label.position.y = -h * 0.02;
      bGrp.add(label);
      group.add(bGrp);
      break;
    }
    case 'plasticbottle': {
      // Translucent icy-blue PET water bottle with ribbed ridges & bright blue cap.
      const r = Math.max(0.062, radius * 0.66);
      const h = Math.max(0.25, height);
      const petMat = new THREE.MeshStandardMaterial({
        color: 0x67d5ff,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.82,
      });
      const bGrp = new THREE.Group();
      bGrp.position.y = r;
      bGrp.rotation.z = -Math.PI * 0.42;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.94, h * 0.6, 12), petMat);
      bGrp.add(body);
      const label = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, h * 0.22, 12), stripeMat);
      label.position.y = h * 0.03;
      bGrp.add(label);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.36, r * 0.96, h * 0.2, 10), petMat);
      neck.position.y = h * 0.4;
      bGrp.add(neck);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.4, r * 0.4, h * 0.1, 10),
        new THREE.MeshStandardMaterial({ color: 0x0c74d4, roughness: 0.4 })
      );
      cap.position.y = h * 0.52;
      bGrp.add(cap);
      group.add(bGrp);
      break;
    }
    case 'trashbag': {
      // Glossy dark charcoal crumpled NYC garbage bag with cinched knot ears!
      const r = Math.max(0.22, radius * 0.96);
      const h = Math.max(0.38, height);
      const bagMat = new THREE.MeshStandardMaterial({
        color: 0x1e2430,
        roughness: 0.26,
        metalness: 0.18,
      });
      const body = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), bagMat);
      body.scale.set(1.06, 0.78, 0.98);
      body.position.y = r * 0.72;
      group.add(body);
      const bulge = new THREE.Mesh(new THREE.SphereGeometry(r * 0.62, 10, 8), bagMat);
      bulge.position.set(r * 0.28, r * 0.52, r * 0.22);
      group.add(bulge);
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.46, h * 0.22, 8), bagMat);
      tie.position.y = h * 0.82;
      group.add(tie);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(r * 0.34, r * 0.28, r * 0.1), bagMat);
        ear.position.set(side * r * 0.2, h * 0.96, 0);
        ear.rotation.z = side * -0.58;
        group.add(ear);
      }
      break;
    }
    case 'cardboard': {
      // Kraft-brown cardboard box with slightly open angled flaps & tape strip!
      const w = Math.max(0.38, radius * 1.55);
      const d = Math.max(0.34, radius * 1.4);
      const h = Math.max(0.32, height);
      const kraftMat = new THREE.MeshStandardMaterial({ color: 0xb68452, roughness: 0.88 });
      const tapeMat = new THREE.MeshStandardMaterial({ color: 0xd8c398, roughness: 0.65 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), kraftMat);
      box.position.y = h * 0.5;
      group.add(box);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.16, d * 0.22), tapeMat);
      tape.position.y = h * 0.86;
      group.add(tape);
      for (const side of [-1, 1]) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.03, d * 0.96), kraftMat);
        flap.position.set(side * w * 0.32, h + 0.08, 0);
        flap.rotation.z = side * 0.55;
        group.add(flap);
      }
      break;
    }
    case 'brick': {
      const w = Math.max(0.18, radius * 1.4);
      const h = Math.max(0.11, height * 0.65);
      const d = Math.max(0.12, radius * 0.9);
      const brick = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mainMat);
      brick.position.y = h * 0.5;
      group.add(brick);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.22, d * 0.86), snowMat);
      cap.position.y = h * 1.05;
      group.add(cap);
      break;
    }
    case 'cone': {
      // True-scale traffic cone: 0.44m rubber base, 0.72m tall.
      const baseW = Math.max(0.44, radius * 1.85);
      const h = Math.max(0.72, height);
      const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, 0.06, baseW), darkMat);
      base.position.y = 0.03;
      group.add(base);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(baseW * 0.42, h, 12), mainMat);
      cone.position.y = h * 0.5 + 0.05;
      group.add(cone);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(baseW * 0.16, baseW * 0.25, h * 0.22, 12),
        stripeMat
      );
      stripe.position.y = h * 0.58;
      group.add(stripe);
      break;
    }
    case 'crate': {
      // True-scale wooden crate: 0.58m x 0.52m.
      const s = 0.58;
      const h = 0.52;
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), mainMat);
      box.position.y = h * 0.5;
      group.add(box);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(s * 1.05, h * 0.14, s * 1.05), darkMat);
      frame.position.y = h * 0.9;
      group.add(frame);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(s * 0.96, 0.05, s * 0.96), snowMat);
      cap.position.y = h + 0.025;
      group.add(cap);
      break;
    }
    case 'trashbin': {
      // True-scale NYC street bin: r = 0.34m, h = 0.92m.
      const r = 0.34;
      const h = 0.92;
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.88, h, 12), mainMat);
      bin.position.y = h * 0.5;
      group.add(bin);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.07, h * 0.12, 12), darkMat);
      lid.position.y = h * 0.96;
      group.add(lid);
      const snowCap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.72, 10, 6), snowMat);
      snowCap.scale.set(1, 0.25, 1);
      snowCap.position.y = h + 0.04;
      group.add(snowCap);
      break;
    }
    case 'bollard': {
      // Candy-cane striped festive holiday bollard!
      const r = Math.max(0.11, radius * 0.65);
      const h = Math.max(0.76, height);
      const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
      const post = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 10), stripeMat);
      post.position.y = h * 0.5;
      group.add(post);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.06, h * 0.14, 10), redMat);
        ring.position.y = h * (0.22 + i * 0.28);
        group.add(ring);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 10, 8), redMat);
      cap.position.y = h;
      group.add(cap);
      break;
    }
    case 'hydrant': {
      // True-scale NYC fire hydrant: r = 0.20m, h = 0.80m.
      const r = 0.20;
      const h = 0.80;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 1.05, h * 0.78, 10), mainMat);
      barrel.position.y = h * 0.39;
      group.add(barrel);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.88, 10, 8), mainMat);
      dome.position.y = h * 0.78;
      group.add(dome);
      const nozzles = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.32, r * 0.32, r * 2.5, 8), stripeMat);
      nozzles.rotation.z = Math.PI / 2;
      nozzles.position.y = h * 0.55;
      group.add(nozzles);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 8, 6), snowMat);
      cap.scale.set(1, 0.35, 1);
      cap.position.y = h * 0.98;
      group.add(cap);
      break;
    }
    case 'mailbox': {
      // True-scale curved-top USPS royal-blue mailbox: 0.58 x 0.54 x 1.18m.
      const w = 0.58;
      const d = 0.54;
      const h = 1.18;
      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x1d4ea6,
        roughness: 0.44,
        metalness: 0.38,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d), blueMat);
      body.position.y = h * 0.36;
      group.add(body);
      const topArch = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.5, d * 0.5, w, 12), blueMat);
      topArch.rotation.z = Math.PI / 2;
      topArch.position.y = h * 0.72;
      group.add(topArch);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.08, 0.05), stripeMat);
      slot.position.set(0, h * 0.72, d * 0.49);
      group.add(slot);
      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.06, d * 0.6), snowMat);
      snowCap.position.y = h * 0.96;
      group.add(snowCap);
      break;
    }
    case 'bench': {
      // True-scale Central Park wooden-slat bench: 2.0 x 0.68 x 0.90m (seat at 0.46m).
      const w = 2.0;
      const d = 0.68;
      const h = 0.90;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d * 0.76), mainMat);
      seat.position.set(0, 0.46, 0.06);
      group.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, 0.07), mainMat);
      back.position.set(0, 0.72, -d * 0.32);
      back.rotation.x = -0.18;
      group.add(back);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, d * 0.76), darkMat);
        leg.position.set(side * (w * 0.42), 0.23, 0.02);
        group.add(leg);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, d * 0.68), darkMat);
        arm.position.set(side * (w * 0.45), 0.58, 0.04);
        group.add(arm);
      }
      const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.05, d * 0.62), snowMat);
      snowStrip.position.set(0, 0.52, 0.06);
      group.add(snowStrip);
      break;
    }
    case 'hotdogcart': {
      // Festive Hot Cocoa & Roasted Chestnuts holiday cart: 1.85 x 1.05m, peak 2.55m!
      const w = 1.85;
      const d = 1.05;
      const counterH = 1.15;
      const boothMat = new THREE.MeshStandardMaterial({ color: 0x5c2426, roughness: 0.62, metalness: 0.12 });
      const greenMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.72 });
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd56a });
      const cart = new THREE.Mesh(new THREE.BoxGeometry(w, counterH * 0.84, d), boothMat);
      cart.position.y = counterH * 0.42 + 0.18;
      group.add(cart);
      const warmWindow = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.76, 0.36, d * 1.03),
        new THREE.MeshBasicMaterial({ color: 0xffd078 })
      );
      warmWindow.position.y = counterH * 0.64 + 0.18;
      group.add(warmWindow);
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12), greenMat);
      wreath.position.set(0, 0.56, d * 0.52);
      group.add(wreath);
      for (const sx of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.10, 12), darkMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(sx * w * 0.34, 0.30, d * 0.52);
        group.add(wheel);
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 8), goldMat);
      pole.position.y = counterH + 0.62;
      group.add(pole);
      const umbRed = new THREE.MeshStandardMaterial({ color: 0xc81e2c, roughness: 0.68 });
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.50, 8), umbRed);
      canopy.position.y = 2.30;
      group.add(canopy);
      const canopyTrim = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.40, 0.14, 8), greenMat);
      canopyTrim.position.y = 2.04;
      group.add(canopyTrim);
      const umbSnow = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.22, 8), snowMat);
      umbSnow.position.y = 2.48;
      group.add(umbSnow);
      break;
    }
    case 'coffee': {
      // Classic NYC blue-white Anthora paper coffee cup with kraft sleeve & dome lid.
      const rTop = Math.max(0.09, radius * 0.72);
      const rBot = rTop * 0.72;
      const h = Math.max(0.24, height * 0.95);
      const blueMat = new THREE.MeshStandardMaterial({ color: 0x1e63b8, roughness: 0.52 });
      const sleeveMat = new THREE.MeshStandardMaterial({ color: 0xb68658, roughness: 0.88 });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 12), blueMat);
      cup.position.y = h * 0.5;
      group.add(cup);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.94, rBot * 1.14, h * 0.34, 12), stripeMat);
      band.position.y = h * 0.56;
      group.add(band);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.92, rBot * 1.08, h * 0.24, 12), sleeveMat);
      sleeve.position.y = h * 0.36;
      group.add(sleeve);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.96, rTop * 1.1, h * 0.16, 12), stripeMat);
      lid.position.y = h + h * 0.06;
      group.add(lid);
      break;
    }
    case 'newspaper': {
      // Folded NYC broadsheet bundle with bold headline bars.
      const w = Math.max(0.28, radius * 1.55);
      const d = Math.max(0.22, radius * 1.2);
      const h = Math.max(0.09, height * 0.55);
      const paperMat = new THREE.MeshStandardMaterial({ color: 0xebe4d6, roughness: 0.9 });
      const stack = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paperMat);
      stack.position.y = h * 0.5;
      group.add(stack);
      const ink = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.015, d * 0.22), darkMat);
      ink.position.set(0, h + 0.006, -d * 0.25);
      group.add(ink);
      const colBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.012, d * 0.12), darkMat);
      colBar.position.set(-w * 0.15, h + 0.006, d * 0.12);
      group.add(colBar);
      break;
    }
    case 'pizzabox': {
      // Classic flat NYC white pizza box with vivid red circular emblem.
      const s = Math.max(0.36, radius * 1.8);
      const h = Math.max(0.072, height * 0.44);
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), stripeMat);
      box.position.y = h * 0.5;
      group.add(box);
      const logo = new THREE.Mesh(
        new THREE.CylinderGeometry(s * 0.3, s * 0.3, 0.016, 16),
        new THREE.MeshStandardMaterial({ color: 0xe02e3a, roughness: 0.58 })
      );
      logo.position.y = h + 0.007;
      group.add(logo);
      break;
    }
    case 'newsstand': {
      // Sparkling Holiday Postcard Stand: 3.4 x 2.0 x 2.75m w/ glowing fairy trim & wreath!
      const w = 3.4;
      const d = 2.0;
      const h = 2.75;
      const greenMat = new THREE.MeshStandardMaterial({ color: 0x164d36, roughness: 0.72, metalness: 0.22 });
      const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffdf7e });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.80, d), greenMat);
      body.position.y = h * 0.40;
      group.add(body);
      const rack = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.88, h * 0.36, 0.12),
        new THREE.MeshBasicMaterial({ color: 0xffd07a })
      );
      rack.position.set(0, h * 0.48, d * 0.51);
      group.add(rack);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, 0.22, d * 1.32), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 }));
      awning.position.set(0, h * 0.84, d * 0.14);
      awning.rotation.x = 0.16;
      group.add(awning);
      const fairyStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 1.14, 0.08, 0.08), fairyMat);
      fairyStrip.position.set(0, h * 0.74, d * 0.78);
      group.add(fairyStrip);
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 12), greenMat);
      wreath.position.set(0, h * 0.96, d * 0.68);
      group.add(wreath);
      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 0.14, d * 1.24), snowMat);
      snowCap.position.set(0, h * 0.96, d * 0.14);
      snowCap.rotation.x = 0.16;
      group.add(snowCap);
      break;
    }
    case 'parkedcar': {
      // True-scale curb-parked winter sedan w/ snowy roof & strapped Christmas tree or red bow!
      const w = 1.92;
      const d = 4.44;
      const h = 1.52;
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x18263b, roughness: 0.16, metalness: 0.72 });
      const markerMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.44, d), mainMat);
      body.position.y = 0.56;
      group.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.42, d * 0.50), glassMat);
      cabin.position.set(0, 1.02, -d * 0.04);
      group.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.16, d * 0.48), snowMat);
      roof.position.set(0, 1.40, -d * 0.04);
      group.add(roof);
      const hoodSnow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.11, d * 0.24), snowMat);
      hoodSnow.position.set(0, 0.92, d * 0.36);
      group.add(hoodSnow);
      if ((color & 1) === 0) {
        const treeMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.86 });
        const roofTree = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.55, 8), treeMat);
        roofTree.rotation.x = Math.PI / 2;
        roofTree.position.set(0, 1.72, -d * 0.05);
        group.add(roofTree);
      } else {
        const bowMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 6, 12), bowMat);
        bow.position.set(0, 1.62, -d * 0.04);
        group.add(bow);
      }
      for (const sx of [-1, 1]) {
        const marker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.08), markerMat);
        marker.position.set(sx * w * 0.38, 0.62, d * 0.51);
        group.add(marker);
      }
      const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 10);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1, 1]) {
        for (const sz of [-0.32, 0.32]) {
          const wh = new THREE.Mesh(wheelGeo, darkMat);
          wh.position.set(sx * (w * 0.48), 0.35, sz * d);
          group.add(wh);
        }
      }
      break;
    }
    case 'kiosk': {
      // True-scale full-size Bryant Park winter market booth: 4.4 x 3.4 x 3.45m.
      const w = 4.4;
      const d = 3.4;
      const h = 3.45;
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b2f21, roughness: 0.86 });
      const booth = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d), woodMat);
      booth.position.y = h * 0.36;
      group.add(booth);
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.80, h * 0.34, d * 1.03),
        new THREE.MeshBasicMaterial({ color: 0xffcf78 })
      );
      win.position.y = h * 0.44;
      group.add(win);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.72, h * 0.34, 4),
        new THREE.MeshStandardMaterial({ color: 0xb82e3b, roughness: 0.75 })
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.y = h * 0.88;
      group.add(roof);
      const snowTop = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.58, h * 0.18, 4),
        snowMat
      );
      snowTop.rotation.y = Math.PI / 4;
      snowTop.position.y = h * 1.0;
      group.add(snowTop);
      break;
    }
    case 'ornament': {
      // Giant shiny metallic holiday bauble with golden cap & hanging ring.
      const r = Math.max(0.85, radius * 0.92);
      const baubleMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.16,
        metalness: 0.82,
        emissive: baseColor,
        emissiveIntensity: 0.28,
      });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf5c, roughness: 0.26, metalness: 0.86 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), baubleMat);
      ball.position.y = r;
      group.add(ball);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, r * 0.06, 8, 24), goldMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = r;
      group.add(stripe);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.3, r * 0.24, 12), goldMat);
      cap.position.y = r * 2.02;
      group.add(cap);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.16, r * 0.04, 8, 14), goldMat);
      ring.position.y = r * 2.24;
      group.add(ring);
      break;
    }
    case 'tree': {
      // Mini uprooted snow-dusted evergreen pine for stuckDebris.
      const s = Math.max(0.45, Math.min(1.15, radius * 0.45));
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.4 * s, 6),
        new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.9 })
      );
      trunk.position.y = 0.7 * s;
      group.add(trunk);
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x1a422d, roughness: 0.9 });
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.4 * s, 2.4 * s, 7), pineMat);
      c1.position.y = 2.0 * s;
      group.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.95 * s, 1.8 * s, 7), pineMat);
      c2.position.y = 3.2 * s;
      group.add(c2);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.85 * s, 0.8 * s, 7), snowMat);
      cap.position.y = 3.7 * s;
      group.add(cap);
      break;
    }
    case 'lamp': {
      // Mini uprooted cast-iron NYC streetlamp with glowing amber bulb for stuckDebris.
      const h = Math.max(2.2, Math.min(4.2, height * 0.58));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, h, 8), darkMat);
      pole.position.y = h * 0.5;
      group.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.1), darkMat);
      arm.position.set(0, h, 0.5);
      group.add(arm);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffd78c })
      );
      bulb.position.set(0, h - 0.16, 1.0);
      group.add(bulb);
      break;
    }
    case 'trafficlight': {
      // Mini uprooted NYC 3-lens traffic signal pole for stuckDebris.
      const h = Math.max(2.6, Math.min(4.4, height * 0.65));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, h, 7), darkMat);
      pole.position.y = h * 0.5;
      group.add(pole);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.35, 0.36), darkMat);
      box.position.set(0.35, h - 0.4, 0);
      group.add(box);
      const colors = [0xff2b3e, 0xffc02e, 0x22f080];
      for (let i = 0; i < 3; i++) {
        const lens = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 6, 6),
          new THREE.MeshBasicMaterial({ color: colors[i] })
        );
        lens.position.set(0.35, h - 0.02 - i * 0.38, 0.2);
        group.add(lens);
      }
      break;
    }
    case 'gift':
    case 'biggift': {
      // Glossy wrapped holiday gift box with metallic gold cross-ribbons & sculpted bow!
      const isBig = kind === 'biggift';
      const s = isBig ? 0.68 : 0.36;
      const h = isBig ? 0.52 : 0.28;
      const wrapMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.32,
        metalness: 0.18,
        emissive: baseColor,
        emissiveIntensity: 0.18,
      });
      const goldRib = new THREE.MeshStandardMaterial({
        color: 0xffd564,
        roughness: 0.26,
        metalness: 0.78,
        emissive: 0x5c3c08,
        emissiveIntensity: 0.25,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), wrapMat);
      box.position.y = h * 0.5;
      group.add(box);
      const ribA = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, h * 1.04, s * 0.18), goldRib);
      ribA.position.y = h * 0.5;
      const ribB = new THREE.Mesh(new THREE.BoxGeometry(s * 0.18, h * 1.04, s * 1.04), goldRib);
      ribB.position.y = h * 0.5;
      group.add(ribA, ribB);
      for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(s * 0.2, s * 0.055, 6, 12), goldRib);
        bow.position.set(side * s * 0.15, h + s * 0.08, 0);
        bow.rotation.z = side * -0.5;
        group.add(bow);
      }
      break;
    }
    case 'sleigh': {
      // Mini heroic red-gold Santa sleigh for stuckDebris after absorbing Santa!
      const sRed = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.34,
        metalness: 0.24,
        emissive: 0x551015,
        emissiveIntensity: 0.45,
      });
      const sGold = new THREE.MeshBasicMaterial({ color: 0xffd56a });
      const sFur = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.86 });
      const sSack = new THREE.MeshStandardMaterial({ color: 0x9c6234, roughness: 0.88 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 1.55), sRed);
      hull.position.set(0, 0.36, 0);
      group.add(hull);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.2), sRed);
      back.position.set(0, 0.65, -0.68);
      back.rotation.x = -0.2;
      group.add(back);
      const furTrim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 1.62), sFur);
      furTrim.position.set(0, 0.58, 0);
      group.add(furTrim);
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), sSack);
      sack.position.set(0, 0.72, -0.28);
      group.add(sack);
      for (const side of [-1, 1]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.8), sGold);
        runner.position.set(side * 0.42, 0.08, 0.08);
        group.add(runner);
        const curl = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 10, Math.PI * 0.9), sGold);
        curl.position.set(side * 0.42, 0.22, 0.96);
        curl.rotation.y = Math.PI / 2;
        curl.rotation.x = Math.PI * 0.5;
        group.add(curl);
      }
      break;
    }
    case 'candycane': {
      // Curved red-and-white striped candy cane.
      const r = 0.055;
      const h = Math.max(0.38, height);
      const caneWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
      const caneRed = new THREE.MeshStandardMaterial({ color: 0xef2b3d, roughness: 0.28, emissive: 0x3b060b, emissiveIntensity: 0.2 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * 0.75, 8), caneWhite);
      stem.position.y = h * 0.37;
      group.add(stem);
      for (let i = 0; i < 4; i++) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, h * 0.09, 8), caneRed);
        band.position.y = 0.06 + i * (h * 0.18);
        group.add(band);
      }
      const hook = new THREE.Mesh(new THREE.TorusGeometry(r * 2.0, r * 0.95, 6, 12, Math.PI), caneRed);
      hook.position.set(r * 2.0, h * 0.74, 0);
      group.add(hook);
      break;
    }
    case 'bauble': {
      // Shiny metallic holiday sphere ornament w/ golden crown cap!
      const r = Math.max(0.16, radius);
      const sphereMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.16,
        metalness: 0.85,
        emissive: baseColor,
        emissiveIntensity: 0.28,
      });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.25, metalness: 0.86 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), sphereMat);
      ball.position.y = r;
      group.add(ball);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.36, r * 0.28, 10), goldMat);
      cap.position.y = r * 2.02;
      group.add(cap);
      break;
    }
    case 'bell': {
      // Gleaming golden holiday bell w/ crimson bow!
      const r = Math.max(0.16, radius);
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xffc83b,
        roughness: 0.24,
        metalness: 0.86,
        emissive: 0x543805,
        emissiveIntensity: 0.3,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 1.05, r * 1.45, 12), goldMat);
      body.position.y = r * 0.78;
      group.add(body);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 8, 6), goldMat);
      clapper.position.y = r * 0.22;
      group.add(clapper);
      const bow = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.9, r * 0.28, r * 0.28),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })
      );
      bow.position.y = r * 1.56;
      group.add(bow);
      break;
    }
    case 'gingerbread': {
      // Cute frosted holiday gingerbread cookie figure w/ icing buttons!
      const cookieMat = new THREE.MeshStandardMaterial({ color: 0xb45c20, roughness: 0.85 });
      const icingMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10), cookieMat);
      torso.position.y = 0.18;
      group.add(torso);
      const headG = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), cookieMat);
      headG.position.y = 0.34;
      group.add(headG);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), cookieMat);
      arms.position.y = 0.24;
      group.add(arms);
      for (const by of [0.16, 0.23]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), icingMat);
        dot.position.set(0, by, 0.14);
        group.add(dot);
      }
      break;
    }
    case 'wreath': {
      // Evergreen wreath ring w/ glowing gold fairy dots & crimson bow!
      const r = Math.max(0.32, radius * 0.95);
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.26, 8, 18), pineMat);
      ring.position.y = r + r * 0.26;
      group.add(ring);
      const bow = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.72, r * 0.34, r * 0.22),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
      );
      bow.position.set(0, r * 2.1, r * 0.22);
      group.add(bow);
      const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd86b });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), lightMat);
        bulb.position.set(Math.cos(a) * r, r + r * 0.26 + Math.sin(a) * r, r * 0.24);
        group.add(bulb);
      }
      break;
    }
    case 'lantern': {
      // Wrought-iron winter lantern w/ warm HDR glowing amber candle inside!
      const w = 0.38;
      const h = Math.max(0.76, height);
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.14, w), darkMat);
      base.position.y = h * 0.07;
      group.add(base);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, h * 0.56, w * 0.72),
        new THREE.MeshBasicMaterial({ color: 0xffcf73 })
      );
      glass.position.y = h * 0.42;
      group.add(glass);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.75, h * 0.26, 4), darkMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.y = h * 0.84;
      group.add(cap);
      break;
    }
    case 'snowman': {
      // Adorable 3-tier snowman w/ carrot nose, coal buttons, black top hat & red scarf!
      const scarfMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.75 });
      const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), snowMat);
      b1.position.y = 0.42;
      group.add(b1);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), snowMat);
      b2.position.y = 1.0;
      group.add(b2);
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), snowMat);
      b3.position.y = 1.44;
      group.add(b3);
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.065, 8, 14), scarfMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 1.24;
      group.add(scarf);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 8), carrotMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.44, 0.3);
      group.add(nose);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 12), darkMat);
      brim.position.y = 1.66;
      group.add(brim);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.32, 12), darkMat);
      hat.position.y = 1.84;
      group.add(hat);
      break;
    }
    case 'xmas_tree': {
      // Decorated mini evergreen w/ colorful fairy bulbs & golden star topper!
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x165b33, roughness: 0.88 });
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 0.45, 7),
        new THREE.MeshStandardMaterial({ color: 0x452a1b, roughness: 0.9 })
      );
      trunk.position.y = 0.22;
      group.add(trunk);
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.76 - i * 0.18, 0.95 - i * 0.14, 10), pineMat);
        cone.position.y = 0.72 + i * 0.56;
        group.add(cone);
      }
      const colors = [0xffd15c, 0xff3b52, 0x5ee6ff];
      for (let i = 0; i < 9; i++) {
        const tier = i % 3;
        const a = (i / 9) * Math.PI * 2;
        const r = 0.56 - tier * 0.15;
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 6, 6),
          new THREE.MeshBasicMaterial({ color: colors[i % 3] })
        );
        bulb.position.set(Math.cos(a) * r, 0.76 + tier * 0.52, Math.sin(a) * r);
        group.add(bulb);
      }
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: 0xffe478 })
      );
      star.position.y = 2.28;
      group.add(star);
      break;
    }
    case 'star_orn': {
      // Glowing golden Christmas star ornament (Tier 1).
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
      core.scale.set(1.0, 1.0, 0.45);
      core.position.y = 0.26;
      group.add(core);
      const cross = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), rimMat);
      cross.rotation.z = Math.PI / 4;
      cross.scale.set(1.0, 1.0, 0.45);
      cross.position.y = 0.26;
      group.add(cross);
      break;
    }
    case 'nutcracker': {
      // Classic red-coat black-hat Christmas nutcracker soldier (Tier 2).
      const redMat = new THREE.MeshStandardMaterial({ color: 0xc81e2c, roughness: 0.45 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.3, metalness: 0.8 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c6a6, roughness: 0.72 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.12, 10), goldMat);
      base.position.y = 0.06;
      group.add(base);
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.36, 8), darkMat);
      legs.position.y = 0.28;
      group.add(legs);
      const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.44, 10), redMat);
      coat.position.y = 0.66;
      group.add(coat);
      const headN = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
      headN.position.y = 0.98;
      group.add(headN);
      const hatN = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 10), darkMat);
      hatN.position.y = 1.24;
      group.add(hatN);
      break;
    }
    case 'present_stack': {
      // Stacked trio of colorful Christmas gifts tied with golden bows (Tier 2).
      const cols = [0xdc2626, 0x059669, 0x2563eb];
      const sizes = [
        { s: 0.62, h: 0.36, y: 0.18 },
        { s: 0.46, h: 0.30, y: 0.51 },
        { s: 0.32, h: 0.24, y: 0.78 },
      ];
      const goldRib = new THREE.MeshStandardMaterial({ color: 0xffd564, roughness: 0.28, metalness: 0.8 });
      for (let i = 0; i < 3; i++) {
        const st = sizes[i];
        const bMat = new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.34, metalness: 0.18 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(st.s, st.h, st.s), bMat);
        box.position.y = st.y;
        box.rotation.y = i * 0.45;
        group.add(box);
        const rib = new THREE.Mesh(new THREE.BoxGeometry(st.s * 1.04, st.h * 1.04, st.s * 0.16), goldRib);
        rib.position.y = st.y;
        rib.rotation.y = i * 0.45;
        group.add(rib);
      }
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 10), goldRib);
      bow.position.y = 0.96;
      group.add(bow);
      break;
    }
    case 'taxi': {
      // Mini NYC Yellow Taxi for stuckDebris.
      const w = 1.92;
      const d = 4.44;
      const taxiMat = new THREE.MeshStandardMaterial({ color: 0xf5c42b, roughness: 0.35, metalness: 0.45 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x162235, roughness: 0.14, metalness: 0.72 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.66, d), taxiMat);
      body.position.y = 0.56;
      group.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.56, d * 0.50), glassMat);
      cab.position.set(0, 1.05, -0.14);
      group.add(cab);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.22, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xffe48f })
      );
      sign.position.set(0, 1.42, -0.14);
      group.add(sign);
      break;
    }
    case 'sedan': {
      // Mini dark NYC Black Cab / livery sedan for stuckDebris.
      const w = 1.88;
      const d = 4.36;
      const sedanMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.26, metalness: 0.68 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x121c2c, roughness: 0.12, metalness: 0.78 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.64, d), sedanMat);
      body.position.y = 0.56;
      group.add(body);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.54, d * 0.50), glassMat);
      cab.position.set(0, 1.04, -0.14);
      group.add(cab);
      break;
    }
    case 'plow': {
      // Mini DSNY Snowplow with orange stripe & front blade for stuckDebris.
      const w = 2.0;
      const d = 4.2;
      const truckMat = new THREE.MeshStandardMaterial({ color: 0xe0e6f0, roughness: 0.5, metalness: 0.35 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, d), truckMat);
      body.position.y = 0.65;
      group.add(body);
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(w * 1.28, 0.7, 0.2),
        new THREE.MeshStandardMaterial({ color: 0xe3b13b, roughness: 0.42, metalness: 0.65 })
      );
      blade.position.set(0, 0.45, d * 0.56);
      blade.rotation.y = 0.2;
      group.add(blade);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffaa2b })
      );
      beacon.position.set(0, 1.32, d * 0.18);
      group.add(beacon);
      break;
    }
    case 'truck': {
      // Mini NYC Holiday Delivery Box Truck for stuckDebris.
      const w = 2.4;
      const d = 6.6;
      const cabMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.42, metalness: 0.35 });
      const boxMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55, metalness: 0.12 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, 2.0, d * 0.7), boxMat);
      box.position.set(0, 1.6, -d * 0.12);
      group.add(box);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.28, d * 0.71), stripeMat);
      stripe.position.set(0, 1.55, -d * 0.12);
      group.add(stripe);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.35, d * 0.28), cabMat);
      cab.position.set(0, 1.25, d * 0.34);
      group.add(cab);
      break;
    }
    case 'holiday_truck': {
      // Mini Giant Illuminated Christmas Semi-Truck for stuckDebris.
      const w = 2.7;
      const d = 8.6;
      const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.45 });
      const ledMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
      const trailer = new THREE.Mesh(new THREE.BoxGeometry(w, 2.35, d * 0.72), redMat);
      trailer.position.set(0, 1.85, -d * 0.13);
      group.add(trailer);
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.18, d * 0.73), ledMat);
      ledStrip.position.set(0, 2.75, -d * 0.13);
      group.add(ledStrip);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 1.75, d * 0.24), redMat);
      cab.position.set(0, 1.45, d * 0.36);
      group.add(cab);
      const wreath = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.1, 6, 10),
        new THREE.MeshBasicMaterial({ color: 0x16a34a })
      );
      wreath.position.set(0, 1.15, d * 0.49);
      group.add(wreath);
      break;
    }
    default: {
      const s = Math.max(0.24, radius * 1.4);
      const h = Math.max(0.28, height);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), mainMat);
      mesh.position.y = h * 0.5;
      group.add(mesh);
      break;
    }
  }

  return group;
}

/**
 * Returns vertex color RGB matching snowGround.js surface archetypes.
 */
function zoneColorForSurface(info, wx, wz) {
  if (!info) return [0.32, 0.39, 0.50];

  if (info.surface === 'salt') {
    // Triggers procedural mottled wet slush & salt crystal noise in snowGround.js.
    return [0.34, 0.25, 0.20];
  }
  if (info.zone === 'rink') {
    // Triggers glossy etched blue-cyan frozen rink shader mask.
    return [0.24, 0.56, 0.86];
  }
  if (info.surface === 'ice') {
    return [0.10, 0.21, 0.36];
  }
  if (info.zone === 'ramp') {
    // TKTS Red Steps (-88, -62), Rockefeller golden ramps (+18, -79), Bryant marble (+24, +41).
    if (wx < -40) return [0.78, 0.16, 0.20];
    if (wz < -30) return [0.72, 0.56, 0.28];
    return [0.58, 0.64, 0.74];
  }
  if (info.zone === 'road') {
    return [0.13, 0.16, 0.22];
  }
  if (info.zone === 'park') {
    return [0.44, 0.54, 0.72];
  }
  if (info.zone === 'plaza') {
    return [0.38, 0.41, 0.50];
  }
  return [0.32, 0.39, 0.50]; // frosty granite sidewalk
}

/**
 * Renders the full Open-World Midtown Manhattan NYC map (480m x 520m) using
 * 16 static vertex-colored terrain tiles, InstancedMesh streetlamps & winter pines,
 * iconic Manhattan landmarks (Empire State, Flatiron, Times Square LED billboards,
 * Rockefeller Tree, Bryant Park/NYPL, Columbus Circle), pooled lights & volumetric cones,
 * ConEd steam vents, and live Yellow Taxi / DSNY Snowplow traffic.
 */
export class WorldRenderer {
  constructor(scene, trailMap) {
    this.scene = scene;
    this.trailMap = trailMap;

    this.root = new THREE.Group();
    this.root.name = 'NYCWorldRoot';
    this.scene.add(this.root);

    this._built = false;
    this._builtSeed = null;

    this.propMeshes = new Map();
    this.propBuckets = new Map();
    this._activeProps = new Set();
    this._steamVentEntries = [];
    this._trafficLightEntries = [];
    this._statueEntries = [];
    this._boostChevronEntries = [];
    this._treeInstMeshes = null;
    this._treeOrigMatrices = [];
    this._treeHiddenFlags = null;
    this._lampInstMeshes = null;
    this._lampOrigMatrices = [];
    this._lampHiddenFlags = null;
    this._lastPropsRef = null;
    this._lastPropCullX = Infinity;
    this._lastPropCullZ = Infinity;
    this.vehicleEntries = new Map();
    this.billboardMats = [];
    this.skyscraperWindowMats = [];
    this.lampRecords = [];
    this.lampConePool = [];
    this._topLamps = [];
    this._topLampDists = [];
    this.disposableGeos = [];
    this.disposableMats = [];
    this._empireBeacon = null;
    this._treeOrnamentMesh = null;
    this._treeStarMesh = null;
    this._treeStarHaloMat = null;

    this._initSharedResources();
    this._initLightAndConePools();
  }

  _initSharedResources() {
    this.snowGroundMat = createSnowGroundMaterial(this.trailMap.texture, {
      trailSize: this.trailMap.size,
      fogColor: 0x0a1528,
      fogDensity: 0.0092,
    });

    this.facadeTextures = new Map();
    this.facadeMats = new Map();
    this.skyscraperWindowMats = [];
    const styles = ['artdeco', 'limestone', 'glass', 'brownstone', 'brick'];
    for (const style of styles) {
      const variants = [];
      for (let v = 0; v < 2; v++) {
        if (style === 'glass' || style === 'artdeco') {
          const tint =
            style === 'glass'
              ? v === 0 ? 0x162640 : 0x1e3252
              : v === 0 ? 0x2d2c3a : 0x3b3642;
          const mat = createSkyscraperWindowMaterial({
            style,
            tint,
            seed: v * 17.3 + (style === 'artdeco' ? 41.7 : 3.1),
          });
          this.skyscraperWindowMats.push(mat);
          variants.push(mat);
        } else {
          const tex = createBuildingFacadeTexture(v, style);
          this.facadeTextures.set(`${style}_${v}`, tex);
          const mat = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.8,
            metalness: 0.08,
            emissiveMap: tex,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0.54,
          });
          variants.push(mat);
        }
      }
      this.facadeMats.set(style, variants);
    }

    this.roofSnowMat = new THREE.MeshStandardMaterial({ color: 0xcfe2fa, roughness: 0.9 });
    this.lampMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e2533,
      roughness: 0.45,
      metalness: 0.78,
    });
    this.lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffd78c });
    this.roadLineMat = createRoadMarkingMaterial({
      color: 0xd9b355,
      opacity: 0.58,
      isCrosswalk: false,
    });
    this.crosswalkMat = createRoadMarkingMaterial({
      color: 0xe6effc,
      opacity: 0.52,
      isCrosswalk: true,
    });
    this.pineSnowMat = createPineSnowMaterial();

    this.grateTex = createGrateTexture();
    this.grateMat = new THREE.MeshStandardMaterial({
      map: this.grateTex,
      emissiveMap: this.grateTex,
      emissive: 0xff8d3b,
      emissiveIntensity: 0.68,
      roughness: 0.55,
      metalness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    this.lampConeMat = createVolumetricConeMaterial({
      color: 0xffb347,
      opacity: 0.22,
      isHeadlight: false,
    });
    this.headlightConeMat = createVolumetricConeMaterial({
      color: 0xffe6ba,
      opacity: 0.34,
      isHeadlight: true,
    });
    this.steamMat = createSteamPlumeMaterial();

    this.lampConeGeo = new THREE.ConeGeometry(4.4, 6.8, 18, 1, true);
    this.lampConeGeo.translate(0, -3.4, 0);

    this.headlightConeGeo = new THREE.ConeGeometry(2.05, 15.5, 16, 1, true);
    this.headlightConeGeo.translate(0, -7.75, 0);
    // -PI/2 rotates apex->base forward along vehicle +Z
    this.headlightConeGeo.rotateX(-Math.PI / 2);

    // Tapered open cylinder keeps vUv.y = 0 at grate and 1 at top so steam rises upward
    this.steamConeGeo = new THREE.CylinderGeometry(1.45, 0.55, 4.6, 14, 4, true);
    this.steamConeGeo.translate(0, 2.3, 0);

    this.neonMatCache = new Map();
  }

  _initLightAndConePools() {
    this.pointLights = [];
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const light = new THREE.PointLight(0xffb347, 0, 22, 1.75);
      light.position.set(0, 6, 0);
      this.scene.add(light);
      this.pointLights.push(light);
    }

    this.lampConePool = [];
    for (let i = 0; i < MAX_LAMP_CONES; i++) {
      const cone = new THREE.Mesh(this.lampConeGeo, this.lampConeMat);
      cone.visible = false;
      this.root.add(cone);
      this.lampConePool.push(cone);
    }

    // Camera-facing anamorphic starburst halos for pooled nearby streetlamps.
    this.lampHaloGeo = new THREE.PlaneGeometry(1, 1);
    this.lampHaloMat = createLampHaloMaterial({ color: 0xffbd5c, opacity: 0.56, size: 2.8 });
    this.lampHaloPool = [];
    for (let i = 0; i < MAX_LAMP_CONES; i++) {
      const halo = new THREE.Mesh(this.lampHaloGeo, this.lampHaloMat);
      halo.visible = false;
      this.root.add(halo);
      this.lampHaloPool.push(halo);
    }

    // Single InstancedMesh pool (1 draw call!) for rotating crystalline GLSL edible ground rings.
    this.edibleRingGeo = new THREE.RingGeometry(0.76, 1.0, 28);
    this.edibleRingGeo.rotateX(-Math.PI / 2);
    this.edibleRingMat = createEdibleRingMaterial();
    this.edibleRingsInst = new THREE.InstancedMesh(this.edibleRingGeo, this.edibleRingMat, MAX_EDIBLE_RINGS);
    this.edibleRingsInst.frustumCulled = false;
    this.edibleRingsInst.count = 0;
    this.root.add(this.edibleRingsInst);
  }

  _getNeonMaterial(colorHex, iconIndex) {
    const idx = Math.abs((iconIndex ?? 0) | 0) % 3;
    const key = `${colorHex}_${idx}`;
    if (!this.neonMatCache.has(key)) {
      const tex = createNeonSignTexture(colorHex, idx);
      const mat = createNeonTubeMaterial(colorHex, tex, idx * 2.13 + (colorHex % 7) * 0.41);
      this.neonMatCache.set(key, mat);
    }
    return this.neonMatCache.get(key);
  }

  _buildStaticWorld(world) {
    const mapData = world.mapData;
    if (!mapData) return;

    this._built = true;
    this._builtSeed = world.seed;
    const worldGroup = new THREE.Group();
    worldGroup.name = 'StaticManhattan';
    this.root.add(worldGroup);
    this._staticGroup = worldGroup;

    // 1. 4x4 static subdivided terrain tiles with vertexColors encoding NYC zones/surfaces.
    this._buildTerrainTiles(world, mapData, worldGroup);

    // 2. Subtle lane markings & crosswalks along avenues, streets & Broadway.
    this._buildRoadMarkings(world, mapData, worldGroup);

    // 3. Buildings & iconic Midtown landmarks (Empire State, Flatiron, 30 Rock, NYPL, Times Square LEDs).
    this._buildBuildingsAndLandmarks(world, mapData, worldGroup);

    // 4. Rockefeller Giant 18m Christmas Tree & Gapstow Bridge & Rink rails & Winter Kiosks.
    this._buildHeroFixtures(world, mapData, worldGroup);

    // 5. Instanced snow-dusted winter pines in Central Park & Bryant Park.
    this._buildInstancedTrees(world, mapData, worldGroup);

    // 6. Instanced NYC streetlamp poles, lantern hoods & amber bulbs + record coordinates for pooling.
    this._buildInstancedLamps(world, mapData, worldGroup);

    // 7. ConEd steam vents with glowing sidewalk grates & rising steam plumes.
    this._buildSteamVents(world, mapData, worldGroup);

    // 8. Katamari-lite NYC props (680+ Noel props).
    this._buildProps(world, mapData, worldGroup);

    // 9. 3D NYC 4-way Traffic Lights at major Midtown intersections.
    this._buildTrafficLights(world, world.trafficLights || [], worldGroup);

    // 10. 6 Midtown Holiday Discovery Statues (mapData.statues — NO thick beam cylinders!).
    this._buildDiscoveryStatues(world, mapData.statues || [], worldGroup);

    // 11. Sled Boost Ramp visual waves & candy-cane side rails.
    this._buildBoostRamps(world, mapData.ramps || [], worldGroup);
  }

  _buildTerrainTiles(world, mapData, parent) {
    const bounds = mapData.bounds || { minX: -240, maxX: 240, minZ: -260, maxZ: 260 };
    const totalW = bounds.maxX - bounds.minX;
    const totalD = bounds.maxZ - bounds.minZ;
    const tileW = totalW / TERRAIN_GRID;
    const tileD = totalD / TERRAIN_GRID;
    const segX = 48;
    const segZ = 52;

    for (let tz = 0; tz < TERRAIN_GRID; tz++) {
      for (let tx = 0; tx < TERRAIN_GRID; tx++) {
        const cx = bounds.minX + (tx + 0.5) * tileW;
        const cz = bounds.minZ + (tz + 0.5) * tileD;

        const geo = new THREE.PlaneGeometry(tileW, tileD, segX, segZ);
        geo.rotateX(-Math.PI / 2);

        const pos = geo.attributes.position;
        const colors = new Float32Array(pos.count * 3);

        for (let i = 0; i < pos.count; i++) {
          const wx = cx + pos.getX(i);
          const wz = cz + pos.getZ(i);
          const info = world.getSurfaceInfo(wx, wz);
          pos.setY(i, info ? info.height : 0);

          const [r, g, b] = zoneColorForSurface(info, wx, wz);
          colors[i * 3] = r;
          colors[i * 3 + 1] = g;
          colors[i * 3 + 2] = b;
        }

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        this.disposableGeos.push(geo);

        const mesh = new THREE.Mesh(geo, this.snowGroundMat);
        mesh.position.set(cx, 0, cz);
        parent.add(mesh);
      }
    }
  }

  _isPointInBuilding(world, mapData, x, z, pad = 2.2) {
    if (world.isInsideBuilding) {
      return world.isInsideBuilding(x, z, pad);
    }
    const blds = mapData.buildings;
    if (!blds) return false;
    for (let i = 0; i < blds.length; i++) {
      const b = blds[i];
      if (Math.abs(x - b.x) <= b.width * 0.5 + pad && Math.abs(z - b.z) <= b.depth * 0.5 + pad) {
        return true;
      }
    }
    return false;
  }

  _buildRoadMarkings(world, mapData, parent) {
    if (!mapData.roads) return;
    const dashTransforms = [];
    const walkTransforms = [];
    const roads = mapData.roads.filter((r) => r.type !== 'median');

    // Compute exact road intersection points so lane dashes stop cleanly outside intersection cores.
    const intersections = [];
    for (let i = 0; i < roads.length; i++) {
      const a = roads[i];
      for (let j = i + 1; j < roads.length; j++) {
        const b = roads[j];
        const d1x = a.x2 - a.x1;
        const d1z = a.z2 - a.z1;
        const d2x = b.x2 - b.x1;
        const d2z = b.z2 - b.z1;
        const denom = d1x * d2z - d1z * d2x;
        if (Math.abs(denom) < 1e-4) continue;
        const t = ((b.x1 - a.x1) * d2z - (b.z1 - a.z1) * d2x) / denom;
        const u = ((b.x1 - a.x1) * d1z - (b.z1 - a.z1) * d1x) / denom;
        if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
          intersections.push({
            x: a.x1 + d1x * t,
            z: a.z1 + d1z * t,
            maxHW: Math.max(a.halfWidth || 8, b.halfWidth || 8),
          });
        }
      }
    }

    const nearIntersection = (x, z, minDist = 13.5) => {
      const mSq = minDist * minDist;
      for (let i = 0; i < intersections.length; i++) {
        const inter = intersections[i];
        const dx = x - inter.x;
        const dz = z - inter.z;
        if (dx * dx + dz * dz < mSq) return true;
      }
      return false;
    };

    for (const road of roads) {
      const dx = road.x2 - road.x1;
      const dz = road.z2 - road.z1;
      const len = Math.hypot(dx, dz);
      if (len < 10) continue;
      const dirX = dx / len;
      const dirZ = dz / len;
      const yaw = Math.atan2(dx, dz);
      const step = 9.0;
      const count = Math.floor(len / step);

      for (let i = 1; i < count; i++) {
        const t = i / count;
        const wx = road.x1 + dx * t;
        const wz = road.z1 + dz * t;
        if (nearIntersection(wx, wz, 13.5)) continue;
        // Keep dashes completely clear of Columbus Circle monument center island.
        if (Math.hypot(wx + 165, wz + 185) < 8.0) continue;
        const info = world.getSurfaceInfo(wx, wz);
        if (!info || info.zone !== 'road') continue;
        // Verify dash center & both ends stay strictly outside buildings.
        if (
          this._isPointInBuilding(world, mapData, wx, wz, 2.2) ||
          this._isPointInBuilding(world, mapData, wx + dirX * 1.8, wz + dirZ * 1.8, 2.2) ||
          this._isPointInBuilding(world, mapData, wx - dirX * 1.8, wz - dirZ * 1.8, 2.2)
        ) {
          continue;
        }
        dashTransforms.push({ x: wx, y: info.height + 0.032, z: wz, yaw });
      }
    }

    // Crisp snowy crosswalk bars on ALL 4 SIDES (N/S/E/W) of major intersections,
    // strictly on road surfaces outside buildings & Columbus monument.
    const aveRoads = roads.filter((r) => r.type === 'avenue');
    const streetRoads = roads.filter((r) => r.type === 'street');
    for (const ave of aveRoads) {
      const ax = ave.x1;
      const aveHW = ave.halfWidth || 10.5;
      for (const st of streetRoads) {
        const sz = st.z1;
        const stHW = st.halfWidth || 8.0;
        const zOff = stHW + 1.8;
        const xOff = aveHW + 1.8;

        // North & South crosswalks (bars oriented along Z, arrayed across avenue width X)
        for (const side of [-1, 1]) {
          const wz = sz + side * zOff;
          if (Math.hypot(ax + 165, wz + 185) < 8.0) continue;
          const span = Math.max(1, Math.floor((aveHW - 1.5) / 2.6));
          for (let k = -span; k <= span; k++) {
            const sx = ax + k * 2.6;
            const info = world.getSurfaceInfo(sx, wz);
            if (!info || info.zone !== 'road') continue;
            if (
              this._isPointInBuilding(world, mapData, sx, wz + 1.6, 2.0) ||
              this._isPointInBuilding(world, mapData, sx, wz - 1.6, 2.0)
            ) {
              continue;
            }
            walkTransforms.push({ x: sx, y: info.height + 0.03, z: wz, yaw: 0 });
          }
        }

        // East & West crosswalks (bars oriented along X, arrayed across street width Z)
        for (const side of [-1, 1]) {
          const wx = ax + side * xOff;
          if (Math.hypot(wx + 165, sz + 185) < 8.0) continue;
          const span = Math.max(1, Math.floor((stHW - 1.5) / 2.6));
          for (let k = -span; k <= span; k++) {
            const wz = sz + k * 2.6;
            const info = world.getSurfaceInfo(wx, wz);
            if (!info || info.zone !== 'road') continue;
            if (
              this._isPointInBuilding(world, mapData, wx + 1.6, wz, 2.0) ||
              this._isPointInBuilding(world, mapData, wx - 1.6, wz, 2.0)
            ) {
              continue;
            }
            walkTransforms.push({ x: wx, y: info.height + 0.03, z: wz, yaw: Math.PI / 2 });
          }
        }
      }
    }

    _tmpScale.set(1, 1, 1);
    if (dashTransforms.length > 0) {
      const dashGeo = new THREE.PlaneGeometry(0.28, 3.6);
      dashGeo.rotateX(-Math.PI / 2);
      this.disposableGeos.push(dashGeo);
      const dashInst = new THREE.InstancedMesh(dashGeo, this.roadLineMat, dashTransforms.length);
      for (let i = 0; i < dashTransforms.length; i++) {
        const d = dashTransforms[i];
        _tmpPos.set(d.x, d.y, d.z);
        _tmpQuat.setFromAxisAngle(_yAxis, d.yaw);
        _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
        dashInst.setMatrixAt(i, _tmpMat4);
      }
      dashInst.instanceMatrix.needsUpdate = true;
      parent.add(dashInst);
    }

    if (walkTransforms.length > 0) {
      const walkGeo = new THREE.PlaneGeometry(1.1, 3.2);
      walkGeo.rotateX(-Math.PI / 2);
      this.disposableGeos.push(walkGeo);
      const walkInst = new THREE.InstancedMesh(walkGeo, this.crosswalkMat, walkTransforms.length);
      for (let i = 0; i < walkTransforms.length; i++) {
        const w = walkTransforms[i];
        _tmpPos.set(w.x, w.y, w.z);
        _tmpQuat.setFromAxisAngle(_yAxis, w.yaw || 0);
        _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
        walkInst.setMatrixAt(i, _tmpMat4);
      }
      walkInst.instanceMatrix.needsUpdate = true;
      parent.add(walkInst);
    }
  }

  _buildBuildingsAndLandmarks(world, mapData, parent) {
    if (!mapData.buildings) return;

    for (let i = 0; i < mapData.buildings.length; i++) {
      const b = mapData.buildings[i];
      const groundY = world.getSurfaceInfo(b.x, b.z)?.height || 0;
      const bGroup = new THREE.Group();
      bGroup.position.set(b.x, groundY, b.z);
      bGroup.rotation.y = b.yaw || 0;

      const styleList = this.facadeMats.get(b.style) || this.facadeMats.get('brick');
      const mat = styleList[Math.abs((b.windowSeed ?? i) | 0) % styleList.length];

      if (b.landmarkType === 'empireState') {
        this._buildEmpireState(b, mat, bGroup);
      } else if (b.shape === 'wedge') {
        this._buildFlatironWedge(b, mat, bGroup);
      } else if (b.landmarkType === 'columbusCircle') {
        this._buildColumbusMonument(b, bGroup);
      } else if (b.landmarkType === 'rockefeller') {
        this._buildRockefellerTower(b, mat, bGroup);
      } else if (b.landmarkType === 'bryantPark') {
        this._buildNYPLLibrary(b, bGroup);
      } else {
        // Standard Midtown Manhattan skyscraper / brownstone.
        const bodyGeo = new THREE.BoxGeometry(b.width, b.height, b.depth);
        this.disposableGeos.push(bodyGeo);
        const body = new THREE.Mesh(bodyGeo, mat);
        body.position.y = b.height * 0.5 - 0.3;
        bGroup.add(body);

        // Snow blanket cap on roof.
        const roofGeo = new THREE.BoxGeometry(b.width + 0.45, 0.7, b.depth + 0.45);
        this.disposableGeos.push(roofGeo);
        const roof = new THREE.Mesh(roofGeo, this.roofSnowMat);
        roof.position.y = b.height - 0.05;
        bGroup.add(roof);

        // Subtle Art Deco setback crown on tall towers.
        if (b.height >= 38) {
          const topGeo = new THREE.BoxGeometry(b.width * 0.68, 7.5, b.depth * 0.68);
          this.disposableGeos.push(topGeo);
          const top = new THREE.Mesh(topGeo, mat);
          top.position.y = b.height + 3.4;
          bGroup.add(top);
        }
      }

      // Animated Times Square HDR LED Billboards wrapping Times Square towers!
      if (b.hasBillboard) {
        this._attachBillboards(b, bGroup, i);
      } else if (b.hasNeon) {
        const neonColor = b.neonColor || 0xff5e7e;
        const signMat = this._getNeonMaterial(neonColor, b.windowSeed ?? i);
        const signGeo = new THREE.BoxGeometry(0.18, 1.25, 2.4);
        this.disposableGeos.push(signGeo);
        const sign = new THREE.Mesh(signGeo, signMat);
        const faceDir = b.x < 0 ? 1 : -1;
        sign.position.set(faceDir * (b.width * 0.5 + 0.85), 5.2, 0);
        bGroup.add(sign);
      }

      parent.add(bGroup);
    }
  }

  _buildEmpireState(b, mat, group) {
    // Classic multi-tier Art Deco Empire State silhouette reaching 118m + spire!
    const w = b.width;
    const d = b.depth;
    const tiers = [
      { sx: 1.0, sz: 1.0, y0: 0, h: 24 },
      { sx: 0.78, sz: 0.78, y0: 24, h: 42 },
      { sx: 0.58, sz: 0.58, y0: 66, h: 24 },
      { sx: 0.36, sz: 0.36, y0: 90, h: 14 },
    ];
    for (const t of tiers) {
      const geo = new THREE.BoxGeometry(w * t.sx, t.h, d * t.sz);
      this.disposableGeos.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = t.y0 + t.h * 0.5 - 0.3;
      group.add(mesh);

      const capGeo = new THREE.BoxGeometry(w * t.sx + 0.5, 0.75, d * t.sz + 0.5);
      this.disposableGeos.push(capGeo);
      const cap = new THREE.Mesh(capGeo, this.roofSnowMat);
      cap.position.y = t.y0 + t.h;
      group.add(cap);
    }

    // Iconic illuminated Art Deco upper mooring mast & holiday red/green/white glow band!
    const collarMat = new THREE.MeshBasicMaterial({ color: 0xffd996 });
    const collarGeo = new THREE.BoxGeometry(w * 0.34, 4.2, d * 0.34);
    const holidayMat = new THREE.MeshBasicMaterial({ color: 0x22d97b });
    const holidayGeo = new THREE.BoxGeometry(w * 0.37, 2.2, d * 0.37);
    const mastGeo = new THREE.CylinderGeometry(0.45, 2.4, 22, 10);
    const spireGeo = new THREE.CylinderGeometry(0.12, 0.45, 16, 8);
    const beaconGeo = new THREE.SphereGeometry(1.15, 12, 10);
    this.disposableGeos.push(collarGeo, holidayGeo, mastGeo, spireGeo, beaconGeo);

    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = 105.5;
    group.add(collar);

    const holiday = new THREE.Mesh(holidayGeo, holidayMat);
    holiday.position.y = 102.2;
    group.add(holiday);

    const mast = new THREE.Mesh(mastGeo, new THREE.MeshBasicMaterial({ color: 0xfff0cc }));
    mast.position.y = 115;
    group.add(mast);

    const spire = new THREE.Mesh(spireGeo, this.lampMetalMat);
    spire.position.y = 132;
    group.add(spire);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
    this._empireBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this._empireBeacon.position.y = 140.5;
    group.add(this._empireBeacon);
  }

  _buildFlatironWedge(b, mat, group) {
    // Iconic triangular Flatiron wedge narrowing to a crisp prow pointing North (-Z).
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(0, hd); // sharp prow facing -Z after rotateX(-PI/2)
    shape.lineTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    this.disposableGeos.push(geo);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = -0.3;
    group.add(mesh);

    // Ornate snow-dusted triangular cornice roof.
    const capGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false });
    capGeo.rotateX(-Math.PI / 2);
    this.disposableGeos.push(capGeo);
    const cap = new THREE.Mesh(capGeo, this.roofSnowMat);
    cap.position.y = b.height - 0.1;
    cap.scale.set(1.06, 1, 1.06);
    group.add(cap);
  }

  _buildColumbusMonument(b, group) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x626c7c, roughness: 0.72 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x4b5568, roughness: 0.78 });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffcf6e });
    const plinthGeo = new THREE.CylinderGeometry(3.8, 4.4, 2.8, 12);
    const pedGeo = new THREE.BoxGeometry(3.8, 5.2, 3.8);
    const colGeo = new THREE.CylinderGeometry(0.95, 1.25, 14.5, 16);
    const topGeo = new THREE.SphereGeometry(1.15, 10, 8);
    // Roundabout curbed stone & snow island (r = 7.5m) with warm perimeter uplight bollards.
    const islandGeo = new THREE.CylinderGeometry(7.5, 7.8, 0.42, 28);
    const rimGeo = new THREE.TorusGeometry(7.4, 0.28, 8, 28);
    const bollardGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.95, 8);
    const uplightGeo = new THREE.SphereGeometry(0.18, 8, 6);
    this.disposableGeos.push(plinthGeo, pedGeo, colGeo, topGeo, islandGeo, rimGeo, bollardGeo, uplightGeo);

    const island = new THREE.Mesh(islandGeo, curbMat);
    island.position.y = 0.16;
    group.add(island);
    const snowCap = new THREE.Mesh(rimGeo, this.roofSnowMat);
    snowCap.rotation.x = Math.PI / 2;
    snowCap.position.y = 0.36;
    group.add(snowCap);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bx = Math.cos(a) * 6.85;
      const bz = Math.sin(a) * 6.85;
      const bol = new THREE.Mesh(bollardGeo, this.lampMetalMat);
      bol.position.set(bx, 0.65, bz);
      group.add(bol);
      const lit = new THREE.Mesh(uplightGeo, goldMat);
      lit.position.set(bx, 1.18, bz);
      group.add(lit);
    }

    const plinth = new THREE.Mesh(plinthGeo, stoneMat);
    plinth.position.y = 1.4;
    group.add(plinth);
    const ped = new THREE.Mesh(pedGeo, stoneMat);
    ped.position.y = 5.4;
    group.add(ped);
    const col = new THREE.Mesh(colGeo, stoneMat);
    col.position.y = 15.2;
    group.add(col);
    const statue = new THREE.Mesh(topGeo, goldMat);
    statue.position.y = 23.4;
    group.add(statue);
  }

  _buildRockefellerTower(b, mat, group) {
    // 30 Rock classic stepped Art Deco tower!
    const geo1 = new THREE.BoxGeometry(b.width, b.height * 0.72, b.depth);
    const geo2 = new THREE.BoxGeometry(b.width * 0.72, b.height * 0.34, b.depth * 0.78);
    const glowGeo = new THREE.BoxGeometry(b.width * 0.56, 2.8, b.depth * 0.6);
    this.disposableGeos.push(geo1, geo2, glowGeo);

    const m1 = new THREE.Mesh(geo1, mat);
    m1.position.y = b.height * 0.36 - 0.3;
    group.add(m1);
    const m2 = new THREE.Mesh(geo2, mat);
    m2.position.y = b.height * 0.85;
    group.add(m2);
    const crown = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: 0xffd57e }));
    crown.position.y = b.height + 1.8;
    group.add(crown);
  }

  _buildNYPLLibrary(b, group) {
    // Grand Beaux-Arts white-marble NY Public Library colonnade overlooking Bryant Park.
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xc8d2e2, roughness: 0.68 });
    const warmWindow = new THREE.MeshBasicMaterial({ color: 0xffc873 });
    const bodyGeo = new THREE.BoxGeometry(b.width, b.height, b.depth);
    const roofGeo = new THREE.BoxGeometry(b.width + 1.2, 1.4, b.depth + 1.2);
    const colGeo = new THREE.CylinderGeometry(0.42, 0.48, b.height * 0.78, 12);
    this.disposableGeos.push(bodyGeo, roofGeo, colGeo);

    const body = new THREE.Mesh(bodyGeo, marbleMat);
    body.position.y = b.height * 0.5;
    group.add(body);
    const roof = new THREE.Mesh(roofGeo, this.roofSnowMat);
    roof.position.y = b.height + 0.6;
    group.add(roof);

    // Recessed flush pilasters so facade never overhangs ramp_bryant_marble.
    for (let z = -14; z <= 14; z += 5.6) {
      const col = new THREE.Mesh(colGeo, marbleMat);
      col.position.set(-b.width * 0.5 - 0.16, b.height * 0.42, z);
      group.add(col);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.2, 2.2), warmWindow);
      win.position.set(-b.width * 0.5 - 0.05, 8.2, z + 2.8);
      if (z < 14) group.add(win);
    }
  }

  _attachBillboards(b, group, idx) {
    // Wrap vibrant Times Square animated HDR LED screens on street-facing sides!
    const faces = [
      { x: b.width * 0.5 + 0.25, z: 0, rotY: Math.PI / 2, w: b.depth * 0.88, h: 15, y: 12 },
      { x: -b.width * 0.5 - 0.25, z: 0, rotY: -Math.PI / 2, w: b.depth * 0.88, h: 15, y: 12 },
      { x: 0, z: b.depth * 0.5 + 0.25, rotY: 0, w: b.width * 0.86, h: 14, y: 24 },
      { x: 0, z: -b.depth * 0.5 - 0.25, rotY: Math.PI, w: b.width * 0.86, h: 16, y: 26 },
    ];
    for (let f = 0; f < faces.length; f++) {
      const face = faces[f];
      const mat = createBillboardMaterial({
        seed: (b.windowSeed || idx) * 0.13 + f * 1.9,
        palette: (idx + f) % 4,
      });
      this.billboardMats.push(mat);
      const geo = new THREE.PlaneGeometry(face.w, face.h);
      this.disposableGeos.push(geo);
      const screen = new THREE.Mesh(geo, mat);
      screen.position.set(face.x, face.y, face.z);
      screen.rotation.y = face.rotY;
      group.add(screen);
    }
  }

  _buildHeroFixtures(world, mapData, parent) {
    // 1. Rockefeller Giant 18m Glowing Christmas Tree overlooking the sunken golden rink!
    const treeX = 18;
    const treeZ = -94;
    const treeY = world.getSurfaceInfo(treeX, treeZ)?.height || 0;
    const treeGroup = new THREE.Group();
    treeGroup.position.set(treeX, treeY, treeZ);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.9 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x16422c, roughness: 0.88 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.35, 3.2, 10), trunkMat);
    trunk.position.y = 1.6;
    treeGroup.add(trunk);

    const tiers = 6;
    const ornamentPositions = [];
    for (let i = 0; i < tiers; i++) {
      const r = 5.4 - i * 0.76;
      const h = 4.2 - i * 0.35;
      const y = 3.2 + i * 2.45;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), pineMat);
      cone.position.y = y + h * 0.4;
      treeGroup.add(cone);

      const snowRing = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, h * 0.36, 14), this.roofSnowMat);
      snowRing.position.y = y + h * 0.72;
      treeGroup.add(snowRing);

      // Ring of twinkling ornament lights per tier.
      const count = 18 - i * 2;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + i * 0.4;
        ornamentPositions.push({
          x: Math.cos(a) * (r * 0.84),
          y: y + h * 0.14 + (k % 2) * 0.55,
          z: Math.sin(a) * (r * 0.84),
          color: k % 3 === 0 ? 0xffd15c : k % 3 === 1 ? 0xff4057 : 0x5ee6ff,
        });
      }
    }

    const orbGeo = new THREE.SphereGeometry(0.24, 8, 6);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.disposableGeos.push(orbGeo);
    const orbInst = new THREE.InstancedMesh(orbGeo, orbMat, ornamentPositions.length);
    for (let i = 0; i < ornamentPositions.length; i++) {
      const o = ornamentPositions[i];
      _tmpMat4.makeTranslation(o.x, o.y, o.z);
      orbInst.setMatrixAt(i, _tmpMat4);
      _tmpColor.set(o.color);
      orbInst.setColorAt(i, _tmpColor);
    }
    orbInst.instanceMatrix.needsUpdate = true;
    if (orbInst.instanceColor) orbInst.instanceColor.needsUpdate = true;
    treeGroup.add(orbInst);
    this._treeOrnamentMesh = orbInst;

    // Brilliant glowing HDR golden star topper (catches Bloom richly!).
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffe680 });
    const starGeo = new THREE.OctahedronGeometry(1.45, 0);
    this.disposableGeos.push(starGeo);
    this._treeStarMesh = new THREE.Mesh(starGeo, starMat);
    this._treeStarMesh.position.y = 19.2;
    treeGroup.add(this._treeStarMesh);

    // Additive starburst/stardust magic halo around Rockefeller Tree's star!
    const starHaloGeo = new THREE.PlaneGeometry(8.8, 8.8);
    this._treeStarHaloMat = createMagicSparkleMaterial({ colorA: 0xffe08a, colorB: 0x5ef7c2 });
    this.disposableGeos.push(starHaloGeo);
    const starHaloA = new THREE.Mesh(starHaloGeo, this._treeStarHaloMat);
    starHaloA.position.y = 19.2;
    const starHaloB = new THREE.Mesh(starHaloGeo, this._treeStarHaloMat);
    starHaloB.position.y = 19.2;
    starHaloB.rotation.y = Math.PI / 2;
    treeGroup.add(starHaloA, starHaloB);

    // Subtle Rockefeller warm golden ice-rink border balustrade.
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      emissive: 0x452d0a,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.65,
    });
    const rink = mapData.plazas?.find((p) => p.id === 'rink_rockefeller');
    if (rink) {
      const borderNorth = new THREE.Mesh(new THREE.BoxGeometry(rink.rx * 2 + 1.2, 0.9, 0.55), railMat);
      borderNorth.position.set(rink.x, 0.45, rink.z - rink.rz - 0.5);
      parent.add(borderNorth);
      const borderSouth = borderNorth.clone();
      borderSouth.position.set(rink.x, 0.45, rink.z + rink.rz + 0.5);
      parent.add(borderSouth);
    }
    parent.add(treeGroup);

    // Hardcoded Bryant Park kiosks removed (replaced by absorbable holiday kiosk props in nycMap.js).

    // 3. Central Park South Gapstow-inspired Stone Arch framing spawn hillside vista.
    const bridgeY = world.getSurfaceInfo(-18, -228)?.height || 0;
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x4b5263, roughness: 0.84 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.15, 10, 20, Math.PI), bridgeMat);
    arch.position.set(-18, bridgeY + 0.5, -228);
    parent.add(arch);

    // 4. TKTS Red Steps subtle glowing side rails (-88, -62).
    const tkts = mapData.ramps?.find((r) => r.style === 'tkts');
    if (tkts) {
      const railGlow = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.7, tkts.length), railGlow);
        rail.position.set(tkts.x + side * (tkts.width * 0.5 + 0.2), (tkts.heightLow + tkts.heightHigh) * 0.5 + 0.2, tkts.z);
        rail.rotation.x = Math.atan2(tkts.heightHigh - tkts.heightLow, tkts.length);
        parent.add(rail);
      }
    }
  }

  _buildInstancedTrees(world, mapData, parent) {
    const trees = mapData.trees || [];
    if (trees.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6);
    const pine1Geo = new THREE.ConeGeometry(2.1, 3.8, 7);
    const pine2Geo = new THREE.ConeGeometry(1.55, 3.1, 7);
    const snowCapGeo = new THREE.ConeGeometry(1.45, 1.4, 7);
    this.disposableGeos.push(trunkGeo, pine1Geo, pine2Geo, snowCapGeo);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.92 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1a382c, roughness: 0.9 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const tier1 = new THREE.InstancedMesh(pine1Geo, this.pineSnowMat, trees.length);
    const tier2 = new THREE.InstancedMesh(pine2Geo, this.pineSnowMat, trees.length);
    const caps = new THREE.InstancedMesh(snowCapGeo, this.roofSnowMat, trees.length);

    this._treeOrigMatrices = [];
    this._treeHiddenFlags = new Uint8Array(trees.length);

    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const s = t.scale || 1.0;
      const y = world.getSurfaceInfo(t.x, t.z)?.height || 0;

      _tmpScale.set(s, s, s);
      _tmpQuat.setFromAxisAngle(_yAxis, (i * 1.37) % (Math.PI * 2));

      _tmpPos.set(t.x, y + 1.05 * s, t.z);
      const mTrunk = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      trunks.setMatrixAt(i, mTrunk);

      _tmpPos.set(t.x, y + 3.2 * s, t.z);
      const mTier1 = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      tier1.setMatrixAt(i, mTier1);

      _tmpPos.set(t.x, y + 5.1 * s, t.z);
      const mTier2 = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      tier2.setMatrixAt(i, mTier2);

      _tmpPos.set(t.x, y + 5.95 * s, t.z);
      const mCap = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      caps.setMatrixAt(i, mCap);

      this._treeOrigMatrices.push({ mTrunk, mTier1, mTier2, mCap });
    }

    trunks.instanceMatrix.needsUpdate = true;
    tier1.instanceMatrix.needsUpdate = true;
    tier2.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    parent.add(trunks, tier1, tier2, caps);
    this._treeInstMeshes = { trunks, tier1, tier2, caps };
  }

  _buildInstancedLamps(world, mapData, parent) {
    const lamps = mapData.lamps || [];
    this.lampRecords = [];
    if (lamps.length === 0) return;

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.0, 7);
    const armGeo = new THREE.BoxGeometry(1.0, 0.1, 0.1);
    const hoodGeo = new THREE.ConeGeometry(0.36, 0.24, 8);
    const bulbGeo = new THREE.SphereGeometry(0.22, 10, 8);
    const wreathGeo = new THREE.TorusGeometry(0.36, 0.11, 6, 12);
    const bowGeo = new THREE.BoxGeometry(0.26, 0.16, 0.12);
    this.disposableGeos.push(poleGeo, armGeo, hoodGeo, bulbGeo, wreathGeo, bowGeo);

    const wreathMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    const bowMat = new THREE.MeshBasicMaterial({ color: 0xef2b3d });
    this.disposableMats.push(wreathMat, bowMat);

    const poleInst = new THREE.InstancedMesh(poleGeo, this.lampMetalMat, lamps.length);
    const armInst = new THREE.InstancedMesh(armGeo, this.lampMetalMat, lamps.length);
    const hoodInst = new THREE.InstancedMesh(hoodGeo, this.lampMetalMat, lamps.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, lamps.length);
    const wreathInst = new THREE.InstancedMesh(wreathGeo, wreathMat, lamps.length);
    const bowInst = new THREE.InstancedMesh(bowGeo, bowMat, lamps.length);

    this._lampOrigMatrices = [];
    this._lampHiddenFlags = new Uint8Array(lamps.length);

    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      const groundY = world.getSurfaceInfo(lamp.x, lamp.z)?.height || 0;
      const h = lamp.height || 6.2;
      const armLen = lamp.armLength || 1.75;
      const yaw = lamp.yaw || 0;
      const armDirX = Math.sin(yaw);
      const armDirZ = Math.cos(yaw);

      _tmpQuat.setFromAxisAngle(_yAxis, yaw);

      // Pole
      _tmpPos.set(lamp.x, groundY + h * 0.5, lamp.z);
      _tmpScale.set(1, h, 1);
      const mPole = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      poleInst.setMatrixAt(i, mPole);

      // Arm extending along lamp yaw
      _tmpPos.set(lamp.x + armDirX * armLen * 0.5, groundY + h - 0.05, lamp.z + armDirZ * armLen * 0.5);
      _tmpScale.set(0.12, 1, armLen);
      const mArm = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      armInst.setMatrixAt(i, mArm);

      const tipX = lamp.x + armDirX * armLen;
      const tipZ = lamp.z + armDirZ * armLen;
      _tmpScale.set(1, 1, 1);

      // Lantern hood
      _tmpPos.set(tipX, groundY + h - 0.14, tipZ);
      const mHood = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      hoodInst.setMatrixAt(i, mHood);

      // Glowing amber bulb
      _tmpPos.set(tipX, groundY + h - 0.30, tipZ);
      const mBulb = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      bulbInst.setMatrixAt(i, mBulb);

      // Festive evergreen wreath & crimson bow decorating every Midtown streetlamp!
      _tmpPos.set(lamp.x + armDirX * 0.32, groundY + h * 0.72, lamp.z + armDirZ * 0.32);
      const mWreath = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      wreathInst.setMatrixAt(i, mWreath);

      _tmpPos.set(lamp.x + armDirX * 0.42, groundY + h * 0.72 + 0.32, lamp.z + armDirZ * 0.42);
      const mBow = new THREE.Matrix4().compose(_tmpPos, _tmpQuat, _tmpScale);
      bowInst.setMatrixAt(i, mBow);

      this._lampOrigMatrices.push({ mPole, mArm, mHood, mBulb, mWreath, mBow });

      this.lampRecords.push({
        id: lamp.id,
        ref: lamp,
        x: tipX,
        y: groundY + h - 0.30,
        z: tipZ,
        color: lamp.color !== undefined ? lamp.color : 0xffb347,
      });
    }

    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    hoodInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    wreathInst.instanceMatrix.needsUpdate = true;
    bowInst.instanceMatrix.needsUpdate = true;
    parent.add(poleInst, armInst, hoodInst, bulbInst, wreathInst, bowInst);
    this._lampInstMeshes = { poleInst, armInst, hoodInst, bulbInst, wreathInst, bowInst };

    this._lampById = new Map();
    for (let i = 0; i < this.lampRecords.length; i++) {
      const rec = this.lampRecords[i];
      if (rec.id !== undefined) this._lampById.set(rec.id, rec);
    }
  }

  _buildSteamVents(world, mapData, parent) {
    const vents = mapData.steamVents || [];
    this._steamVentEntries = [];
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.72, metalness: 0.55 });
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x181e26, roughness: 0.8, metalness: 0.45 });
    const plateGeo = new THREE.BoxGeometry(1.5, 0.05, 1.0);
    const slatGeo = new THREE.BoxGeometry(1.36, 0.06, 0.08);
    this.disposableMats.push(ironMat, slatMat);
    this.disposableGeos.push(plateGeo, slatGeo);
    for (const vent of vents) {
      const y = (world.getSurfaceInfo(vent.x, vent.z)?.height || 0) + 0.025;
      const vGroup = new THREE.Group();
      vGroup.position.set(vent.x, y, vent.z);

      vGroup.add(new THREE.Mesh(plateGeo, ironMat));
      for (const sz of [-0.32, -0.11, 0.11, 0.32]) {
        const slat = new THREE.Mesh(slatGeo, slatMat);
        slat.position.z = sz;
        vGroup.add(slat);
      }

      const plume = new THREE.Mesh(this.steamConeGeo, this.steamMat);
      plume.scale.set(0.55, 0.42, 0.55);
      vGroup.add(plume);

      vGroup.visible = false;
      parent.add(vGroup);
      this._steamVentEntries.push({ group: vGroup, x: vent.x, z: vent.z });
    }
  }

  _buildDiscoveryStatues(world, statues, parent) {
    this._statueEntries = [];
    if (!statues || statues.length === 0) return;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.72, metalness: 0.12 });
    const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x626b78, roughness: 0.78, metalness: 0.15 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6b85c,
      roughness: 0.3,
      metalness: 0.72,
      emissive: 0x3b2608,
      emissiveIntensity: 0.25,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9a6d42,
      roughness: 0.42,
      metalness: 0.62,
      emissive: 0x261608,
      emissiveIntensity: 0.22,
    });
    const brassGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd76a });
    const royalRedMat = new THREE.MeshStandardMaterial({
      color: 0xc92232,
      roughness: 0.38,
      metalness: 0.18,
      emissive: 0x3a0a10,
      emissiveIntensity: 0.28,
    });
    const blackFurMat = new THREE.MeshStandardMaterial({ color: 0x1e2026, roughness: 0.88 });
    const marbleMat = new THREE.MeshStandardMaterial({
      color: 0xdce8f7,
      roughness: 0.34,
      metalness: 0.1,
      emissive: 0x243a56,
      emissiveIntensity: 0.28,
    });
    const libertyMat = new THREE.MeshStandardMaterial({
      color: 0x5ea897,
      roughness: 0.48,
      metalness: 0.34,
      emissive: 0x14332c,
      emissiveIntensity: 0.3,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.76,
      emissive: 0x2a405c,
      emissiveIntensity: 0.22,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffcc4d });
    const flameHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff9f2e,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    if (!this.statueAuraMat) {
      this.statueAuraMat = createStatueAuraMaterial();
    }
    const haloMat = this.statueAuraMat;
    this.disposableMats.push(
      stoneMat,
      stoneDarkMat,
      goldMat,
      bronzeMat,
      brassGlowMat,
      royalRedMat,
      blackFurMat,
      marbleMat,
      libertyMat,
      snowMat,
      flameMat,
      flameHaloMat
    );

    const addPedestal = (group, rBase, hBase) => {
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 1.02, rBase * 1.18, hBase * 0.45, 12), stoneDarkMat);
      lower.position.y = hBase * 0.225;
      group.add(lower);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 0.88, rBase * 0.96, hBase * 0.55, 12), stoneMat);
      upper.position.y = hBase * 0.725;
      group.add(upper);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(rBase * 0.89, Math.max(0.04, rBase * 0.06), 6, 16), goldMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = hBase;
      group.add(trim);
      this.disposableGeos.push(lower.geometry, upper.geometry, trim.geometry);
    };

    for (const st of statues) {
      const gy = world.getSurfaceInfo(st.x, st.z)?.height || 0;
      const group = new THREE.Group();
      group.position.set(st.x, gy, st.z);

      const baseR = Math.max(0.55, (st.radius || 0.8) * 0.92);
      const baseH =
        st.kind === 'mouse'
          ? 0.52
          : st.kind === 'nutcracker_statue'
            ? 0.72
            : st.kind === 'liberty'
              ? 1.55
              : st.kind === 'atlas'
                ? 1.65
                : st.kind === 'snowman_king'
                  ? 1.7
                  : 1.05;
      addPedestal(group, baseR, baseH);

      const haloGeo = new THREE.PlaneGeometry(baseR * 4.4, baseR * 4.4);
      haloGeo.rotateX(-Math.PI / 2);
      this.disposableGeos.push(haloGeo);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 0.07;
      group.add(halo);

      let animObj = null;
      let animKind = null;
      const topY = baseH;

      switch (st.kind) {
        case 'mouse': {
          // Small golden-bronze mouse holding a frosty snowball (h ~ 1.5m).
          const m = new THREE.Group();
          m.position.y = topY;
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.34, 6, 10), goldMat);
          body.position.y = 0.36;
          m.add(body);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), goldMat);
          head.position.set(0, 0.72, 0.06);
          m.add(head);
          const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), goldMat);
          snout.rotation.x = Math.PI / 2;
          snout.position.set(0, 0.7, 0.28);
          m.add(snout);
          for (const side of [-1, 1]) {
            const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 10), goldMat);
            ear.rotation.x = Math.PI / 2;
            ear.position.set(side * 0.19, 0.9, 0.02);
            m.add(ear);
          }
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), snowMat);
          ball.position.set(0, 0.56, 0.3);
          m.add(ball);
          const tail = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 12, Math.PI * 1.15), goldMat);
          tail.position.set(0, 0.26, -0.26);
          tail.rotation.y = Math.PI / 2;
          m.add(tail);
          group.add(m);
          break;
        }
        case 'nutcracker_statue': {
          // Royal red-gold nutcracker soldier, black bearskin hat, white beard (h ~ 3.1m).
          const n = new THREE.Group();
          n.position.y = topY;
          for (const side of [-1, 1]) {
            const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.68, 0.34), blackFurMat);
            boot.position.set(side * 0.2, 0.34, 0.02);
            n.add(boot);
          }
          const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.92, 10), royalRedMat);
          coat.position.y = 1.08;
          n.add(coat);
          for (let b = 0; b < 3; b++) {
            const btn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), brassGlowMat);
            btn.position.set(0, 0.88 + b * 0.22, 0.44);
            n.add(btn);
          }
          const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 10), blackFurMat);
          belt.position.y = 0.78;
          n.add(belt);
          for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.78, 8), royalRedMat);
            arm.position.set(side * 0.52, 1.08, 0);
            n.add(arm);
            const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), goldMat);
            pauldron.position.set(side * 0.5, 1.44, 0);
            n.add(pauldron);
          }
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.46, 10), snowMat);
          head.position.y = 1.76;
          n.add(head);
          const beard = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.44, 8), snowMat);
          beard.rotation.x = Math.PI;
          beard.position.set(0, 1.5, 0.24);
          n.add(beard);
          const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.62, 10), blackFurMat);
          hat.position.y = 2.26;
          n.add(hat);
          const hatBand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.12), goldMat);
          hatBand.position.set(0, 2.02, 0.3);
          n.add(hatBand);
          group.add(n);
          break;
        }
        case 'angel': {
          // White/pale-blue marble/ice angel with graceful spread wings holding a golden star (h ~ 4.0m).
          const a = new THREE.Group();
          a.position.y = topY;
          const robe = new THREE.Mesh(new THREE.ConeGeometry(0.76, 2.05, 12), marbleMat);
          robe.position.y = 1.02;
          a.add(robe);
          const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.72, 10), marbleMat);
          torso.position.y = 1.98;
          a.add(torso);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), marbleMat);
          head.position.y = 2.58;
          a.add(head);
          const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 6, 16), brassGlowMat);
          crownHalo.rotation.x = Math.PI / 2 - 0.15;
          crownHalo.position.set(0, 2.94, -0.06);
          a.add(crownHalo);
          for (const side of [-1, 1]) {
            const wing = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.85, 6), marbleMat);
            wing.scale.set(0.28, 1.0, 0.85);
            wing.position.set(side * 0.78, 2.15, -0.25);
            wing.rotation.z = side * -0.68;
            wing.rotation.x = -0.2;
            a.add(wing);
          }
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), brassGlowMat);
          star.position.set(0, 2.05, 0.62);
          a.add(star);
          animObj = star;
          animKind = 'spin';
          group.add(a);
          break;
        }
        case 'reindeer_statue': {
          // Proud bronze-gold reindeer with sweeping branching antlers on stone plinth (h ~ 4.6m).
          const r = new THREE.Group();
          r.position.y = topY;
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.48, 6, 10), goldMat);
          body.rotation.x = Math.PI / 2;
          body.position.set(0, 1.62, 0);
          r.add(body);
          for (const sx of [-1, 1]) {
            for (const sz of [-0.62, 0.62]) {
              const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 1.42, 7), bronzeMat);
              leg.position.set(sx * 0.28, 0.72, sz);
              r.add(leg);
            }
          }
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.15, 8), goldMat);
          neck.position.set(0, 2.24, 0.82);
          neck.rotation.x = 0.24;
          r.add(neck);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), goldMat);
          head.position.set(0, 2.86, 1.06);
          r.add(head);
          const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.56, 8), goldMat);
          snout.rotation.x = Math.PI / 2;
          snout.position.set(0, 2.82, 1.38);
          r.add(snout);
          for (const side of [-1, 1]) {
            const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 1.25, 6), brassGlowMat);
            ant.position.set(side * 0.38, 3.45, 0.92);
            ant.rotation.z = side * -0.52;
            r.add(ant);
            const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.65, 5), brassGlowMat);
            t1.position.set(side * 0.66, 3.68, 1.06);
            t1.rotation.z = side * -0.15;
            t1.rotation.x = 0.65;
            r.add(t1);
          }
          group.add(r);
          break;
        }
        case 'liberty': {
          // Colossal verdigris teal Statue of Liberty with sunburst crown & glowing warm golden torch (h ~ 11.2m).
          const l = new THREE.Group();
          l.position.y = topY;
          l.scale.setScalar(1.85);
          const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.98, 3.15, 12), libertyMat);
          robe.position.y = 1.58;
          l.add(robe);
          const drape = new THREE.Mesh(new THREE.ConeGeometry(1.06, 2.2, 10), libertyMat);
          drape.position.set(-0.1, 1.12, 0.08);
          l.add(drape);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), libertyMat);
          head.position.y = 3.52;
          l.add(head);
          for (let i = 0; i < 7; i++) {
            const ang = -Math.PI * 0.65 + (i / 6) * Math.PI * 1.3;
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.56, 5), libertyMat);
            spike.position.set(Math.sin(ang) * 0.44, 3.74 + Math.cos(ang) * 0.22, -0.05);
            spike.rotation.z = -ang;
            l.add(spike);
          }
          const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.14), libertyMat);
          tablet.position.set(-0.66, 2.48, 0.34);
          tablet.rotation.z = 0.22;
          l.add(tablet);
          const torchArm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.48, 8), libertyMat);
          torchArm.position.set(0.68, 3.88, 0.18);
          torchArm.rotation.z = -0.24;
          l.add(torchArm);
          const torchCup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.1, 0.26, 8), goldMat);
          torchCup.position.set(0.86, 4.65, 0.2);
          l.add(torchCup);
          const flameGroup = new THREE.Group();
          flameGroup.position.set(0.86, 4.92, 0.2);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.56, 8), flameMat);
          flameGroup.add(flame);
          const fHalo = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), flameHaloMat);
          flameGroup.add(fHalo);
          l.add(flameGroup);
          animObj = flameGroup;
          animKind = 'flicker';
          group.add(l);
          break;
        }
        case 'atlas': {
          // Colossal antique bronze Atlas holding up a glowing golden wireframe celestial globe (h ~ 12.6m).
          const at = new THREE.Group();
          at.position.y = topY;
          at.scale.setScalar(1.88);
          for (const side of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 1.55, 8), bronzeMat);
            leg.position.set(side * 0.36, 0.76, side * 0.18);
            leg.rotation.x = side * 0.22;
            at.add(leg);
          }
          const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.44, 1.52, 10), bronzeMat);
          torso.position.y = 2.08;
          at.add(torso);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), bronzeMat);
          head.position.set(0, 3.05, 0.12);
          at.add(head);
          for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 1.48, 8), bronzeMat);
            arm.position.set(side * 0.72, 3.12, 0);
            arm.rotation.z = side * -0.45;
            at.add(arm);
          }
          const globe = new THREE.Group();
          globe.position.set(0, 4.48, 0);
          for (let r = 0; r < 4; r++) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.065, 8, 28), brassGlowMat);
            ring.rotation.y = (r / 4) * Math.PI;
            ring.rotation.x = r === 0 ? Math.PI / 2 : 0.25 * r;
            globe.add(ring);
          }
          const eq = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.08, 8, 28), goldMat);
          eq.rotation.x = Math.PI / 2;
          globe.add(eq);
          const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), flameHaloMat);
          globe.add(core);
          at.add(globe);
          animObj = globe;
          animKind = 'spin';
          group.add(at);
          break;
        }
        case 'snowman_king': {
          // Colossal 14.5m Snowman King with golden crown, royal red cape, gold scarf & glowing star scepter!
          const sk = new THREE.Group();
          sk.position.y = topY;
          const lower = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 12), snowMat);
          lower.position.y = 2.05;
          sk.add(lower);
          const torso = new THREE.Mesh(new THREE.SphereGeometry(1.78, 16, 12), snowMat);
          torso.position.y = 5.2;
          sk.add(torso);
          const head = new THREE.Mesh(new THREE.SphereGeometry(1.22, 16, 12), snowMat);
          head.position.y = 7.75;
          sk.add(head);

          // Royal crimson cape draped behind
          const cape = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.75, 5.2, 12, 1, true, Math.PI * 0.65, Math.PI * 0.7), royalRedMat);
          cape.position.set(0, 4.1, -0.35);
          cape.material = royalRedMat.clone();
          cape.material.side = THREE.DoubleSide;
          this.disposableMats.push(cape.material);
          sk.add(cape);

          // Golden scarf
          const scarf = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.24, 8, 18), goldMat);
          scarf.rotation.x = Math.PI / 2;
          scarf.position.y = 6.62;
          sk.add(scarf);
          const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.8, 0.16), goldMat);
          scarfTail.position.set(0.75, 5.75, 1.05);
          scarfTail.rotation.z = -0.18;
          sk.add(scarfTail);

          // Eyes, buttons & carrot nose
          for (const side of [-1, 1]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), blackFurMat);
            eye.position.set(side * 0.42, 8.05, 1.08);
            sk.add(eye);
          }
          const noseMat = new THREE.MeshStandardMaterial({ color: 0xff6b2b, roughness: 0.55 });
          this.disposableMats.push(noseMat);
          const nose = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.15, 8), noseMat);
          nose.rotation.x = Math.PI / 2;
          nose.position.set(0, 7.75, 1.65);
          sk.add(nose);
          for (let bi = 0; bi < 3; bi++) {
            const btn = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), blackFurMat);
            btn.position.set(0, 4.35 + bi * 0.85, 1.68 - Math.abs(bi - 1) * 0.12);
            sk.add(btn);
          }

          // Golden royal crown
          const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.96, 0.62, 12), brassGlowMat);
          crownBand.position.y = 9.05;
          sk.add(crownBand);
          for (let ci = 0; ci < 6; ci++) {
            const ang = (ci / 6) * Math.PI * 2;
            const pt = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.78, 5), brassGlowMat);
            pt.position.set(Math.cos(ang) * 0.92, 9.65, Math.sin(ang) * 0.92);
            sk.add(pt);
          }

          // Royal arms & glowing star scepter
          for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.8, 8), bronzeMat);
            arm.position.set(side * 2.15, 5.75, 0.35);
            arm.rotation.z = side * -0.78;
            sk.add(arm);
          }
          const scepterShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 6.2, 8), goldMat);
          scepterShaft.position.set(3.25, 6.9, 0.85);
          sk.add(scepterShaft);
          const scepterStar = new THREE.Group();
          scepterStar.position.set(3.25, 10.35, 0.85);
          const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), brassGlowMat);
          scepterStar.add(starCore);
          const starHalo = new THREE.Mesh(new THREE.SphereGeometry(1.18, 12, 10), flameHaloMat);
          scepterStar.add(starHalo);
          sk.add(scepterStar);

          animObj = scepterStar;
          animKind = 'flicker';
          group.add(sk);
          break;
        }
        default: {
          const fallback = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), goldMat);
          fallback.position.y = topY + 1.0;
          group.add(fallback);
          break;
        }
      }

      group.visible = !st.absorbed;
      parent.add(group);
      this._statueEntries.push({ id: st.id, ref: st, group, halo, animObj, animKind });
    }
  }

  _buildBoostRamps(world, ramps, parent) {
    this._boostChevronEntries = [];
    if (!ramps || ramps.length === 0) return;

    const chevGeo = new THREE.ConeGeometry(0.85, 1.35, 3);
    chevGeo.scale(1.0, 0.14, 1.0);
    chevGeo.rotateX(Math.PI / 2);
    const postGeo = new THREE.CylinderGeometry(0.12, 0.14, 1.25, 8);
    const ballGeo = new THREE.SphereGeometry(0.18, 8, 6);
    this.disposableGeos.push(chevGeo, postGeo, ballGeo);

    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd75e });
    this.disposableMats.push(redMat, whiteMat, goldMat);

    for (const r of ramps) {
      const grp = new THREE.Group();
      grp.position.set(r.x, 0, r.z);
      grp.rotation.y = r.yaw || 0;

      const slopeAngle = Math.atan2(r.heightHigh - r.heightLow, r.length);
      const count = 4;
      for (let i = 0; i < count; i++) {
        const frac = (i + 0.5) / count;
        const lz = -r.length * 0.5 + frac * r.length; // high (-L/2) -> low (+L/2)
        const ly = r.heightHigh + (r.heightLow - r.heightHigh) * frac + 0.16;
        const isWarm = r.style === 'tkts' || r.style === 'rockefeller';
        const cMat = new THREE.MeshBasicMaterial({
          color: isWarm ? 0xffcf54 : 0x5ef5ff,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        this.disposableMats.push(cMat);
        const chev = new THREE.Mesh(chevGeo, cMat);
        chev.position.set(0, ly, lz);
        chev.rotation.x = slopeAngle;
        grp.add(chev);
        this._boostChevronEntries.push({ mat: cMat, phase: i * 1.35, baseColor: isWarm ? 0xffcf54 : 0x5ef5ff });
      }

      // Candy-cane striped corner posts flanking both sides of the boost ramp.
      for (const side of [-1, 1]) {
        for (const zFrac of [0.1, 0.5, 0.9]) {
          const lz = -r.length * 0.5 + zFrac * r.length;
          const ly = r.heightHigh + (r.heightLow - r.heightHigh) * zFrac;
          const px = side * (r.width * 0.5 + 0.35);
          const post = new THREE.Mesh(postGeo, zFrac === 0.5 ? whiteMat : redMat);
          post.position.set(px, ly + 0.62, lz);
          grp.add(post);
          const cap = new THREE.Mesh(ballGeo, goldMat);
          cap.position.set(px, ly + 1.28, lz);
          grp.add(cap);
        }
      }

      parent.add(grp);
    }
  }

  _buildTrafficLights(world, trafficLights, parent) {
    this._trafficLightEntries = [];
    this._boostChevronEntries = [];
    if (!trafficLights || trafficLights.length === 0) return;

    this._tlOffMat = new THREE.MeshBasicMaterial({ color: 0x1a1e24 });
    this._tlRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b3e });
    this._tlYellowMat = new THREE.MeshBasicMaterial({ color: 0xffc02e });
    this._tlGreenMat = new THREE.MeshBasicMaterial({ color: 0x22f080 });
    this._tlBoxMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.55, metalness: 0.65 });

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.4, 7);
    const armGeo = new THREE.BoxGeometry(8.2, 0.18, 0.18);
    const headGeo = new THREE.BoxGeometry(0.62, 1.65, 0.45);
    const lensGeo = new THREE.SphereGeometry(0.18, 8, 6);
    this.disposableGeos.push(poleGeo, armGeo, headGeo, lensGeo);

    const makeHead = () => {
      const hg = new THREE.Group();
      hg.add(new THREE.Mesh(headGeo, this._tlBoxMat));
      const rF = new THREE.Mesh(lensGeo, this._tlOffMat);
      rF.position.set(0, 0.48, 0.22);
      const yF = new THREE.Mesh(lensGeo, this._tlOffMat);
      yF.position.set(0, 0, 0.22);
      const gF = new THREE.Mesh(lensGeo, this._tlOffMat);
      gF.position.set(0, -0.48, 0.22);
      const rB = new THREE.Mesh(lensGeo, this._tlOffMat);
      rB.position.set(0, 0.48, -0.22);
      const yB = new THREE.Mesh(lensGeo, this._tlOffMat);
      yB.position.set(0, 0, -0.22);
      const gB = new THREE.Mesh(lensGeo, this._tlOffMat);
      gB.position.set(0, -0.48, -0.22);
      hg.add(rF, yF, gF, rB, yB, gB);
      return { hg, r: [rF, rB], y: [yF, yB], g: [gF, gB] };
    };

    const roads = (world.mapData?.roads || []).filter((r) => r.type !== 'median');
    const minRoadClearance = (px, pz) => {
      let minClear = Infinity;
      for (let i = 0; i < roads.length; i++) {
        const r = roads[i];
        const vx = r.x2 - r.x1;
        const vz = r.z2 - r.z1;
        const lenSq = vx * vx + vz * vz;
        let t = lenSq > 1e-8 ? ((px - r.x1) * vx + (pz - r.z1) * vz) / lenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(px - (r.x1 + vx * t), pz - (r.z1 + vz * t));
        const clear = d - (r.halfWidth || 8.0);
        if (clear < minClear) minClear = clear;
      }
      return minClear;
    };

    for (const tl of trafficLights) {
      // Compute dynamic corner offset from the actual intersecting road widths so poles NEVER sit in lanes!
      let maxHW = 10.5;
      for (let i = 0; i < roads.length; i++) {
        const r = roads[i];
        const vx = r.x2 - r.x1;
        const vz = r.z2 - r.z1;
        const lenSq = vx * vx + vz * vz;
        let t = lenSq > 1e-8 ? ((tl.x - r.x1) * vx + (tl.z - r.z1) * vz) / lenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(tl.x - (r.x1 + vx * t), tl.z - (r.z1 + vz * t));
        if (d < (r.halfWidth || 8.0) + 2.0) {
          maxHW = Math.max(maxHW, r.halfWidth || 8.0);
        }
      }

      const off = maxHW + 1.8;
      const candidateCorners = [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ];
      let bestSx = 1;
      let bestSz = 1;
      let bestScore = -Infinity;
      let bestOff = off;

      for (const [sx, sz] of candidateCorners) {
        for (const mult of [1.0, 1.25]) {
          const cx = tl.x + sx * off * mult;
          const cz = tl.z + sz * off * mult;
          const clear = minRoadClearance(cx, cz);
          const inBld = this._isPointInBuilding(world, world.mapData || {}, cx, cz, 0.8);
          const info = world.getSurfaceInfo(cx, cz);
          const onRamp = info && info.zone === 'ramp';
          const score = (inBld ? -100 : 0) + (onRamp ? -50 : 0) + (clear >= 0.9 ? 20 : clear * 10) - mult;
          if (score > bestScore) {
            bestScore = score;
            bestSx = sx;
            bestSz = sz;
            bestOff = off * mult;
          }
        }
      }

      const cornerX = bestSx * bestOff;
      const cornerZ = bestSz * bestOff;
      const groundY = world.getSurfaceInfo(tl.x + cornerX, tl.z + cornerZ)?.height || 0;
      const group = new THREE.Group();
      group.position.set(tl.x, groundY, tl.z);

      // Cantilever pole on validated off-road sidewalk corner extending arms inward over the intersection.
      const pole = new THREE.Mesh(poleGeo, this.lampMetalMat);
      pole.position.set(cornerX, 3.2, cornerZ);
      group.add(pole);

      const armNSLen = Math.min(8.2, Math.abs(cornerX) * 0.65);
      const armNS = new THREE.Mesh(new THREE.BoxGeometry(armNSLen, 0.18, 0.18), this.lampMetalMat);
      armNS.position.set(cornerX - bestSx * armNSLen * 0.5, 6.1, cornerZ);
      group.add(armNS);

      // NS signal head facing N/S traffic (Z axis).
      const nsHead = makeHead();
      nsHead.hg.position.set(cornerX - bestSx * (armNSLen - 0.8), 5.15, cornerZ);
      group.add(nsHead.hg);

      const armEWLen = Math.min(6.8, Math.abs(cornerZ) * 0.6);
      const armEW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, armEWLen), this.lampMetalMat);
      armEW.position.set(cornerX, 6.1, cornerZ - bestSz * armEWLen * 0.5);
      group.add(armEW);

      // EW signal head facing E/W traffic (rotated 90 deg along X axis).
      const ewHead = makeHead();
      ewHead.hg.position.set(cornerX, 5.15, cornerZ - bestSz * (armEWLen - 0.8));
      ewHead.hg.rotation.y = Math.PI / 2;
      group.add(ewHead.hg);

      group.visible = false;
      parent.add(group);
      this._trafficLightEntries.push({
        id: tl.id,
        ref: tl,
        x: tl.x,
        z: tl.z,
        group,
        ns: nsHead,
        ew: ewHead,
      });
    }
  }

  _updateTrafficLights(world, bx, bz) {
    const list = world.trafficLights;
    if (!this._trafficLightEntries || this._trafficLightEntries.length === 0) return;

    const applyHead = (head, state) => {
      const rm = state === 'red' ? this._tlRedMat : this._tlOffMat;
      const ym = state === 'yellow' ? this._tlYellowMat : this._tlOffMat;
      const gm = state === 'green' ? this._tlGreenMat : this._tlOffMat;
      for (let k = 0; k < head.r.length; k++) {
        head.r[k].material = rm;
        head.y[k].material = ym;
        head.g[k].material = gm;
      }
    };

    for (let i = 0; i < this._trafficLightEntries.length; i++) {
      const e = this._trafficLightEntries[i];
      const live = list && list[i] && list[i].id === e.id ? list[i] : e.ref;
      if (live && live.absorbed) {
        e.group.visible = false;
        continue;
      }
      const dSq = (e.x - bx) * (e.x - bx) + (e.z - bz) * (e.z - bz);
      if (dSq > TL_CULL_RADIUS_SQ) {
        e.group.visible = false;
        continue;
      }
      e.group.visible = true;
      applyHead(e.ns, live.nsState);
      applyHead(e.ew, live.ewState);
    }
  }

  _syncUprootedInstances(world) {
    // Hide uprooted trees in InstancedMesh immediately.
    const trees = world.mapData?.trees;
    if (trees && this._treeInstMeshes && this._treeHiddenFlags) {
      let dirty = false;
      for (let i = 0; i < trees.length && i < this._treeHiddenFlags.length; i++) {
        if (trees[i].absorbed && !this._treeHiddenFlags[i]) {
          this._treeHiddenFlags[i] = 1;
          this._treeInstMeshes.trunks.setMatrixAt(i, _zeroMat4);
          this._treeInstMeshes.tier1.setMatrixAt(i, _zeroMat4);
          this._treeInstMeshes.tier2.setMatrixAt(i, _zeroMat4);
          this._treeInstMeshes.caps.setMatrixAt(i, _zeroMat4);
          dirty = true;
        }
      }
      if (dirty) {
        this._treeInstMeshes.trunks.instanceMatrix.needsUpdate = true;
        this._treeInstMeshes.tier1.instanceMatrix.needsUpdate = true;
        this._treeInstMeshes.tier2.instanceMatrix.needsUpdate = true;
        this._treeInstMeshes.caps.instanceMatrix.needsUpdate = true;
      }
    }

    // Hide uprooted streetlamps in InstancedMesh immediately.
    const lamps = world.mapData?.lamps;
    if (lamps && this._lampInstMeshes && this._lampHiddenFlags) {
      let dirty = false;
      for (let i = 0; i < lamps.length && i < this._lampHiddenFlags.length; i++) {
        if (lamps[i].absorbed && !this._lampHiddenFlags[i]) {
          this._lampHiddenFlags[i] = 1;
          this._lampInstMeshes.poleInst.setMatrixAt(i, _zeroMat4);
          this._lampInstMeshes.armInst.setMatrixAt(i, _zeroMat4);
          this._lampInstMeshes.hoodInst.setMatrixAt(i, _zeroMat4);
          this._lampInstMeshes.bulbInst.setMatrixAt(i, _zeroMat4);
          this._lampInstMeshes.wreathInst.setMatrixAt(i, _zeroMat4);
          this._lampInstMeshes.bowInst.setMatrixAt(i, _zeroMat4);
          dirty = true;
        }
      }
      if (dirty) {
        this._lampInstMeshes.poleInst.instanceMatrix.needsUpdate = true;
        this._lampInstMeshes.armInst.instanceMatrix.needsUpdate = true;
        this._lampInstMeshes.hoodInst.instanceMatrix.needsUpdate = true;
        this._lampInstMeshes.bulbInst.instanceMatrix.needsUpdate = true;
        this._lampInstMeshes.wreathInst.instanceMatrix.needsUpdate = true;
        this._lampInstMeshes.bowInst.instanceMatrix.needsUpdate = true;
      }
    }
  }

  _propBucketKey(cx, cz) {
    return ((cx + 64) << 8) | (cz + 64);
  }

  _buildProps(world, mapData, parent) {
    const props = mapData.props || [];
    this._lastPropsRef = props;
    this.propBuckets.clear();
    this._activeProps.clear();
    this._lastPropCullX = Infinity;
    this._lastPropCullZ = Infinity;

    for (const prop of props) {
      const mesh = buildPropMesh(prop.kind, prop.color, prop.radius, prop.height);
      const y = world.getSurfaceInfo(prop.x, prop.z)?.height || 0;
      mesh.position.set(prop.x, y, prop.z);
      mesh.rotation.y = prop.yaw || 0;
      // Start hidden; spatial culling reveals only nearby non-absorbed props each frame.
      mesh.visible = false;
      parent.add(mesh);
      this.propMeshes.set(prop.id, mesh);

      const cx = Math.floor(prop.x / PROP_CELL_SIZE);
      const cz = Math.floor(prop.z / PROP_CELL_SIZE);
      const key = this._propBucketKey(cx, cz);
      let bucket = this.propBuckets.get(key);
      if (!bucket) {
        bucket = [];
        this.propBuckets.set(key, bucket);
      }
      bucket.push({ prop, mesh });
    }
  }

  _selectNearestLamps(world, bx, bz, k) {
    const topLamps = this._topLamps;
    const topDists = this._topLampDists;
    topLamps.length = 0;
    topDists.length = 0;

    // Prefer O(1) spatial hash query when available; fall back to full scan only if empty.
    let candidates = null;
    if (world.queryNearby) {
      const near = world.queryNearby(bx, bz, LAMP_QUERY_RADIUS);
      if (near && near.lamps && near.lamps.length > 0) {
        candidates = near.lamps;
      }
    }
    const useRecords = !candidates;
    const list = useRecords ? this.lampRecords : candidates;

    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      if (raw.absorbed) continue;
      const rec = useRecords ? raw : (this._lampById?.get(raw.id) || raw);
      if (rec.ref && rec.ref.absorbed) continue;
      const dx = rec.x - bx;
      const dz = rec.z - bz;
      const dSq = dx * dx + dz * dz;

      if (topLamps.length < k || dSq < topDists[topDists.length - 1]) {
        let pos = topLamps.length;
        if (pos < k) {
          topLamps.push(rec);
          topDists.push(dSq);
        } else {
          pos = k - 1;
          topLamps[pos] = rec;
          topDists[pos] = dSq;
        }
        while (pos > 0 && topDists[pos] < topDists[pos - 1]) {
          const td = topDists[pos - 1];
          topDists[pos - 1] = topDists[pos];
          topDists[pos] = td;
          const tl = topLamps[pos - 1];
          topLamps[pos - 1] = topLamps[pos];
          topLamps[pos] = tl;
          pos--;
        }
      }
    }

    return topLamps;
  }

  _updatePropCulling(bx, bz) {
    const movedSq = (bx - this._lastPropCullX) * (bx - this._lastPropCullX) + (bz - this._lastPropCullZ) * (bz - this._lastPropCullZ);
    // Always sync absorbed status on currently active props (tiny set), and update bucket set when moved.
    if (movedSq < 9.0) {
      for (const entry of this._activeProps) {
        if (entry.prop.absorbed) {
          entry.mesh.visible = false;
          this._activeProps.delete(entry);
        }
      }
      return;
    }

    this._lastPropCullX = bx;
    this._lastPropCullZ = bz;

    // Hide previously visible props that fell out of range or became absorbed.
    for (const entry of this._activeProps) {
      const p = entry.prop;
      const dSq = (p.x - bx) * (p.x - bx) + (p.z - bz) * (p.z - bz);
      if (p.absorbed || dSq > PROP_CULL_RADIUS_SQ) {
        entry.mesh.visible = false;
        this._activeProps.delete(entry);
      }
    }

    // Reveal nearby non-absorbed props within spatial buckets covering PROP_CULL_RADIUS.
    const cellSpan = Math.ceil(PROP_CULL_RADIUS / PROP_CELL_SIZE);
    const centerCx = Math.floor(bx / PROP_CELL_SIZE);
    const centerCz = Math.floor(bz / PROP_CELL_SIZE);

    for (let dz = -cellSpan; dz <= cellSpan; dz++) {
      for (let dx = -cellSpan; dx <= cellSpan; dx++) {
        const bucket = this.propBuckets.get(this._propBucketKey(centerCx + dx, centerCz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          const p = entry.prop;
          if (p.absorbed) continue;
          const dSq = (p.x - bx) * (p.x - bx) + (p.z - bz) * (p.z - bz);
          if (dSq <= PROP_CULL_RADIUS_SQ) {
            if (!entry.mesh.visible) {
              entry.mesh.visible = true;
              this._activeProps.add(entry);
            }
          }
        }
      }
    }
  }

  _buildVehicle(vehicle) {
    const group = new THREE.Group();
    const hw = vehicle.halfWidth || 0.95;
    const hl = vehicle.halfLength || 2.15;
    const h = vehicle.height || 1.45;
    const isPlow = vehicle.type === 'plow';
    const isSedan = vehicle.type === 'sedan';
    const isTruck = vehicle.type === 'truck';
    const isHolidayTruck = vehicle.type === 'holiday_truck';
    const isHeavyTruck = isTruck || isHolidayTruck;

    const bodyColor =
      vehicle.color !== undefined
        ? vehicle.color
        : isHolidayTruck
        ? 0xb91c1c
        : isTruck
        ? 0xf1f5f9
        : isPlow
        ? 0xe0e6f0
        : isSedan
        ? 0x1b2434
        : 0xf5c42b;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: isHolidayTruck ? 0.30 : isTruck ? 0.46 : isPlow ? 0.52 : isSedan ? 0.24 : 0.34,
      metalness: isHolidayTruck ? 0.48 : isTruck ? 0.28 : isPlow ? 0.38 : isSedan ? 0.72 : 0.48,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x162235,
      roughness: 0.14,
      metalness: 0.72,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.9 });
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
    const snowDustMat = new THREE.MeshStandardMaterial({ color: 0xd4e5fb, roughness: 0.9 });

    const wheelR = isHeavyTruck ? 0.44 : 0.36;
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, isHeavyTruck ? 0.32 : 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const axleZs = isHeavyTruck ? [-0.72, -0.34, 0.66] : [-0.62, 0.62];
    for (const sx of [-1, 1]) {
      for (const sz of axleZs) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(sx * (hw - 0.08), wheelR, sz * hl);
        group.add(w);
      }
    }

    let beacon = null;
    if (isHolidayTruck) {
      // Giant Illuminated Christmas Semi-Truck (glowing crimson tractor + fairy-lit cargo trailer!)
      const crimsonMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.28, metalness: 0.46 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.88 });
      const ledGoldMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
      const ledRedMat = new THREE.MeshBasicMaterial({ color: 0xff5468 });
      const ledGreenMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
      const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.32, metalness: 0.55 });

      // Chassis frame connecting tractor & trailer
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.82, 0.36, hl * 1.94), wheelMat);
      chassis.position.set(0, 0.58, 0);
      group.add(chassis);

      // Long cargo trailer
      const trLen = hl * 1.38;
      const trH = h * 0.78;
      const trZ = -hl * 0.28;
      const trailer = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.96, trH, trLen), crimsonMat);
      trailer.position.set(0, 0.74 + trH * 0.5, trZ);
      group.add(trailer);

      // Festive gold horizontal ribbon band & roof snow layer
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(hw * 2.0, 0.26, trLen * 0.99), ribbonMat);
      ribbon.position.set(0, 0.74 + trH * 0.44, trZ);
      group.add(ribbon);

      const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.92, 0.16, trLen * 0.98), snowDustMat);
      roofSnow.position.set(0, 0.74 + trH + 0.06, trZ);
      group.add(roofSnow);

      // Top & bottom warm golden LED fairy-light rows along BOTH trailer sides!
      const bulbGeo = new THREE.SphereGeometry(0.085, 6, 6);
      this.disposableGeos.push(bulbGeo);
      const bulbMats = [ledGoldMat, ledRedMat, ledGreenMat];
      for (const sx of [-1, 1]) {
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, trLen * 0.96), ledGoldMat);
        topRail.position.set(sx * (hw + 0.01), 0.74 + trH - 0.12, trZ);
        group.add(topRail);

        const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, trLen * 0.96), ledGoldMat);
        botRail.position.set(sx * (hw + 0.01), 0.92, trZ);
        group.add(botRail);

        for (let bi = 0; bi < 7; bi++) {
          const bz = trZ - trLen * 0.44 + (bi / 6) * trLen * 0.88;
          const bTop = new THREE.Mesh(bulbGeo, bulbMats[bi % 3]);
          bTop.position.set(sx * (hw + 0.04), 0.74 + trH - 0.30, bz);
          group.add(bTop);

          const bMid = new THREE.Mesh(bulbGeo, bulbMats[(bi + 1) % 3]);
          bMid.position.set(sx * (hw + 0.04), 0.74 + trH * 0.65, bz);
          group.add(bMid);
        }
      }

      // Rear festive glowing door frame
      const rearFrame = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.72, trH * 0.88, 0.08), ledGoldMat);
      rearFrame.position.set(0, 0.74 + trH * 0.5, trZ - trLen * 0.5 - 0.02);
      group.add(rearFrame);
      const rearDoor = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.56, trH * 0.80, 0.10), crimsonMat);
      rearDoor.position.set(0, 0.74 + trH * 0.5, trZ - trLen * 0.5 - 0.03);
      group.add(rearDoor);

      // Iconic tractor cab up front (+Z)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.72, h * 0.60, hl * 0.36), crimsonMat);
      cab.position.set(0, 0.74 + h * 0.30, hl * 0.62);
      group.add(cab);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.48, h * 0.34, hl * 0.24), crimsonMat);
      hood.position.set(0, 0.74 + h * 0.17, hl * 0.86);
      group.add(hood);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.54, h * 0.24, 0.12), glassMat);
      windshield.position.set(0, 0.74 + h * 0.44, hl * 0.80);
      group.add(windshield);

      const grille = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.92, h * 0.24, 0.12), chromeMat);
      grille.position.set(0, 0.74 + h * 0.16, hl * 0.98);
      group.add(grille);

      const bumper = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.78, 0.28, 0.24), chromeMat);
      bumper.position.set(0, 0.62, hl * 0.99);
      group.add(bumper);

      // Festive wreath with red bow right on the tractor grille!
      const wreath = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.09, 7, 14),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 })
      );
      wreath.position.set(0, 0.74 + h * 0.18, hl * 1.03);
      group.add(wreath);
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), ledRedMat);
      bow.position.set(0, 0.74 + h * 0.18 + 0.30, hl * 1.05);
      group.add(bow);

      // Dual tall chrome exhaust stacks
      const stackGeo = new THREE.CylinderGeometry(0.08, 0.08, h * 0.62, 8);
      this.disposableGeos.push(stackGeo);
      for (const sx of [-1, 1]) {
        const stack = new THREE.Mesh(stackGeo, chromeMat);
        stack.position.set(sx * hw * 0.90, 0.74 + h * 0.40, hl * 0.46);
        group.add(stack);
      }

      beacon = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), ledGoldMat);
      beacon.position.set(0, 0.74 + h * 0.64, hl * 0.62);
      group.add(beacon);
    } else if (isTruck) {
      // NYC Holiday Delivery Box Truck (distinct cab + tall cargo box + festive stripe + roll-up rear door!)
      const isWhiteBox = bodyColor === 0xf1f5f9;
      const boxMat = bodyMat;
      const stripeColor = isWhiteBox ? 0xdc2626 : 0xfde68a;
      const cabColor = isWhiteBox ? 0xdc2626 : bodyColor;
      const cabMat = new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.36, metalness: 0.42 });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.84, 0.30, hl * 1.92), wheelMat);
      chassis.position.set(0, 0.56, 0);
      group.add(chassis);

      // Tall rectangular cargo box
      const boxLen = hl * 1.32;
      const boxH = h * 0.76;
      const boxZ = -hl * 0.28;
      const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.96, boxH, boxLen), boxMat);
      cargoBox.position.set(0, 0.72 + boxH * 0.5, boxZ);
      group.add(cargoBox);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2.0, 0.24, boxLen * 0.98),
        new THREE.MeshBasicMaterial({ color: stripeColor })
      );
      stripe.position.set(0, 0.72 + boxH * 0.46, boxZ);
      group.add(stripe);

      const boxSnow = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.90, 0.16, boxLen * 0.96), snowDustMat);
      boxSnow.position.set(0, 0.72 + boxH + 0.06, boxZ);
      group.add(boxSnow);

      // Rear roll-up door detail
      const rearDoor = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 1.64, boxH * 0.80, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.4 })
      );
      rearDoor.position.set(0, 0.72 + boxH * 0.48, boxZ - boxLen * 0.5 - 0.02);
      group.add(rearDoor);

      // Forward delivery cab
      const cab = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.72, h * 0.52, hl * 0.52), cabMat);
      cab.position.set(0, 0.72 + h * 0.26, hl * 0.64);
      group.add(cab);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.54, h * 0.24, 0.12), glassMat);
      windshield.position.set(0, 0.72 + h * 0.36, hl * 0.90);
      group.add(windshield);

      const bumper = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 1.76, 0.22, 0.20),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 })
      );
      bumper.position.set(0, 0.58, hl * 0.96);
      group.add(bumper);

      // Warm amber roof clearance lights
      const clearanceMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
      for (const sx of [-0.65, 0, 0.65]) {
        const cl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), clearanceMat);
        cl.position.set(sx * hw, 0.72 + boxH + 0.02, boxZ + boxLen * 0.48);
        group.add(cl);
      }
    } else if (isPlow) {
      // DSNY Snowplow Truck (white cab + orange stripe + heavy angled yellow steel blade!).
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, h * 0.42, hl * 1.9), bodyMat);
      chassis.position.set(0, 0.62, 0);
      group.add(chassis);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2.04, 0.22, hl * 1.85),
        new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 })
      );
      stripe.position.set(0, 0.78, 0);
      group.add(stripe);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.88, h * 0.55, hl * 0.78), bodyMat);
      cab.position.set(0, 0.62 + h * 0.45, hl * 0.35);
      group.add(cab);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.72, h * 0.32, 0.12), glassMat);
      windshield.position.set(0, 0.62 + h * 0.48, hl * 0.75);
      group.add(windshield);

      const snowBed = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.78, 0.32, hl * 0.92), snowDustMat);
      snowBed.position.set(0, 0.95, -hl * 0.45);
      group.add(snowBed);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2.45, 0.85, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xe3b13b, roughness: 0.42, metalness: 0.65 })
      );
      blade.position.set(0, 0.48, hl + 0.32);
      blade.rotation.y = 0.22;
      blade.rotation.x = -0.18;
      group.add(blade);

      beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffaa2b })
      );
      beacon.position.set(0, 0.62 + h * 0.78, hl * 0.32);
      group.add(beacon);
    } else if (isSedan) {
      // Sleek dark NYC Black Cab / livery sedan (no roof taxi medallion).
      const lower = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.96, h * 0.45, hl * 1.96), bodyMat);
      lower.position.set(0, 0.56, 0);
      group.add(lower);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2.0, 0.06, hl * 1.78),
        new THREE.MeshStandardMaterial({ color: 0x8ea0b8, roughness: 0.25, metalness: 0.85 })
      );
      trim.position.set(0, 0.64, 0);
      group.add(trim);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.66, h * 0.42, hl * 1.05), glassMat);
      cabin.position.set(0, 0.96, -hl * 0.08);
      group.add(cabin);
    } else {
      // Iconic NYC Yellow Taxi with lit roof medallion box!
      const lower = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.96, h * 0.45, hl * 1.96), bodyMat);
      lower.position.set(0, 0.56, 0);
      group.add(lower);

      const checker = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2.0, 0.11, hl * 1.75),
        new THREE.MeshBasicMaterial({ color: 0x161820 })
      );
      checker.position.set(0, 0.62, 0);
      group.add(checker);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.66, h * 0.42, hl * 1.05), glassMat);
      cabin.position.set(0, 0.95, -hl * 0.08);
      group.add(cabin);

      const taxiSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.22, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xffe48f })
      );
      taxiSign.position.set(0, 1.28, -hl * 0.08);
      group.add(taxiSign);
    }

    // Twin headlights (+Z forward in vehicle local space), brake lights, & blinking amber turn signals.
    const hlY = isHeavyTruck ? 0.92 : isPlow ? 0.76 : 0.62;
    const brakeLights = [];
    const leftSignals = [];
    const rightSignals = [];
    const sigGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const sigMat = new THREE.MeshBasicMaterial({ color: 0xffaa1c });
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff2438 });
    this.disposableGeos.push(sigGeo);

    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), headlightMat);
      lamp.position.set(sx * hw * 0.68, hlY, hl * 0.98);
      group.add(lamp);

      const cone = new THREE.Mesh(this.headlightConeGeo, this.headlightConeMat);
      cone.position.set(sx * hw * 0.68, hlY, hl * 1.0);
      group.add(cone);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), taillightMat);
      tail.position.set(sx * hw * 0.66, hlY, -hl * 0.98);
      group.add(tail);

      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.12), brakeMat);
      brake.position.set(sx * hw * 0.66, hlY, -hl * 1.0);
      brake.visible = false;
      group.add(brake);
      brakeLights.push(brake);

      // Front & rear amber turn signals (vehicle nose +Z => +X is driver's left, -X is driver's right).
      const fSig = new THREE.Mesh(sigGeo, sigMat);
      fSig.position.set(sx * hw * 0.92, hlY - 0.04, hl * 0.98);
      fSig.visible = false;
      group.add(fSig);

      const rSig = new THREE.Mesh(sigGeo, sigMat);
      rSig.position.set(sx * hw * 0.92, hlY - 0.04, -hl * 0.98);
      rSig.visible = false;
      group.add(rSig);

      if (sx > 0) {
        leftSignals.push(fSig, rSig);
      } else {
        rightSignals.push(fSig, rSig);
      }
    }

    this.root.add(group);
    let idHash = 0;
    const idStr = String(vehicle.id ?? '');
    for (let i = 0; i < idStr.length; i++) idHash = (idHash * 31 + idStr.charCodeAt(i)) | 0;
    return {
      group,
      beacon,
      brakeLights,
      leftSignals,
      rightSignals,
      phase: (Math.abs(idHash) % 100) * 0.17,
    };
  }

  /**
   * Updates pooled lights & volumetric cones, animated NYC billboards, landmarks,
   * absorbed props, moving Yellow Taxis/DSNY Plows, and shader uniforms.
   */
  update(sim, dt = 0.016, renderState = null) {
    const world = sim.world;
    if (!this._built || this._builtSeed !== world.seed) {
      this._clearWorld();
      this._buildStaticWorld(world);
    }

    const ball = renderState?.ball || sim.ball;
    const bx = ball.x;
    const bz = ball.z;
    const t = sim.time || 0;

    // Re-bind live mutable prop/lamp refs if sim.reset() replaced cloned mapData arrays.
    const curProps = world.mapData?.props;
    if (curProps && this._lastPropsRef !== curProps) {
      this._lastPropsRef = curProps;
      const propMap = new Map();
      for (let i = 0; i < curProps.length; i++) propMap.set(curProps[i].id, curProps[i]);
      for (const bucket of this.propBuckets.values()) {
        for (let i = 0; i < bucket.length; i++) {
          const fresh = propMap.get(bucket[i].prop.id);
          if (fresh) bucket[i].prop = fresh;
        }
      }
      const curLamps = world.mapData?.lamps;
      if (curLamps) {
        const lampMap = new Map();
        for (let i = 0; i < curLamps.length; i++) lampMap.set(curLamps[i].id, curLamps[i]);
        for (let i = 0; i < this.lampRecords.length; i++) {
          const fresh = lampMap.get(this.lampRecords[i].id);
          if (fresh) this.lampRecords[i].ref = fresh;
        }
      }
      const curTLs = world.trafficLights;
      if (curTLs && this._trafficLightEntries) {
        const tlMap = new Map();
        for (let i = 0; i < curTLs.length; i++) tlMap.set(curTLs[i].id, curTLs[i]);
        for (let i = 0; i < this._trafficLightEntries.length; i++) {
          const fresh = tlMap.get(this._trafficLightEntries[i].id);
          if (fresh) this._trafficLightEntries[i].ref = fresh;
        }
      }
      const curStatues = world.mapData?.statues;
      if (curStatues && this._statueEntries) {
        const sMap = new Map();
        for (let i = 0; i < curStatues.length; i++) sMap.set(curStatues[i].id, curStatues[i]);
        for (let i = 0; i < this._statueEntries.length; i++) {
          const fresh = sMap.get(this._statueEntries[i].id);
          if (fresh) this._statueEntries[i].ref = fresh;
        }
      }
      this._lastPropCullX = Infinity;
      this._lastPropCullZ = Infinity;
    }

    // Animate 6 Midtown Discovery Statues & hide when absorbed.
    if (this._statueEntries && this._statueEntries.length > 0) {
      for (let i = 0; i < this._statueEntries.length; i++) {
        const se = this._statueEntries[i];
        if (se.ref && se.ref.absorbed) {
          se.group.visible = false;
          continue;
        }
        se.group.visible = true;
        se.halo.scale.setScalar(0.94 + Math.sin(t * 2.8 + i) * 0.08);
        if (se.animObj) {
          if (se.animKind === 'spin') {
            se.animObj.rotation.y = t * 0.52 + i;
          } else if (se.animKind === 'flicker') {
            se.animObj.scale.setScalar(0.92 + Math.sin(t * 9.5) * 0.1 + Math.cos(t * 14.3) * 0.05);
          }
        }
      }
    }

    // Animate scrolling glowing chevron wave down every Sled Boost Ramp!
    if (this._boostChevronEntries && this._boostChevronEntries.length > 0) {
      for (let i = 0; i < this._boostChevronEntries.length; i++) {
        const ce = this._boostChevronEntries[i];
        const wave = 0.25 + Math.pow(Math.max(0, Math.sin(t * 5.2 - ce.phase)), 2) * 0.72;
        ce.mat.opacity = wave;
      }
    }

    // 1. Spatial distance culling + absorbed state sync for nearby props, uprooted trees & lamps!
    this._updatePropCulling(bx, bz);
    this._syncUprootedInstances(world);
    this._updateTrafficLights(world, bx, bz);
    this._updateEdibleRings(world, ball, t);

    // 2. Partial top-K selection over nearby streetlamps (zero full O(N log N) sort!).
    const topLamps = this._selectNearestLamps(world, bx, bz, MAX_LAMP_CONES);
    const nearestLamps = topLamps.slice(0, MAX_SHADER_LAMPS);

    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const light = this.pointLights[i];
      if (i < nearestLamps.length) {
        const l = nearestLamps[i];
        light.position.set(l.x, l.y, l.z);
        _tmpColor.set(l.color);
        light.color.copy(_tmpColor);
        light.intensity = 7.2;
      } else {
        light.intensity = 0;
      }
    }

    for (let i = 0; i < MAX_LAMP_CONES; i++) {
      const cone = this.lampConePool[i];
      const halo = this.lampHaloPool[i];
      if (i < topLamps.length) {
        const l = topLamps[i];
        cone.position.set(l.x, l.y + 0.08, l.z);
        cone.visible = true;
        halo.position.set(l.x, l.y + 0.05, l.z);
        halo.visible = true;
      } else {
        cone.visible = false;
        halo.visible = false;
      }
    }

    // 3. Sync dynamic Yellow Taxis & DSNY Snowplows (with distance culling > 115m).
    const vehicles = world.vehicles || [];
    const seenVehicles = new Set();
    for (const v of vehicles) {
      seenVehicles.add(v.id);
      let entry = this.vehicleEntries.get(v.id);
      if (!entry) {
        entry = this._buildVehicle(v);
        this.vehicleEntries.set(v.id, entry);
      }
      const dSq = (v.x - bx) * (v.x - bx) + (v.z - bz) * (v.z - bz);
      if (v.absorbed || dSq > VEHICLE_CULL_RADIUS_SQ) {
        entry.group.visible = false;
        continue;
      }
      entry.group.visible = true;
      const vy = world.getSurfaceInfo(v.x, v.z)?.height || 0;
      entry.group.position.set(v.x, vy, v.z);
      const yaw =
        Number.isFinite(v.yaw)
          ? v.yaw
          : Math.hypot(v.vx || 0, v.vz || 0) > 0.05
          ? Math.atan2(v.vx, v.vz)
          : 0;
      entry.group.rotation.y = yaw;

      if (entry.beacon) {
        entry.beacon.visible = Math.sin(t * 12 + entry.phase) > 0.05;
      }

      // Red brake lights when stopping at yellow/red traffic lights or corners.
      const isBraking = Boolean(v.braking);
      for (let b = 0; b < entry.brakeLights.length; b++) {
        entry.brakeLights[b].visible = isBraking;
      }

      // Blinking amber turn signals (~4 Hz), OR rapid ALL-4-WAY hazard blinkers (~8 Hz) when fleeing!
      const isFleeing = Boolean(v.fleeing);
      const blinkOn = isFleeing
        ? Math.sin(t * 50.26 + entry.phase) > 0
        : Math.sin(t * 25.13 + entry.phase) > 0;
      const sigLeft = (isFleeing || v.turnSignal === 'left') && blinkOn;
      const sigRight = (isFleeing || v.turnSignal === 'right') && blinkOn;
      for (let s = 0; s < entry.leftSignals.length; s++) {
        entry.leftSignals[s].visible = sigLeft;
      }
      for (let s = 0; s < entry.rightSignals.length; s++) {
        entry.rightSignals[s].visible = sigRight;
      }
    }

    // Distance-cull ConEd steam vents beyond 105m.
    for (let i = 0; i < this._steamVentEntries.length; i++) {
      const sv = this._steamVentEntries[i];
      const dSq = (sv.x - bx) * (sv.x - bx) + (sv.z - bz) * (sv.z - bz);
      sv.group.visible = dSq <= VENT_CULL_RADIUS_SQ;
    }
    for (const [id, entry] of this.vehicleEntries) {
      if (!seenVehicles.has(id)) {
        this.root.remove(entry.group);
        entry.group.traverse((obj) => {
          if (obj.geometry && obj.geometry !== this.headlightConeGeo) obj.geometry.dispose();
        });
        this.vehicleEntries.delete(id);
      }
    }

    // 4. Animate iconic NYC beacons, Christmas star & Times Square LED Billboards.
    if (this._empireBeacon) {
      const pulse = 0.45 + Math.abs(Math.sin(t * 2.6)) * 0.85;
      this._empireBeacon.scale.setScalar(pulse);
    }
    if (this._treeStarMesh) {
      this._treeStarMesh.rotation.y = t * 0.65;
      this._treeStarMesh.scale.setScalar(0.92 + Math.sin(t * 3.8) * 0.14);
    }
    if (this._treeStarHaloMat) {
      updateMagicSparkleUniforms(this._treeStarHaloMat, { time: t });
    }
    for (let i = 0; i < this.billboardMats.length; i++) {
      updateBillboardUniforms(this.billboardMats[i], { time: t });
    }

    // 5. Update snow ground, volumetric cones, and ConEd steam plume shaders (bend gently even in warning breeze!).
    const wind = renderState?.wind || sim.wind || { dirX: 1, dirZ: 0, strength: 0, warningLevel: 0 };
    const effectiveWind = Math.max(wind.strength || 0, (wind.warningLevel || 0) * 0.38);
    const windX = (wind.dirX || 0) * effectiveWind;
    const windZ = (wind.dirZ || 0) * effectiveWind;

    for (let i = 0; i < this.skyscraperWindowMats.length; i++) {
      updateSkyscraperWindowUniforms(this.skyscraperWindowMats[i], {
        time: t,
        windStrength: effectiveWind,
      });
    }

    updateSnowGroundUniforms(this.snowGroundMat, {
      time: t,
      trailCenterX: this.trailMap.centerX,
      trailCenterZ: this.trailMap.centerZ,
      trailSize: this.trailMap.size,
      lamps: nearestLamps,
      windStrength: effectiveWind,
      fogDensity: 0.0092,
      ballPos: ball,
      ballRadius: ball.radius,
    });

    updateLampHaloUniforms(this.lampHaloMat, {
      time: t,
      windStrength: effectiveWind,
    });
    if (this.statueAuraMat) {
      updateStatueAuraUniforms(this.statueAuraMat, { time: t });
    }

    updateVolumetricUniforms(this.lampConeMat, {
      time: t,
      windX,
      windZ,
      gustStrength: effectiveWind,
    });
    updateVolumetricUniforms(this.headlightConeMat, {
      time: t,
      windX,
      windZ,
      gustStrength: effectiveWind,
    });

    if (this.pineSnowMat) {
      updatePineSnowUniforms(this.pineSnowMat, {
        time: t,
        windX,
        windZ,
        windStrength: effectiveWind,
        lamps: nearestLamps,
      });
    }
    updateRoadMarkingUniforms(this.roadLineMat, { time: t, windStrength: effectiveWind });
    updateRoadMarkingUniforms(this.crosswalkMat, { time: t, windStrength: effectiveWind });
    for (const m of this.neonMatCache.values()) {
      updateNeonTubeUniforms(m, { time: t });
    }

    if (this.steamMat.uniforms) {
      this.steamMat.uniforms.uTime.value = t;
      this.steamMat.uniforms.uWindVec.value.set(windX, windZ);
    }

    return nearestLamps;
  }

  _updateEdibleRings(world, ball, t) {
    if (!this.edibleRingsInst) return;
    const bx = ball.x;
    const bz = ball.z;
    const r = ball.radius;
    const pulse = 0.94 + Math.sin(t * 5.2) * 0.07;
    updateEdibleRingUniforms(this.edibleRingMat, { time: t });

    let count = 0;
    _tmpQuat.identity();

    const tinyRatio = CONFIG.ball?.tinyNoGrowthRatio ?? 2.5;

    // Active nearby props: ONLY glow if currently absorbable AND still grows the ball (Tasty Planet rule!).
    for (const entry of this._activeProps) {
      if (count >= MAX_EDIBLE_RINGS) break;
      const p = entry.prop;
      if (p.absorbed) continue;
      const ar = p.absorbRadius ?? 0.35;
      if (r < ar || r >= ar * tinyRatio) continue;
      const dSq = (p.x - bx) * (p.x - bx) + (p.z - bz) * (p.z - bz);
      if (dSq > EDIBLE_RING_RADIUS_SQ) continue;

      const py = entry.mesh.position.y + 0.045;
      const ringR = Math.max(0.36, (p.radius || 0.25) * 1.48) * pulse;
      _tmpPos.set(p.x, py, p.z);
      _tmpScale.set(ringR, 1, ringR);
      _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
      this.edibleRingsInst.setMatrixAt(count++, _tmpMat4);
    }

    // Moving Yellow Taxis, Sedans & DSNY Plows once ball reaches Tier 4 absorption threshold!
    const vehicles = world.vehicles;
    if (vehicles && r >= 3.0) {
      for (let i = 0; i < vehicles.length && count < MAX_EDIBLE_RINGS; i++) {
        const v = vehicles[i];
        if (v.absorbed) continue;
        const reqR = v.absorbRadius ?? (v.type === 'plow' ? 3.9 : 3.1);
        if (r < reqR || r >= reqR * tinyRatio) continue;
        const dSq = (v.x - bx) * (v.x - bx) + (v.z - bz) * (v.z - bz);
        if (dSq > EDIBLE_RING_RADIUS_SQ * 1.8) continue;

        const vy = (world.getSurfaceInfo(v.x, v.z)?.height || 0) + 0.06;
        const ringR = Math.max(2.6, (v.halfLength || 2.15) * 1.25) * pulse;
        _tmpPos.set(v.x, vy, v.z);
        _tmpScale.set(ringR, 1, ringR);
        _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
        this.edibleRingsInst.setMatrixAt(count++, _tmpMat4);
      }
    }

    // Discovery Statues: ONLY show glowing edible ring when NOT absorbed AND ball >= statue.absorbRadius!
    if (this._statueEntries && this._statueEntries.length > 0) {
      for (let i = 0; i < this._statueEntries.length && count < MAX_EDIBLE_RINGS; i++) {
        const se = this._statueEntries[i];
        const st = se.ref;
        if (!st || st.absorbed) continue;
        if (r < (st.absorbRadius ?? 99)) continue;
        const dSq = (st.x - bx) * (st.x - bx) + (st.z - bz) * (st.z - bz);
        if (dSq > EDIBLE_RING_RADIUS_SQ * 2.5) continue;

        const sy = se.group.position.y + 0.08;
        const ringR = Math.max(1.25, (st.radius || 1.0) * 1.65) * pulse;
        _tmpPos.set(st.x, sy, st.z);
        _tmpScale.set(ringR, 1, ringR);
        _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
        this.edibleRingsInst.setMatrixAt(count++, _tmpMat4);
      }
    }

    this.edibleRingsInst.count = count;
    if (count > 0) this.edibleRingsInst.instanceMatrix.needsUpdate = true;
  }

  _clearWorld() {
    if (this._staticGroup) {
      this.root.remove(this._staticGroup);
      this._staticGroup = null;
    }
    for (const g of this.disposableGeos) g.dispose();
    this.disposableGeos = [];
    for (const m of this.billboardMats) m.dispose();
    this.billboardMats = [];
    this.propMeshes.clear();
    this.propBuckets.clear();
    this._activeProps.clear();
    this._steamVentEntries = [];
    this._trafficLightEntries = [];
    this._statueEntries = [];
    this._boostChevronEntries = [];
    this._treeInstMeshes = null;
    this._treeOrigMatrices = [];
    this._treeHiddenFlags = null;
    this._lampInstMeshes = null;
    this._lampOrigMatrices = [];
    this._lampHiddenFlags = null;
    this._lastPropsRef = null;
    this._lastPropCullX = Infinity;
    this._lastPropCullZ = Infinity;
    this.lampRecords = [];
    this._empireBeacon = null;
    this._treeOrnamentMesh = null;
    this._treeStarMesh = null;
    if (this._treeStarHaloMat) {
      this._treeStarHaloMat.dispose();
      this._treeStarHaloMat = null;
    }
    this._built = false;

    for (const entry of this.vehicleEntries.values()) {
      this.root.remove(entry.group);
      entry.group.traverse((obj) => {
        if (obj.geometry && obj.geometry !== this.headlightConeGeo) obj.geometry.dispose();
      });
    }
    this.vehicleEntries.clear();
  }

  reset() {
    // Re-sync props, uprooted trees/lamps & vehicles without rebuilding static Manhattan geometry!
    if (this._built) {
      for (const entry of this._activeProps) {
        entry.mesh.visible = false;
      }
      this._activeProps.clear();
      this._lastPropCullX = Infinity;
      this._lastPropCullZ = Infinity;

      if (this._treeInstMeshes && this._treeHiddenFlags) {
        let dirty = false;
        for (let i = 0; i < this._treeHiddenFlags.length; i++) {
          if (this._treeHiddenFlags[i]) {
            this._treeHiddenFlags[i] = 0;
            const m = this._treeOrigMatrices[i];
            this._treeInstMeshes.trunks.setMatrixAt(i, m.mTrunk);
            this._treeInstMeshes.tier1.setMatrixAt(i, m.mTier1);
            this._treeInstMeshes.tier2.setMatrixAt(i, m.mTier2);
            this._treeInstMeshes.caps.setMatrixAt(i, m.mCap);
            dirty = true;
          }
        }
        if (dirty) {
          this._treeInstMeshes.trunks.instanceMatrix.needsUpdate = true;
          this._treeInstMeshes.tier1.instanceMatrix.needsUpdate = true;
          this._treeInstMeshes.tier2.instanceMatrix.needsUpdate = true;
          this._treeInstMeshes.caps.instanceMatrix.needsUpdate = true;
        }
      }

      if (this._lampInstMeshes && this._lampHiddenFlags) {
        let dirty = false;
        for (let i = 0; i < this._lampHiddenFlags.length; i++) {
          if (this._lampHiddenFlags[i]) {
            this._lampHiddenFlags[i] = 0;
            const m = this._lampOrigMatrices[i];
            this._lampInstMeshes.poleInst.setMatrixAt(i, m.mPole);
            this._lampInstMeshes.armInst.setMatrixAt(i, m.mArm);
            this._lampInstMeshes.hoodInst.setMatrixAt(i, m.mHood);
            this._lampInstMeshes.bulbInst.setMatrixAt(i, m.mBulb);
            this._lampInstMeshes.wreathInst.setMatrixAt(i, m.mWreath);
            this._lampInstMeshes.bowInst.setMatrixAt(i, m.mBow);
            dirty = true;
          }
        }
        if (dirty) {
          this._lampInstMeshes.poleInst.instanceMatrix.needsUpdate = true;
          this._lampInstMeshes.armInst.instanceMatrix.needsUpdate = true;
          this._lampInstMeshes.hoodInst.instanceMatrix.needsUpdate = true;
          this._lampInstMeshes.bulbInst.instanceMatrix.needsUpdate = true;
          this._lampInstMeshes.wreathInst.instanceMatrix.needsUpdate = true;
          this._lampInstMeshes.bowInst.instanceMatrix.needsUpdate = true;
        }
      }

      for (const entry of this.vehicleEntries.values()) {
        this.root.remove(entry.group);
      }
      this.vehicleEntries.clear();
    }
  }

  dispose() {
    this._clearWorld();
    this.snowGroundMat.dispose();
    for (const tex of this.facadeTextures.values()) tex.dispose();
    for (const arr of this.facadeMats.values()) arr.forEach((m) => m.dispose());
    this.skyscraperWindowMats = [];
    this.grateTex.dispose();
    this.grateMat.dispose();
    this.roofSnowMat.dispose();
    this.lampMetalMat.dispose();
    this.lampBulbMat.dispose();
    this.roadLineMat.dispose();
    this.crosswalkMat.dispose();
    if (this.pineSnowMat) this.pineSnowMat.dispose();
    this.lampConeMat.dispose();
    this.headlightConeMat.dispose();
    this.steamMat.dispose();
    this.lampConeGeo.dispose();
    this.headlightConeGeo.dispose();
    this.steamConeGeo.dispose();
    if (this.edibleRingGeo) this.edibleRingGeo.dispose();
    if (this.edibleRingMat) this.edibleRingMat.dispose();
    if (this.lampHaloGeo) this.lampHaloGeo.dispose();
    if (this.lampHaloMat) this.lampHaloMat.dispose();
    if (this.statueAuraMat) this.statueAuraMat.dispose();
    for (const m of this.neonMatCache.values()) {
      if (m.uniforms?.uMap?.value) m.uniforms.uMap.value.dispose();
      if (m.map) m.map.dispose();
      m.dispose();
    }
    this.neonMatCache.clear();
    for (const l of this.pointLights) this.scene.remove(l);
  }
}
