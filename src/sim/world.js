// Frostpaw Roll v3 — Open-World Midtown Manhattan NYC World + O(1) Spatial Hash Grid
// Features: uprootable trees & lamps, filleted curved traffic routes with turn signals,
// and alternating 4-way NS/EW traffic lights that vehicles actually stop for.

import { CONFIG } from './config.js';
import { buildNYCMap, isPointInsideAnyBuilding, pointToSegmentDistSq } from './nycMap.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function clampAngleDelta(from, to, maxStep) {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > maxStep) diff = maxStep;
  else if (diff < -maxStep) diff = -maxStep;
  return from + diff;
}

export function districtProfile(indexOrName = 0) {
  return {
    name: typeof indexOrName === 'string' ? indexOrName : 'Midtown Manhattan',
    roadHalfWidth: 11.0,
    sidewalkWidth: 4.5,
    trafficLanes: 2,
    slopeAmp: 0.04,
  };
}

class SpatialGrid {
  constructor(cellSize = 24) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this._stamp = 1;
  }

  _key(cx, cz) {
    return ((cx + 1024) << 12) | (cz + 1024);
  }

  insertPoint(item, x, z, pad = 0) {
    const cs = this.cellSize;
    const minCx = Math.floor((x - pad) / cs);
    const maxCx = Math.floor((x + pad) / cs);
    const minCz = Math.floor((z - pad) / cs);
    const maxCz = Math.floor((z + pad) / cs);
    const entry = { item, stamp: 0 };
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this._key(cx, cz);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(entry);
      }
    }
  }

  query(x, z, radius) {
    const cs = this.cellSize;
    const minCx = Math.floor((x - radius) / cs);
    const maxCx = Math.floor((x + radius) / cs);
    const minCz = Math.floor((z - radius) / cs);
    const maxCz = Math.floor((z + radius) / cs);
    const out = [];
    const stamp = ++this._stamp;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.cells.get(this._key(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          if (entry.stamp !== stamp) {
            entry.stamp = stamp;
            out.push(entry.item);
          }
        }
      }
    }
    return out;
  }
}

function updateLightFromPhase(tl) {
  const g = CONFIG.traffic.greenDuration;
  const y = CONFIG.traffic.yellowDuration;
  const r = CONFIG.traffic.allRedDuration;
  const t1 = g;
  const t2 = t1 + y;
  const t3 = t2 + r;
  const t4 = t3 + g;
  const t5 = t4 + y;
  const total = t5 + r;
  const p = ((tl.phase % total) + total) % total;

  if (p < t1) {
    tl.nsState = 'green';
    tl.ewState = 'red';
    tl.timer = t1 - p;
  } else if (p < t2) {
    tl.nsState = 'yellow';
    tl.ewState = 'red';
    tl.timer = t2 - p;
  } else if (p < t3) {
    tl.nsState = 'red';
    tl.ewState = 'red';
    tl.timer = t3 - p;
  } else if (p < t4) {
    tl.nsState = 'red';
    tl.ewState = 'green';
    tl.timer = t4 - p;
  } else if (p < t5) {
    tl.nsState = 'red';
    tl.ewState = 'yellow';
    tl.timer = t5 - p;
  } else {
    tl.nsState = 'red';
    tl.ewState = 'red';
    tl.timer = total - p;
  }
}

export class NYCWorld {
  constructor(seed = CONFIG.world.baseSeed) {
    this.seed = seed;
    this.curbHeight = CONFIG.world.curbHeight;
    this.mapData = buildNYCMap(seed);
    this.bounds = this.mapData.bounds;
    this.chunkLength = CONFIG.world.chunkLength;
    this.chunks = new Map();
    this.trafficLights = this.mapData.trafficLights;
    for (let i = 0; i < this.trafficLights.length; i++) {
      updateLightFromPhase(this.trafficLights[i]);
    }

    const cs = CONFIG.world.spatialCellSize;
    this._lampGrid = new SpatialGrid(cs);
    this._treeGrid = new SpatialGrid(cs);
    this._propGrid = new SpatialGrid(cs);
    this._buildingGrid = new SpatialGrid(cs);
    this._patchGrid = new SpatialGrid(cs);
    this._steamGrid = new SpatialGrid(cs);

    this._indexSpatialData();
    this._initTraffic();
  }

