// Real traced Midtown Manhattan Open-World NYC Map v3 (480m x 520m, pure JS, zero DOM/Three.js)
// Features: widened avenues for 12m giant snowballs, 5-tier NYC pickups (650+), uprootable trees & lamps,
// filleted smooth curved traffic route corners, and 4-way NS/EW traffic lights.

import { CONFIG } from './config.js';
import { createRng } from './rng.js';

const LAMP_COLORS = [0xffb347, 0xffc066, 0xffa63a];
const NEON_COLORS = [0xff5e7e, 0x38bdf8, 0xff9f43, 0xc084fc, 0x22d3ee];
const BUILDING_STYLES = ['artdeco', 'brick', 'glass', 'brownstone', 'limestone'];
const PARKED_CAR_COLORS = [0x3b4d63, 0x7f2d38, 0x2e5248, 0x5d6673, 0x8a6d3b, 0x263850];
const ORNAMENT_COLORS = [0xdc2626, 0xf59e0b, 0x2563eb, 0x10b981];

export function pointToSegmentDistSq(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = px - x1;
  const wz = pz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-8) return wx * wx + wz * wz;
  let t = (wx * vx + wz * vz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = x1 + t * vx;
  const cz = z1 + t * vz;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function pointInRotatedRect(px, pz, rx, rz, halfW, halfD, yaw) {
  const dx = px - rx;
  const dz = pz - rz;
  const c = Math.cos(-yaw);
  const s = Math.sin(-yaw);
  const lx = c * dx - s * dz;
  const lz = s * dx + c * dz;
  return Math.abs(lx) <= halfW && Math.abs(lz) <= halfD;
}

export function isPointInsideAnyBuilding(buildings, x, z, pad = 0.5) {
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (pointInRotatedRect(x, z, b.x, b.z, b.width * 0.5 + pad, b.depth * 0.5 + pad, b.yaw || 0)) {
      return true;
    }
  }
  return false;
}

// Convert a closed polyline into smooth filleted curved corners with turn-direction metadata
export function buildFilletedRoute(rawWaypoints, cornerRadius = CONFIG.traffic.cornerRadius, subdivisions = CONFIG.traffic.cornerSubdivisions) {
  const n = rawWaypoints.length;
  const pts = []; // { x, z, isCurve, turnDir }

  for (let i = 0; i < n; i++) {
    const prev = rawWaypoints[(i - 1 + n) % n];
    const curr = rawWaypoints[i];
    const next = rawWaypoints[(i + 1) % n];

    const vinX = curr.x - prev.x;
    const vinZ = curr.z - prev.z;
    const lenIn = Math.hypot(vinX, vinZ) || 1;
    const uinX = vinX / lenIn;
    const uinZ = vinZ / lenIn;

    const voutX = next.x - curr.x;
    const voutZ = next.z - curr.z;
    const lenOut = Math.hypot(voutX, voutZ) || 1;
    const uoutX = voutX / lenOut;
    const uoutZ = voutZ / lenOut;

    const dot = Math.max(-1, Math.min(1, uinX * uoutX + uinZ * uoutZ));
    // cross > 0 => turning RIGHT in right-handed XZ (+Y up); cross < 0 => turning LEFT
    const cross = uinX * uoutZ - uinZ * uoutX;
    const turnAngle = Math.acos(dot);

    if (turnAngle < 0.14 || Math.abs(cross) < 0.04) {
      pts.push({ x: curr.x, z: curr.z, isCurve: false, turnDir: null });
      continue;
    }

    const turnDir = cross > 0 ? 'right' : 'left';
    const tanHalf = Math.tan(turnAngle * 0.5);
    const maxTrim = Math.min(lenIn, lenOut) * 0.4;
    const trim = Math.min(maxTrim, cornerRadius * tanHalf);

    const startX = curr.x - uinX * trim;
    const startZ = curr.z - uinZ * trim;
    const endX = curr.x + uoutX * trim;
    const endZ = curr.z + uoutZ * trim;

    // Quadratic Bezier fillet closely matches a circular arc with continuous tangent
    for (let s = 0; s <= subdivisions; s++) {
      const t = s / subdivisions;
      const omt = 1 - t;
      const bx = omt * omt * startX + 2 * omt * t * curr.x + t * t * endX;
      const bz = omt * omt * startZ + 2 * omt * t * curr.z + t * t * endZ;
      pts.push({ x: bx, z: bz, isCurve: true, turnDir });
    }
  }

  // Build segment lengths, cumulative distances, and turn-approach metadata
  const segLengths = [];
  const cumDist = [0];
  let totalLength = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    segLengths.push(len);
    totalLength += len;
    cumDist.push(totalLength);
  }

  return { pts, segLengths, cumDist, totalLength };
}

const MAP_TEMPLATE_CACHE = new Map();

function cloneMapFromTemplate(tpl) {
  return {
    bounds: tpl.bounds,
    roads: tpl.roads,
    districts: tpl.districts,
    landmarks: tpl.landmarks,
    parks: tpl.parks,
    plazas: tpl.plazas,
    ramps: tpl.ramps,
    buildings: tpl.buildings,
    patches: tpl.patches,
    steamVents: tpl.steamVents,
    trafficRoutes: tpl.trafficRoutes,
    trafficLights: tpl.trafficLights.map((tl) => ({ ...tl })),
    statues: tpl.statues.map((st) => ({ ...st, discovered: false, absorbed: false })),
    // Mutable world entities cloned per instance so cached templates stay immutable
    props: tpl.props.map((p) => ({ ...p, absorbed: false })),
    trees: tpl.trees.map((t) => ({ ...t, absorbed: false })),
    lamps: tpl.lamps.map((l) => ({ ...l, absorbed: false })),
  };
}

