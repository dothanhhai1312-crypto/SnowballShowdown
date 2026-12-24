// Frostpaw Roll v4 — Honest Pickup-Seeking Bot Playtester CLI
// Uses the shared pure JS controller from src/sim/botPlayer.js (identical to Live Browser Bot Demo Mode!).

import { CONFIG } from '../src/sim/config.js';
import { GameSimulation } from '../src/sim/simulation.js';
import { createBotController } from '../src/sim/botPlayer.js';

const SEEDS = [101, 202, 303, 404, 505, 606, 707, 808];
const SIM_SECONDS = 60;
const DT = CONFIG.fixedDt;
const TOTAL_TICKS = Math.round(SIM_SECONDS / DT);
const PROFILE_NAMES = ['beginner', 'average', 'aggressive'];

function runBotRun(profileName, seed) {
  const sim = new GameSimulation(seed);
  const bot = createBotController(profileName);
  let camYaw = CONFIG.ball.startCameraYaw;

  let peakSmallBal = 0;
  let peakLargeBal = 0;
  let largeSamples = 0;
  let pickups = 0;
  let falls = 0;
  let shatters = 0;
  let melts = 0;
  let survivedTicks = 0;

  for (let tick = 0; tick < TOTAL_TICKS; tick++) {
    const snap = sim.getSnapshot();
    const balMag = snap.mouse.balanceMag;
    if (snap.ball.diameter < 1.5) {
      peakSmallBal = Math.max(peakSmallBal, balMag);
    } else {
      peakLargeBal = Math.max(peakLargeBal, balMag);
      largeSamples++;
    }

    const spd = Math.hypot(snap.ball.vx, snap.ball.vz);
    if (spd > 1.5) {
      const targetYaw = Math.atan2(-snap.ball.vx, -snap.ball.vz);
      let diff = ((targetYaw - camYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      camYaw += diff * Math.min(1, 2.5 * DT);
    }

    const input = bot.step(sim, camYaw, DT);
    const events = sim.step(DT, {
      forward: input.forward,
      right: input.right,
      cameraYaw: camYaw,
      brace: input.brace,
    });
    for (let i = 0; i < events.length; i++) {
      if (events[i].type === 'absorbed') pickups++;
    }
    survivedTicks = tick + 1;

    if (sim.gameOver) {
      if (sim.failReason === 'fell') falls++;
      else if (sim.failReason === 'shattered') shatters++;
      else if (sim.failReason === 'melted') melts++;
      break;
    }
  }

  return {
    survived: !sim.gameOver,
    survivalTime: survivedTicks * DT,
    falls,
    shatters,
    melts,
    pickups,
    landmarks: sim.discoveredLandmarks.length,
    statuesDisc: sim.discoveredStatues,
    statuesAbs: sim.absorbedStatues,
    maxDiameter: sim.ball.maxRadius * 2,
    peakSmallBal,
    peakLargeBal: largeSamples > 0 ? peakLargeBal : null,
  };
}

export function runBotSuite() {
  const summary = [];
  for (const name of PROFILE_NAMES) {
    const runs = SEEDS.map((seed) => runBotRun(name, seed));
    const n = runs.length;
    const survivedCount = runs.filter((r) => r.survived).length;
    const fallCount = runs.reduce((acc, r) => acc + r.falls, 0);
    const shatterCount = runs.reduce((acc, r) => acc + r.shatters, 0);
    const meltCount = runs.reduce((acc, r) => acc + r.melts, 0);
    const avgPickups = runs.reduce((acc, r) => acc + r.pickups, 0) / n;
    const avgLandmarks = runs.reduce((acc, r) => acc + r.landmarks, 0) / n;
    const avgStatuesD = runs.reduce((acc, r) => acc + r.statuesDisc, 0) / n;
    const avgStatuesA = runs.reduce((acc, r) => acc + r.statuesAbs, 0) / n;
    const avgSurvival = runs.reduce((acc, r) => acc + r.survivalTime, 0) / n;
    const avgMaxDiam = runs.reduce((acc, r) => acc + r.maxDiameter, 0) / n;
    const avgSmallPeak = runs.reduce((acc, r) => acc + r.peakSmallBal, 0) / n;
    const largeRuns = runs.filter((r) => r.peakLargeBal !== null);
    const avgLargePeak = largeRuns.length > 0
      ? largeRuns.reduce((acc, r) => acc + r.peakLargeBal, 0) / largeRuns.length
      : null;

    summary.push({
      profile: name,
      survivalPct: Number(((survivedCount / n) * 100).toFixed(1)),
      avgSurvSec: Number(avgSurvival.toFixed(1)),
      falls: fallCount,
      avgPickups: Number(avgPickups.toFixed(1)),
      avgLandmarks: `${avgLandmarks.toFixed(1)}/8`,
      avgStatues: `${avgStatuesD.toFixed(1)}/${avgStatuesA.toFixed(1)}`,
      avgMaxDiamM: Number(avgMaxDiam.toFixed(2)),
      peakSmall: Number(avgSmallPeak.toFixed(3)),
      peakLarge: avgLargePeak !== null ? Number(avgLargePeak.toFixed(3)) : 'n/a',
    });
  }
  return summary;
}

const t0 = performance.now();
const results = runBotSuite();
const elapsedMs = performance.now() - t0;
console.log(`v8 Bot balance report (${SEEDS.length} seeds x ${SIM_SECONDS}s x ${PROFILE_NAMES.length} profiles, ${elapsedMs.toFixed(0)}ms):`);
console.table(results);