  _indexSpatialData() {
    for (const lamp of this.mapData.lamps) {
      this._lampGrid.insertPoint(lamp, lamp.x, lamp.z, lamp.radius + 0.5);
    }
    for (const tree of this.mapData.trees) {
      this._treeGrid.insertPoint(tree, tree.x, tree.z, tree.radius + 0.5);
    }
    for (const prop of this.mapData.props) {
      this._propGrid.insertPoint(prop, prop.x, prop.z, prop.radius + 0.5);
    }
    for (const b of this.mapData.buildings) {
      const r = Math.hypot(b.width * 0.5, b.depth * 0.5) + 1.0;
      this._buildingGrid.insertPoint(b, b.x, b.z, r);
    }
    for (const p of this.mapData.patches) {
      const r = Math.max(p.rx, p.rz) + 0.5;
      this._patchGrid.insertPoint(p, p.x, p.z, r);
    }
    for (const v of this.mapData.steamVents) {
      this._steamGrid.insertPoint(v, v.x, v.z, v.radius + 0.5);
    }
  }

  _initTraffic() {
    this.vehicles = [];
    this._routeStates = [];
    let vid = 1;

    for (const route of this.mapData.trafficRoutes) {
      const pts = route.waypoints;
      const segLengths = route.segLengths;
      const totalLength = route.totalLength;

      for (const spec of route.vehicles) {
        const cfg = CONFIG.vehicleTypes[spec.type];
        const isHeavy = spec.type === 'plow' || spec.type === 'truck' || spec.type === 'holiday_truck';
        const cruiseSpeed = isHeavy
          ? cfg.speedMin + ((vid * 0.618) % 1) * (cfg.speedMax - cfg.speedMin) * 0.75
          : cfg.speedMin + ((vid * 1.73) % 1) * (cfg.speedMax - cfg.speedMin);
        const s = (spec.offset % 1) * totalLength;
        const pos = this._sampleRoute(route, s);

        const vehicle = {
          id: `veh_${vid++}`,
          type: spec.type,
          x: pos.x,
          z: pos.z,
          vx: pos.dx * cruiseSpeed,
          vz: pos.dz * cruiseSpeed,
          yaw: Math.atan2(pos.dx, pos.dz),
          halfWidth: cfg.halfWidth,
          halfLength: cfg.halfLength,
          height: cfg.height,
          absorbRadius: cfg.absorbRadius,
          bonus: cfg.bonus,
          color: cfg.colors[vid % cfg.colors.length],
          turnSignal: pos.turnSignal,
          braking: false,
          fleeing: false,
          reversing: false,
          absorbed: false,
          _respawnTimer: 0,
        };
        this.vehicles.push(vehicle);
        this._routeStates.push({
          vehicle,
          route,
          distance: s,
          cruiseSpeed,
          currentSpeed: cruiseSpeed,
        });
      }
    }
  }

  _findUpcomingTurnSignal(route, startIdx, distIntoSeg) {
    const pts = route.waypoints;
    const n = pts.length;
    const segLengths = route.segLengths;
    const lookahead = CONFIG.traffic.turnSignalDistance;

    // If currently inside a curved corner, signal that corner's direction!
    const currPt = pts[startIdx];
    const nextPt = pts[(startIdx + 1) % n];
    if (currPt.isCurve && currPt.turnDir) {
      return { inTurn: true, turnSignal: currPt.turnDir };
    }
    if (nextPt.isCurve && nextPt.turnDir && (segLengths[startIdx] - distIntoSeg) <= lookahead) {
      return { inTurn: false, turnSignal: nextPt.turnDir };
    }

    let walked = segLengths[startIdx] - distIntoSeg;
    for (let step = 1; step < n && walked <= lookahead; step++) {
      const idx = (startIdx + step) % n;
      if (pts[idx].isCurve && pts[idx].turnDir) {
        return { inTurn: false, turnSignal: pts[idx].turnDir };
      }
      walked += segLengths[idx];
    }
    return { inTurn: false, turnSignal: null };
  }

