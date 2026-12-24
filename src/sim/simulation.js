// Frostpaw Roll v3 — Pickup-only Katamari (up to 12.0 m), size-escalating 2nd-order physics,
// uprootable NYC trees/streetlamps, and absorbable moving Yellow Taxis & DSNY Plows.
// Pure JS ES module, ZERO Three.js/DOM dependencies.

import { CONFIG, getPickupTier } from './config.js';
import { createRng } from './rng.js';
import { NYCWorld } from './world.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function quatNormalize(q) {
  const len = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / len, y: q.y / len, z: q.z / len, w: q.w / len };
}

function quatMultiply(a, b) {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

function quatSlerp(a, b, t) {
  let bx = b.x;
  let by = b.y;
  let bz = b.z;
  let bw = b.w;
  let dot = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (dot > 0.9995) {
    return quatNormalize({
      x: lerp(a.x, bx, t),
      y: lerp(a.y, by, t),
      z: lerp(a.z, bz, t),
      w: lerp(a.w, bw, t),
    });
  }
  const theta0 = Math.acos(clamp(dot, -1, 1));
  const theta = theta0 * t;
  const sinTheta0 = Math.sin(theta0);
  const s0 = Math.cos(theta) - (dot * Math.sin(theta)) / sinTheta0;
  const s1 = Math.sin(theta) / sinTheta0;
  return {
    x: s0 * a.x + s1 * bx,
    y: s0 * a.y + s1 * by,
    z: s0 * a.z + s1 * bz,
    w: s0 * a.w + s1 * bw,
  };
}

function rotateByInvQuat(v, q) {
  const qx = -q.x;
  const qy = -q.y;
  const qz = -q.z;
  const qw = q.w;
  const tx = 2 * (qy * v.z - qz * v.y);
  const ty = 2 * (qz * v.x - qx * v.z);
  const tz = 2 * (qx * v.y - qy * v.x);
  return {
    x: v.x + qw * tx + (qy * tz - qz * ty),
    y: v.y + qw * ty + (qz * tx - qx * tz),
    z: v.z + qw * tz + (qx * ty - qy * tx),
  };
}

function closestPointOnSegment2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-8 ? clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1) : 0;
  return { x: ax + t * vx, z: az + t * vz };
}

