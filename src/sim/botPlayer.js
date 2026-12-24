// Frostpaw Roll v8 — Shared Honest Midtown Sightseeing Bot (pure JS, zero DOM/Three.js)
// Strictly obeys legal player inputs { forward, right, brace } relative to camYaw.
// Brace is ONLY pressed during active wind gusts (wind.state === 'gust').
// Tours Midtown landmarks, avoids buildings smoothly via OBB steering,
// ignores outgrown tiny props (ratio >= tinyNoGrowthRatio), and seeks Discovery Statues & Santa gifts!

import { CONFIG } from './config.js';

const TOUR_ORDER = ['RC', 'BP', 'ES', 'FI', 'HS', 'TS', 'CC', 'CP'];
const AVENUES = [-165, -95, -20, 55, 140];
const STREETS = [-185, -105, -55, 0, 120, 205];

const PROFILES = {
  beginner: {
    name: 'beginner',
    reactionDelay: 0.24,
    baseForward: 0.80,
    seekGain: 0.85,
    dodgeGain: 1.0,
    counterThreshold: 0.56,
    counterGain: 0.92,
  },
  average: {
    name: 'average',
    reactionDelay: 0.12,
    baseForward: 1.0,
    seekGain: 1.0,
    dodgeGain: 1.35,
    counterThreshold: 0.44,
    counterGain: 1.32,
  },
  aggressive: {
    name: 'aggressive',
    reactionDelay: 0.19,
    baseForward: 1.0,
    seekGain: 1.15,
    dodgeGain: 0.85,
    counterThreshold: 0.58,
    counterGain: 1.18,
  },
};

function worldToCameraInput(worldX, worldZ, camYaw) {
  const right = worldX * Math.cos(camYaw) - worldZ * Math.sin(camYaw);
  const forward = -worldX * Math.sin(camYaw) - worldZ * Math.cos(camYaw);
  return { forward, right };
}

function nearestValue(arr, v) {
  let best = arr[0];
  let bestD = Math.abs(v - best);
  for (let i = 1; i < arr.length; i++) {
    const d = Math.abs(v - arr[i]);
    if (d < bestD) {
      bestD = d;
      best = arr[i];
    }
  }
  return best;
}