  _sampleRoute(route, dist) {
    const pts = route.waypoints;
    const segLengths = route.segLengths;
    const totalLength = route.totalLength;
    let d = ((dist % totalLength) + totalLength) % totalLength;

    for (let i = 0; i < pts.length; i++) {
      const segLen = segLengths[i];
      if (d <= segLen || i === pts.length - 1) {
        const t = segLen > 1e-6 ? d / segLen : 0;
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const dx = segLen > 1e-6 ? (b.x - a.x) / segLen : 0;
        const dz = segLen > 1e-6 ? (b.z - a.z) / segLen : 1;
        const turnInfo = this._findUpcomingTurnSignal(route, i, d);
        return {
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          dx,
          dz,
          inTurn: turnInfo.inTurn,
          turnSignal: turnInfo.turnSignal,
        };
      }
      d -= segLen;
    }
    return { x: pts[0].x, z: pts[0].z, dx: 0, dz: 1, inTurn: false, turnSignal: null };
  }

  _shouldStopForTrafficLight(v, dx, dz) {
    const minStop = CONFIG.traffic.stopLineMin;
    const maxStop = CONFIG.traffic.stopLineMax;
    const movingNS = Math.abs(dz) >= Math.abs(dx);

    for (let i = 0; i < this.trafficLights.length; i++) {
      const tl = this.trafficLights[i];
      const toX = tl.x - v.x;
      const toZ = tl.z - v.z;
      const forwardDist = toX * dx + toZ * dz;
      if (forwardDist < minStop || forwardDist > maxStop) continue;

      const lateralDist = Math.abs(-toX * dz + toZ * dx);
      if (lateralDist > 12.5) continue;

      const activeState = movingNS ? tl.nsState : tl.ewState;
      if (activeState === 'red' || activeState === 'yellow') {
        return true;
      }
    }
    return false;
  }

  _shouldBrakeForVehicleAhead(rs, dx, dz) {
    const v = rs.vehicle;
    let level = 0;
    for (let i = 0; i < this._routeStates.length; i++) {
      const other = this._routeStates[i];
      if (other === rs || other.vehicle.absorbed) continue;
      const ov = other.vehicle;
      const toX = ov.x - v.x;
      const toZ = ov.z - v.z;
      const fwd = toX * dx + toZ * dz;
      const sumHL = v.halfLength + ov.halfLength;
      if (fwd > 0 && fwd < sumHL + 8.5) {
        const lat = Math.abs(-toX * dz + toZ * dx);
        if (lat < Math.max(3.0, v.halfWidth + ov.halfWidth + 0.8)) {
          if (fwd < sumHL + 3.2) return 2;
          level = 1;
        }
      }
    }
    return level;
  }

  queryNearby(x, z, radius = 24) {
    return {
      lamps: this._lampGrid.query(x, z, radius),
      trees: this._treeGrid.query(x, z, radius),
      props: this._propGrid.query(x, z, radius),
      buildings: this._buildingGrid.query(x, z, radius),
      patches: this._patchGrid.query(x, z, radius),
      steamVents: this._steamGrid.query(x, z, radius),
    };
  }