function sign2D(px, pz, ax, az, bx, bz) {
  return (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
}

function pointInTriangle2D(px, pz, v0, v1, v2) {
  const d1 = sign2D(px, pz, v0.x, v0.z, v1.x, v1.z);
  const d2 = sign2D(px, pz, v1.x, v1.z, v2.x, v2.z);
  const d3 = sign2D(px, pz, v2.x, v2.z, v0.x, v0.z);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

export class GameSimulation {
  constructor(seed = CONFIG.world.baseSeed) {
    this.reset(seed);
  }

  reset(seed = this.seed ?? CONFIG.world.baseSeed) {
    this.seed = seed;
    this._rng = createRng(seed + 1337);
    this.world = new NYCWorld(seed);

    this.time = 0;
    this.distance = 0;
    this.gameOver = false;
    this.failReason = null;

    const startX = CONFIG.ball.startX;
    const startZ = CONFIG.ball.startZ;
    const startR = CONFIG.ball.startRadius;
    const initSurf = this.world.getSurfaceInfo(startX, startZ);

    this.ball = {
      x: startX,
      y: initSurf.height + startR,
      z: startZ,
      vx: 0,
      vy: 0,
      vz: 0,
      airHeight: 0,
      grounded: true,
      hopCooldown: 0,
      sprintLevel: 0,
      driftIntensity: 0,
      radius: startR,
      maxRadius: startR,
      integrity: 1.0,
      wetness: 0.0,
      snowAbsorbRate: 0.0,
      quat: { x: 0, y: 0, z: 0, w: 1 },
    };

    this.mouse = {
      bx: 0,
      bz: 0,
      vbx: 0,
      vbz: 0,
      heading: CONFIG.ball.startHeading,
      runPhase: 0,
      tailWag: 0,
      scramble: 0,
      crouch: 0,
      leanX: 0,
      leanZ: 0,
    };

    this.prevBall = {
      x: this.ball.x,
      y: this.ball.y,
      z: this.ball.z,
      airHeight: this.ball.airHeight,
      sprintLevel: this.ball.sprintLevel,
      driftIntensity: this.ball.driftIntensity,
      radius: this.ball.radius,
      quat: { ...this.ball.quat },
    };

    this.prevMouse = { ...this.mouse };

    this.wind = {
      timer: CONFIG.wind.initialCalm,
      state: 'calm',
      dirX: 1,
      dirZ: 0,
      strength: 0,
      warningLevel: 0,
      peakIntensity: 0.85,
    };

    this.santa = {
      active: false,
      state: 'idle', // 'idle' | 'approach' | 'landed' | 'takeoff'
      x: 0,
      y: 26,
      z: -260,
      vx: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      targetX: 0,
      targetY: 0,
      targetZ: -185,
      timer: CONFIG.santa.initialTimer,
      landTimer: 0,
      takeoffTimer: 0,
      dropCount: 0,
      nextDropTimer: 0,
      absorbedCount: 0,
    };
    this.santaGifts = [];
    this._nextSantaGiftId = 1;
    this.edgeWarning = 0;
    this.discoveredLandmarks = [];
    this.statues = (this.world.mapData.statues || []).map((st) => ({
      ...st,
      discovered: false,
      absorbed: false,
      y: this.world.getSurfaceInfo(st.x, st.z).height,
    }));
    this.discoveredStatues = 0;
    this.absorbedStatues = 0;
    this.rampBoostTimer = 0;
    this._rampBoostCooldown = 0;

    this.surface = initSurf;
    this.stuckDebris = [];
    this.trailPoints = [{ x: startX, z: startZ, r: startR }];

    this._smoothInX = 0;
    this._smoothInZ = 0;
    this._lastOnSidewalk = initSurf.onSidewalk;
    this._prevVx = 0;
    this._prevVz = 0;
    this._meltEventCooldown = 0;
    this._steamEventCooldown = 0;
    this._coyoteTimer = 0;
    this._hopBufferTimer = 0;
    this._driftEventCooldown = 0;
    this._lastTrailX = startX;
    this._lastTrailZ = startZ;
    this._lastPosX = startX;
    this._lastPosZ = startZ;
    this._gustTotalDuration = 4.5;
    this._warningTotalDuration = 3.0;
    this._fallGraceTimer = 0;
    this._bumpedCooldowns = new Map();
  }

  _capturePrevState() {
    this.prevBall.x = this.ball.x;
    this.prevBall.y = this.ball.y;
    this.prevBall.z = this.ball.z;
    this.prevBall.airHeight = this.ball.airHeight;
    this.prevBall.sprintLevel = this.ball.sprintLevel;
    this.prevBall.driftIntensity = this.ball.driftIntensity;
    this.prevBall.radius = this.ball.radius;
    this.prevBall.quat.x = this.ball.quat.x;
    this.prevBall.quat.y = this.ball.quat.y;
    this.prevBall.quat.z = this.ball.quat.z;
    this.prevBall.quat.w = this.ball.quat.w;

    this.prevMouse.bx = this.mouse.bx;
    this.prevMouse.bz = this.mouse.bz;
    this.prevMouse.vbx = this.mouse.vbx;
    this.prevMouse.vbz = this.mouse.vbz;
    this.prevMouse.heading = this.mouse.heading;
    this.prevMouse.runPhase = this.mouse.runPhase;
    this.prevMouse.tailWag = this.mouse.tailWag;
    this.prevMouse.scramble = this.mouse.scramble;
    this.prevMouse.crouch = this.mouse.crouch;
    this.prevMouse.leanX = this.mouse.leanX;
    this.prevMouse.leanZ = this.mouse.leanZ;
  }

  getInterpolatedState(alpha = 1) {
    const t = clamp(Number.isFinite(alpha) ? alpha : 1, 0, 1);
    const pb = this.prevBall;
    const pm = this.prevMouse;
    const b = this.ball;
    const m = this.mouse;

    return {
      ball: {
        ...b,
        x: lerp(pb.x, b.x, t),
        y: lerp(pb.y, b.y, t),
        z: lerp(pb.z, b.z, t),
        airHeight: lerp(pb.airHeight ?? 0, b.airHeight ?? 0, t),
        sprintLevel: lerp(pb.sprintLevel ?? 0, b.sprintLevel ?? 0, t),
        driftIntensity: lerp(pb.driftIntensity ?? 0, b.driftIntensity ?? 0, t),
        radius: lerp(pb.radius, b.radius, t),
        quat: quatSlerp(pb.quat, b.quat, t),
      },
      mouse: {
        ...m,
        bx: lerp(pm.bx, m.bx, t),
        bz: lerp(pm.bz, m.bz, t),
        vbx: lerp(pm.vbx, m.vbx, t),
        vbz: lerp(pm.vbz, m.vbz, t),
        heading: lerpAngle(pm.heading, m.heading, t),
        runPhase: lerp(pm.runPhase, m.runPhase, t),
        tailWag: lerp(pm.tailWag, m.tailWag, t),
        scramble: lerp(pm.scramble, m.scramble, t),
        crouch: lerp(pm.crouch, m.crouch, t),
        leanX: lerp(pm.leanX, m.leanX, t),
        leanZ: lerp(pm.leanZ, m.leanZ, t),
      },
      surface: this.surface,
      wind: this.wind,
    };
  }

  _pickWindDirection() {
    const angle = this._rng.range(0, Math.PI * 2);
    return { x: Math.cos(angle), z: Math.sin(angle) };
  }

  _updateWind(dt, events) {
    const w = this.wind;
    const cfg = CONFIG.wind;
    w.timer -= dt;

    if (w.state === 'calm') {
      w.strength = 0;
      w.warningLevel = 0;
      if (w.timer <= 0) {
        const dir = this._pickWindDirection();
        w.dirX = dir.x;
        w.dirZ = dir.z;
        w.state = 'warning';
        const warnDur = this._rng.range(cfg.warningMin, cfg.warningMax);
        w.timer = warnDur;
        this._warningTotalDuration = warnDur;
        w.peakIntensity = this._rng.range(cfg.peakMin, cfg.peakMax);
        w.warningLevel = 0.0; // smooth zero start — zero jump!
        events.push({ type: 'gustWarning', dirX: w.dirX, dirZ: w.dirZ, duration: warnDur });
      }
    } else if (w.state === 'warning') {
      const elapsed = this._warningTotalDuration - Math.max(0, w.timer);
      const progress = clamp(elapsed / this._warningTotalDuration, 0, 1);
      w.warningLevel = smoothstep(0, 1, progress);
      w.strength = cfg.warningBreezeFactor * w.warningLevel * w.peakIntensity;
      if (w.timer <= 0) {
        w.state = 'gust';
        const gustDur = this._rng.range(cfg.gustMin, cfg.gustMax);
        w.timer = gustDur;
        this._gustTotalDuration = gustDur;
        w.warningLevel = 1;
        events.push({ type: 'gustStart', dirX: w.dirX, dirZ: w.dirZ, duration: gustDur });
      }
    } else if (w.state === 'gust') {
      const elapsed = this._gustTotalDuration - Math.max(0, w.timer);
      const remaining = Math.max(0, w.timer);
      // Taking min(rampIn, rampOut) guarantees C1 continuity even when gustDur < rampIn + rampOut!
      const rampInEnv = elapsed < cfg.gustRampIn
        ? lerp(cfg.warningBreezeFactor, 1.0, smoothstep(0, 1, elapsed / cfg.gustRampIn))
        : 1.0;
      const rampOutEnv = remaining < cfg.gustRampOut
        ? smoothstep(0, 1, remaining / cfg.gustRampOut)
        : 1.0;
      const env = Math.min(rampInEnv, rampOutEnv);
      w.strength = clamp(env * w.peakIntensity, 0, 1);
      w.warningLevel = remaining < cfg.gustRampOut ? rampOutEnv : 1;
      if (w.timer <= 0) {
        w.state = 'calm';
        w.timer = this._rng.range(cfg.calmMin, cfg.calmMax);
        w.strength = 0;
        w.warningLevel = 0;
      }
    }
  }

  _pickSantaLandingSpot() {
    const b = this.ball;
    const hdx = Math.sin(this.mouse.heading);
    const hdz = Math.cos(this.mouse.heading);
    const baseAngle = Math.atan2(hdx, hdz);
    for (let i = 0; i < 14; i++) {
      const ang = baseAngle + this._rng.range(-0.65, 0.65);
      const dist = this._rng.range(32, 52);
      const tx = clamp(b.x + Math.sin(ang) * dist, -182, 182);
      const tz = clamp(b.z + Math.cos(ang) * dist, -206, 206);
      if (!this.world.isInsideBuilding(tx, tz, 5.5)) {
        const gy = this.world.getSurfaceInfo(tx, tz).height;
        return { tx, tz, ty: gy + 0.15, gy };
      }
    }
    const tx = clamp(b.x + hdx * 36, -182, 182);
    const tz = clamp(b.z + hdz * 36, -206, 206);
    const gy = this.world.getSurfaceInfo(tx, tz).height;
    return { tx, tz, ty: gy + 0.15, gy };
  }

  _updateSanta(dt, events) {
    const s = this.santa;
    const cfg = CONFIG.santa;
    const giftColors = [0xdc2626, 0x059669, 0x2563eb, 0xf59e0b];

    if (!s.active) {
      s.state = 'idle';
      s.timer -= dt;
      if (s.timer <= 0) {
        const spot = this._pickSantaLandingSpot();
        const sideAngle = Math.atan2(spot.tx - this.ball.x, spot.tz - this.ball.z) + this._rng.range(-0.55, 0.55);
        const startDist = 72;
        s.active = true;
        s.state = 'approach';
        s.targetX = spot.tx;
        s.targetY = spot.ty;
        s.targetZ = spot.tz;
        s.x = clamp(spot.tx + Math.sin(sideAngle) * startDist, -220, 220);
        s.z = clamp(spot.tz + Math.cos(sideAngle) * startDist, -230, 230);
        s.y = spot.ty + this._rng.range(cfg.altMin, cfg.altMax);
        const dx = spot.tx - s.x;
        const dz = spot.tz - s.z;
        const dist = Math.hypot(dx, dz) || 1;
        s.vx = (dx / dist) * cfg.speed;
        s.vz = (dz / dist) * cfg.speed;
        s.yaw = Math.atan2(dx, dz);
        s.pitch = -0.28;
        s.dropCount = this._rng.int(3, 4);
        s.landTimer = this._rng.range(cfg.landDurationMin, cfg.landDurationMax);
        s.nextDropTimer = 0.45;
        s.takeoffTimer = cfg.takeoffDuration;
        events.push({ type: 'santaFlyby', x: s.x, y: s.y, z: s.z });
      }
    } else if (s.state === 'approach') {
      const dx = s.targetX - s.x;
      const dz = s.targetZ - s.z;
      const dy = s.targetY - s.y;
      const horizDist = Math.hypot(dx, dz);
      const speed = clamp(horizDist * 0.9 + 6.5, 6.5, cfg.speed);
      if (horizDist > 1.2) {
        s.vx = (dx / horizDist) * speed;
        s.vz = (dz / horizDist) * speed;
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        s.yaw = lerpAngle(s.yaw, Math.atan2(dx, dz), 1 - Math.exp(-5.0 * dt));
        const descentT = 1 - Math.exp(-Math.max(1.8, speed / Math.max(2, horizDist)) * dt);
        s.y += dy * Math.min(1, descentT * 1.15);
        s.pitch = clamp(Math.atan2(dy, Math.max(6, horizDist)), -0.36, 0.0);
      } else {
        // Touch down softly onto the snow right ahead of player!
        s.state = 'landed';
        s.x = s.targetX;
        s.z = s.targetZ;
        s.y = s.targetY;
        s.vx = 0;
        s.vz = 0;
        s.pitch = 0;
        s.nextDropTimer = 0.35;
        events.push({ type: 'santaLanding', x: s.x, y: s.y, z: s.z });
      }
    } else if (s.state === 'landed') {
      s.landTimer -= dt;
      s.nextDropTimer -= dt;
      if (s.dropCount > 0 && s.nextDropTimer <= 0) {
        // Toss glowing gift along a short joyful parabolic arc around the sleigh!
        const ang = this._rng.range(0, Math.PI * 2);
        const throwDist = this._rng.range(2.5, 6.5);
        let gx = clamp(s.x + Math.cos(ang) * throwDist, -190, 190);
        let gz = clamp(s.z + Math.sin(ang) * throwDist, -215, 215);
        if (this.world.isInsideBuilding(gx, gz, 1.5)) {
          gx = s.x + Math.cos(ang + Math.PI) * throwDist;
          gz = s.z + Math.sin(ang + Math.PI) * throwDist;
        }
        const groundY = this.world.getSurfaceInfo(gx, gz).height;
        const flightTime = 0.78;
        const vx = (gx - s.x) / flightTime;
        const vz = (gz - s.z) / flightTime;
        const startY = s.y + 1.1;
        const vy = (groundY + 0.25 - startY + 0.5 * cfg.giftGravity * flightTime * flightTime) / flightTime;
        this.santaGifts.push({
          id: `sgift_${this._nextSantaGiftId++}`,
          x: s.x,
          y: startY,
          z: s.z,
          vx,
          vy,
          vz,
          groundY,
          state: 'tossed',
          swayPhase: this._rng.range(0, Math.PI * 2),
          color: this._rng.pick(giftColors),
          absorbed: false,
        });
        s.dropCount--;
        s.nextDropTimer = this._rng.range(0.55, 0.85);
        events.push({ type: 'santaGiftDrop', x: s.x, y: startY, z: s.z });
      }
      if (s.landTimer <= 0 && s.dropCount <= 0) {
        s.state = 'takeoff';
        s.takeoffTimer = cfg.takeoffDuration;
        const dirX = Math.sin(s.yaw);
        const dirZ = Math.cos(s.yaw);
        s.vx = dirX * 10;
        s.vz = dirZ * 10;
        s.pitch = 0.16;
      }
    } else if (s.state === 'takeoff') {
      s.takeoffTimer -= dt;
      const elapsed = cfg.takeoffDuration - Math.max(0, s.takeoffTimer);
      const speed = 9.0 + elapsed * 7.5;
      const dirX = Math.sin(s.yaw);
      const dirZ = Math.cos(s.yaw);
      s.vx = dirX * speed;
      s.vz = dirZ * speed;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y += (5.0 + elapsed * 3.8) * dt;
      s.pitch = lerp(s.pitch, 0.34, 1 - Math.exp(-3.0 * dt));
      if (s.takeoffTimer <= 0) {
        s.active = false;
        s.state = 'idle';
        s.timer = this._rng.range(cfg.minInterval, cfg.maxInterval);
      }
    }

    // Update tossed/landed Santa gifts & pickup check (absorbable at ANY ball size!)
    const b = this.ball;
    for (let i = this.santaGifts.length - 1; i >= 0; i--) {
      const g = this.santaGifts[i];
      g.airTime = (g.airTime || 0) + dt;
      if (g.state === 'tossed') {
        g.vy -= cfg.giftGravity * dt;
        g.x = clamp(g.x + g.vx * dt, -195, 195);
        g.z = clamp(g.z + g.vz * dt, -225, 225);
        g.y += g.vy * dt;
        if (g.y <= g.groundY + 0.25 && g.vy <= 0) {
          g.y = g.groundY + 0.25;
          g.vx = 0;
          g.vy = 0;
          g.vz = 0;
          g.state = 'landed';
        }
      }
      const canPickup = g.state === 'landed' || g.airTime > 0.28;
      const lowEnough = g.y - g.groundY < Math.max(1.0, b.radius * 2.4);
      if (canPickup && lowEnough && Math.hypot(b.x - g.x, b.z - g.z) < b.radius + 0.72) {
        g.absorbed = true;
        const giftEffR = Math.max(0.54, b.radius * 0.84);
        const gained = this._applyPickupGrowth(giftEffR, 0.30, { bypassCutoff: true });
        b.integrity = Math.min(1.0, b.integrity + cfg.giftHeal);
        this._recordAbsorbedOnly(g.id, 'gift', g.color, 0.24, 0.30, g.x, g.z);
        events.push({ type: 'santaGift', x: g.x, y: g.groundY + 0.4, z: g.z, bonus: gained, heal: cfg.giftHeal });
        this.santaGifts.splice(i, 1);
      }
    }

    // v8: Absorbable Santa Claus & Sleigh when ball reaches r >= cfg.absorbRadius (4.2m)!
    if (s.active) {
      const sGroundY = this.world.getSurfaceInfo(s.x, s.z).height;
      const sDist = Math.hypot(b.x - s.x, b.z - s.z);
      const sReachable = s.state === 'landed' || (s.y - sGroundY < b.radius * 2.2);
      if (sReachable && sDist < b.radius + 3.2) {
        if (b.radius >= cfg.absorbRadius) {
          const sx = s.x;
          const sy = s.y;
          const sz = s.z;
          s.active = false;
          s.state = 'idle';
          s.absorbedCount = (s.absorbedCount || 0) + 1;
          s.timer = this._rng.range(cfg.minInterval, cfg.maxInterval);
          const gained = this._applyPickupGrowth(cfg.absorbRadius, 0.55, { bypassCutoff: true });
          b.integrity = 1.0;
          this._recordAbsorbedOnly(`santa_sleigh_${s.absorbedCount}`, 'sleigh', 0xdc2626, 2.2, 2.4, sx, sz);
          // Toss 2 bonus holiday gifts around the spot where Santa was swallowed!
          for (let k = 0; k < 2; k++) {
            const ang = this._rng.range(0, Math.PI * 2);
            const throwDist = this._rng.range(4.2, 7.2);
            const gx = clamp(sx + Math.cos(ang) * throwDist, -190, 190);
            const gz = clamp(sz + Math.sin(ang) * throwDist, -215, 215);
            const gY = this.world.getSurfaceInfo(gx, gz).height;
            const ft = 0.72;
            const startY = Math.max(sy, sGroundY + 1.2);
            this.santaGifts.push({
              id: `sgift_${this._nextSantaGiftId++}`,
              x: sx,
              y: startY,
              z: sz,
              vx: (gx - sx) / ft,
              vy: (gY + 0.25 - startY + 0.5 * cfg.giftGravity * ft * ft) / ft,
              vz: (gz - sz) / ft,
              groundY: gY,
              airTime: 0,
              state: 'tossed',
              swayPhase: this._rng.range(0, Math.PI * 2),
              color: this._rng.pick(giftColors),
              absorbed: false,
            });
          }
          events.push({ type: 'santaAbsorbed', x: sx, y: sy, z: sz, gained });
        } else if (s.state === 'landed' && sDist < b.radius + 2.2) {
          // Soft friendly bounce off Santa's sleigh hull when snowball is still too small!
          const minDist = b.radius + 2.25;
          const nx = sDist > 1e-5 ? (b.x - s.x) / sDist : 1;
          const nz = sDist > 1e-5 ? (b.z - s.z) / sDist : 0;
          b.x = s.x + nx * minDist;
          b.z = s.z + nz * minDist;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.38 * vn * nx;
            b.vz -= 1.38 * vn * nz;
          }
        }
      }
    }
    while (this.santaGifts.length > cfg.maxLandedGifts) {
      const oldestLandedIdx = this.santaGifts.findIndex((g) => g.state === 'landed');
      if (oldestLandedIdx >= 0) this.santaGifts.splice(oldestLandedIdx, 1);
      else break;
    }
  }

  _recordAbsorbedOnly(id, kind, color, radius, height, objX, objZ) {
    const b = this.ball;
    const worldDir = {
      x: objX - b.x,
      y: Math.max(-b.radius * 0.72, height * 0.25 - b.radius * 0.55),
      z: objZ - b.z,
    };
    const dLen = Math.hypot(worldDir.x, worldDir.y, worldDir.z) || 1;
    const localDir = rotateByInvQuat(
      { x: worldDir.x / dLen, y: worldDir.y / dLen, z: worldDir.z / dLen },
      b.quat
    );
    this.stuckDebris.push({ id, kind, color, radius, height, localDir });
    if (this.stuckDebris.length > CONFIG.ball.maxStuckDebris) this.stuckDebris.shift();
  }

  _checkLandmarks(events) {
    const lms = this.world.mapData.landmarks;
    const bx = this.ball.x;
    const bz = this.ball.z;
    for (let i = 0; i < lms.length; i++) {
      const lm = lms[i];
      if (this.discoveredLandmarks.includes(lm.code)) continue;
      if (Math.hypot(bx - lm.x, bz - lm.z) <= lm.radius + 8) {
        this.discoveredLandmarks.push(lm.code);
        events.push({
          type: 'landmarkDiscovered',
          code: lm.code,
          name: lm.name,
          count: this.discoveredLandmarks.length,
          total: lms.length,
        });
      }
    }
  }

  _updateBallRotation(dx, dz) {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-6) return;
    const angle = dist / Math.max(0.1, this.ball.radius);
    const half = angle * 0.5;
    const s = Math.sin(half);
    const dq = { x: (dz / dist) * s, y: 0, z: (-dx / dist) * s, w: Math.cos(half) };
    this.ball.quat = quatNormalize(quatMultiply(dq, this.ball.quat));
  }

  _applyPickupGrowth(absorbRadius, bonus, { bypassCutoff = false } = {}) {
    // v8 Tasty Planet cubic volume preservation: tiny outgrown items (r / absorbR >= 3.0) give 0 growth!
    const b = this.ball;
    const ratio = b.radius / Math.max(0.15, absorbRadius);
    if (!bypassCutoff && ratio >= CONFIG.ball.tinyNoGrowthRatio) {
      return 0;
    }
    const taper = bypassCutoff ? 1.0 : Math.pow(smoothstep(CONFIG.ball.tinyNoGrowthRatio, 1.35, ratio), 0.5);
    const bm = Math.max(0.85, Math.min(1.12, 0.85 + bonus * 1.1));
    const itemVol = Math.pow(Math.max(0.28, absorbRadius), 3.0) * CONFIG.ball.volumeCubicScale * bm * taper;
    const prevR = b.radius;
    const nextR = Math.cbrt(b.radius * b.radius * b.radius + itemVol);
    b.radius = Math.min(CONFIG.ball.maxRadius, nextR);
    b.maxRadius = Math.max(b.maxRadius, b.radius);
    return b.radius - prevR;
  }

  _recordAbsorbed(id, kind, color, radius, height, objX, objZ, absorbRadius, bonus, events) {
    const gained = this._applyPickupGrowth(absorbRadius, bonus);
    const b = this.ball;
    const worldDir = {
      x: objX - b.x,
      y: Math.max(-b.radius * 0.72, height * 0.25 - b.radius * 0.55),
      z: objZ - b.z,
    };
    const dLen = Math.hypot(worldDir.x, worldDir.y, worldDir.z) || 1;
    const localDir = rotateByInvQuat(
      { x: worldDir.x / dLen, y: worldDir.y / dLen, z: worldDir.z / dLen },
      b.quat
    );

    this.stuckDebris.push({ id, kind, color, radius, height, localDir });
    if (this.stuckDebris.length > CONFIG.ball.maxStuckDebris) {
      this.stuckDebris.shift();
    }

    events.push({
      type: 'absorbed',
      kind,
      color,
      radius,
      bonus: gained,
      grew: gained > 0,
      outgrown: gained === 0,
      x: objX,
      y: this.surface.height + height * 0.5,
      z: objZ,
    });
  }

  _checkStatues(events) {
    const b = this.ball;
    for (let i = 0; i < this.statues.length; i++) {
      const st = this.statues[i];
      if (st.absorbed) continue;
      const dx = b.x - st.x;
      const dz = b.z - st.z;
      const dist = Math.hypot(dx, dz);

      if (!st.discovered && dist < 9.5 + b.radius) {
        st.discovered = true;
        this.discoveredStatues++;
        events.push({
          type: 'statueDiscovered',
          id: st.id,
          name: st.name,
          absorbRadius: st.absorbRadius,
          count: this.discoveredStatues,
          total: this.statues.length,
          x: st.x,
          y: st.y,
          z: st.z,
        });
      }

      const touchDist = b.radius + st.radius;
      if (dist < touchDist) {
        if (b.radius >= st.absorbRadius) {
          st.absorbed = true;
          this.absorbedStatues++;
          b.integrity = Math.min(1.0, b.integrity + 0.45);
          const gained = this._applyPickupGrowth(st.absorbRadius, 0.35);
          this._recordAbsorbedOnly(st.id, st.kind, 0xfbbf24, st.radius, st.height, st.x, st.z);
          events.push({
            type: 'statueAbsorbed',
            id: st.id,
            name: st.name,
            gained,
            x: st.x,
            y: st.y,
            z: st.z,
          });
        } else {
          // Gentle friendly bounce off statue pedestal when snowball is not yet big enough!
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          b.x = st.x + nx * (touchDist + 0.05);
          b.z = st.z + nz * (touchDist + 0.05);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.38 * vn * nx;
            b.vz -= 1.38 * vn * nz;
          }
        }
      }
    }
  }

  _applyHardBump(target, nx, nz, impactSpeed, events, damageMult = 1.0) {
    const b = this.ball;
    const cfg = CONFIG.ball;

    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) {
      b.vx -= (1 + cfg.wallBounce) * vn * nx;
      b.vz -= (1 + cfg.wallBounce) * vn * nz;
    }

    if (impactSpeed >= cfg.shatterImpactSpeed) {
      b.integrity = 0;
      this.gameOver = true;
      this.failReason = 'shattered';
      events.push({ type: 'shatter', reason: 'impact', target, speed: impactSpeed, x: b.x, y: b.y, z: b.z });
      return true;
    }

    if (impactSpeed >= cfg.bumpMinSpeed) {
      const severity = clamp((impactSpeed - cfg.bumpMinSpeed) / (cfg.shatterImpactSpeed - cfg.bumpMinSpeed), 0.15, 1.0);
      const damage = severity * cfg.bumpIntegrityScale * damageMult * (1 + b.wetness * 0.35);
      b.integrity = Math.max(0, b.integrity - damage);
      b.radius = Math.max(cfg.minRadius - 0.01, b.radius - cfg.bumpRadiusLoss * severity);

      const kick = cfg.bumpBalanceKick * (0.55 + severity) * (1 - this.mouse.crouch * 0.35);
      this.mouse.vbx += nx * kick;
      this.mouse.vbz += nz * kick;

      events.push({ type: 'bump', target, speed: impactSpeed, damage, x: b.x, y: b.y, z: b.z });

      if (b.integrity <= 0) {
        this.gameOver = true;
        this.failReason = 'shattered';
        events.push({ type: 'shatter', reason: 'integrity', target, speed: impactSpeed, x: b.x, y: b.y, z: b.z });
        return true;
      }
      if (b.radius <= cfg.minRadius) {
        this.gameOver = true;
        this.failReason = 'melted';
        events.push({ type: 'shatter', reason: 'melted', x: b.x, y: b.y, z: b.z, speed: impactSpeed });
        return true;
      }
    }
    return false;
  }

  _collideCircleWithBuilding(bld) {
    const b = this.ball;
    const yaw = bld.yaw || 0;
    const dx = b.x - bld.x;
    const dz = b.z - bld.z;
    const cosN = Math.cos(-yaw);
    const sinN = Math.sin(-yaw);
    const lx = cosN * dx - sinN * dz;
    const lz = sinN * dx + cosN * dz;

    let hit = false;
    let pushLx = 0;
    let pushLz = 0;
    let nLx = 0;
    let nLz = 1;

    if (bld.shape === 'wedge') {
      const hw = bld.width * 0.5;
      const hd = bld.depth * 0.5;
      const v0 = { x: 0, z: -hd };
      const v1 = { x: hw, z: hd };
      const v2 = { x: -hw, z: hd };
      const edges = [[v0, v1], [v1, v2], [v2, v0]];

      let bestDistSq = Infinity;
      let bestCx = 0;
      let bestCz = 0;
      for (let i = 0; i < 3; i++) {
        const c = closestPointOnSegment2D(lx, lz, edges[i][0].x, edges[i][0].z, edges[i][1].x, edges[i][1].z);
        const ex = lx - c.x;
        const ez = lz - c.z;
        const dSq = ex * ex + ez * ez;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestCx = c.x;
          bestCz = c.z;
        }
      }

      const inside = pointInTriangle2D(lx, lz, v0, v1, v2);
      if (inside || bestDistSq < b.radius * b.radius) {
        hit = true;
        const dist = Math.sqrt(bestDistSq);
        if (inside) {
          const ex = bestCx - lx;
          const ez = bestCz - lz;
          const eLen = Math.hypot(ex, ez) || 1;
          nLx = ex / eLen;
          nLz = ez / eLen;
          pushLx = bestCx + nLx * b.radius;
          pushLz = bestCz + nLz * b.radius;
        } else {
          nLx = dist > 1e-5 ? (lx - bestCx) / dist : 0;
          nLz = dist > 1e-5 ? (lz - bestCz) / dist : -1;
          pushLx = bestCx + nLx * b.radius;
          pushLz = bestCz + nLz * b.radius;
        }
      }
    } else {
      const hw = bld.width * 0.5;
      const hd = bld.depth * 0.5;
      const cx = clamp(lx, -hw, hw);
      const cz = clamp(lz, -hd, hd);
      const ex = lx - cx;
      const ez = lz - cz;
      const dSq = ex * ex + ez * ez;
      if (dSq < b.radius * b.radius) {
        hit = true;
        const dist = Math.sqrt(dSq);
        if (dist > 1e-5) {
          nLx = ex / dist;
          nLz = ez / dist;
          pushLx = cx + nLx * b.radius;
          pushLz = cz + nLz * b.radius;
        } else {
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);
          if (penX < penZ) {
            nLx = lx >= 0 ? 1 : -1;
            nLz = 0;
            pushLx = nLx * (hw + b.radius);
            pushLz = lz;
          } else {
            nLx = 0;
            nLz = lz >= 0 ? 1 : -1;
            pushLx = lx;
            pushLz = nLz * (hd + b.radius);
          }
        }
      }
    }

    if (!hit) return null;
    const cosP = Math.cos(yaw);
    const sinP = Math.sin(yaw);
    return {
      wx: bld.x + cosP * pushLx - sinP * pushLz,
      wz: bld.z + sinP * pushLx + cosP * pushLz,
      nx: cosP * nLx - sinP * nLz,
      nz: sinP * nLx + cosP * nLz,
    };
  }

  _handleCollisions(dt, events) {
    const b = this.ball;
    const bounds = this.world.bounds;
    const margin = CONFIG.world.wallMargin;

    for (const [id, t] of this._bumpedCooldowns.entries()) {
      const next = t - dt;
      if (next <= 0) this._bumpedCooldowns.delete(id);
      else this._bumpedCooldowns.set(id, next);
    }

    // 1. Soft void-edge blizzard pushback (replaces harsh perimeter wall-shatter!)
    const se = CONFIG.softEdge;
    const absX = Math.abs(b.x);
    const absZ = Math.abs(b.z);
    const wx = clamp((absX - se.innerX) / (se.outerX - se.innerX), 0, 1);
    const wz = clamp((absZ - se.innerZ) / (se.outerZ - se.innerZ), 0, 1);
    this.edgeWarning = Math.max(wx, wz);
    if (wx > 0) {
      b.vx -= Math.sign(b.x) * wx * se.pushAccel * dt;
      if (absX > se.outerX) b.x = Math.sign(b.x) * se.outerX;
    }
    if (wz > 0) {
      b.vz -= Math.sign(b.z) * wz * se.pushAccel * dt;
      if (absZ > se.outerZ) b.z = Math.sign(b.z) * se.outerZ;
    }

    // 2. Spatial-hash query for nearby buildings, lamps, trees & props
    const nearby = this.world.queryNearby(b.x, b.z, Math.max(8, b.radius + 6));

    // Buildings (always solid obstacles)
    for (let i = 0; i < nearby.buildings.length; i++) {
      const bld = nearby.buildings[i];
      const res = this._collideCircleWithBuilding(bld);
      if (!res) continue;
      const relSpeed = Math.max(0, -(b.vx * res.nx + b.vz * res.nz));
      b.x = res.wx;
      b.z = res.wz;
      if (!this._bumpedCooldowns.has(bld.id)) {
        this._bumpedCooldowns.set(bld.id, 0.16);
        if (this._applyHardBump('wall', res.nx, res.nz, relSpeed, events, 1.0)) return;
      }
    }

    // Streetlamps (uprootable at r >= 2.35!)
    for (let i = 0; i < nearby.lamps.length; i++) {
      const lamp = nearby.lamps[i];
      if (lamp.absorbed) continue;
      const dx = b.x - lamp.x;
      const dz = b.z - lamp.z;
      const dist = Math.hypot(dx, dz);
      const minDist = b.radius + lamp.radius;
      if (dist < minDist) {
        if (b.radius * CONFIG.ball.absorbRatio >= lamp.absorbRadius) {
          lamp.absorbed = true;
          this._recordAbsorbed(lamp.id, 'lamp', lamp.color, lamp.radius, lamp.height, lamp.x, lamp.z, lamp.absorbRadius, lamp.bonus, events);
        } else {
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          const relSpeed = Math.max(0, -(b.vx * nx + b.vz * nz));
          b.x = lamp.x + nx * minDist;
          b.z = lamp.z + nz * minDist;
          if (!this._bumpedCooldowns.has(lamp.id)) {
            this._bumpedCooldowns.set(lamp.id, 0.18);
            if (this._applyHardBump('lamp', nx, nz, relSpeed, events, 1.25)) return;
          }
        }
      }
    }

    // Winter pine trees (uprootable at r >= 2.00!)
    for (let i = 0; i < nearby.trees.length; i++) {
      const tree = nearby.trees[i];
      if (tree.absorbed) continue;
      const dx = b.x - tree.x;
      const dz = b.z - tree.z;
      const dist = Math.hypot(dx, dz);
      const minDist = b.radius + tree.radius;
      if (dist < minDist) {
        if (b.radius * CONFIG.ball.absorbRatio >= tree.absorbRadius) {
          tree.absorbed = true;
          this._recordAbsorbed(tree.id, 'tree', tree.color, tree.radius, tree.height, tree.x, tree.z, tree.absorbRadius, tree.bonus, events);
        } else {
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          const relSpeed = Math.max(0, -(b.vx * nx + b.vz * nz));
          b.x = tree.x + nx * minDist;
          b.z = tree.z + nz * minDist;
          if (!this._bumpedCooldowns.has(tree.id)) {
            this._bumpedCooldowns.set(tree.id, 0.18);
            if (this._applyHardBump('prop', nx, nz, relSpeed, events, 0.9)) return;
          }
        }
      }
    }

    // 5-Tier Katamari Props (trash -> gear -> benches/carts/newsstands -> parkedcar -> kiosk/ornament)
    for (let i = 0; i < nearby.props.length; i++) {
      const prop = nearby.props[i];
      if (prop.absorbed) continue;
      const dx = b.x - prop.x;
      const dz = b.z - prop.z;
      const dist = Math.hypot(dx, dz);
      const minDist = b.radius + prop.radius;
      if (dist < minDist) {
        if (b.radius * CONFIG.ball.absorbRatio >= prop.absorbRadius) {
          prop.absorbed = true;
          this._recordAbsorbed(prop.id, prop.kind, prop.color, prop.radius, prop.height, prop.x, prop.z, prop.absorbRadius, prop.bonus, events);
        } else {
          const nx = dist > 1e-5 ? dx / dist : 0;
          const nz = dist > 1e-5 ? dz / dist : 1;
          const relSpeed = Math.max(0, -(b.vx * nx + b.vz * nz));
          b.x = prop.x + nx * minDist;
          b.z = prop.z + nz * minDist;
          if (!this._bumpedCooldowns.has(prop.id)) {
            this._bumpedCooldowns.set(prop.id, 0.16);
            if (this._applyHardBump('prop', nx, nz, relSpeed, events, 1.0)) return;
          }
        }
      }
    }

    // 3D Traffic Light Poles (uprootable at r >= 2.55!)
    const lights = this.world.trafficLights;
    for (let i = 0; i < lights.length; i++) {
      const tl = lights[i];
      if (tl.absorbed) continue;
      const dx = b.x - tl.x;
      const dz = b.z - tl.z;
      const dist = Math.hypot(dx, dz);
      const minDist = b.radius + tl.radius;
      if (dist < minDist) {
        if (b.radius * CONFIG.ball.absorbRatio >= tl.absorbRadius) {
          tl.absorbed = true;
          this._recordAbsorbed(tl.id, 'trafficlight', tl.color, tl.radius, tl.height, tl.x, tl.z, tl.absorbRadius, tl.bonus, events);
        } else {
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          const relSpeed = Math.max(0, -(b.vx * nx + b.vz * nz));
          b.x = tl.x + nx * minDist;
          b.z = tl.z + nz * minDist;
          if (!this._bumpedCooldowns.has(tl.id)) {
            this._bumpedCooldowns.set(tl.id, 0.18);
            if (this._applyHardBump('lamp', nx, nz, relSpeed, events, 1.15)) return;
          }
        }
      }
    }

    // 3. Moving NYC Yellow Taxis, Black Sedans & DSNY Snowplows (absorbable at r >= 3.10 / 3.90!)
    for (let i = 0; i < this.world.vehicles.length; i++) {
      const v = this.world.vehicles[i];
      if (v.absorbed) continue;
      const dx = b.x - v.x;
      const dz = b.z - v.z;
      if (dx * dx + dz * dz > (v.halfLength + b.radius + 1.5) ** 2) continue;

      const yaw = v.yaw || 0;
      const cosN = Math.cos(-yaw);
      const sinN = Math.sin(-yaw);
      const lx = cosN * dx - sinN * dz;
      const lz = sinN * dx + cosN * dz;
      const cx = clamp(lx, -v.halfWidth, v.halfWidth);
      const cz = clamp(lz, -v.halfLength, v.halfLength);
      const ex = lx - cx;
      const ez = lz - cz;
      const dist = Math.hypot(ex, ez);
      if (dist < b.radius) {
        if (b.radius * CONFIG.ball.absorbRatio >= v.absorbRadius) {
          v.absorbed = true;
          v._respawnTimer = CONFIG.traffic.vehicleRespawnDelay;
          this._recordAbsorbed(v.id, v.type, v.color, v.halfLength * 0.65, v.height, v.x, v.z, v.absorbRadius, v.bonus, events);
          continue;
        }

        const nLx = dist > 1e-5 ? ex / dist : (lx >= 0 ? 1 : -1);
        const nLz = dist > 1e-5 ? ez / dist : 0;
        const cosP = Math.cos(yaw);
        const sinP = Math.sin(yaw);
        const nx = cosP * nLx - sinP * nLz;
        const nz = sinP * nLx + cosP * nLz;
        const wx = v.x + cosP * (cx + nLx * b.radius) - sinP * (cz + nLz * b.radius);
        const wz = v.z + sinP * (cx + nLx * b.radius) + cosP * (cz + nLz * b.radius);
        const relSpeed = Math.hypot(b.vx - v.vx, b.vz - v.vz);

        b.x = wx;
        b.z = wz;
        const effectiveImpact =
          v.type === 'plow'
            ? Math.max(relSpeed, CONFIG.ball.shatterImpactSpeed)
            : v.type === 'holiday_truck' || v.type === 'truck'
              ? relSpeed * 1.15
              : relSpeed;
        if (this._applyHardBump('vehicle', nx, nz, effectiveImpact, events, 1.8)) return;
      }
    }
  }

  step(dt, input = {}) {
    const events = [];
    if (this.gameOver) return events;

    const stepDt = Math.min(Math.max(0, dt || 0), 0.05);
    if (stepDt <= 0) return events;

    this._capturePrevState();
    this.time += stepDt;
    this._meltEventCooldown = Math.max(0, this._meltEventCooldown - stepDt);
    this._steamEventCooldown = Math.max(0, this._steamEventCooldown - stepDt);
    this._driftEventCooldown = Math.max(0, this._driftEventCooldown - stepDt);
    this.rampBoostTimer = Math.max(0, this.rampBoostTimer - stepDt);
    this._rampBoostCooldown = Math.max(0, this._rampBoostCooldown - stepDt);

    this.world.stepVehicles(stepDt, this.ball, events);
    this._updateWind(stepDt, events);
    this._updateSanta(stepDt, events);

    const b = this.ball;
    const m = this.mouse;
    const bCfg = CONFIG.ball;
    const balCfg = CONFIG.balance;

    const rawForward = clamp(Number(input.forward) || 0, -1, 1);
    const rawRight = clamp(Number(input.right) || 0, -1, 1);
    const yaw = Number.isFinite(input.cameraYaw) ? input.cameraYaw : CONFIG.ball.startCameraYaw;
    const brace = Boolean(input.brace);
    const sprint = Boolean(input.sprint) && !brace;
    const hopPressed = Boolean(input.hop);

    b.hopCooldown = Math.max(0, b.hopCooldown - stepDt);
    if (b.grounded) {
      this._coyoteTimer = bCfg.hopCoyoteTime;
    } else {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - stepDt);
    }
    if (hopPressed) {
      this._hopBufferTimer = bCfg.hopBufferTime;
    } else {
      this._hopBufferTimer = Math.max(0, this._hopBufferTimer - stepDt);
    }

    const sprintTarget = sprint ? 1.0 : 0.0;
    b.sprintLevel += (sprintTarget - b.sprintLevel) * (1 - Math.exp(-bCfg.sprintRampRate * stepDt));

    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    let worldInX = rx * rawRight + fx * rawForward;
    let worldInZ = rz * rawRight + fz * rawForward;
    const inLen = Math.hypot(worldInX, worldInZ);
    if (inLen > 1) {
      worldInX /= inLen;
      worldInZ /= inLen;
    }

    const inBlend = 1 - Math.exp(-balCfg.inputRampRate * stepDt);
    this._smoothInX += (worldInX - this._smoothInX) * inBlend;
    this._smoothInZ += (worldInZ - this._smoothInZ) * inBlend;

    const crouchTarget = brace ? 1.0 : 0.0;
    m.crouch += (crouchTarget - m.crouch) * (1 - Math.exp(-balCfg.braceRampRate * stepDt));

    const surf = this.world.getSurfaceInfo(b.x, b.z);
    this.surface = surf;

    // Snowball Hop launch (supports coyote time + input buffer + ramp launch boost!)
    if (this._hopBufferTimer > 0 && this._coyoteTimer > 0 && b.hopCooldown <= 0) {
      const rampLaunch = surf.zone === 'ramp' || this.rampBoostTimer > 0.5 ? bCfg.hopRampMult : 1.0;
      const rDeltaHop = Math.max(0, b.radius - bCfg.startRadius);
      b.vy = (bCfg.hopVelocity + rDeltaHop * bCfg.hopRadiusBonus) * rampLaunch;
      b.grounded = false;
      b.airHeight = Math.max(b.airHeight, 0.04);
      b.hopCooldown = bCfg.hopCooldown;
      this._coyoteTimer = 0;
      this._hopBufferTimer = 0;
      events.push({ type: 'hop', x: b.x, y: b.y, z: b.z, rampBoosted: rampLaunch > 1 });
    }

    const airborne = !b.grounded || b.airHeight > 0.22;
    const onIce = !airborne && surf.surface === 'ice';
    const onSalt = !airborne && surf.surface === 'salt';
    const inSteam = !airborne && surf.surface === 'steam';
    const onSnow = !airborne && surf.surface === 'snow';

    if (!airborne && surf.onSidewalk !== this._lastOnSidewalk && surf.zone !== 'ramp' && surf.zone !== 'park') {
      const goingUp = surf.onSidewalk;
      const spd = Math.hypot(b.vx, b.vz);
      const impact = clamp(spd / 5.5, 0.25, 1.15);
      const nx = spd > 0.2 ? -b.vx / spd : 0;
      const nz = spd > 0.2 ? -b.vz / spd : 0;
      const curbScale = (1 - m.crouch * 0.45) * balCfg.curbKick * impact * (goingUp ? 1.0 : -0.6);
      m.vbx += nx * curbScale;
      m.vbz += nz * curbScale;
      events.push({ type: 'curbHop', goingUp, x: b.x, z: b.z, impact });
      this._lastOnSidewalk = surf.onSidewalk;
    } else if (surf.zone === 'ramp' || surf.zone === 'park') {
      this._lastOnSidewalk = surf.onSidewalk;
    }

    // 4. Size-escalating, slippery 2nd-order balance dynamics + Active Clinging Brace!
    const radiusDelta = Math.max(0, b.radius - bCfg.startRadius);
    const sizeFactor = clamp(radiusDelta / (bCfg.maxRadius - bCfg.startRadius), 0, 1);
    const balMagPre = Math.hypot(m.bx, m.bz);
    const activeSteer = clamp(Math.hypot(this._smoothInX, this._smoothInZ), 0, 1);

    const rimT = smoothstep(balCfg.rimFalloffStart, balCfg.rimFalloffEnd, balMagPre);
    const leverage = lerp(1.0, balCfg.rimMinControl, rimT);

    // Allow full manual walking authority on top of the snowball during wind gusts:
    // if player over-pushes opposite the wind, they walk past center and fall off the opposite (upwind) side!
    const windActive = this.wind.strength > 0.04 || this.wind.warningLevel > 0.25;
    const inMag = Math.hypot(this._smoothInX, this._smoothInZ);
    const opposeWind = windActive && inMag > 0.05
      ? clamp(-(this._smoothInX * this.wind.dirX + this._smoothInZ * this.wind.dirZ) / inMag, 0, 1)
      : 0;
    const stormAuthority = clamp(this.wind.strength * 1.15 + this.wind.warningLevel * 0.35, 0, 1);
    const targetScale = lerp(balCfg.moveTarget, balCfg.windCounterWalkTarget, stormAuthority * (0.45 + 0.55 * opposeWind));
    const targetBx = this._smoothInX * targetScale;
    const targetBz = this._smoothInZ * targetScale;

    const toppleBoostScale = this.rampBoostTimer > 0 ? 0.55 : 1.0;
    const sprintToppleScale = lerp(1.0, bCfg.sprintToppleMult, b.sprintLevel);
    const toppleK = balCfg.gravityTopple * (1 + sizeFactor * balCfg.sizeToppleScale) * lerp(1.0, balCfg.braceToppleMult, m.crouch) * toppleBoostScale * sprintToppleScale;
    let abx = m.bx * toppleK;
    let abz = m.bz * toppleK;

    // Passive Space/Shift without WASD slides on big balls; active WASD while bracing boosts responsive grip!
    const passiveCenterScale = lerp(
      1.0,
      lerp(balCfg.bracePassiveCenterSmall, balCfg.bracePassiveCenterLarge, sizeFactor),
      m.crouch * (1 - activeSteer)
    );
    const activeBraceBoost = lerp(1.0, balCfg.braceActiveSteerBoost, m.crouch * activeSteer);
    const stormWalkBoost = lerp(1.0, balCfg.windWalkAuthorityBoost, stormAuthority * inMag);
    const footK = balCfg.footworkSpring
      * (1 - sizeFactor * balCfg.sizeFootworkPenalty)
      * (onIce ? balCfg.iceControlFactor : 1.0)
      * leverage
      * passiveCenterScale
      * activeBraceBoost
      * stormWalkBoost;
    abx += (targetBx - m.bx) * footK;
    abz += (targetBz - m.bz) * footK;

    // Larger snowballs are slipperier (lower damping) and brace damping tapers down with size
    const sizeDamp = 1 - sizeFactor * balCfg.sizeDampPenalty;
    const braceDampMult = lerp(balCfg.braceDampingMin, balCfg.braceDampingMaxSize, sizeFactor);
    const dampK = balCfg.dampingBase
      * sizeDamp
      * (onIce ? balCfg.iceDampingFactor : 1.0)
      * lerp(1.0, braceDampMult, m.crouch)
      * (0.45 + 0.55 * leverage);
    abx -= m.vbx * dampK;
    abz -= m.vbz * dampK;

    // Deterministic rolling-crust lateral slip shear on large moving balls (requires live WASD micro-adjustments!)
    const preSpeed = Math.hypot(b.vx, b.vz);
    if (sizeFactor > 0.05 && preSpeed > 0.5) {
      const shearAmp = sizeFactor * Math.min(preSpeed, 12) * balCfg.slipShearScale * (1 - m.crouch * 0.35);
      const latX = -b.vz / preSpeed;
      const latZ = b.vx / preSpeed;
      const wave = Math.sin(this.time * 2.1 + b.x * 0.14 + b.z * 0.11);
      abx += latX * shearAmp * wave;
      abz += latZ * shearAmp * wave;
    }

    const accelX = (b.vx - this._prevVx) / stepDt;
    const accelZ = (b.vz - this._prevVz) / stepDt;
    const kickMult = (1 + sizeFactor * balCfg.sizeInertialScale) * (onIce ? balCfg.iceDriftBoost : 1.0) * lerp(1.0, 0.72, m.crouch) * toppleBoostScale;
    abx -= accelX * balCfg.inertialKick * kickMult;
    abz -= accelZ * balCfg.inertialKick * kickMult;

    abx -= surf.slopeX * balCfg.slopeTilt;
    abz -= surf.slopeZ * balCfg.slopeTilt;

    if (this.wind.strength > 0.001) {
      const windMag = Math.min(balCfg.windPushMax, balCfg.windPushBase + radiusDelta * balCfg.windPushPerRadius);
      const braceWind = lerp(1.0, balCfg.braceWindMult, m.crouch);
      abx += this.wind.dirX * windMag * this.wind.strength * braceWind;
      abz += this.wind.dirZ * windMag * this.wind.strength * braceWind;
    }

    m.vbx = clamp(m.vbx + abx * stepDt, -balCfg.maxVelClamp, balCfg.maxVelClamp);
    m.vbz = clamp(m.vbz + abz * stepDt, -balCfg.maxVelClamp, balCfg.maxVelClamp);
    m.bx = clamp(m.bx + m.vbx * stepDt, -balCfg.maxOffsetClamp, balCfg.maxOffsetClamp);
    m.bz = clamp(m.bz + m.vbz * stepDt, -balCfg.maxOffsetClamp, balCfg.maxOffsetClamp);

    const leanBlend = 1 - Math.exp(-14.0 * stepDt);
    m.leanX += (m.bx * 0.65 + m.vbx * 0.14 - m.leanX) * leanBlend;
    m.leanZ += (m.bz * 0.65 + m.vbz * 0.14 - m.leanZ) * leanBlend;

    // 5. Ball locomotion driven by mouse lean + paw push + slope gravity + Sled Boost Ramps!
    const preRampSpeed = Math.hypot(b.vx, b.vz);
    if (surf.zone === 'ramp') {
      const sLen = Math.hypot(surf.slopeX, surf.slopeZ);
      if (preRampSpeed > 1.2 || sLen > 0.04) {
        this.rampBoostTimer = 2.6;
        if (this._rampBoostCooldown <= 0) {
          this._rampBoostCooldown = 3.5;
          events.push({
            type: 'rampBoost',
            rampName: surf.rampName || 'Snow Ramp',
            x: b.x,
            y: b.y,
            z: b.z,
          });
        }
      }
    }
    const sizeInertia = Math.pow(b.radius / bCfg.startRadius, 0.25);
    const sprintAccelScale = lerp(1.0, bCfg.sprintAccelMult, b.sprintLevel);
    const sprintSpeedScale = lerp(1.0, bCfg.sprintSpeedMult, b.sprintLevel);
    const driveAccel = (bCfg.accelBase / sizeInertia) * (onIce ? 0.56 : 1.0) * sprintAccelScale;
    const pawPush = (bCfg.pawPushBase / sizeInertia) * (onIce ? 0.42 : 1.0) * sprintAccelScale;
    const baseMaxSpeed = bCfg.maxSpeedBase + radiusDelta * bCfg.maxSpeedBonusPerRadius;
    const maxSpeed = (this.rampBoostTimer > 0 ? baseMaxSpeed * 1.38 : baseMaxSpeed) * sprintSpeedScale;

    let ballAx = m.bx * driveAccel + this._smoothInX * pawPush;
    let ballAz = m.bz * driveAccel + this._smoothInZ * pawPush;
    ballAx -= surf.slopeX * bCfg.slopeGravity;
    ballAz -= surf.slopeZ * bCfg.slopeGravity;
    if (surf.zone === 'ramp') {
      const sLen = Math.hypot(surf.slopeX, surf.slopeZ);
      if (sLen > 1e-4) {
        ballAx += (-surf.slopeX / sLen) * 14.0;
        ballAz += (-surf.slopeZ / sLen) * 14.0;
      }
    }

    if (this.wind.strength > 0.001) {
      const lateralWind = (CONFIG.wind.lateralAccelBase + radiusDelta * CONFIG.wind.lateralAccelPerRadius) / Math.pow(sizeInertia, 0.35);
      const braceWindBall = lerp(1.0, 0.55, m.crouch);
      ballAx += this.wind.dirX * lateralWind * this.wind.strength * braceWindBall;
      ballAz += this.wind.dirZ * lateralWind * this.wind.strength * braceWindBall;
    }

    this._prevVx = b.vx;
    this._prevVz = b.vz;

    b.vx += ballAx * stepDt;
    b.vz += ballAz * stepDt;

    const smoothLen = Math.hypot(this._smoothInX, this._smoothInZ);
    const preDriftSpeed = Math.hypot(b.vx, b.vz);
    let targetDrift = 0;
    if (smoothLen > 0.15) {
      const dxDir = this._smoothInX / smoothLen;
      const dzDir = this._smoothInZ / smoothLen;
      const latX = -dzDir;
      const latZ = dxDir;
      const vLat = b.vx * latX + b.vz * latZ;
      if (!airborne && smoothLen > 0.25 && preDriftSpeed > 3.5) {
        targetDrift = clamp((Math.abs(vLat) - 1.8) / 4.5, 0, 1);
      }
      const latGrip = airborne ? 0.4 : (onIce ? bCfg.lateralGripIce : bCfg.lateralGripSnow);
      const latRemove = vLat * (1 - Math.exp(-latGrip * stepDt));
      b.vx -= latX * latRemove;
      b.vz -= latZ * latRemove;
    }
    b.driftIntensity += (targetDrift - b.driftIntensity) * (1 - Math.exp(-12.0 * stepDt));
    if (b.driftIntensity > 0.35 && this._driftEventCooldown <= 0 && !airborne) {
      this._driftEventCooldown = 0.14;
      events.push({ type: 'drift', intensity: b.driftIntensity, x: b.x, y: b.y, z: b.z });
    }

    const baseDrag =
      surf.surface === 'ice'
        ? bCfg.dragIce
        : surf.surface === 'salt'
          ? bCfg.dragSalt
          : surf.surface === 'steam'
            ? bCfg.dragSteam
            : bCfg.dragSnow;
    const braceBrakeScale = 1 - activeSteer * 0.88;
    const damp = Math.exp(-(baseDrag + m.crouch * bCfg.braceBrakeDrag * braceBrakeScale * (onIce ? 0.35 : 1.0)) * stepDt);
    b.vx *= damp;
    b.vz *= damp;

    const speed = Math.hypot(b.vx, b.vz);
    if (speed > maxSpeed) {
      const s = maxSpeed / speed;
      b.vx *= s;
      b.vz *= s;
    }

    const prevX = b.x;
    const prevZ = b.z;
    b.x += b.vx * stepDt;
    b.z += b.vz * stepDt;

    // 6. Collisions & 5-tier pickup / uproot / vehicle absorption
    this._handleCollisions(stepDt, events);
    if (this.gameOver) return events;

    const dx = b.x - prevX;
    const dz = b.z - prevZ;
    this._updateBallRotation(dx, dz);

    const afterSurf = this.world.getSurfaceInfo(b.x, b.z);
    this.surface = afterSurf;

    // Vertical hop integration & landing event
    if (!b.grounded || b.airHeight > 0 || b.vy > 0) {
      b.vy -= bCfg.hopGravity * stepDt;
      b.airHeight += b.vy * stepDt;
      if (b.airHeight <= 0) {
        const impact = clamp(-b.vy / 12.0, 0.25, 1.0);
        const wasAirborne = !b.grounded;
        b.airHeight = 0;
        b.vy = 0;
        b.grounded = true;
        if (wasAirborne) {
          events.push({ type: 'land', impact, x: b.x, y: afterSurf.height + b.radius, z: b.z });
        }
      }
    }
    b.y = afterSurf.height + b.radius + b.airHeight;

    this.distance += Math.hypot(b.x - this._lastPosX, b.z - this._lastPosZ);
    this._lastPosX = b.x;
    this._lastPosZ = b.z;
    this._checkLandmarks(events);
    this._checkStatues(events);

    // 7. Noticeable snow absorption fading smoothly to 0 at r >= 0.95m + crack repair & drying
    b.snowAbsorbRate = 0;
    if (onSnow) {
      if (bCfg.growthPerMeter > 0) {
        const movedDist = Math.hypot(dx, dz);
        const snowFade = smoothstep(bCfg.snowGrowthMaxRadius ?? 0.95, 0.68, b.radius);
        if (movedDist > 1e-4 && snowFade > 0 && b.radius < bCfg.maxRadius) {
          const rDelta = Math.max(0, b.radius - bCfg.startRadius);
          const taper = 1 / (1 + rDelta * (bCfg.snowGrowthTaper ?? 0.32));
          const prevR = b.radius;
          b.radius = Math.min(bCfg.maxRadius, b.radius + movedDist * bCfg.growthPerMeter * taper * snowFade);
          b.maxRadius = Math.max(b.maxRadius, b.radius);
          b.snowAbsorbRate = (b.radius - prevR) / stepDt;
        }
      }
      b.integrity = Math.min(1.0, b.integrity + bCfg.repairPerSecond * stepDt);
      b.wetness = Math.max(0.0, b.wetness - bCfg.dryPerSecond * stepDt);
    } else if (onSalt) {
      b.radius -= bCfg.saltMeltRate * stepDt;
      b.integrity = Math.max(0, b.integrity - bCfg.saltIntegrityDrain * stepDt);
      b.wetness = Math.min(1.0, b.wetness + bCfg.saltWetRate * stepDt);
      if (this._meltEventCooldown <= 0) {
        this._meltEventCooldown = 0.25;
        events.push({ type: 'melt', source: 'salt', rate: bCfg.saltMeltRate, x: b.x, z: b.z });
      }
    } else if (inSteam) {
      b.radius -= bCfg.steamMeltRate * stepDt;
      b.integrity = Math.max(0, b.integrity - bCfg.steamIntegrityDrain * stepDt);
      b.wetness = Math.min(1.0, b.wetness + bCfg.steamWetRate * stepDt);
      if (this._meltEventCooldown <= 0) {
        this._meltEventCooldown = 0.22;
        events.push({ type: 'melt', source: 'steam', rate: bCfg.steamMeltRate, x: b.x, z: b.z });
      }
      if (this._steamEventCooldown <= 0) {
        this._steamEventCooldown = 0.35;
        events.push({ type: 'steam', intensity: 1.0, x: b.x, z: b.z });
      }
    } else if (onIce) {
      b.wetness = Math.max(0.0, b.wetness - bCfg.dryPerSecond * 0.35 * stepDt);
    }

    if (onSnow && Math.hypot(b.x - this._lastTrailX, b.z - this._lastTrailZ) >= bCfg.trailSampleDist) {
      this._lastTrailX = b.x;
      this._lastTrailZ = b.z;
      this.trailPoints.push({ x: b.x, z: b.z, r: b.radius });
      if (this.trailPoints.length > bCfg.maxTrailPoints) this.trailPoints.shift();
    }

    // 8. Balance thresholds & smooth animation fields
    const balMag = Math.hypot(m.bx, m.bz);
    m.scramble = balMag >= balCfg.warningThreshold
      ? clamp((balMag - balCfg.warningThreshold) / (balCfg.fallThreshold - balCfg.warningThreshold), 0, 1)
      : 0;
    if (balMag >= balCfg.slipThreshold) {
      b.integrity = Math.max(0, b.integrity - balCfg.slipIntegrityDrain * stepDt);
    }

    const finalSpeed = Math.hypot(b.vx, b.vz);
    let targetHeading = m.heading;
    if (finalSpeed > 0.32) targetHeading = Math.atan2(b.vx, b.vz);
    else if (smoothLen > 0.15) targetHeading = Math.atan2(this._smoothInX, this._smoothInZ);
    m.heading = lerpAngle(m.heading, targetHeading, 1 - Math.exp(-10.5 * stepDt));
    m.runPhase += (finalSpeed * 3.1 + m.scramble * 7.5 + 0.5) * (1 + b.sprintLevel * 0.85) * stepDt;
    m.tailWag += (2.8 + m.scramble * 12.0 + this.wind.strength * 4.0) * stepDt;

    // 9. Failure checks (crisp 0.06s fallGraceTime)
    if (balMag >= balCfg.fallThreshold) {
      this._fallGraceTimer += stepDt;
      if (this._fallGraceTimer >= (balCfg.fallGraceTime ?? 0)) {
        this.gameOver = true;
        this.failReason = 'fell';
        events.push({ type: 'fall', x: b.x, y: b.y, z: b.z, bx: m.bx, bz: m.bz });
      }
    } else {
      if (balMag < 0.98) this._fallGraceTimer = 0;
      if (b.radius <= bCfg.minRadius) {
        this.gameOver = true;
        this.failReason = 'melted';
        events.push({ type: 'shatter', reason: 'melted', x: b.x, y: b.y, z: b.z, speed: finalSpeed });
      } else if (b.integrity <= 0) {
        this.gameOver = true;
        this.failReason = 'shattered';
        events.push({ type: 'shatter', reason: 'integrity', x: b.x, y: b.y, z: b.z, speed: finalSpeed });
      }
    }

    return events;
  }

  getSnapshot() {
    return {
      time: this.time,
      distance: this.distance,
      gameOver: this.gameOver,
      failReason: this.failReason,
      district: this.surface?.district ?? 'Central Park South',
      pickupTier: getPickupTier(this.ball.radius),
      ball: {
        ...this.ball,
        quat: { ...this.ball.quat },
        diameter: this.ball.radius * 2,
        maxDiameter: this.ball.maxRadius * 2,
      },
      mouse: {
        ...this.mouse,
        balanceMag: Math.hypot(this.mouse.bx, this.mouse.bz),
      },
      wind: { ...this.wind },
      santa: { ...this.santa },
      santaGifts: this.santaGifts.map((g) => ({ ...g })),
      edgeWarning: this.edgeWarning,
      discoveredLandmarks: [...this.discoveredLandmarks],
      statues: this.statues.map((st) => ({ ...st })),
      discoveredStatues: this.discoveredStatues,
      absorbedStatues: this.absorbedStatues,
      rampBoostTimer: this.rampBoostTimer,
      surface: { ...this.surface },
      stuckCount: this.stuckDebris.length,
    };
  }
}