export function createBotController(profileName = 'average') {
  const profile = PROFILES[profileName] || PROFILES.average;
  let history = [];
  let tick = 0;

  function reset() {
    history = [];
    tick = 0;
  }

  function step(sim, camYaw, dt = CONFIG.fixedDt) {
    tick++;
    const stepDt = Math.max(1 / 120, dt || CONFIG.fixedDt);
    const delayTicks = Math.max(1, Math.round(profile.reactionDelay / stepDt));

    const snap = sim.getSnapshot();
    const ballX = snap.ball.x;
    const ballZ = snap.ball.z;
    const ballR = snap.ball.radius;
    const balMag = snap.mouse.balanceMag;
    const diam = snap.ball.diameter;
    const tinyRatio = CONFIG.ball.tinyNoGrowthRatio ?? 2.5;

    history.push({
      bx: snap.mouse.bx,
      bz: snap.mouse.bz,
      balMag,
      windState: snap.wind.state,
      windDirX: snap.wind.dirX,
      windDirZ: snap.wind.dirZ,
      diam,
    });
    const maxHist = Math.max(40, delayTicks + 4);
    if (history.length > maxHist) history.shift();
    const delayed = history[Math.max(0, history.length - 1 - delayTicks)];

    let bestTarget = null;
    let bestKind = null;
    let bestScore = Infinity;
    let chasingStatue = false;
    let chasingSanta = false;
    let chasingTaxi = false;

    // 1. Prioritize nearby Discovery Statues (undiscovered or ready to absorb)!
    const statues = sim.statues || [];
    for (let i = 0; i < statues.length; i++) {
      const st = statues[i];
      if (st.absorbed) continue;
      if (st.discovered && ballR < st.absorbRadius) continue;
      const d = Math.hypot(st.x - ballX, st.z - ballZ);
      if (d < 48) {
        const score = d * 0.42;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = st;
          bestKind = 'statue';
          chasingStatue = true;
        }
      }
    }

    // 2. Prioritize nearby landed Santa gifts!
    const gifts = sim.santaGifts || [];
    for (let i = 0; i < gifts.length; i++) {
      const g = gifts[i];
      if (g.state !== 'landed') continue;
      const d = Math.hypot(g.x - ballX, g.z - ballZ);
      if (d < 65) {
        const score = d * 0.55;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = g;
          bestKind = 'santaGift';
          chasingSanta = true;
          chasingStatue = false;
        }
      }
    }

    // 4. Compute Midtown sightseeing tour direction FIRST so pickups are chosen forward along our path!
    const discovered = sim.discoveredLandmarks || [];
    const lms = sim.world.mapData.landmarks || [];
    let tourLm = null;
    for (let i = 0; i < TOUR_ORDER.length; i++) {
      const code = TOUR_ORDER[i];
      if (discovered.includes(code)) continue;
      tourLm = lms.find((l) => l.code === code) || null;
      if (tourLm) break;
    }

    let tourX = 0;
    let tourZ = 1;
    if (tourLm) {
      const dx = tourLm.x - ballX;
      const dz = tourLm.z - ballZ;
      const d = Math.hypot(dx, dz) || 1;
      if (d > 38 && ballZ > -188) {
        const nearAve = nearestValue(AVENUES, ballX);
        const nearSt = nearestValue(STREETS, ballZ);
        if (Math.abs(dx) > Math.abs(dz)) {
          const stPull = Math.max(-1, Math.min(1, (nearSt - ballZ) * 0.22));
          tourX = Math.sign(dx);
          tourZ = stPull;
        } else {
          const avePull = Math.max(-1, Math.min(1, (nearAve - ballX) * 0.22));
          tourX = avePull;
          tourZ = Math.sign(dz);
        }
        const tLen = Math.hypot(tourX, tourZ) || 1;
        tourX /= tLen;
        tourZ /= tLen;
      } else {
        tourX = dx / d;
        tourZ = dz / d;
      }
    }

    // 3. Scan nearby right-sized props FORWARD along tour path (never circle backward in Central Park!)
    const near = sim.world.queryNearby(ballX, ballZ, Math.max(20, ballR * 5));
    // When travelling far on an avenue, don't pull sideways off the road into buildings!
    const onOpenTour = !tourLm || Math.hypot(tourLm.x - ballX, tourLm.z - ballZ) < 65;
    for (let i = 0; i < near.props.length; i++) {
      const p = near.props[i];
      if (p.absorbed || p.absorbRadius > ballR) continue;
      if (ballR >= p.absorbRadius * tinyRatio) continue;
      const dx = p.x - ballX;
      const dz = p.z - ballZ;
      const d = Math.hypot(dx, dz);
      const maxSeek = onOpenTour ? 12 : 8;
      if (d < maxSeek && d > 0.01) {
        const forwardDot = (dx * tourX + dz * tourZ) / d;
        if (forwardDot < 0.25) continue;
        const score = d - p.bonus * 12.0;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = p;
          bestKind = p.kind;
          chasingSanta = false;
          chasingStatue = false;
        }
      }
    }

    if (ballR >= CONFIG.world.treeAbsorbRadius && ballR < CONFIG.world.treeAbsorbRadius * tinyRatio && near.trees) {
      for (let i = 0; i < near.trees.length; i++) {
        const t = near.trees[i];
        if (t.absorbed) continue;
        const dx = t.x - ballX;
        const dz = t.z - ballZ;
        const d = Math.hypot(dx, dz);
        if (d < 15 && d > 0.01 && (dx * tourX + dz * tourZ) / d >= 0.25) {
          const score = d - t.bonus * 14.0;
          if (score < bestScore) {
            bestScore = score;
            bestTarget = t;
            bestKind = 'tree';
            chasingSanta = false;
            chasingStatue = false;
          }
        }
      }
    }

    if (ballR >= CONFIG.world.lampAbsorbRadius && ballR < CONFIG.world.lampAbsorbRadius * tinyRatio && near.lamps) {
      for (let i = 0; i < near.lamps.length; i++) {
        const l = near.lamps[i];
        if (l.absorbed) continue;
        const dx = l.x - ballX;
        const dz = l.z - ballZ;
        const d = Math.hypot(dx, dz);
        if (d < 15 && d > 0.01 && (dx * tourX + dz * tourZ) / d >= 0.25) {
          const score = d - l.bonus * 14.0;
          if (score < bestScore) {
            bestScore = score;
            bestTarget = l;
            bestKind = 'lamp';
            chasingSanta = false;
            chasingStatue = false;
          }
        }
      }
    }

    for (let i = 0; i < sim.world.vehicles.length; i++) {
      const v = sim.world.vehicles[i];
      if (v.absorbed || ballR < v.absorbRadius) continue;
      const d = Math.hypot(v.x - ballX, v.z - ballZ);
      if (d < 22) {
        const score = d - v.bonus * 20.0;
        if (score < bestScore) {
          bestScore = score;
          bestTarget = v;
          bestKind = v.type;
          chasingTaxi = true;
          chasingSanta = false;
          chasingStatue = false;
        }
      }
    }

    let seekX = tourX;
    let seekZ = tourZ;
    if (bestTarget) {
      const dx = bestTarget.x - ballX;
      const dz = bestTarget.z - ballZ;
      const d = Math.hypot(dx, dz) || 1;
      const weightTarget = (chasingStatue || chasingSanta || chasingTaxi) ? 0.85 : 0.35;
      seekX = (dx / d) * weightTarget + tourX * (1 - weightTarget);
      seekZ = (dz / d) * weightTarget + tourZ * (1 - weightTarget);
    }

    // 5. Steer smoothly back inward from outer void rim
    if ((sim.edgeWarning || 0) > 0.15) {
      const cLen = Math.hypot(ballX, ballZ) || 1;
      seekX = seekX * 0.25 + (-ballX / cLen) * 0.75;
      seekZ = seekZ * 0.25 + (-ballZ / cLen) * 0.75;
    }

    // 6. Smooth OBB building avoidance so the bot glides cleanly around skyscrapers!
    let dodgeX = 0;
    let dodgeZ = 0;
    let dodgingCar = false;
    const blds = near.buildings || [];
    for (let i = 0; i < blds.length; i++) {
      const bld = blds[i];
      const yaw = bld.yaw || 0;
      const c = Math.cos(-yaw);
      const s = Math.sin(-yaw);
      const dx = ballX - bld.x;
      const dz = ballZ - bld.z;
      const lx = c * dx - s * dz;
      const lz = s * dx + c * dz;
      const hw = bld.width * 0.5;
      const hd = bld.depth * 0.5;
      const cx = Math.max(-hw, Math.min(hw, lx));
      const cz = Math.max(-hd, Math.min(hd, lz));
      const ex = lx - cx;
      const ez = lz - cz;
      const dist = Math.hypot(ex, ez);
      const avoidDist = ballR + 7.5;
      if (dist < avoidDist && dist > 0.001) {
        const w = ((avoidDist - dist) / avoidDist) * 2.8;
        const nLx = ex / dist;
        const nLz = ez / dist;
        const cp = Math.cos(yaw);
        const sp = Math.sin(yaw);
        const nx = cp * nLx - sp * nLz;
        const nz = sp * nLx + cp * nLz;
        dodgeX += nx * w;
        dodgeZ += nz * w;
        // Slide tangentially toward tour direction so we never stall dead-on!
        const tangX = -nz;
        const tangZ = nx;
        const tangSign = (tangX * tourX + tangZ * tourZ) >= 0 ? 1 : -1;
        dodgeX += tangX * tangSign * w * 0.7;
        dodgeZ += tangZ * tangSign * w * 0.7;
      }
    }

    for (let i = 0; i < near.lamps.length; i++) {
      const l = near.lamps[i];
      if (l.absorbed || ballR >= l.absorbRadius) continue;
      const dx = ballX - l.x;
      const dz = ballZ - l.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.5 + ballR && d > 0.01) {
        const w = ((4.5 + ballR - d) / (4.5 + ballR)) * 2.2;
        dodgeX += (dx / d) * w;
        dodgeZ += (dz / d) * w;
      }
    }

    // Dodge oversized trees & street props so bot never shatters leaving Central Park South!
    for (let i = 0; i < near.props.length; i++) {
      const p = near.props[i];
      if (p.absorbed || ballR >= p.absorbRadius) continue;
      const dx = ballX - p.x;
      const dz = ballZ - p.z;
      const d = Math.hypot(dx, dz);
      const avoid = p.radius + ballR + 1.5;
      if (d < avoid && d > 0.01) {
        const w = ((avoid - d) / avoid) * 1.6;
        dodgeX += (dx / d) * w;
        dodgeZ += (dz / d) * w;
      }
    }
    if (near.trees) {
      for (let i = 0; i < near.trees.length; i++) {
        const t = near.trees[i];
        if (t.absorbed || ballR >= t.absorbRadius) continue;
        const dx = ballX - t.x;
        const dz = ballZ - t.z;
        const d = Math.hypot(dx, dz);
        const avoid = t.radius + ballR + 1.8;
        if (d < avoid && d > 0.01) {
          const w = ((avoid - d) / avoid) * 1.8;
          dodgeX += (dx / d) * w;
          dodgeZ += (dz / d) * w;
        }
      }
    }

    for (let i = 0; i < sim.world.vehicles.length; i++) {
      const v = sim.world.vehicles[i];
      if (v.absorbed || ballR >= v.absorbRadius) continue;
      const dx = ballX - v.x;
      const dz = ballZ - v.z;
      const d = Math.hypot(dx, dz);
      if (d < 13.0 && d > 0.01) {
        const w = ((13.0 - d) / 13.0) * 2.2;
        dodgeX += (dx / d) * w;
        dodgeZ += (dz / d) * w;
        dodgingCar = true;
      }
    }

    let desiredX = seekX * profile.seekGain + dodgeX * profile.dodgeGain;
    let desiredZ = seekZ * profile.seekGain + dodgeZ * profile.dodgeGain;
    const dLen = Math.hypot(desiredX, desiredZ) || 1;
    desiredX /= dLen;
    desiredZ /= dLen;

    const move = worldToCameraInput(desiredX, desiredZ, camYaw);
    let forward = move.forward * profile.baseForward;
    let right = move.right * profile.baseForward;

    // STRICT rule: brace === false whenever wind.state !== 'gust'
    const brace = snap.wind.state === 'gust';

    let intent = tourLm ? `Tham quan ${tourLm.name}` : 'Tham quan Midtown';
    if (chasingStatue) intent = 'Khám phá Tượng kỳ quan!';
    else if (chasingSanta) intent = 'Săn quà Ông già Noel!';
    else if (chasingTaxi) intent = 'Đuổi bắt Taxi!';
    else if (bestKind === 'tree' || bestKind === 'lamp' || bestKind === 'trafficlight') intent = 'Nhổ cột đèn & cây!';
    else if (bestTarget) intent = 'Đang gom quà Noel';
    if (dodgingCar) intent = 'Né xe ngã tư';

    if (delayed.windState === 'gust' || delayed.windState === 'warning') {
      const counterW = worldToCameraInput(-delayed.windDirX, -delayed.windDirZ, camYaw);
      const gain = delayed.windState === 'gust' ? 0.65 : 0.25;
      forward += counterW.forward * gain;
      right += counterW.right * gain;
      if (delayed.windState === 'gust') intent = 'Bám trụ chống gió';
    }

    if (delayed.balMag > profile.counterThreshold) {
      const counterB = worldToCameraInput(-delayed.bx, -delayed.bz, camYaw);
      const urgency = Math.min(1.0, (delayed.balMag - profile.counterThreshold) / 0.32 + 0.38);
      forward = forward * (1 - urgency * 0.7) + counterB.forward * profile.counterGain * urgency;
      right = right * (1 - urgency * 0.7) + counterB.right * profile.counterGain * urgency;
      if (delayed.balMag > 0.68 && delayed.diam >= 3.0) {
        intent = 'Giữ thăng bằng cầu lớn';
      }
    }

    return {
      forward: Math.max(-1, Math.min(1, forward)),
      right: Math.max(-1, Math.min(1, right)),
      brace,
      intent,
    };
  }

  return { step, reset };
}