  stepVehicles(dt, ballOrZ, events = null) {
    // 1. Advance 4-way NS/EW traffic lights
    const cycleTotal =
      (CONFIG.traffic.greenDuration + CONFIG.traffic.yellowDuration + CONFIG.traffic.allRedDuration) * 2;
    for (let i = 0; i < this.trafficLights.length; i++) {
      const tl = this.trafficLights[i];
      tl.phase = (tl.phase + dt) % cycleTotal;
      updateLightFromPhase(tl);
    }

    const ball = ballOrZ && typeof ballOrZ === 'object' ? ballOrZ : null;
    const absorbRatio = CONFIG.ball.absorbRatio;

    // 2. Step vehicles with smooth curves, signals, red-light stops & panicked fleeing from giant balls!
    for (let i = 0; i < this._routeStates.length; i++) {
      const rs = this._routeStates[i];
      const v = rs.vehicle;

      if (v.absorbed) {
        v._respawnTimer -= dt;
        if (v._respawnTimer <= 0) {
          rs.distance = (rs.distance + rs.route.totalLength * 0.48) % rs.route.totalLength;
          const pos = this._sampleRoute(rs.route, rs.distance);
          v.x = pos.x;
          v.z = pos.z;
          v.yaw = Math.atan2(pos.dx, pos.dz);
          v.turnSignal = pos.turnSignal;
          v.braking = false;
          v.fleeing = false;
          v.reversing = false;
          v.absorbed = false;
          rs.currentSpeed = rs.cruiseSpeed * 0.6;
        }
        continue;
      }

      const lookSample = this._sampleRoute(rs.route, rs.distance);

      // Panicked fleeing state when snowball is big enough to eat this vehicle (earlier detection!)
      const fleeEnterDist = 64 + ball?.radius * 3.5;
      const fleeExitDist = 86 + ball?.radius * 3.5;
      if (ball && ball.radius * absorbRatio >= v.absorbRadius) {
        const awayX = v.x - ball.x;
        const awayZ = v.z - ball.z;
        const dist = Math.hypot(awayX, awayZ);
        if (dist < fleeEnterDist) {
          if (!v.fleeing) {
            v.fleeing = true;
            if (events) {
              events.push({ type: 'carHorn', x: v.x, z: v.z, vehicleType: v.type });
            }
          }
        } else if (dist > fleeExitDist) {
          v.fleeing = false;
          v.reversing = false;
        }
      } else {
        v.fleeing = false;
        v.reversing = false;
      }

      let targetSpeed;
      let mustStop = false;
      let emergencyBrake = false;
      if (v.fleeing && ball) {
        // Ignore red lights: floor forward (1.85x) or slam rapid reverse (-1.75x) if blocked ahead!
        const awayX = v.x - ball.x;
        const awayZ = v.z - ball.z;
        const aLen = Math.hypot(awayX, awayZ) || 1;
        const fwdDot = lookSample.dx * (awayX / aLen) + lookSample.dz * (awayZ / aLen);
        if (fwdDot >= -0.15) {
          targetSpeed = rs.cruiseSpeed * 1.85;
          v.reversing = false;
        } else {
          targetSpeed = -rs.cruiseSpeed * 1.75;
          v.reversing = true;
        }
      } else {
        const stopForLight = this._shouldStopForTrafficLight(v, lookSample.dx, lookSample.dz);
        const stopForCar = this._shouldBrakeForVehicleAhead(rs, lookSample.dx, lookSample.dz);
        emergencyBrake = stopForCar === 2;
        mustStop = stopForLight || stopForCar > 0;
        targetSpeed = mustStop
          ? 0
          : lookSample.inTurn
            ? rs.cruiseSpeed * CONFIG.traffic.cornerSpeedFactor
            : rs.cruiseSpeed;
      }

      const rate = emergencyBrake
        ? 85.0
        : v.fleeing
          ? 32.0
          : targetSpeed < rs.currentSpeed
            ? 22.0
            : 8.5;
      if (rs.currentSpeed < targetSpeed) {
        rs.currentSpeed = Math.min(targetSpeed, rs.currentSpeed + rate * dt);
      } else {
        rs.currentSpeed = Math.max(targetSpeed, rs.currentSpeed - rate * dt);
      }

      const totalLen = rs.route.totalLength;
      rs.distance = (((rs.distance + rs.currentSpeed * dt) % totalLen) + totalLen) % totalLen;
      const sample = this._sampleRoute(rs.route, rs.distance);
      v.x = sample.x;
      v.z = sample.z;
      v.vx = sample.dx * rs.currentSpeed;
      v.vz = sample.dz * rs.currentSpeed;
      v.turnSignal = sample.turnSignal;
      v.braking = v.fleeing
        ? false
        : (mustStop || rs.currentSpeed < targetSpeed - 0.6 || (lookSample.inTurn && rs.currentSpeed > targetSpeed + 0.35));

      const targetYaw = Math.atan2(sample.dx, sample.dz);
      v.yaw = clampAngleDelta(v.yaw, targetYaw, CONFIG.traffic.maxYawRate * dt * (v.fleeing ? 1.5 : 1.0));

      // Near-miss crossing thrill when a fast un-absorbable vehicle zooms right past the snowball!
      v._nearMissCooldown = Math.max(0, (v._nearMissCooldown || 0) - dt);
      if (
        ball &&
        events &&
        !v.absorbed &&
        ball.radius * absorbRatio < v.absorbRadius &&
        Math.abs(rs.currentSpeed) >= 7.5 &&
        v._nearMissCooldown <= 0
      ) {
        const nmDist = Math.hypot(ball.x - v.x, ball.z - v.z);
        if (nmDist < v.halfLength + ball.radius + 3.2) {
          v._nearMissCooldown = 2.2;
          events.push({
            type: 'nearMiss',
            x: v.x,
            z: v.z,
            vehicleType: v.type,
            speed: Math.abs(rs.currentSpeed),
          });
        }
      }
    }
  }