export function buildNYCMap(seed = CONFIG.world.baseSeed) {
  const cached = MAP_TEMPLATE_CACHE.get(seed);
  if (cached) return cloneMapFromTemplate(cached);

  const rng = createRng(seed + 4096);
  const bounds = { ...CONFIG.world.bounds };

  // 1. Widened Midtown Manhattan Road Network (supports giant 10-12 m balls on main avenues!)
  const roads = [
    { id: 'ave_8', name: '8th Ave', x1: -165, z1: -185, x2: -165, z2: 255, halfWidth: 10.5, type: 'avenue' },
    { id: 'ave_7', name: '7th Ave', x1: -95, z1: -185, x2: -95, z2: 255, halfWidth: 11.0, type: 'avenue' },
    { id: 'ave_6', name: '6th Ave', x1: -20, z1: -185, x2: -20, z2: 255, halfWidth: 11.0, type: 'avenue' },
    { id: 'ave_5', name: '5th Ave', x1: 55, z1: -185, x2: 55, z2: 255, halfWidth: 11.5, type: 'avenue' },
    { id: 'ave_park', name: 'Park Ave', x1: 140, z1: -185, x2: 140, z2: 255, halfWidth: 12.5, type: 'avenue' },
    // 5 clean block-bounded Park Ave medians (stop cleanly before every crosstown intersection!)
    { id: 'ave_park_median_1', name: 'Park Ave Median', x1: 140, z1: -172, x2: 140, z2: -118, halfWidth: 2.0, type: 'median' },
    { id: 'ave_park_median_2', name: 'Park Ave Median', x1: 140, z1: -92, x2: 140, z2: -67, halfWidth: 2.0, type: 'median' },
    { id: 'ave_park_median_3', name: 'Park Ave Median', x1: 140, z1: -43, x2: 140, z2: -14, halfWidth: 2.0, type: 'median' },
    { id: 'ave_park_median_4', name: 'Park Ave Median', x1: 140, z1: 14, x2: 140, z2: 106, halfWidth: 2.0, type: 'median' },
    { id: 'ave_park_median_5', name: 'Park Ave Median', x1: 140, z1: 134, x2: 140, z2: 192, halfWidth: 2.0, type: 'median' },

    // Diagonal Broadway cutting across Midtown
    { id: 'bway_1', name: 'Broadway', x1: -165, z1: -185, x2: -88, z2: -35, halfWidth: 10.0, type: 'broadway' },
    { id: 'bway_2', name: 'Broadway', x1: -88, z1: -35, x2: -20, z2: 115, halfWidth: 10.0, type: 'broadway' },
    { id: 'bway_3', name: 'Broadway', x1: -20, z1: 115, x2: 55, z2: 205, halfWidth: 9.5, type: 'broadway' },

    // Horizontal Crosstown Streets
    { id: 'st_59', name: '59th St', x1: -235, z1: -185, x2: 235, z2: -185, halfWidth: 8.8, type: 'street' },
    { id: 'st_50', name: '50th St', x1: -235, z1: -105, x2: 235, z2: -105, halfWidth: 8.2, type: 'street' },
    { id: 'st_46', name: '46th St', x1: -235, z1: -55, x2: 235, z2: -55, halfWidth: 7.5, type: 'street' },
    { id: 'st_42', name: '42nd St', x1: -235, z1: 0, x2: 235, z2: 0, halfWidth: 10.2, type: 'street' },
    { id: 'st_34', name: '34th St', x1: -235, z1: 120, x2: 235, z2: 120, halfWidth: 9.8, type: 'street' },
    { id: 'st_23', name: '23rd St', x1: -235, z1: 205, x2: 235, z2: 205, halfWidth: 9.2, type: 'street' },
  ];

  // 2. 8 Named Midtown Districts
  const districts = [
    { id: 'centralPark', name: 'Central Park South', shortCode: 'CP', minX: -240, maxX: 240, minZ: -260, maxZ: -185 },
    { id: 'columbusCircle', name: 'Columbus Circle', shortCode: 'CC', minX: -205, maxX: -125, minZ: -210, maxZ: -150 },
    { id: 'timesSquare', name: 'Times Square', shortCode: 'TS', minX: -130, maxX: -50, minZ: -80, maxZ: 2 },
    { id: 'rockefeller', name: 'Rockefeller Center', shortCode: 'RC', minX: -16, maxX: 52, minZ: -140, maxZ: -56 },
    { id: 'bryantPark', name: 'Bryant Park', shortCode: 'BP', minX: -16, maxX: 52, minZ: 4, maxZ: 82 },
    { id: 'heraldSquare', name: 'Herald Square', shortCode: 'HS', minX: -60, maxX: 18, minZ: 82, maxZ: 158 },
    { id: 'empireState', name: 'Empire State District', shortCode: 'ES', minX: 24, maxX: 125, minZ: 88, maxZ: 178 },
    { id: 'flatiron', name: 'Flatiron District', shortCode: 'FI', minX: 22, maxX: 165, minZ: 180, maxZ: 260 },
  ];

  // 3. 8 Iconic Landmarks
  const landmarks = [
    { id: 'lm_cp', code: 'CP', name: 'Central Park South', x: 0, z: -218, radius: 28, landmarkType: 'centralPark' },
    { id: 'lm_cc', code: 'CC', name: 'Columbus Circle', x: -165, z: -185, radius: 24, landmarkType: 'columbusCircle' },
    { id: 'lm_ts', code: 'TS', name: 'Times Square', x: -88, z: -35, radius: 26, landmarkType: 'timesSquare' },
    { id: 'lm_rc', code: 'RC', name: 'Rockefeller Center', x: 18, z: -95, radius: 24, landmarkType: 'rockefeller' },
    { id: 'lm_bp', code: 'BP', name: 'Bryant Park', x: 18, z: 32, radius: 26, landmarkType: 'bryantPark' },
    { id: 'lm_hs', code: 'HS', name: 'Herald Square', x: -20, z: 115, radius: 24, landmarkType: 'heraldSquare' },
    { id: 'lm_es', code: 'ES', name: 'Empire State Building', x: 55, z: 135, radius: 22, landmarkType: 'empireState' },
    { id: 'lm_fi', code: 'FI', name: 'Flatiron District', x: 55, z: 205, radius: 22, landmarkType: 'flatiron' },
  ];

  // 4. Parks & Frozen Ice Rinks (park_bryant stops at 26.5 cleanly west of bld_nypl minX=27.0!)
  const parks = [
    { id: 'park_central', minX: -238, maxX: 238, minZ: -258, maxZ: -193, type: 'park' },
    { id: 'park_bryant', minX: -6, maxX: 26.5, minZ: 14, maxZ: 68, type: 'lawn' },
    { id: 'rink_wollman_box', minX: 22, maxX: 58, minZ: -234, maxZ: -210, type: 'rink' },
  ];

  // 5. Open Plazas & Ice Rinks
  const plazas = [
    { id: 'plaza_columbus', x: -165, z: -185, rx: 22, rz: 22, shape: 'circle', yaw: 0, zone: 'plaza' },
    { id: 'rink_wollman', x: 40, z: -222, rx: 17, rz: 11.5, shape: 'circle', yaw: 0.15, zone: 'rink' },
    { id: 'plaza_times_square', x: -88, z: -35, rx: 14, rz: 22, shape: 'rect', yaw: 0, zone: 'plaza' },
    { id: 'plaza_rockefeller', x: 18, z: -80, rx: 18, rz: 16, shape: 'rect', yaw: 0, zone: 'plaza' },
    { id: 'rink_rockefeller', x: 18, z: -79, rx: 11.5, rz: 9.0, shape: 'rect', yaw: 0, zone: 'rink' },
    { id: 'plaza_herald', x: -20, z: 115, rx: 18, rz: 18, shape: 'circle', yaw: 0, zone: 'plaza' },
    { id: 'plaza_flatiron', x: 55, z: 205, rx: 15, rz: 15, shape: 'circle', yaw: 0, zone: 'plaza' },
  ];

  // 6. Rollable Sloped Ramps
  const ramps = [
    {
      id: 'ramp_tkts',
      name: 'TKTS Red Steps',
      x: -88,
      z: -62,
      width: 14,
      length: 16,
      yaw: 0,
      heightLow: 0.0,
      heightHigh: 3.4,
      style: 'tkts',
    },
    {
      id: 'ramp_rock_w',
      name: 'Rockefeller West Ramp',
      x: 1.5,
      z: -79,
      width: 7.5,
      length: 10.0,
      yaw: -Math.PI / 2,
      heightLow: -0.95,
      heightHigh: 0.18,
      style: 'rockefeller',
    },
    {
      id: 'ramp_rock_e',
      name: 'Rockefeller East Ramp',
      x: 34.5,
      z: -79,
      width: 7.5,
      length: 10.0,
      yaw: Math.PI / 2,
      heightLow: -0.95,
      heightHigh: 0.18,
      style: 'rockefeller',
    },
    {
      id: 'ramp_bryant_marble',
      name: 'NY Public Library Steps',
      x: 22.5,
      z: 41,
      width: 18,
      length: 9.0,
      yaw: Math.PI / 2,
      heightLow: 0.0,
      heightHigh: 1.65,
      style: 'marble',
    },
  ];

  // 7. Landmark & Hero Buildings
  const buildings = [
    {
      id: 'bld_columbus_monument',
      x: -165,
      z: -185,
      width: 6.4,
      depth: 6.4,
      height: 22,
      yaw: 0,
      shape: 'rect',
      style: 'limestone',
      landmarkType: 'columbusCircle',
      hasBillboard: false,
      hasNeon: false,
      neonColor: 0,
      windowSeed: 11,
    },
    {
      id: 'bld_empire_state',
      x: 94,
      z: 152,
      width: 34,
      depth: 38,
      height: 118,
      yaw: 0,
      shape: 'rect',
      style: 'artdeco',
      landmarkType: 'empireState',
      hasBillboard: false,
      hasNeon: false,
      neonColor: 0xffb347,
      windowSeed: 77,
    },
    // Flatiron Building (south of 23rd St & east of 5th Ave, inside soft void perimeter |z|<=234)
    {
      id: 'bld_flatiron',
      x: 80,
      z: 225,
      width: 18,
      depth: 16,
      height: 68,
      yaw: 0.08,
      shape: 'wedge',
      style: 'limestone',
      landmarkType: 'flatiron',
      hasBillboard: false,
      hasNeon: false,
      neonColor: 0,
      windowSeed: 88,
    },
    {
      id: 'bld_rockefeller_30',
      x: 18,
      z: -136,
      width: 34,
      depth: 26,
      height: 82,
      yaw: 0,
      shape: 'rect',
      style: 'artdeco',
      landmarkType: 'rockefeller',
      hasBillboard: false,
      hasNeon: true,
      neonColor: 0xffd166,
      windowSeed: 30,
    },
    // NY Public Library (cleanly west of 5th Ave with >3.5m clearance)
    {
      id: 'bld_nypl',
      x: 33.5,
      z: 41,
      width: 13,
      depth: 40,
      height: 19,
      yaw: 0,
      shape: 'rect',
      style: 'limestone',
      landmarkType: 'bryantPark',
      hasBillboard: false,
      hasNeon: false,
      neonColor: 0,
      windowSeed: 42,
    },
    {
      id: 'bld_ts_west_1',
      x: -126,
      z: -32,
      width: 22,
      depth: 26,
      height: 48,
      yaw: 0,
      shape: 'rect',
      style: 'glass',
      landmarkType: 'timesSquare',
      hasBillboard: true,
      hasNeon: true,
      neonColor: 0xff5e7e,
      windowSeed: 101,
    },
    // Positioned cleanly west of diagonal Broadway & east of 8th Ave
    {
      id: 'bld_ts_west_2',
      x: -142.5,
      z: -80,
      width: 15,
      depth: 22,
      height: 42,
      yaw: 0,
      shape: 'rect',
      style: 'glass',
      landmarkType: 'timesSquare',
      hasBillboard: true,
      hasNeon: true,
      neonColor: 0x38bdf8,
      windowSeed: 102,
    },
    // Positioned cleanly south of 46th St & east of 7th Ave/Broadway
    {
      id: 'bld_ts_east_1',
      x: -54,
      z: -30,
      width: 22,
      depth: 24,
      height: 54,
      yaw: 0,
      shape: 'rect',
      style: 'glass',
      landmarkType: 'timesSquare',
      hasBillboard: true,
      hasNeon: true,
      neonColor: 0x38bdf8,
      windowSeed: 103,
    },
    {
      id: 'bld_ts_east_2',
      x: -54,
      z: -80,
      width: 20,
      depth: 22,
      height: 44,
      yaw: 0,
      shape: 'rect',
      style: 'glass',
      landmarkType: 'timesSquare',
      hasBillboard: true,
      hasNeon: true,
      neonColor: 0xff9f43,
      windowSeed: 104,
    },
    // Positioned cleanly between 7th Ave & diagonal Broadway, south of 42nd St
    {
      id: 'bld_ts_south',
      x: -73,
      z: 58,
      width: 16,
      depth: 22,
      height: 40,
      yaw: 0,
      shape: 'rect',
      style: 'glass',
      landmarkType: 'timesSquare',
      hasBillboard: true,
      hasNeon: true,
      neonColor: 0xc084fc,
      windowSeed: 105,
    },
  ];

  function canPlaceBuilding(x, z, w, d) {
    const pad = 2.6;
    const hw = w * 0.5;
    const hd = d * 0.5;
    if (z - hd - pad < -191) return false;
    // Empty outer void perimeter (|x| <= 204, |z| <= 234)
    if (x - hw < -204 || x + hw > 204) return false;
    if (z + hd > 234 || z - hd < -234) return false;
    if (Math.hypot(x - CONFIG.ball.startX, z - CONFIG.ball.startZ) < 26) return false;
    if (x + hw + pad > -10 && x - hw - pad < 46 && z + hd + pad > 10 && z - hd - pad < 74) return false;
    if (x + hw + pad > -4 && x - hw - pad < 40 && z + hd + pad > -98 && z - hd - pad < -62) return false;

    // Test center + all 4 corners + all 4 edge midpoints against every non-median road corridor
    const checkPts = [
      [x, z],
      [x - hw, z - hd], [x + hw, z - hd],
      [x + hw, z + hd], [x - hw, z + hd],
      [x, z - hd], [x, z + hd],
      [x - hw, z], [x + hw, z],
    ];
    for (let i = 0; i < roads.length; i++) {
      const road = roads[i];
      if (road.type === 'median') continue;
      const minD = road.halfWidth + pad;
      const minDSq = minD * minD;
      for (let k = 0; k < checkPts.length; k++) {
        if (pointToSegmentDistSq(checkPts[k][0], checkPts[k][1], road.x1, road.z1, road.x2, road.z2) < minDSq) {
          return false;
        }
      }
    }
    const rApprox = Math.hypot(hw, hd) + 2.4;
    for (let i = 0; i < plazas.length; i++) {
      const p = plazas[i];
      if (Math.hypot(x - p.x, z - p.z) < Math.max(p.rx, p.rz) + rApprox) return false;
    }
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (Math.hypot(x - r.x, z - r.z) < Math.max(r.width, r.length) * 0.65 + rApprox) return false;
    }
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (Math.abs(x - b.x) < (w + b.width) * 0.5 + 3.2 && Math.abs(z - b.z) < (d + b.depth) * 0.5 + 3.2) {
        return false;
      }
    }
    return true;
  }

  const blockCols = [
    [-228, -184],
    [-148, -112],
    [-76, -38],
    [-2, 38],
    [74, 122],
    [160, 224],
  ];
  const blockRows = [
    [-170, -120],
    [-92, -68],
    [-42, -16],
    [16, 102],
    [136, 188],
    [220, 248],
  ];

  let bId = 1;
  for (let ri = 0; ri < blockRows.length; ri++) {
    const [zMin, zMax] = blockRows[ri];
    for (let ci = 0; ci < blockCols.length; ci++) {
      const [xMin, xMax] = blockCols[ci];
      const rowSpan = zMax - zMin;
      const colSpan = xMax - xMin;
      const subX = colSpan > 42 ? 2 : 1;
      const subZ = rowSpan > 56 ? 3 : rowSpan > 34 ? 2 : 1;
      for (let sx = 0; sx < subX; sx++) {
        for (let sz = 0; sz < subZ; sz++) {
          const cellW = colSpan / subX;
          const cellD = rowSpan / subZ;
          const cx = xMin + (sx + 0.5) * cellW + rng.range(-2.0, 2.0);
          const cz = zMin + (sz + 0.5) * cellD + rng.range(-2.0, 2.0);
          const w = Math.min(cellW - 4, rng.range(13, 24));
          const d = Math.min(cellD - 4, rng.range(13, 23));
          if (w < 8 || d < 8 || !canPlaceBuilding(cx, cz, w, d)) continue;
          const distToCore = Math.hypot(cx - 10, cz - 10);
          const heightBase = distToCore < 110 ? 34 : 22;
          const hasNeon = rng.next() < 0.34;
          const nearTimesSq = Math.hypot(cx + 88, cz + 35) < 72;
          buildings.push({
            id: `bld_nyc_${bId++}`,
            x: cx,
            z: cz,
            width: w,
            depth: d,
            height: rng.range(heightBase, heightBase + 40),
            yaw: 0,
            shape: 'rect',
            style: rng.pick(BUILDING_STYLES),
            hasBillboard: nearTimesSq && rng.next() < 0.48,
            hasNeon,
            neonColor: hasNeon ? rng.pick(NEON_COLORS) : 0,
            windowSeed: Math.floor(rng.range(1, 9999)),
          });
        }
      }
    }
  }

  function isOnRoad(x, z, extraMargin = 0) {
    for (let i = 0; i < roads.length; i++) {
      const road = roads[i];
      if (road.type === 'median') continue;
      const r = road.halfWidth + extraMargin;
      if (pointToSegmentDistSq(x, z, road.x1, road.z1, road.x2, road.z2) <= r * r) return true;
    }
    return false;
  }

  function isInsideBuilding(x, z, pad = 1.2) {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (pointInRotatedRect(x, z, b.x, b.z, b.width * 0.5 + pad, b.depth * 0.5 + pad, b.yaw || 0)) return true;
    }
    return false;
  }

  function isInsideRink(x, z, pad = 0.5) {
    for (let i = 0; i < plazas.length; i++) {
      const p = plazas[i];
      if (p.zone !== 'rink') continue;
      if (p.shape === 'circle') {
        const dx = (x - p.x) / (p.rx + pad);
        const dz = (z - p.z) / (p.rz + pad);
        if (dx * dx + dz * dz <= 1) return true;
      } else if (pointInRotatedRect(x, z, p.x, p.z, p.rx + pad, p.rz + pad, p.yaw || 0)) {
        return true;
      }
    }
    return false;
  }

  // 8. Scenic Uprootable Winter Pines (~36 trees, leaving wide clear paths south into Midtown!)
  const trees = [];
  let treeId = 1;
  let treeAttempts = 0;
  while (trees.length < 28 && treeAttempts < 240) {
    treeAttempts++;
    const tx = rng.range(-196, 196);
    const tz = rng.range(-230, -195);
    // Keep strictly spotless behind Central Park South spawn camera!
    if (tz < -215 || (tz < -211 && Math.abs(tx) < 48)) continue;
    if (Math.abs(tx) < 16 && tz > -234 && tz < -190) continue;
    if (isInsideRink(tx, tz, 4.5) || isInsideBuilding(tx, tz, 3.5)) continue;
    let close = false;
    for (const t of trees) {
      if (Math.hypot(tx - t.x, tz - t.z) < 11.0) {
        close = true;
        break;
      }
    }
    if (close) continue;
    trees.push({
      id: `tree_cp_${treeId++}`,
      x: tx,
      z: tz,
      scale: rng.range(0.88, 1.42),
      radius: CONFIG.world.treeRadius,
      height: CONFIG.world.treeHeight,
      absorbRadius: CONFIG.world.treeAbsorbRadius,
      bonus: CONFIG.world.treeBonus,
      color: 0x26593a,
      absorbed: false,
    });
  }
  const bpTrees = [
    [-8, 16], [-8, 38], [-8, 60],
    [10, 14], [10, 66], [26, 14], [26, 66],
    [18, 70],
  ];
  for (const [tx, tz] of bpTrees) {
    trees.push({
      id: `tree_bp_${treeId++}`,
      x: tx,
      z: tz,
      scale: rng.range(0.84, 1.15),
      radius: CONFIG.world.treeRadius,
      height: CONFIG.world.treeHeight,
      absorbRadius: CONFIG.world.treeAbsorbRadius,
      bonus: CONFIG.world.treeBonus,
      color: 0x26593a,
      absorbed: false,
    });
  }

  // 9. 140+ Uprootable NYC Streetlamps (strictly inside |x|<=204, |z|<=234)
  const lamps = [];
  let lampId = 1;
  function tryAddLamp(x, z, yaw = 0) {
    if (Math.abs(x) > 204 || Math.abs(z) > 234) return;
    if (isInsideBuilding(x, z, 0.8) || isInsideRink(x, z, 1.2)) return;
    for (let i = 0; i < lamps.length; i++) {
      if (Math.hypot(x - lamps[i].x, z - lamps[i].z) < 9.5) return;
    }
    lamps.push({
      id: `lamp_${lampId++}`,
      x,
      z,
      height: CONFIG.world.lampHeight,
      armLength: CONFIG.world.lampArmLength,
      radius: CONFIG.world.lampRadius,
      absorbRadius: CONFIG.world.lampAbsorbRadius,
      bonus: CONFIG.world.lampBonus,
      color: rng.pick(LAMP_COLORS),
      yaw,
      absorbed: false,
    });
  }

  for (const road of roads) {
    if (road.type === 'median') continue;
    const dx = road.x2 - road.x1;
    const dz = road.z2 - road.z1;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;
    const step = road.type === 'avenue' ? 32 : road.type === 'broadway' ? 34 : 38;
    const offset = road.halfWidth + 1.4;
    for (let d = 16; d < len - 12; d += step) {
      const px = road.x1 + ux * d;
      const pz = road.z1 + uz * d;
      for (const side of [-1, 1]) {
        const lx = px + nx * offset * side;
        const lz = pz + nz * offset * side;
        if (isOnRoad(lx, lz, 0.2)) continue;
        tryAddLamp(lx, lz, Math.atan2(-nx * side, -nz * side));
      }
    }
  }
  // Start Central Park path lamps strictly ahead of spawn camera (z >= -210)
  for (let z = -210; z <= -194; z += 14) {
    tryAddLamp(-9.5, z, Math.PI / 2);
    tryAddLamp(9.5, z, -Math.PI / 2);
  }

  // 10. Black Ice & Salted Slush Patches
  const patches = [
    { id: 'patch_1', type: 'ice', x: -20, z: -155, rx: 5.5, rz: 10.5, yaw: 0 },
    { id: 'patch_2', type: 'ice', x: -95, z: -140, rx: 5.5, rz: 12.0, yaw: 0 },
    { id: 'patch_3', type: 'ice', x: 55, z: -40, rx: 5.0, rz: 11.0, yaw: 0 },
    { id: 'patch_4', type: 'salt', x: -20, z: -128, rx: 4.5, rz: 6.5, yaw: 0 },
    { id: 'patch_5', type: 'salt', x: -88, z: -10, rx: 4.8, rz: 5.8, yaw: 0.2 },
    { id: 'patch_6', type: 'salt', x: 55, z: 75, rx: 5.2, rz: 7.0, yaw: 0 },
    { id: 'patch_7', type: 'ice', x: -45, z: 0, rx: 10.0, rz: 4.8, yaw: 0 },
    { id: 'patch_8', type: 'salt', x: 140, z: 38, rx: 5.5, rz: 8.5, yaw: 0 },
  ];
  let patchId = 9;
  for (let i = 0; i < 36; i++) {
    const road = rng.pick(roads.filter((r) => r.type !== 'median'));
    const t = rng.range(0.08, 0.92);
    const px = road.x1 + (road.x2 - road.x1) * t + rng.range(-road.halfWidth * 0.4, road.halfWidth * 0.4);
    const pz = road.z1 + (road.z2 - road.z1) * t + rng.range(-road.halfWidth * 0.4, road.halfWidth * 0.4);
    if (Math.hypot(px - CONFIG.ball.startX, pz - CONFIG.ball.startZ) < 22) continue;
    patches.push({
      id: `patch_${patchId++}`,
      type: rng.next() < 0.48 ? 'ice' : 'salt',
      x: px,
      z: pz,
      rx: rng.range(2.8, 5.2),
      rz: rng.range(3.8, 7.2),
      yaw: Math.atan2(road.x2 - road.x1, road.z2 - road.z1),
    });
  }

  // 11. Subtle Sidewalk Steam Grates tucked cleanly OFF all roads, ramps & spawn!
  function isOnAnyRampLocal(x, z, pad = 1.8) {
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (pointInRotatedRect(x, z, r.x, r.z, r.width * 0.5 + pad, r.length * 0.5 + pad, r.yaw || 0)) return true;
    }
    return false;
  }
  const steamVents = [];
  let steamId = 1;
  const sideVentSpecs = [
    ['ave_6', -1, 0.32],
    ['ave_6', 1, 0.74],
    ['ave_7', -1, 0.28],
    ['ave_7', 1, 0.68],
    ['ave_5', -1, 0.24],
    ['ave_5', 1, 0.62],
    ['ave_park', -1, 0.45],
    ['ave_park', 1, 0.80],
    ['ave_8', 1, 0.36],
    ['ave_8', -1, 0.72],
  ];
  for (const [rid, side, t] of sideVentSpecs) {
    if (steamVents.length >= 8) break;
    const road = roads.find((r) => r.id === rid);
    if (!road) continue;
    const vx = road.x1 + (road.x2 - road.x1) * t + side * (road.halfWidth + 2.0);
    const vz = road.z1 + (road.z2 - road.z1) * t;
    if (Math.hypot(vx - CONFIG.ball.startX, vz - CONFIG.ball.startZ) <= 28) continue;
    if (isOnRoad(vx, vz, 0.4)) continue;
    if (isInsideBuilding(vx, vz, 1.3)) continue;
    if (isOnAnyRampLocal(vx, vz, 2.5)) continue;
    if (isInsideRink(vx, vz, 1.5)) continue;
    steamVents.push({ id: `steam_${steamId++}`, x: vx, z: vz, radius: rng.range(0.85, 1.05) });
  }
  let steamAttempts = 0;
  while (steamVents.length < 8 && steamAttempts < 120) {
    steamAttempts++;
    const road = rng.pick(roads.filter((r) => r.type === 'avenue'));
    const t = rng.range(0.12, 0.90);
    const side = rng.next() < 0.5 ? -1 : 1;
    const vx = road.x1 + (road.x2 - road.x1) * t + side * (road.halfWidth + 2.0);
    const vz = road.z1 + (road.z2 - road.z1) * t;
    if (Math.hypot(vx - CONFIG.ball.startX, vz - CONFIG.ball.startZ) <= 28) continue;
    if (isOnRoad(vx, vz, 0.4) || isInsideBuilding(vx, vz, 1.3) || isOnAnyRampLocal(vx, vz, 2.5) || isInsideRink(vx, vz, 1.5)) continue;
    steamVents.push({ id: `steam_${steamId++}`, x: vx, z: vz, radius: rng.range(0.85, 1.05) });
  }

  // 12. Build 4-way Traffic Lights (incl. Times Square 7th/42nd, 8th/50th/46th, Park/50th/46th!)
  const trafficLightCoords = [
    ['tl_6_50', -20, -105, 0],
    ['tl_6_42', -20, 0, 5.2],
    ['tl_6_34', -20, 120, 10.4],
    ['tl_7_50', -95, -105, 3.1],
    ['tl_7_46', -95, -55, 8.7],
    ['tl_7_42', -95, 0, 1.4],
    ['tl_7_34', -95, 120, 13.2],
    ['tl_5_50', 55, -105, 6.4],
    ['tl_5_42', 55, 0, 1.8],
    ['tl_5_34', 55, 120, 11.7],
    ['tl_5_23', 55, 205, 4.5],
    ['tl_park_50', 140, -105, 4.0],
    ['tl_park_46', 140, -55, 12.2],
    ['tl_park_42', 140, 0, 7.6],
    ['tl_park_34', 140, 120, 15.1],
    ['tl_8_50', -165, -105, 6.8],
    ['tl_8_46', -165, -55, 2.9],
    ['tl_8_42', -165, 0, 9.5],
    ['tl_8_34', -165, 120, 2.2],
  ];
  const cycleTotal =
    (CONFIG.traffic.greenDuration + CONFIG.traffic.yellowDuration + CONFIG.traffic.allRedDuration) * 2;
  const trafficLights = trafficLightCoords.map(([id, x, z, phase]) => ({
    id,
    x,
    z,
    phase: phase % cycleTotal,
    nsState: 'green',
    ewState: 'red',
    timer: CONFIG.traffic.greenDuration,
    radius: 0.28,
    height: 5.4,
    absorbRadius: 2.55,
    bonus: 0.28,
    color: 0x334155,
    absorbed: false,
  }));

  const rawRoutes = [
    // Right-hand non-overlapping lanes; clears Columbus Circle monument, ramp_tkts, & ave_park_median!
    // 1. Midtown core loop (6th Ave S -> 34th St W -> 7th Ave N -> 50th St E): 6 vehicles
    {
      id: 'route_midtown_loop',
      waypoints: [
        { x: -24, z: -101 },
        { x: -24, z: 116 },
        { x: -99, z: 116 },
        { x: -99, z: -101 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.05 },
        { type: 'sedan', offset: 0.22 },
        { type: 'taxi', offset: 0.39 },
        { type: 'plow', offset: 0.56 },
        { type: 'taxi', offset: 0.72 },
        { type: 'taxi', offset: 0.89 },
      ],
    },
    // 2. East Side loop (5th Ave S -> 23rd St E -> Park Ave N -> 59th St W): 6 vehicles
    {
      id: 'route_east_loop',
      waypoints: [
        { x: 50, z: -181 },
        { x: 50, z: 201 },
        { x: 147, z: 201 },
        { x: 147, z: -181 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.04 },
        { type: 'sedan', offset: 0.20 },
        { type: 'plow', offset: 0.36 },
        { type: 'taxi', offset: 0.53 },
        { type: 'taxi', offset: 0.70 },
        { type: 'taxi', offset: 0.86 },
      ],
    },
    // 3. Broadway diagonal loop (Broadway SE -> 42nd St W -> 8th Ave N -> 50th St E): 5 vehicles
    {
      id: 'route_broadway_loop',
      waypoints: [
        { x: -120, z: -101 },
        { x: -72, z: -4 },
        { x: -169, z: -4 },
        { x: -169, z: -101 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.08 },
        { type: 'sedan', offset: 0.28 },
        { type: 'taxi', offset: 0.48 },
        { type: 'plow', offset: 0.68 },
        { type: 'taxi', offset: 0.88 },
      ],
    },
    // 4. Crosstown 42nd/50th East-West loop (clears ramp_tkts & ave_park_median!): 5 vehicles
    {
      id: 'route_crosstown_42',
      waypoints: [
        { x: -160, z: 5 },
        { x: 133, z: 5 },
        { x: 133, z: -109 },
        { x: -160, z: -109 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.06 },
        { type: 'taxi', offset: 0.26 },
        { type: 'sedan', offset: 0.46 },
        { type: 'taxi', offset: 0.66 },
        { type: 'plow', offset: 0.86 },
      ],
    },
    // 5. Upper Midtown loop (8th Ave S -> 46th St E -> 5th Ave N -> 59th St W): 5 vehicles
    {
      id: 'route_upper_midtown',
      waypoints: [
        { x: -156, z: -189 },
        { x: -156, z: -105 },
        { x: -156, z: -49 },
        { x: 60, z: -49 },
        { x: 60, z: -189 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.07 },
        { type: 'taxi', offset: 0.27 },
        { type: 'sedan', offset: 0.47 },
        { type: 'taxi', offset: 0.67 },
        { type: 'taxi', offset: 0.87 },
      ],
    },
    // 6. Downtown Herald-Flatiron loop (6th Ave S -> 23rd St E -> 5th Ave N -> 34th St W): 5 vehicles
    {
      id: 'route_downtown_loop',
      waypoints: [
        { x: -15, z: 124 },
        { x: -15, z: 209 },
        { x: 60, z: 209 },
        { x: 60, z: 124 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.10 },
        { type: 'sedan', offset: 0.30 },
        { type: 'taxi', offset: 0.50 },
        { type: 'plow', offset: 0.70 },
        { type: 'taxi', offset: 0.90 },
      ],
    },
    // 7. South-Midtown Crosstown loop (8th Ave S -> 23rd St E -> Park Ave N -> 34th St W): 4 vehicles
    {
      id: 'route_grand_perimeter',
      waypoints: [
        { x: -170, z: 124 },
        { x: -170, z: 209 },
        { x: 133, z: 209 },
        { x: 133, z: 124 },
      ],
      vehicles: [
        { type: 'taxi', offset: 0.12 },
        { type: 'taxi', offset: 0.37 },
        { type: 'plow', offset: 0.62 },
        { type: 'taxi', offset: 0.87 },
      ],
    },
  ];

  const trafficRoutes = rawRoutes.map((r) => {
    const filleted = buildFilletedRoute(r.waypoints);
    return {
      id: r.id,
      waypoints: filleted.pts,
      rawWaypoints: r.waypoints,
      segLengths: filleted.segLengths,
      cumDist: filleted.cumDist,
      totalLength: filleted.totalLength,
      vehicles: r.vehicles,
    };
  });

  const broadwayRoads = roads.filter((r) => r.type === 'broadway');
  const crosstownZs = [-185, -105, -55, 0, 120, 205];

  function distToAnyTrafficRoute(x, z) {
    let minSq = Infinity;
    for (let ri = 0; ri < trafficRoutes.length; ri++) {
      const pts = trafficRoutes[ri].waypoints;
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        const dSq = pointToSegmentDistSq(x, z, a.x, a.z, b.x, b.z);
        if (dSq < minSq) minSq = dSq;
      }
    }
    return Math.sqrt(minSq);
  }

  function distToBroadway(x, z) {
    let minSq = Infinity;
    for (let i = 0; i < broadwayRoads.length; i++) {
      const r = broadwayRoads[i];
      const dSq = pointToSegmentDistSq(x, z, r.x1, r.z1, r.x2, r.z2);
      if (dSq < minSq) minSq = dSq;
    }
    return Math.sqrt(minSq);
  }

  function isInsideAnyPlazaOrRamp(x, z, pad = 1.5) {
    for (let i = 0; i < plazas.length; i++) {
      const p = plazas[i];
      if (Math.hypot(x - p.x, z - p.z) < Math.max(p.rx, p.rz) + pad) return true;
    }
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (pointInRotatedRect(x, z, r.x, r.z, r.width * 0.5 + pad, r.length * 0.5 + pad, r.yaw || 0)) return true;
    }
    return false;
  }

  function isInsideAnyPark(x, z, pad = 1.0) {
    for (let i = 0; i < parks.length; i++) {
      const p = parks[i];
      if (x >= p.minX - pad && x <= p.maxX + pad && z >= p.minZ - pad && z <= p.maxZ + pad) return true;
    }
    return false;
  }

  function overlapsExistingProp(x, z, radius, minGap = 0.72) {
    for (let i = 0; i < props.length; i++) {
      const o = props[i];
      const minD = radius + o.radius + minGap;
      const dx = x - o.x;
      const dz = z - o.z;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    return false;
  }

  // 13. Realistic Tasty Planet Lite trash clusters + curb-parked snow cars + street furniture
  const props = [];
  let propId = 1;
  function addProp(kind, x, z, yaw = rng.range(0, Math.PI * 2), colorOverride = null) {
    const spec = CONFIG.propTypes[kind];
    props.push({
      id: `prop_${propId++}`,
      kind,
      x,
      z,
      radius: spec.radius,
      height: spec.height,
      absorbRadius: spec.absorbRadius,
      bonus: spec.bonus,
      color: colorOverride ?? spec.color,
      yaw,
      absorbed: false,
    });
  }

  // 7 Discovery Statues placed at iconic Midtown & Central Park spots — including 3 colossal monuments!
  const statues = [
    { id: 'statue_mouse', name: 'Tượng Chú Chuột Đồng Nhỏ', kind: 'mouse', sizeClass: 'small', radius: 0.55, height: 1.5, absorbRadius: 0.95, x: 14, z: -198, discovered: false, absorbed: false },
    { id: 'statue_nutcracker', name: 'Tượng Lính Chì Khổng Lồ', kind: 'nutcracker_statue', sizeClass: 'medium', radius: 0.95, height: 3.1, absorbRadius: 1.75, x: 25.8, z: 41, discovered: false, absorbed: false },
    { id: 'statue_angel', name: 'Tượng Thiên Thần Đêm Đông', kind: 'angel', sizeClass: 'medium', radius: 1.15, height: 4.0, absorbRadius: 2.30, x: 18, z: -70.5, discovered: false, absorbed: false },
    { id: 'statue_reindeer', name: 'Tượng Tuần Lộc Vàng', kind: 'reindeer_statue', sizeClass: 'large', radius: 1.45, height: 4.6, absorbRadius: 2.95, x: -20, z: 115, discovered: false, absorbed: false },
    { id: 'statue_liberty', name: 'Tượng Nữ Thần Tự Do Khổng Lồ', kind: 'liberty', sizeClass: 'colossal', radius: 2.2, height: 11.2, absorbRadius: 3.90, x: -88, z: -68.5, discovered: false, absorbed: false },
    { id: 'statue_atlas', name: 'Tượng Atlas Quả Cầu Tuyết Khổng Lồ', kind: 'atlas', sizeClass: 'colossal', radius: 2.5, height: 12.6, absorbRadius: 4.50, x: 63, z: 206, discovered: false, absorbed: false },
    { id: 'statue_snowman_king', name: 'Vua Người Tuyết Khổng Lồ', kind: 'snowman_king', sizeClass: 'colossal', radius: 2.8, height: 14.5, absorbRadius: 5.00, x: -96, z: -202, discovered: false, absorbed: false },
  ];

  function isNearStatue(x, z, pad = 1.6) {
    for (let i = 0; i < statues.length; i++) {
      const st = statues[i];
      if (Math.hypot(x - st.x, z - st.z) < st.radius + pad) return true;
    }
    return false;
  }

  function isNearRockefellerTree(x, z, minR = 7.4) {
    return Math.hypot(x - 18, z + 94) < minR;
  }

  function tryAddCuratedProp(kind, x, z, minGap = 2.0, colorOverride = null) {
    const spec = CONFIG.propTypes[kind];
    if (Math.abs(x) > 202 || Math.abs(z) > 232) return false;
    // Keep behind Central Park South spawn camera completely spotless!
    if (z < -215 || (z < -211 && Math.abs(x) < 48)) return false;
    if (isOnRoad(x, z, 0.5)) return false;
    if (isOnAnyRampLocal(x, z, 1.5)) return false;
    if (isNearRockefellerTree(x, z, 7.4)) return false;
    if (isNearStatue(x, z, spec.radius + 1.8)) return false;
    if (isInsideBuilding(x, z, spec.radius + 0.6) || isInsideRink(x, z, 0.8)) return false;
    if (overlapsExistingProp(x, z, spec.radius, Math.max(2.0, minGap))) return false;
    addProp(kind, x, z, rng.range(0, Math.PI * 2), colorOverride);
    return true;
  }

  // Festive leading trail straight SOUTH from spawn (z = -207 -> -152.5) toward Midtown & Empire State!
  const starterHoliday = [
    ['gift', 0.2, -207.0, 0xdc2626], ['candycane', -0.4, -204.5, 0xef4444], ['star_orn', 0.5, -202.0, 0xfde047],
    ['bauble', -0.3, -199.5, 0xfbbf24], ['bell', 0.4, -197.0, 0xf59e0b], ['gingerbread', -0.5, -194.6, 0xb45309],
    // Note: keep z in [-194..-176] off st_59 (z=-185 ± 8.8 = [-193.8..-176.2])!
    ['present_stack', -0.4, -173.5, 0x2563eb], ['nutcracker', 1.4, -170.0, 0xdc2626], ['lantern', -1.2, -166.5, 0xfbbf24],
    ['gift', 0.4, -163.0, 0xdc2626], ['candycane', -0.5, -159.5, 0xef4444], ['star_orn', 0.3, -156.0, 0xfde047],
    ['biggift', -0.3, -152.5, 0x9333ea],
    // Airy side gift accents framing the park path ahead (minGap >= 2.0m)
    ['gift', -3.6, -204.8, 0x2563eb],
    ['nutcracker', 3.4, -200.5, 0xdc2626],
    ['snowman', -3.6, -198.2, 0xf8fafc],
    ['xmas_tree', 6.5, -196.0, 0x166534], ['xmas_tree', -6.8, -195.0, 0x166534],
    ['mailbox', 12.2, -174.0, 0x1d4e89], ['hotdogcart', -4.8, -172.0, 0xe63946],
    ['newsstand', -72.0, -28.0, 0x1f5c43], ['hotdogcart', 12.0, 18.0, 0xe63946],
    ['newsstand', 40.5, 88.0, 0x1f5c43],
  ];
  for (const [k, x, z, col] of starterHoliday) {
    if (k === 'newsstand' || k === 'hotdogcart' || k === 'mailbox') {
      tryAddCuratedProp(k, x, z, 2.0, col);
    } else {
      addProp(k, x, z, rng.range(0, Math.PI * 2), col);
    }
  }

  // Curated Christmas Eve sidewalk/park clusters (even distribution, minGap >= 2.0m, ZERO trash!)
  const clusterSpots = [
    [-18, -200], [32, -200], [-36, -200],
    [-42, -170], [28, -170], [-74, -170], [78, -170],
    [-38, -128], [-3, -128], [40, -128], [74, -128],
    [-38, -72], [-3, -72], [40, -72], [74, -72],
    [-114, -20], [-38, 24], [-3, 24],
    [40, 74], [74, 74], [40, 148], [74, 148],
    [-38, 148], [-3, 148], [122, -35], [158, -35],
  ];
  const holidayLitter = ['gift', 'candycane', 'bauble', 'star_orn', 'bell', 'gingerbread', 'biggift', 'wreath', 'nutcracker', 'present_stack', 'lantern'];
  const giftPalette = [0xdc2626, 0x059669, 0x2563eb, 0xf59e0b, 0x9333ea];
  for (let ci = 0; ci < clusterSpots.length; ci++) {
    const [cx, cz] = clusterSpots[ci];
    if (isInsideBuilding(cx, cz, 1.5)) continue;
    const centerKind = ci % 3 === 0 ? 'snowman' : ci % 3 === 1 ? 'xmas_tree' : 'present_stack';
    tryAddCuratedProp(centerKind, cx, cz, 2.2, centerKind === 'present_stack' ? giftPalette[ci % giftPalette.length] : null);
    const pieceCount = 2 + (ci % 2);
    for (let p = 0; p < pieceCount; p++) {
      const ang = (p / pieceCount) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const dist = rng.range(3.2, 4.2);
      const k = rng.pick(holidayLitter);
      const col = (k === 'gift' || k === 'biggift' || k === 'bauble' || k === 'present_stack') ? rng.pick(giftPalette) : null;
      tryAddCuratedProp(k, cx + Math.cos(ang) * dist, cz + Math.sin(ang) * dist, 2.1, col);
    }
  }

  // Tier 5 winter market kiosks (cleanly off ALL roads & avenues!)
  const kioskSpots = [
    [4, 22], [18, 22], [4, 54], [18, 54],
    [6, -65], [30, -65], [-4, 96],
  ];
  for (const [kx, kz] of kioskSpots) tryAddCuratedProp('kiosk', kx, kz, 2.2);

  // Tier 5 giant holiday ornaments (cleanly off roads, ramps, behind spawn & Rockefeller Tree!)
  const ornamentSpots = [
    [4, -89], [32, -89], [-146, -162], [72, 188],
  ];
  for (let i = 0; i < ornamentSpots.length; i++) {
    tryAddCuratedProp('ornament', ornamentSpots[i][0], ornamentSpots[i][1], 2.2, ORNAMENT_COLORS[i % ORNAMENT_COLORS.length]);
  }

  // Well-spaced Midtown feeding accents across core plazas (minGap >= 2.1m)
  const midtownFeedingZones = [
    // Times Square
    { x: -110, z: -48, kind: 'nutcracker', n: 3, r: 3.4 },
    { x: -69, z: -48, kind: 'lantern', n: 3, r: 3.4 },
    { x: -108, z: -18, kind: 'present_stack', n: 3, r: 3.6 },
    // Rockefeller Promenade
    { x: -4, z: -120, kind: 'nutcracker', n: 3, r: 3.4 },
    { x: 40, z: -120, kind: 'lantern', n: 3, r: 3.4 },
    { x: 36, z: -64, kind: 'present_stack', n: 3, r: 3.5 },
    // Bryant Park Winter Village
    { x: 2, z: 36, kind: 'snowman', n: 2, r: 3.6 },
    { x: 14, z: 36, kind: 'xmas_tree', n: 2, r: 3.8 },
    { x: 12, z: 62, kind: 'biggift', n: 3, r: 3.5 },
    // Herald Square
    { x: -38, z: 100, kind: 'lantern', n: 3, r: 3.4 },
    { x: -4, z: 138, kind: 'snowman', n: 2, r: 3.6 },
    // Empire State & Flatiron
    { x: 74, z: 138, kind: 'present_stack', n: 3, r: 3.5 },
    { x: 74, z: 170, kind: 'nutcracker', n: 3, r: 3.4 },
    { x: 120, z: 156, kind: 'snowman', n: 2, r: 3.6 },
    { x: 72, z: 192, kind: 'biggift', n: 2, r: 3.5 },
  ];
  for (let zi = 0; zi < midtownFeedingZones.length; zi++) {
    const zf = midtownFeedingZones[zi];
    for (let k = 0; k < zf.n; k++) {
      const ang = (k / zf.n) * Math.PI * 2 + zi * 0.35;
      const fx = zf.x + Math.cos(ang) * zf.r;
      const fz = zf.z + Math.sin(ang) * zf.r;
      const col = (zf.kind === 'biggift' || zf.kind === 'present_stack' || zf.kind === 'gift') ? giftPalette[(zi + k) % giftPalette.length] : null;
      tryAddCuratedProp(zf.kind, fx, fz, 2.1, col);
    }
  }

  // Tier 4 parked winter cars STRICTLY parallel-parked tight against outer avenue curbs
  const aveXs = [-165, -95, -20, 55, 140];
  for (const ax of aveXs) {
    const hw = roads.find((r) => r.x1 === ax && r.type === 'avenue')?.halfWidth ?? 11;
    for (let z = -156; z <= 224; z += 48) {
      for (const side of [-1, 1]) {
        if (rng.next() > 0.38) continue;
        const px = ax + side * (hw - 1.25);
        const pz = z + rng.range(-3.0, 3.0);
        if (Math.abs(px) > 202 || Math.abs(pz) > 228) continue;
        if (crosstownZs.some((sz) => Math.abs(pz - sz) <= 20)) continue;
        if (distToBroadway(px, pz) <= 18) continue;
        if (isInsideAnyPlazaOrRamp(px, pz, 2.0) || isInsideAnyPark(px, pz, 2.0)) continue;
        if (isInsideBuilding(px, pz, 2.0)) continue;
        if (isNearStatue(px, pz, 3.0)) continue;
        if (distToAnyTrafficRoute(px, pz) <= 3.8) continue;
        if (overlapsExistingProp(px, pz, CONFIG.propTypes.parkedcar.radius, 2.4)) continue;
        addProp('parkedcar', px, pz, side > 0 ? 0 : Math.PI, rng.pick(PARKED_CAR_COLORS));
      }
    }
  }

  // Evenly distributed Midtown Christmas props up to ~360 total — minGap >= 2.0m, 0 trash, 0 on-road, 0 behind spawn!
  const sidewalkPropPool = [
    'gift', 'gift', 'gift',
    'candycane', 'candycane', 'bauble', 'bauble', 'star_orn', 'star_orn',
    'bell', 'bell', 'gingerbread', 'gingerbread',
    'biggift', 'biggift', 'wreath', 'wreath', 'nutcracker', 'nutcracker', 'present_stack', 'present_stack',
    'lantern', 'lantern', 'snowman', 'snowman', 'xmas_tree',
    'cone', 'bollard', 'hydrant', 'mailbox', 'bench', 'hotdogcart', 'newsstand',
  ];

  let attempts = 0;
  while (props.length < 360 && attempts < 14000) {
    attempts++;
    const kind = rng.pick(sidewalkPropPool);
    const spec = CONFIG.propTypes[kind];
    let px;
    let pz;

    const placeChoice = rng.next();
    if (placeChoice < 0.72) {
      const road = rng.pick(roads.filter((r) => r.type !== 'median'));
      const t = rng.range(0.04, 0.96);
      const dx = road.x2 - road.x1;
      const dz = road.z2 - road.z1;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const side = rng.next() < 0.5 ? -1 : 1;
      const offset = rng.range(road.halfWidth + 0.95, road.halfWidth + 4.2) * side;
      px = road.x1 + dx * t + nx * offset;
      pz = road.z1 + dz * t + nz * offset;
      if (isOnRoad(px, pz, 0.5)) continue;
    } else if (placeChoice < 0.88) {
      if (rng.next() < 0.48) {
        px = rng.range(-180, 180);
        pz = rng.range(-210, -193);
      } else {
        px = rng.range(-5, 25);
        pz = rng.range(15, 67);
      }
    } else {
      const plaza = rng.pick(plazas.filter((p) => p.zone === 'plaza'));
      const ang = rng.range(0, Math.PI * 2);
      const r = rng.range(4.5, Math.max(plaza.rx, plaza.rz) * 0.92);
      px = plaza.x + Math.cos(ang) * r;
      pz = plaza.z + Math.sin(ang) * r;
      if (isOnRoad(px, pz, 0.4)) continue;
    }

    if (Math.abs(px) > 202 || Math.abs(pz) > 232) continue;
    if (pz < -215 || (pz < -211 && Math.abs(px) < 48)) continue;
    if (Math.hypot(px - CONFIG.ball.startX, pz - CONFIG.ball.startZ) < 3.0) continue;
    if (isOnRoad(px, pz, 0.5)) continue;
    if (isOnAnyRampLocal(px, pz, 1.5)) continue;
    if (isNearRockefellerTree(px, pz, 7.4)) continue;
    if (isNearStatue(px, pz, spec.radius + 1.8)) continue;
    if (isInsideBuilding(px, pz, spec.radius + 0.7) || isInsideRink(px, pz, 0.8)) continue;
    if (distToAnyTrafficRoute(px, pz) < 3.0) continue;
    if (overlapsExistingProp(px, pz, spec.radius, 2.15)) continue;
    const col = (kind === 'gift' || kind === 'biggift' || kind === 'bauble' || kind === 'present_stack') ? rng.pick(giftPalette) : null;
    addProp(kind, px, pz, rng.range(0, Math.PI * 2), col);
  }

  // Precompute fast AABBs for roads, plazas, and ramps
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const pad = r.halfWidth + CONFIG.world.curbTransitionWidth + 0.5;
    r._minX = Math.min(r.x1, r.x2) - pad;
    r._maxX = Math.max(r.x1, r.x2) + pad;
    r._minZ = Math.min(r.z1, r.z2) - pad;
    r._maxZ = Math.max(r.z1, r.z2) + pad;
  }
  for (let i = 0; i < plazas.length; i++) {
    const p = plazas[i];
    const pad = Math.max(p.rx, p.rz) + 0.5;
    p._minX = p.x - pad;
    p._maxX = p.x + pad;
    p._minZ = p.z - pad;
    p._maxZ = p.z + pad;
  }
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const pad = Math.hypot(r.width * 0.5, r.length * 0.5) + 0.5;
    r._minX = r.x - pad;
    r._maxX = r.x + pad;
    r._minZ = r.z - pad;
    r._maxZ = r.z + pad;
  }

  const template = {
    bounds,
    roads,
    districts,
    landmarks,
    parks,
    plazas,
    ramps,
    trees,
    buildings,
    lamps,
    patches,
    steamVents,
    props,
    trafficLights,
    statues,
    trafficRoutes,
  };
  MAP_TEMPLATE_CACHE.set(seed, template);
  return cloneMapFromTemplate(template);
}