  getDistrictAt(x, z) {
    const districts = this.mapData.districts;
    const priorityOrder = ['columbusCircle', 'timesSquare', 'rockefeller', 'bryantPark', 'heraldSquare', 'empireState', 'flatiron', 'centralPark'];
    for (const id of priorityOrder) {
      const d = districts.find((item) => item.id === id);
      if (d && x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
        return d.name;
      }
    }
    return 'Midtown Manhattan';
  }

  _centralParkHeightAndSlope(x, z) {
    if (z >= -186) return { h: 0, sx: 0, sz: 0 };
    const blend = smoothstep(-186, -198, z);
    const dBlendDz = z > -198 && z < -186
      ? (6 * ((-186 - z) / 12) * (1 - (-186 - z) / 12)) * (-1 / 12)
      : 0;

    const hillWave = 2.0 + 1.35 * Math.sin((-202 - z) * 0.088) + 0.55 * Math.cos(x * 0.055) * Math.sin((-192 - z) * 0.06);
    const dHillDz = 1.35 * Math.cos((-202 - z) * 0.088) * (-0.088) + 0.55 * Math.cos(x * 0.055) * Math.cos((-192 - z) * 0.06) * (-0.06);
    const dHillDx = -0.55 * 0.055 * Math.sin(x * 0.055) * Math.sin((-192 - z) * 0.06);

    const wx = (x - 40) / 21;
    const wz = (z + 222) / 15;
    const wDistSq = wx * wx + wz * wz;
    if (wDistSq < 1.35) {
      const rinkFlatten = smoothstep(0.55, 1.35, wDistSq);
      const rawH = Math.max(0, hillWave * blend) * rinkFlatten + 0.12 * (1 - rinkFlatten);
      return { h: rawH, sx: dHillDx * blend * rinkFlatten, sz: (dHillDz * blend + hillWave * dBlendDz) * rinkFlatten };
    }

    return { h: Math.max(0, hillWave * blend), sx: dHillDx * blend, sz: dHillDz * blend + hillWave * dBlendDz };
  }

  getSurfaceInfo(x, z) {
    let height = 0;
    let slopeX = 0;
    let slopeZ = 0;
    let surface = 'snow';
    let zone = 'sidewalk';
    let onSidewalk = true;
    let rampId = null;
    let rampName = null;

    if (z < -186) {
      const cp = this._centralParkHeightAndSlope(x, z);
      height = cp.h;
      slopeX = cp.sx;
      slopeZ = cp.sz;
      zone = 'park';
      onSidewalk = false;
    }

    const bp = this.mapData.parks[1];
    if (bp && x >= bp.minX && x <= bp.maxX && z >= bp.minZ && z <= bp.maxZ) {
      zone = 'park';
      onSidewalk = false;
      const lawnHill = 0.25 * Math.sin((x - 12) * 0.16) * Math.cos((z - 40) * 0.12);
      height += Math.max(0, lawnHill);
    }

    let minRoadMargin = Infinity;
    let onRoad = false;
    const roads = this.mapData.roads;
    for (let i = 0; i < roads.length; i++) {
      const road = roads[i];
      if (road.type === 'median') continue;
      if (x < road._minX || x > road._maxX || z < road._minZ || z > road._maxZ) continue;
      const dist = Math.sqrt(pointToSegmentDistSq(x, z, road.x1, road.z1, road.x2, road.z2));
      const margin = dist - road.halfWidth;
      if (margin < minRoadMargin) minRoadMargin = margin;
      if (margin <= 0) onRoad = true;
    }

    if (onRoad) {
      zone = 'road';
      onSidewalk = false;
    } else if (zone === 'sidewalk') {
      const curbBlend = smoothstep(0, CONFIG.world.curbTransitionWidth, minRoadMargin);
      height += curbBlend * this.curbHeight;
      onSidewalk = curbBlend > 0.5;
    }

    const plazas = this.mapData.plazas;
    for (let i = 0; i < plazas.length; i++) {
      const p = plazas[i];
      if (x < p._minX || x > p._maxX || z < p._minZ || z > p._maxZ) continue;
      const dx = x - p.x;
      const dz = z - p.z;
      const c = Math.cos(-(p.yaw || 0));
      const s = Math.sin(-(p.yaw || 0));
      const lx = c * dx - s * dz;
      const lz = s * dx + c * dz;
      const inside = p.shape === 'circle'
        ? (lx / p.rx) * (lx / p.rx) + (lz / p.rz) * (lz / p.rz) <= 1.0
        : Math.abs(lx) <= p.rx && Math.abs(lz) <= p.rz;

      if (inside) {
        if (p.zone === 'rink') {
          zone = 'rink';
          surface = 'ice';
          onSidewalk = false;
          height = p.id === 'rink_rockefeller' ? -0.95 : 0.12;
          slopeX = 0;
          slopeZ = 0;
          break;
        } else if (!onRoad) {
          zone = 'plaza';
          onSidewalk = false;
          if (p.id === 'plaza_rockefeller') height = Math.max(height, 0.18);
        }
      }
    }

    const ramps = this.mapData.ramps;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x < r._minX || x > r._maxX || z < r._minZ || z > r._maxZ) continue;
      const dx = x - r.x;
      const dz = z - r.z;
      const c = Math.cos(-r.yaw);
      const s = Math.sin(-r.yaw);
      const lx = c * dx - s * dz;
      const lz = s * dx + c * dz;
      if (Math.abs(lx) <= r.width * 0.5 && Math.abs(lz) <= r.length * 0.5) {
        const t = (lz + r.length * 0.5) / r.length;
        const rampH = r.heightHigh + (r.heightLow - r.heightHigh) * t;
        const dhdlz = (r.heightLow - r.heightHigh) / r.length;
        height = rampH;
        slopeX = -Math.sin(r.yaw) * dhdlz;
        slopeZ = Math.cos(r.yaw) * dhdlz;
        zone = 'ramp';
        rampId = r.id;
        rampName = r.name || 'Snow Ramp';
        onSidewalk = false;
        break;
      }
    }

    const nearPatches = this._patchGrid.query(x, z, 0.5);
    if (zone !== 'rink') {
      for (let i = 0; i < nearPatches.length; i++) {
        const p = nearPatches[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const c = Math.cos(-(p.yaw || 0));
        const s = Math.sin(-(p.yaw || 0));
        const lx = c * dx - s * dz;
        const lz = s * dx + c * dz;
        if ((lx / p.rx) * (lx / p.rx) + (lz / p.rz) * (lz / p.rz) <= 1.0) {
          surface = p.type;
          if (surface === 'salt') break;
        }
      }
    }

    const nearVents = this._steamGrid.query(x, z, 0.5);
    for (let i = 0; i < nearVents.length; i++) {
      const vent = nearVents[i];
      if (Math.hypot(x - vent.x, z - vent.z) <= vent.radius) {
        surface = 'steam';
        break;
      }
    }

    return {
      height,
      slopeX,
      slopeZ,
      surface,
      zone,
      rampId,
      rampName,
      onSidewalk,
      district: this.getDistrictAt(x, z),
    };
  }

  isInsideBuilding(x, z, pad = 0.5) {
    const near = this._buildingGrid.query(x, z, pad + 2);
    if (near.length > 0) {
      return isPointInsideAnyBuilding(near, x, z, pad);
    }
    return isPointInsideAnyBuilding(this.mapData.buildings, x, z, pad);
  }

  ensureChunksAround(_z) {}
  chunkIndexForZ(z) {
    return Math.floor(z / this.chunkLength);
  }
  getChunkAtZ(z) {
    return {
      profile: { name: this.getDistrictAt(0, z) },
      totalHalfWidth: 240,
    };
  }
}

export { NYCWorld as CityWorld };
