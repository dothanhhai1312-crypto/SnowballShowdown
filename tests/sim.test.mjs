// Frostpaw Roll v3 — Automated Simulation Test Suite
// Tests pickup-only growth (up to 12.0 m), size-escalating 2nd-order balance, 5-tier NYC pickups,
// uprootable trees & lamps, absorbable Yellow Taxis/plows, curved turns with turn signals, and traffic lights.

import { CONFIG, getPickupTier } from '../src/sim/config.js';
import { createRng } from '../src/sim/rng.js';
import { NYCWorld, CityWorld } from '../src/sim/world.js';
import { isPointInsideAnyBuilding, pointToSegmentDistSq } from '../src/sim/nycMap.js';
import { GameSimulation } from '../src/sim/simulation.js';
import { createBotController } from '../src/sim/botPlayer.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertClose(actual, expected, eps, msg) {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`${msg || 'assertClose failed'}: expected ${expected}, got ${actual} (eps=${eps})`);
  }
}

export const SIM_TESTS = [
  {
    name: 'seed determinism across NYC world and 2nd-order simulation steps',
    run() {
      const a = new GameSimulation(424242);
      const b = new GameSimulation(424242);
      const c = new GameSimulation(999999);

      for (let i = 0; i < 200; i++) {
        const inp = {
          forward: i < 100 ? 1 : 0.6,
          right: Math.sin(i * 0.08) * 0.5,
          cameraYaw: Math.PI,
          brace: i > 140 && i < 175,
        };
        a.step(CONFIG.fixedDt, inp);
        b.step(CONFIG.fixedDt, inp);
        c.step(CONFIG.fixedDt, inp);
      }

      assertClose(a.ball.x, b.ball.x, 1e-12, 'ball.x should match');
      assertClose(a.ball.z, b.ball.z, 1e-12, 'ball.z should match');
      assertClose(a.ball.radius, b.ball.radius, 1e-12, 'ball.radius should match');
      assertClose(a.mouse.bx, b.mouse.bx, 1e-12, 'mouse.bx should match');
      assertClose(a.mouse.crouch, b.mouse.crouch, 1e-12, 'mouse.crouch should match');
      assert(a.stuckDebris.length === b.stuckDebris.length, 'stuckDebris length should match');

      assert(
        a.world.mapData.props[30].x !== c.world.mapData.props[30].x ||
          a.world.mapData.buildings[12]?.height !== c.world.mapData.buildings[12]?.height,
        'Different seeds should produce distinct layouts'
      );

      const r1 = createRng(777);
      const r2 = createRng(777);
      for (let i = 0; i < 8; i++) assert(r1.next() === r2.next(), 'RNG must match');
    },
  },
  {
    name: 'gentle snow absorption: clean snow adds a thin layer while repairing cracks & drying wetness',
    run() {
      const sim = new GameSimulation(20261224);
      // Roll on empty Bryant Park winter lawn (no pickups nearby)
      sim.ball.x = 12;
      sim.ball.z = 36;
      sim.ball.integrity = 0.55;
      sim.ball.wetness = 0.85;
      for (const p of sim.world.mapData.props) {
        if (Math.hypot(p.x - 12, p.z - 36) < 25) p.absorbed = true;
      }

      const r0 = sim.ball.radius;
      for (let i = 0; i < 120; i++) {
        sim.step(CONFIG.fixedDt, { forward: 0.7, right: 0, cameraYaw: Math.PI });
      }
      const dr = sim.ball.radius - r0;
      assert(sim.distance > 4.0, `Ball should have rolled on snow, dist=${sim.distance}`);
      assert(dr > 0.004 && dr < 0.12, `Expected noticeable snow absorption (0.004 < dr < 0.12), got dr=${dr.toFixed(5)}`);
      assert(sim.ball.snowAbsorbRate > 0, 'ball.snowAbsorbRate must be > 0 while rolling on clean snow');
      assert(sim.getSnapshot().ball.snowAbsorbRate > 0, 'snapshot.ball.snowAbsorbRate must be > 0');
      assert(sim.getInterpolatedState(0.5).ball.snowAbsorbRate > 0, 'interpolated ball.snowAbsorbRate must be > 0');
      assert(sim.ball.integrity > 0.64, 'Clean snow must still repair cracks');
      assert(sim.ball.wetness < 0.60, 'Clean snow must still dry wetness');
    },
  },
  {
    name: 'map integrity: ZERO buildings (except Columbus Circle monument) overlap any road corridor',
    run() {
      const world = new NYCWorld(20261224);
      const roads = world.mapData.roads.filter((r) => r.type !== 'median');
      for (const b of world.mapData.buildings) {
        if (b.id === 'bld_columbus_monument') continue;
        const hw = b.width * 0.5;
        const hd = b.depth * 0.5;
        const c = Math.cos(b.yaw || 0);
        const s = Math.sin(b.yaw || 0);
        const pts = [
          [0, 0], [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
          [0, -hd], [0, hd], [-hw, 0], [hw, 0],
        ].map(([lx, lz]) => [b.x + c * lx - s * lz, b.z + s * lx + c * lz]);
        for (const r of roads) {
          for (const [px, pz] of pts) {
            const clear = Math.sqrt(pointToSegmentDistSq(px, pz, r.x1, r.z1, r.x2, r.z2)) - r.halfWidth;
            assert(clear >= 1.5, `Building ${b.id} clips road ${r.id} (clearance=${clear.toFixed(2)}m)`);
          }
        }
      }
      const esb = world.mapData.buildings.find((b) => b.id === 'bld_empire_state');
      assert(world.isInsideBuilding(esb.x, esb.z, 0.5) === true, 'world.isInsideBuilding must detect building interior');
      assert(isPointInsideAnyBuilding(world.mapData.buildings, 0, -214, 0.5) === false, 'Spawn must be outside all buildings');
    },
  },
  {
    name: 'parked car placement: ZERO parkedcars in intersections, Broadway, or active traffic lanes',
    run() {
      const world = new NYCWorld(20261224);
      const bway = world.mapData.roads.filter((r) => r.type === 'broadway');
      const crosstownZs = [-185, -105, -55, 0, 120, 205];
      const parked = world.mapData.props.filter((p) => p.kind === 'parkedcar');
      assert(parked.length >= 8, `Expected curated curb-parked cars, got ${parked.length}`);

      for (const p of parked) {
        for (const sz of crosstownZs) {
          assert(Math.abs(p.z - sz) > 16, `Parked car ${p.id} too close to intersection z=${sz}`);
        }
        for (const br of bway) {
          const d = Math.sqrt(pointToSegmentDistSq(p.x, p.z, br.x1, br.z1, br.x2, br.z2));
          assert(d >= 15, `Parked car ${p.id} too close to Broadway (${d.toFixed(2)}m)`);
        }
        for (const rt of world.mapData.trafficRoutes) {
          const pts = rt.waypoints;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            const d = Math.sqrt(pointToSegmentDistSq(p.x, p.z, a.x, a.z, b.x, b.z));
            assert(d >= 3.5, `Parked car ${p.id} blocks traffic route ${rt.id} (${d.toFixed(2)}m)`);
          }
        }
      }
    },
  },
  {
    name: 'Tasty Planet litter kinds (bottle, plasticbottle, trashbag, cardboard) absorb cleanly',
    run() {
      const sim = new GameSimulation(20261224);
      sim.ball.radius = 0.56; // enough to absorb Tier 1 + cardboard (0.50)
      sim.ball.maxRadius = 0.56;
      const kinds = ['bottle', 'plasticbottle', 'trashbag', 'cardboard'];
      for (let i = 0; i < kinds.length; i++) {
        const k = kinds[i];
        const p = { id: `test_${k}`, kind: k, x: 0, z: -214, ...CONFIG.propTypes[k], yaw: 0, absorbed: false };
        sim.world.mapData.props.push(p);
        sim.world._propGrid.insertPoint(p, p.x, p.z, p.radius + 0.5);
        sim.ball.x = p.x;
        sim.ball.z = p.z;
        const rBefore = sim.ball.radius;
        const ev = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
        assert(p.absorbed && ev.some((e) => e.type === 'absorbed' && e.kind === k), `${k} must be absorbed`);
        assert(sim.ball.radius > rBefore, `${k} must grow snowball`);
      }
    },
  },
  {
    name: 'bigger snowball is genuinely harder to balance (topple & peak balance escalate with size)',
    run() {
      const small = new GameSimulation(20261224);
      const large = new GameSimulation(20261224);

      small.ball.radius = 0.5;
      small.ball.maxRadius = 0.5;
      large.ball.radius = 3.5;
      large.ball.maxRadius = 3.5;

      for (const s of [small, large]) {
        s.ball.x = -88;
        s.ball.z = -35;
        s.mouse.bx = 0.25;
        s.mouse.bz = 0;
        s.mouse.vbx = 0;
        s.mouse.vbz = 0;
        s.wind.state = 'calm';
        s.wind.timer = 999;
        s.wind.strength = 0;
      }

      // Let gravity topple act briefly with neutral input (0) from identical initial displacement
      for (let i = 0; i < 18; i++) {
        small.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
        large.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      }

      // Larger ball has higher gravityTopple & lower footworkSpring, so mouse stays further off-center / drifts harder!
      assert(
        Math.abs(large.mouse.bx) > Math.abs(small.mouse.bx),
        `Large ball must drift further off apex than small ball (large=${large.mouse.bx.toFixed(4)}, small=${small.mouse.bx.toFixed(4)})`
      );
      assert(
        getPickupTier(0.45).tier === 1 &&
          getPickupTier(0.9).tier === 2 &&
          getPickupTier(2.0).tier === 3 &&
          getPickupTier(3.2).tier === 4 &&
          getPickupTier(4.8).tier === 5 &&
          getPickupTier(4.8).nextLabel === null,
        'Pickup tier ladder must match exact 5-tier Christmas Eve contract'
      );
    },
  },
  {
    name: '5-tier NYC pickups: coffee, tree uproot, lamp uproot, parkedcar, moving taxi, and 12m cap',
    run() {
      const sim = new GameSimulation(20261224);
      const snap0 = sim.getSnapshot();
      assert(snap0.pickupTier.tier === 1 && snap0.pickupTier.label === 'Small Gifts & Ornaments', 'Start tier must be Small Gifts & Ornaments');

      // 1. Absorb Tier 1 coffee cup
      const coffee = { id: 'test_coffee', kind: 'coffee', x: 0, z: -213.4, ...CONFIG.propTypes.coffee, yaw: 0, absorbed: false };
      sim.world.mapData.props.push(coffee);
      sim.world._propGrid.insertPoint(coffee, coffee.x, coffee.z, coffee.radius + 0.5);
      const rStart = sim.ball.radius;
      sim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI });
      sim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI });
      // Ensure contact distance covered
      if (!coffee.absorbed) {
        sim.ball.x = coffee.x;
        sim.ball.z = coffee.z;
        sim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI });
      }
      assert(coffee.absorbed && sim.ball.radius > rStart, 'Coffee cup must be absorbed and grow ball');

      // 2. Uproot tree (r >= 2.0) and streetlamp (r >= 2.35)
      sim.ball.radius = 2.5;
      sim.ball.maxRadius = 2.5;
      const tree = sim.world.mapData.trees[0];
      sim.ball.x = tree.x;
      sim.ball.z = tree.z;
      const evTree = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(tree.absorbed && evTree.some((e) => e.type === 'absorbed' && e.kind === 'tree'), 'Tree must uproot when r >= 2.0');

      const lamp = sim.world.mapData.lamps[0];
      sim.ball.x = lamp.x;
      sim.ball.z = lamp.z;
      const evLamp = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(lamp.absorbed && evLamp.some((e) => e.type === 'absorbed' && e.kind === 'lamp'), 'Streetlamp must uproot when r >= 2.35');

      // 3. Absorb parked car (r >= 2.75) and moving Yellow Taxi (r >= 3.10)
      sim.ball.radius = 3.4;
      sim.ball.maxRadius = 3.4;
      const parked = sim.world.mapData.props.find((p) => p.kind === 'parkedcar');
      assert(!!parked, 'Map must include parkedcar props');
      sim.ball.x = parked.x;
      sim.ball.z = parked.z;
      const evParked = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(parked.absorbed && evParked.some((e) => e.type === 'absorbed' && e.kind === 'parkedcar'), 'Parked car must be absorbed');

      const taxi = sim.world.vehicles.find((v) => v.type === 'taxi' && !v.absorbed);
      assert(!!taxi, 'Map must have active moving taxi');
      sim.ball.x = taxi.x;
      sim.ball.z = taxi.z;
      const evTaxi = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(taxi.absorbed && evTaxi.some((e) => e.type === 'absorbed' && e.kind === 'taxi'), 'Moving Yellow Taxi must be absorbable at r >= 3.10');

      // 4. Verify 12.0 m diameter cap (maxRadius = 6.0)
      sim.ball.radius = 5.95;
      const gained = sim._applyPickupGrowth(4.3, 0.9);
      assertClose(sim.ball.radius, 6.0, 1e-9, 'Radius must clamp strictly to 6.0m (12.0m diameter)');
      assert(gained <= 0.051, 'Clamped gain should stop at maxRadius');
    },
  },
  {
    name: '2nd-order balance dynamics: vbx/vbz momentum, inertial kick, and safe calm roll',
    run() {
      const sim = new GameSimulation(20261224);
      assertClose(sim.ball.z, -214, 1e-6, 'Should spawn at Central Park South z=-214');
      assertClose(sim.mouse.heading, 0, 1e-6, 'Should face South (+Z, heading=0)');

      let maxBal = 0;
      let sawMomentum = false;
      for (let i = 0; i < 90; i++) {
        sim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI });
        maxBal = Math.max(maxBal, Math.hypot(sim.mouse.bx, sim.mouse.bz));
        if (Math.hypot(sim.mouse.vbx, sim.mouse.vbz) > 0.08) sawMomentum = true;
      }

      assert(sim.ball.z > -208, `cameraYaw=Math.PI + forward=1 must roll South (+Z), now z=${sim.ball.z}`);
      assert(sawMomentum, 'Expected non-zero 2nd-order mouse velocity');
      assert(maxBal < CONFIG.balance.warningThreshold, `Calm roll should stay safe (<0.72), got ${maxBal.toFixed(3)}`);
    },
  },
  {
    name: 'counter-steer recovery saves mouse from deep slip near rim',
    run() {
      const sim = new GameSimulation(20261224);
      sim.ball.x = -88;
      sim.ball.z = -35;
      sim.mouse.bx = 0.78;
      sim.mouse.vbx = 0.3;

      for (let i = 0; i < 90; i++) {
        sim.step(CONFIG.fixedDt, { forward: 0, right: 1, cameraYaw: Math.PI, brace: true });
      }
      assert(!sim.gameOver && Math.abs(sim.mouse.bx) < 0.65, `Expected recovery, got bx=${sim.mouse.bx}`);
    },
  },
  {
    name: 'brace (Space/Shift) raises crouch, cuts wind topple, and applies braking drag',
    run() {
      const noBrace = new GameSimulation(20261224);
      const withBrace = new GameSimulation(20261224);

      for (const s of [noBrace, withBrace]) {
        s.ball.x = -88;
        s.ball.z = -35;
        s.ball.vz = 7.0;
        s._prevVz = 7.0;
        s.wind.state = 'gust';
        s.wind.timer = 3.0;
        s._gustTotalDuration = 4.2;
        s.wind.dirX = 1;
        s.wind.dirZ = 0;
        s.wind.strength = 1.0;
      }

      for (let i = 0; i < 45; i++) {
        noBrace.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI, brace: false });
        withBrace.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI, brace: true });
      }

      assert(withBrace.mouse.crouch > 0.85, 'Expected crouch near 1.0');
      assert(Math.abs(withBrace.mouse.bx) < Math.abs(noBrace.mouse.bx) * 0.72, 'Brace must cut wind topple sharply');
      assert(Math.abs(withBrace.ball.vz) < Math.abs(noBrace.ball.vz) * 0.65, 'Brace must brake ball speed smoothly');
    },
  },
  {
    name: 'balance fall past rim threshold during sustained wind gust',
    run() {
      const sim = new GameSimulation(20261224);
      sim.ball.x = -88;
      sim.ball.z = -35;
      sim.wind.state = 'gust';
      sim.wind.timer = 3.0;
      sim._gustTotalDuration = 4.2;
      sim.wind.dirX = 1;
      sim.wind.dirZ = 0;
      sim.wind.strength = 1.0;

      let sawFall = false;
      for (let i = 0; i < 180; i++) {
        const events = sim.step(CONFIG.fixedDt, { forward: 0, right: -1, cameraYaw: Math.PI, brace: false });
        if (events.some((e) => e.type === 'fall')) sawFall = true;
        if (sim.gameOver) break;
      }
      assert(sim.gameOver && sim.failReason === 'fell' && sawFall, `Expected fell, got ${sim.failReason}`);
    },
  },
  {
    name: 'getInterpolatedState(alpha) smoothly interpolates ball, quat, heading, and crouch',
    run() {
      const sim = new GameSimulation(20261224);
      for (let i = 0; i < 20; i++) {
        sim.step(CONFIG.fixedDt, { forward: 1, right: 0.4, cameraYaw: Math.PI, brace: true });
      }
      const s0 = sim.getInterpolatedState(0);
      const sMid = sim.getInterpolatedState(0.5);
      const s1 = sim.getInterpolatedState(1);

      assertClose(sMid.ball.x, (s0.ball.x + s1.ball.x) * 0.5, 1e-6, 'Interpolated x midpoint');
      assertClose(sMid.ball.z, (s0.ball.z + s1.ball.z) * 0.5, 1e-6, 'Interpolated z midpoint');
      assertClose(sMid.mouse.crouch, (s0.mouse.crouch + s1.mouse.crouch) * 0.5, 1e-6, 'Interpolated crouch midpoint');
      const qLen = Math.hypot(sMid.ball.quat.x, sMid.ball.quat.y, sMid.ball.quat.z, sMid.ball.quat.w);
      assertClose(qLen, 1.0, 1e-5, 'Interpolated quaternion must stay unit length');
    },
  },
  {
    name: 'smooth curved filleted turns (bounded yaw rate) and early blinking turnSignal',
    run() {
      const world = new NYCWorld(20261224);
      const route = world.mapData.trafficRoutes[0];
      assert(route.waypoints.length > route.rawWaypoints.length, 'Filleted route must contain curved arc points');

      let sawSignal = false;
      let maxYawStep = 0;
      let prevYaw = world.vehicles[0].yaw;

      for (let i = 0; i < 1800; i++) {
        world.stepVehicles(CONFIG.fixedDt, 0);
        const v = world.vehicles[0];
        if (v.turnSignal === 'left' || v.turnSignal === 'right') sawSignal = true;
        let diff = Math.abs(((v.yaw - prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        maxYawStep = Math.max(maxYawStep, diff);
        prevYaw = v.yaw;
      }

      assert(sawSignal, 'Vehicles must blink turnSignal (left/right) approaching curved turns');
      assert(
        maxYawStep < 0.06, // ~2.4 rad/s * 1/60 = 0.04 rad/tick (NEVER a 90° = 1.57 rad snap!)
        `Expected smooth bounded yaw step (<0.06 rad/tick), got ${maxYawStep.toFixed(4)}`
      );
    },
  },
  {
    name: '4-way NYC traffic lights cycle NS/EW and halt approaching vehicles at red light',
    run() {
      const world = new NYCWorld(20261224);
      assert(world.trafficLights.length >= 10, `Expected 10+ traffic lights, got ${world.trafficLights.length}`);

      const tl = world.trafficLights[0];
      const statesSeen = new Set();
      for (let i = 0; i < 1500; i++) {
        world.stepVehicles(CONFIG.fixedDt, 0);
        statesSeen.add(`${tl.nsState}-${tl.ewState}`);
      }
      assert(statesSeen.has('green-red'), 'Traffic light must show NS green / EW red');
      assert(statesSeen.has('yellow-red'), 'Traffic light must show NS yellow / EW red');
      assert(statesSeen.has('red-red'), 'Traffic light must show all-red clearance');
      assert(statesSeen.has('red-green'), 'Traffic light must show NS red / EW green');
      assert(statesSeen.has('red-yellow'), 'Traffic light must show NS red / EW yellow');

      // Test explicit red-light stop behavior for a vehicle heading South (+Z) toward tl_6_42 (-20, 0)
      const light = world.trafficLights.find((l) => l.id === 'tl_6_42');
      light.phase = 15.0; // red on NS axis!
      light.nsState = 'red';
      light.ewState = 'green';
      const car = { x: -16, z: -17, dx: 0, dz: 1 };
      assert(world._shouldStopForTrafficLight(car, 0, 1) === true, 'Southbound car must stop at red NS light');
      assert(world._shouldStopForTrafficLight(car, 1, 0) === false, 'Eastbound car must NOT stop on green EW light');
    },
  },
  {
    name: 'traced NYC landmarks, 8 districts, ~360 evenly spaced props, 6 statues, Central Park hills, and Wollman rink',
    run() {
      const world = new NYCWorld(20261224);
      assert(CityWorld === NYCWorld, 'CityWorld alias must point to NYCWorld');
      const md = world.mapData;
      assert(md.districts.length === 8 && md.landmarks.length === 8, 'Must have 8 districts & landmarks');
      assert(md.props.length >= 300 && md.props.length <= 410, `Expected ~360 evenly spaced Noel props in v8, got ${md.props.length}`);
      assert(md.trees.length >= 28 && md.trees.length <= 45, `Expected ~36 scenic pines in v8, got ${md.trees.length}`);
      assert(md.statues.length === 7, `Expected 7 Discovery Statues in v8.2, got ${md.statues.length}`);
      const medians = md.roads.filter((r) => r.type === 'median');
      assert(medians.length === 5, `Expected 5 split ave_park_median segments, got ${medians.length}`);
      assert(md.lamps.length >= 140, `Expected 140+ streetlamps, got ${md.lamps.length}`);
      assert(world.getSurfaceInfo(0, -228).height > 1.0, 'Central Park hill elevated');
      assert(world.getSurfaceInfo(40, -222).surface === 'ice', 'Wollman Rink is ice');
      assert(world.getSurfaceInfo(-126.5, -110).zone === 'road', 'Diagonal Broadway is road');
    },
  },
  {
    name: 'TKTS Red Steps and Rockefeller ramps produce real height and slope gravity',
    run() {
      const world = new NYCWorld(20261224);
      const tktsTop = world.getSurfaceInfo(-88, -69);
      const tktsBot = world.getSurfaceInfo(-88, -55);
      assert(tktsTop.height > tktsBot.height + 2.5, 'TKTS must slope down South');

      const sim = new GameSimulation(20261224);
      sim.ball.x = -88;
      sim.ball.z = -67;
      for (let i = 0; i < 60; i++) {
        sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      }
      assert(sim.ball.z > -65.8, `Slope gravity on TKTS steps should accelerate South, z=${sim.ball.z}`);
    },
  },
  {
    name: 'spatial hash queryNearby filters props, lamps, trees, and buildings',
    run() {
      const world = new NYCWorld(20261224);
      const near = world.queryNearby(-88, -35, 30);
      assert(near.lamps.length > 0 && near.lamps.length < world.mapData.lamps.length, 'Lamps filtered');
      assert(near.props.length > 0 && near.props.length < world.mapData.props.length, 'Props filtered');
      assert(near.buildings.length > 0, 'Buildings near Times Square found');
      const cpNear = world.queryNearby(0, -225, 35);
      assert(cpNear.trees.length > 0, 'Central Park trees indexed in spatial grid');
    },
  },
  {
    name: 'salt/steam melt, Flatiron wedge collision, and high-speed shatter impact',
    run() {
      const sim = new GameSimulation(20261224);
      const flatiron = sim.world.mapData.buildings.find((b) => b.shape === 'wedge');
      assert(!!flatiron, 'Flatiron wedge exists');
      sim.ball.radius = 0.8;
      sim.ball.x = flatiron.x;
      sim.ball.z = flatiron.z;
      const res = sim._collideCircleWithBuilding(flatiron);
      assert(res && Math.hypot(res.nx, res.nz) > 0.99, 'Flatiron wedge collision works');

      const salt = sim.world.mapData.patches.find((p) => p.type === 'salt');
      sim.ball.radius = 0.42;
      sim.ball.x = salt.x;
      sim.ball.z = salt.z;
      for (let i = 0; i < 40; i++) sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(sim.ball.radius < 0.42 && sim.ball.wetness > 0.1, 'Salt melts & wets snowball');

      const steam = sim.world.mapData.steamVents[0];
      sim.ball.x = steam.x;
      sim.ball.z = steam.z;
      for (let i = 0; i < 320; i++) {
        sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
        if (sim.gameOver) break;
      }
      assert(sim.gameOver && sim.failReason === 'melted', `Expected melted, got ${sim.failReason}`);

      // Soft void-edge blizzard pushback replaces harsh wall shatter: confirm high-speed building shatter!
      const shatSim = new GameSimulation(20261224);
      const bld = shatSim.world.mapData.buildings.find((b) => b.id === 'bld_empire_state');
      shatSim.ball.x = bld.x - bld.width * 0.5 - shatSim.ball.radius - 0.05;
      shatSim.ball.z = bld.z;
      shatSim.ball.vx = CONFIG.ball.shatterImpactSpeed + 2.0;
      const ev = shatSim.step(CONFIG.fixedDt, { forward: 0, right: -1, cameraYaw: Math.PI });
      assert(ev.some((e) => e.type === 'shatter') && shatSim.failReason === 'shattered', 'High-speed building hit must shatter');
    },
  },
  {
    name: 'fallGraceTime (0.06s) saves brief 1-frame rim spike when counter-steering back',
    run() {
      const sim = new GameSimulation(20261224);
      sim.ball.x = -88;
      sim.ball.z = -35;
      sim.mouse.bx = 1.02;
      sim.mouse.vbx = 0;

      sim.step(CONFIG.fixedDt, { forward: 0, right: 1, cameraYaw: Math.PI, brace: true });
      assert(!sim.gameOver, '1-frame rim spike must be buffered by fallGraceTime');
      for (let i = 0; i < 40; i++) {
        sim.step(CONFIG.fixedDt, { forward: 0, right: 1, cameraYaw: Math.PI, brace: true });
      }
      assert(!sim.gameOver && sim._fallGraceTimer === 0, 'Grace timer must reset after recovery');
    },
  },
  {
    name: 'slippery active-brace on big ball: passive Space drifts further than active Space+WASD',
    run() {
      const passive = new GameSimulation(20261224);
      const active = new GameSimulation(20261224);
      for (const s of [passive, active]) {
        s.ball.radius = 3.5;
        s.ball.maxRadius = 3.5;
        s.ball.x = -88;
        s.ball.z = -35;
        s.ball.vz = 5.0;
        s._prevVz = 5.0;
        s.mouse.bx = 0.52;
        s.mouse.vbx = 0.45;
        s.wind.state = 'calm';
        s.wind.timer = 999;
      }

      let passiveRecovered = null;
      let activeRecovered = null;
      let passiveAt20 = 0;
      let activeAt20 = 0;
      for (let i = 0; i < 45; i++) {
        passive.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI, brace: true });
        // Active counter-steer toward West (-X => right=+1 at yaw=PI)
        active.step(CONFIG.fixedDt, { forward: 0, right: 1, cameraYaw: Math.PI, brace: true });
        if (i === 20) {
          passiveAt20 = passive.mouse.bx;
          activeAt20 = active.mouse.bx;
        }
        if (passiveRecovered === null && passive.mouse.bx < 0.30) passiveRecovered = i;
        if (activeRecovered === null && active.mouse.bx < 0.30) activeRecovered = i;
      }

      assert(
        passiveAt20 > 0.35 && Math.abs(activeAt20) < 0.20,
        `Passive brace must slide far longer than active brace+WASD at tick 20 (passive=${passiveAt20.toFixed(3)}, active=${activeAt20.toFixed(3)})`
      );
      assert(
        activeRecovered !== null && (passiveRecovered === null || activeRecovered < passiveRecovered),
        `Active brace+WASD must recover much faster than passive brace (activeTick=${activeRecovered}, passiveTick=${passiveRecovered})`
      );
    },
  },
  {
    name: 'bustling Midtown traffic (54 vehicles: taxis, sedans, plows, box trucks, holiday semis) & zero 60s overlaps',
    run() {
      const sim = new GameSimulation(20261224);
      const vehicles = sim.world.vehicles;
      assert(vehicles.length >= 50, `Expected 50+ bustling NYC vehicles, got ${vehicles.length}`);
      const taxis = vehicles.filter((v) => v.type === 'taxi').length;
      const sedans = vehicles.filter((v) => v.type === 'sedan').length;
      const plows = vehicles.filter((v) => v.type === 'plow').length;
      const trucks = vehicles.filter((v) => v.type === 'truck').length;
      const holidayTrucks = vehicles.filter((v) => v.type === 'holiday_truck').length;
      assert(
        taxis >= 18 && sedans >= 8 && plows >= 4 && trucks >= 8 && holidayTrucks >= 4,
        `Unexpected vehicle mix: taxi=${taxis}, sedan=${sedans}, plow=${plows}, truck=${trucks}, holiday_truck=${holidayTrucks}`
      );

      // Run 60 seconds (3600 ticks) and assert ZERO same-route vehicle-to-vehicle hull overlaps
      const overlapSim = new GameSimulation(20261224);
      const states = overlapSim.world._routeStates;
      for (let tick = 0; tick < 3600; tick++) {
        overlapSim.world.stepVehicles(CONFIG.fixedDt, null, null);
        if (tick % 10 === 0) {
          for (let i = 0; i < states.length; i++) {
            const a = states[i];
            for (let j = i + 1; j < states.length; j++) {
              const b = states[j];
              if (a.route !== b.route) continue;
              const va = a.vehicle;
              const vb = b.vehicle;
              if (va.absorbed || vb.absorbed) continue;
              const dist = Math.hypot(va.x - vb.x, va.z - vb.z);
              const minClear = Math.min(va.halfLength, vb.halfLength) + Math.min(va.halfWidth, vb.halfWidth) * 0.5;
              assert(
                dist >= minClear,
                `Same-route overlap on ${a.route.id} at tick=${tick}: ${va.id}(${va.type}) vs ${vb.id}(${vb.type}) dist=${dist.toFixed(2)} < ${minClear.toFixed(2)}`
              );
            }
          }
        }
      }

      // Verify black sedan (r>=3.1), box truck (r>=3.65), and holiday semi-truck (r>=4.45) are absorbable
      const sedan = vehicles.find((v) => v.type === 'sedan');
      sim.ball.radius = 3.35;
      sim.ball.maxRadius = 3.35;
      sim.ball.x = sedan.x;
      sim.ball.z = sedan.z;
      const evSedan = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(sedan.absorbed && evSedan.some((e) => e.type === 'absorbed' && e.kind === 'sedan'), 'Black NYC sedan must be absorbable at r >= 3.1m');

      const truck = vehicles.find((v) => v.type === 'truck');
      sim.ball.radius = 3.8;
      sim.ball.maxRadius = 3.8;
      sim.ball.x = truck.x;
      sim.ball.z = truck.z;
      const evTruck = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(truck.absorbed && evTruck.some((e) => e.type === 'absorbed' && e.kind === 'truck'), 'NYC box truck must be absorbable at r >= 3.65m');

      const semi = vehicles.find((v) => v.type === 'holiday_truck');
      sim.ball.radius = 4.6;
      sim.ball.maxRadius = 4.6;
      sim.ball.x = semi.x;
      sim.ball.z = semi.z;
      const evSemi = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(semi.absorbed && evSemi.some((e) => e.type === 'absorbed' && e.kind === 'holiday_truck'), 'Holiday semi-truck must be absorbable at r >= 4.45m');
    },
  },
  {
    name: 'v9 snowball hop launches airborne, dodges salt melt mid-air, lands cleanly & boosts off ramps',
    run() {
      const sim = new GameSimulation(20261224);
      const salt = sim.world.mapData.patches.find((p) => p.type === 'salt');
      sim.ball.x = salt.x;
      sim.ball.z = salt.z;
      sim.ball.radius = 0.42;
      sim.ball.wetness = 0;

      let sawHop = false;
      let sawLand = false;
      let maxAir = 0;
      for (let i = 0; i < 65; i++) {
        const ev = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI, hop: i === 0 });
        if (ev.some((e) => e.type === 'hop')) sawHop = true;
        if (ev.some((e) => e.type === 'land')) sawLand = true;
        maxAir = Math.max(maxAir, sim.ball.airHeight);
        if (i === 18) {
          assert(sim.ball.airHeight > 0.8, `Snowball must be well airborne mid-hop, got ${sim.ball.airHeight.toFixed(3)}`);
          assert(sim.ball.wetness === 0, `Airborne hop must dodge salt patch wetness, got ${sim.ball.wetness}`);
        }
      }
      assert(sawHop && sawLand && maxAir > 1.2, `Expected hop/land/airHeight>1.2, got hop=${sawHop}, land=${sawLand}, maxAir=${maxAir.toFixed(3)}`);
      assert(sim.ball.grounded === true && sim.ball.airHeight === 0, 'Snowball must settle grounded after landing');

      // Ramp-boosted hop launches noticeably higher
      const rampSim = new GameSimulation(20261224);
      rampSim.ball.x = -88;
      rampSim.ball.z = -66;
      rampSim.ball.vz = 3.0;
      let maxRampAir = 0;
      let sawRampBoostedHop = false;
      for (let i = 0; i < 80; i++) {
        const ev = rampSim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI, hop: i === 1 });
        if (ev.some((e) => e.type === 'hop' && e.rampBoosted)) sawRampBoostedHop = true;
        maxRampAir = Math.max(maxRampAir, rampSim.ball.airHeight);
      }
      assert(sawRampBoostedHop && maxRampAir > maxAir * 1.4, `Ramp hop must launch higher (ramp=${maxRampAir.toFixed(2)} vs flat=${maxAir.toFixed(2)})`);
    },
  },
  {
    name: 'v9 scurry sprint (Shift) accelerates faster, raises runPhase & stays separate from brace',
    run() {
      const normal = new GameSimulation(20261224);
      const sprint = new GameSimulation(20261224);
      for (const s of [normal, sprint]) {
        s.ball.x = -88;
        s.ball.z = -35;
        s.wind.state = 'calm';
        s.wind.timer = 999;
      }
      for (let i = 0; i < 90; i++) {
        normal.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI, brace: false, sprint: false });
        sprint.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI, brace: false, sprint: true });
      }
      const normSpd = Math.hypot(normal.ball.vx, normal.ball.vz);
      const sprintSpd = Math.hypot(sprint.ball.vx, sprint.ball.vz);
      assert(sprintSpd > normSpd * 1.2, `Sprint must reach noticeably higher speed (sprint=${sprintSpd.toFixed(2)}, normal=${normSpd.toFixed(2)})`);
      assert(sprint.mouse.runPhase > normal.mouse.runPhase * 1.5, 'Sprint must scramble mouse legs much faster');
      assert(sprint.mouse.crouch < 0.05 && sprint.ball.sprintLevel > 0.95, 'Sprint must stay distinct from brace crouch');
    },
  },
  {
    name: '100% absorbability audit (props, trees, lamps, trafficLights, vehicles) & traffic light uproot',
    run() {
      const sim = new GameSimulation(20261224);
      const maxR = CONFIG.ball.maxRadius;
      const md = sim.world.mapData;
      for (const p of md.props) assert(p.absorbRadius <= maxR, `Prop ${p.id} unabsorbable (${p.absorbRadius} > ${maxR})`);
      for (const t of md.trees) assert(t.absorbRadius <= maxR, `Tree ${t.id} unabsorbable`);
      for (const l of md.lamps) assert(l.absorbRadius <= maxR, `Lamp ${l.id} unabsorbable`);
      for (const tl of sim.world.trafficLights) assert(tl.absorbRadius <= maxR, `TrafficLight ${tl.id} unabsorbable`);
      for (const v of sim.world.vehicles) assert(v.absorbRadius <= maxR, `Vehicle ${v.id} unabsorbable`);

      // Uproot a real 3D traffic light pole at r = 2.8m
      const tl = sim.world.trafficLights[0];
      sim.ball.radius = 2.8;
      sim.ball.maxRadius = 2.8;
      sim.ball.x = tl.x;
      sim.ball.z = tl.z;
      const ev = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(tl.absorbed === true, 'Traffic light pole must be marked absorbed');
      assert(ev.some((e) => e.type === 'absorbed' && e.kind === 'trafficlight'), 'Must emit absorbed event with kind=trafficlight');
      assert(sim.stuckDebris.some((d) => d.kind === 'trafficlight'), 'Uprooted traffic light must stick onto snowball');
    },
  },
  {
    name: 'panicked fleeing cars emit carHorn and accelerate forward or reverse away from giant ball',
    run() {
      const sim = new GameSimulation(20261224);
      const taxi = sim.world.vehicles.find((v) => v.type === 'taxi');
      sim.ball.radius = 3.5;
      sim.ball.maxRadius = 3.5;

      // Place giant ball behind taxi (distance ~15m < 36m) -> taxi honks & flees forward at 1.55x!
      const fwdX = Math.sin(taxi.yaw);
      const fwdZ = Math.cos(taxi.yaw);
      sim.ball.x = taxi.x - fwdX * 15;
      sim.ball.z = taxi.z - fwdZ * 15;
      const ev = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(taxi.fleeing === true, 'Taxi near giant ball must enter fleeing panic state');
      assert(ev.some((e) => e.type === 'carHorn'), 'Entering panic must emit carHorn event');
      for (let i = 0; i < 30; i++) {
        sim.world.stepVehicles(CONFIG.fixedDt, sim.ball, []);
      }
      assert(taxi.fleeing === true && taxi.reversing === false, 'Taxi with clear road ahead should flee forward');

      // Place giant ball directly in front of taxi -> taxi slams rapid reverse!
      sim.ball.x = taxi.x + fwdX * 14;
      sim.ball.z = taxi.z + fwdZ * 14;
      for (let i = 0; i < 25; i++) {
        sim.world.stepVehicles(CONFIG.fixedDt, sim.ball, []);
      }
      assert(taxi.fleeing === true && taxi.reversing === true, 'Taxi blocked ahead by giant ball must slam reverse');
    },
  },
  {
    name: 'shared createBotController obeys legal inputs, reports Vietnamese intent, and grows ball',
    run() {
      const sim = new GameSimulation(20261224);
      const bot = createBotController('average');
      const r0 = sim.ball.radius;
      let sawIntent = false;
      sim.wind.state = 'calm';
      sim.wind.timer = 999;
      for (let i = 0; i < 240; i++) {
        const inp = bot.step(sim, Math.PI, CONFIG.fixedDt);
        assert(inp.forward >= -1 && inp.forward <= 1 && inp.right >= -1 && inp.right <= 1, 'Bot inputs must stay in [-1, 1]');
        assert(typeof inp.brace === 'boolean' && typeof inp.intent === 'string' && inp.intent.length > 0, 'Bot must report brace & Vietnamese intent');
        if (sim.wind.state === 'calm') {
          assert(inp.brace === false, 'Bot must NOT use brace when wind is calm');
        }
        sawIntent = true;
        sim.step(CONFIG.fixedDt, { forward: inp.forward, right: inp.right, cameraYaw: Math.PI, brace: inp.brace });
        if (sim.gameOver) break;
      }
      assert(sawIntent && sim.ball.maxRadius > r0 + 0.1, `Bot should legally grow snowball (start=${r0}, max=${sim.ball.maxRadius})`);
    },
  },
  {
    name: 'v5 flying Santa drops parachuting gifts that land and heal +0.35 integrity on absorb',
    run() {
      const sim = new GameSimulation(20261224);
      sim.santa.timer = 0.02;
      let sawFlyby = false;
      let sawLanding = false;
      let sawDrop = false;
      for (let i = 0; i < 650; i++) {
        const ev = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
        if (ev.some((e) => e.type === 'santaFlyby')) sawFlyby = true;
        if (ev.some((e) => e.type === 'santaLanding')) sawLanding = true;
        if (ev.some((e) => e.type === 'santaGiftDrop')) sawDrop = true;
        if (sawLanding && sawDrop && sim.santaGifts.length > 0) break;
      }
      assert(sawFlyby && sawLanding && sawDrop && sim.santaGifts.length > 0, 'Santa must approach, land, and toss parabolic gifts');

      const g = sim.santaGifts[0];
      assert(g.state === 'tossed' || g.state === 'landed', 'Gift must be tossed or landed');
      g.y = g.groundY + 0.25;
      g.state = 'landed';
      sim.ball.x = g.x;
      sim.ball.z = g.z;
      sim.ball.integrity = 0.40;
      const r0 = sim.ball.radius;
      const evAbs = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(evAbs.some((e) => e.type === 'santaGift'), 'Absorbing Santa gift must emit santaGift event');
      assert(sim.ball.radius > r0 + 0.10 && sim.ball.integrity >= 0.74, `Santa gift must grow strongly & heal +0.35 (dr=${(sim.ball.radius - r0).toFixed(4)}, integrity=${sim.ball.integrity})`);
      // Verify Santa gift gives BIG growth even at r=1.50m!
      sim.ball.radius = 1.50;
      const g2 = { id: 'sgift_big_test', x: sim.ball.x, z: sim.ball.z, y: sim.surface.height + 0.25, groundY: sim.surface.height, state: 'landed', vx: 0, vy: 0, vz: 0, color: 0xdc2626, absorbed: false };
      sim.santaGifts.push(g2);
      const rBig0 = sim.ball.radius;
      sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(sim.ball.radius - rBig0 >= 0.22, `Santa gift at r=1.50m must grow >=0.22m, got ${(sim.ball.radius - rBig0).toFixed(4)}`);
    },
  },
  {
    name: 'v5 soft void-edge blizzard pushback, empty outer void, landmark discovery & bot calm brace',
    run() {
      const sim = new GameSimulation(20261224);
      const md = sim.world.mapData;
      // Outer void empty check
      for (const b of md.buildings) assert(Math.abs(b.x) <= 204 && Math.abs(b.z) <= 234, `Building ${b.id} outside void perimeter`);
      for (const l of md.lamps) assert(Math.abs(l.x) <= 204 && Math.abs(l.z) <= 234, `Lamp ${l.id} outside void perimeter`);
      for (const t of md.trees) assert(Math.abs(t.x) <= 204 && Math.abs(t.z) <= 234, `Tree ${t.id} outside void perimeter`);

      // Void-edge pushback (NO wall shatter!)
      sim.ball.x = 222;
      sim.ball.z = 0;
      sim.ball.vx = 4.0;
      sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(!sim.gameOver && sim.edgeWarning > 0.3, `Expected soft edgeWarning > 0.3 without shatter, got ${sim.edgeWarning}`);
      assert(sim.ball.vx < 4.0, 'Blizzard edge must push ball smoothly inward');

      // Landmark discovery event
      const ts = md.landmarks.find((l) => l.code === 'TS');
      sim.ball.x = ts.x;
      sim.ball.z = ts.z;
      const evLm = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(evLm.some((e) => e.type === 'landmarkDiscovered' && e.code === 'TS'), 'Entering Times Square must emit landmarkDiscovered');
      assert(sim.discoveredLandmarks.includes('TS'), 'discoveredLandmarks must record TS');

      // Bot calm brace === false rule
      const bot = createBotController('average');
      sim.wind.state = 'calm';
      sim.wind.timer = 999;
      sim.wind.strength = 0;
      const inpCalm = bot.step(sim, Math.PI, CONFIG.fixedDt);
      assert(inpCalm.brace === false, 'Bot MUST keep brace === false when wind is calm');

      // Festive Christmas props present
      const kinds = new Set(md.props.map((p) => p.kind));
      for (const k of ['gift', 'candycane', 'bauble', 'star_orn', 'bell', 'gingerbread', 'biggift', 'wreath', 'nutcracker', 'present_stack', 'lantern', 'snowman', 'xmas_tree']) {
        assert(kinds.has(k), `Missing festive Christmas prop kind: ${k}`);
      }
    },
  },
  {
    name: 'v8 cubic volume preservation scales cleanly from Tier 1 to snowman & moving Taxi',
    run() {
      const sim = new GameSimulation(20261224);
      // Tier 1 (0.34, 0.042) at r=0.42: +0.045..0.085m
      sim.ball.radius = 0.42;
      const t1Start = sim._applyPickupGrowth(0.34, 0.042);
      assert(t1Start >= 0.045 && t1Start <= 0.085, `Tier 1 at r=0.42 should grow +0.045..0.085m, got ${t1Start.toFixed(5)}`);

      // Tier 1 at r=0.90 (ratio=2.65 < 3.0): > 0 && < 0.012m
      sim.ball.radius = 0.90;
      const t1Mid = sim._applyPickupGrowth(0.34, 0.042);
      assert(t1Mid > 0 && t1Mid < 0.012, `Tier 1 at r=0.90 should barely grow (<0.012m), got ${t1Mid.toFixed(5)}`);

      // Hard Tasty Planet cutoff: r=1.50, Tier 1 (ratio=4.41 >= 3.0) => 0 growth!
      sim.ball.radius = 1.50;
      const t1Big = sim._applyPickupGrowth(0.34, 0.042);
      assert(t1Big === 0, `Tier 1 at r=1.50 (ratio >= 3.0) MUST give 0 growth, got ${t1Big}`);

      // Right-sized Tier 3 snowman (1.30, 0.19) at r=1.50: +0.22..0.38m
      sim.ball.radius = 1.50;
      const snowmanGain = sim._applyPickupGrowth(1.30, 0.19);
      assert(snowmanGain >= 0.22 && snowmanGain <= 0.38, `Snowman at r=1.50 should grow +0.22..0.38m, got ${snowmanGain.toFixed(5)}`);

      // Moving Taxi (3.10, 0.20) at r=3.20: +0.65..1.05m
      sim.ball.radius = 3.20;
      const taxiGain = sim._applyPickupGrowth(3.10, 0.20);
      assert(taxiGain >= 0.65 && taxiGain <= 1.05, `Taxi at r=3.20 should grow +0.65..1.05m, got ${taxiGain.toFixed(5)}`);
    },
  },
  {
    name: 'v8 Tasty Planet cutoff, snow fade, 6 Discovery Statues (discover/bounce/absorb), rampBoost & Santa absorb',
    run() {
      const sim = new GameSimulation(20261224);
      assert(sim.santa.timer >= 40, `Santa initialTimer must be rare (>=40s), got ${sim.santa.timer}`);
      assert(sim.statues.length === 7, `Must have 7 Discovery Statues, got ${sim.statues.length}`);
      assert(sim.world.mapData.steamVents.length === 8, `Expected 8 sidewalk steam grates, got ${sim.world.mapData.steamVents.length}`);
      for (const v of sim.world.mapData.steamVents) {
        assert(sim.world.getSurfaceInfo(v.x, v.z).zone !== 'road', `Steam vent ${v.id} must NOT sit on road at (${v.x},${v.z})`);
      }
      assert(CONFIG.santa.absorbRadius === 4.2, 'Santa absorbRadius must be 4.2m');

      // 1. Outgrown item emits outgrown:true, grew:false, bonus:0
      sim.ball.radius = 1.5;
      sim.ball.maxRadius = 1.5;
      const tiny = { id: 'tiny_test', kind: 'gift', x: 0, z: -200, ...CONFIG.propTypes.gift, yaw: 0, absorbed: false };
      sim.world.mapData.props.push(tiny);
      sim.world._propGrid.insertPoint(tiny, tiny.x, tiny.z, tiny.radius + 0.5);
      sim.ball.x = tiny.x;
      sim.ball.z = tiny.z;
      const evTiny = sim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      const absEvt = evTiny.find((e) => e.type === 'absorbed' && e.kind === 'gift');
      assert(absEvt && absEvt.grew === false && absEvt.outgrown === true && absEvt.bonus === 0, 'Outgrown tiny item must emit grew:false, outgrown:true, bonus:0');

      // 2. Snow growth fades cleanly to 0 at r >= 0.95m
      sim.ball.radius = 1.00;
      sim.ball.x = 12;
      sim.ball.z = 36;
      const rBeforeSnow = sim.ball.radius;
      for (let i = 0; i < 40; i++) sim.step(CONFIG.fixedDt, { forward: 0.5, right: 0, cameraYaw: Math.PI });
      assert(sim.ball.radius === rBeforeSnow && sim.ball.snowAbsorbRate === 0, 'Snow growth must fade to 0 at r >= 0.95m');

      // 3. Discovery Statue: discover near, soft bounce when too small, absorb when r >= absorbRadius
      const stSim = new GameSimulation(20261224);
      const st = stSim.statues.find((s) => s.id === 'statue_mouse');
      assert(!!st && st.absorbRadius === 0.95, 'statue_mouse must exist with absorbRadius=0.95');
      stSim.ball.radius = 0.55;
      stSim.ball.x = st.x + 7.5;
      stSim.ball.z = st.z;
      const evDisc = stSim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(st.discovered === true && stSim.discoveredStatues === 1, 'Statue near ball must be discovered');
      assert(evDisc.some((e) => e.type === 'statueDiscovered' && e.id === 'statue_mouse' && e.total === 7), 'Must emit statueDiscovered event');

      // Soft bounce when ball is smaller than statue.absorbRadius
      stSim.ball.x = st.x + st.radius + 0.3;
      stSim.ball.z = st.z;
      stSim.ball.vx = -3.0;
      stSim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(!st.absorbed && !stSim.gameOver && stSim.ball.vx > 0, 'Too-small ball must bounce gently off statue without shattering');

      // Absorb when ball reaches absorbRadius
      stSim.ball.radius = 1.05;
      stSim.ball.maxRadius = 1.05;
      stSim.ball.integrity = 0.4;
      stSim.ball.x = st.x;
      stSim.ball.z = st.z;
      const rBeforeSt = stSim.ball.radius;
      const evStAbs = stSim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(st.absorbed === true && stSim.absorbedStatues === 1, 'Statue must be marked absorbed');
      assert(evStAbs.some((e) => e.type === 'statueAbsorbed' && e.id === 'statue_mouse'), 'Must emit statueAbsorbed event');
      assert(stSim.ball.radius > rBeforeSt && stSim.ball.integrity >= 0.84, 'Absorbing statue must grow ball & heal +0.45');
      assert(stSim.getSnapshot().discoveredStatues === 1 && stSim.getSnapshot().absorbedStatues === 1 && stSim.getSnapshot().statues.length === 7, 'Snapshot must expose statue counts');

      // 4. Sled Boost Ramp activation (use fresh instance)
      const rampSim = new GameSimulation(20261224);
      rampSim.ball.x = -88;
      rampSim.ball.z = -66;
      rampSim.ball.vz = 3.0;
      const evRamp = rampSim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI });
      assert(rampSim.rampBoostTimer > 2.0 && evRamp.some((e) => e.type === 'rampBoost'), 'Rolling on TKTS ramp must trigger rampBoost');

      // 5. Absorbable Santa Claus & Sleigh at r >= 4.2m + soft bounce when small
      const sSmall = new GameSimulation(20261224);
      sSmall.santa.active = true;
      sSmall.santa.state = 'landed';
      sSmall.santa.landTimer = 5.0;
      sSmall.santa.dropCount = 0;
      sSmall.santa.x = -88;
      sSmall.santa.z = -35;
      sSmall.santa.y = sSmall.world.getSurfaceInfo(-88, -35).height + 0.15;
      sSmall.ball.radius = 2.0;
      sSmall.ball.x = -88 + 3.8;
      sSmall.ball.z = -35;
      sSmall.ball.vx = -3.0;
      sSmall.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(sSmall.santa.active === true && !sSmall.gameOver && sSmall.ball.vx > 0, 'Small ball must gently bounce off landed Santa sleigh');

      const sBig = new GameSimulation(20261224);
      sBig.santa.active = true;
      sBig.santa.state = 'landed';
      sBig.santa.landTimer = 5.0;
      sBig.santa.dropCount = 0;
      sBig.santa.x = -88;
      sBig.santa.z = -35;
      sBig.santa.y = sBig.world.getSurfaceInfo(-88, -35).height + 0.15;
      sBig.ball.radius = 4.35;
      sBig.ball.maxRadius = 4.35;
      sBig.ball.integrity = 0.5;
      sBig.ball.x = -88 + 2.0;
      sBig.ball.z = -35;
      const rBeforeSanta = sBig.ball.radius;
      const giftsBefore = sBig.santaGifts.length;
      const evSantaAbs = sBig.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
      assert(evSantaAbs.some((e) => e.type === 'santaAbsorbed'), 'Giant ball (r >= 4.2) must emit santaAbsorbed');
      assert(sBig.santa.active === false && sBig.santa.state === 'idle' && sBig.santa.absorbedCount === 1, 'Absorbed Santa must reset to idle & increment absorbedCount');
      assert(sBig.ball.radius > rBeforeSanta && sBig.ball.integrity === 1.0, 'Absorbing Santa must grow ball and restore integrity to 1.0');
      assert(sBig.stuckDebris.some((d) => d.kind === 'sleigh'), 'Absorbed Santa sleigh must stick onto snowball');
      assert(sBig.santaGifts.length === giftsBefore + 2, 'Absorbing Santa must toss 2 bonus gifts');
    },
  },
  {
    name: 'v6 zero trash on map, spotless behind spawn, zero head-on vehicles, smooth Space+WASD & storm',
    run() {
      const sim = new GameSimulation(20261224);
      const md = sim.world.mapData;
      const trash = new Set(['can', 'coffee', 'newspaper', 'pizzabox', 'trashbag', 'brick', 'cardboard', 'bottle', 'plasticbottle', 'trashbin']);
      assert(md.props.every((p) => !trash.has(p.kind)), 'v6 map must contain ZERO trash props');
      assert(md.props.every((p) => !(p.z < -215 || (p.z < -211 && Math.abs(p.x) < 48))), 'Behind spawn must have 0 props');
      assert(md.trees.every((t) => !(t.z < -215 || (t.z < -211 && Math.abs(t.x) < 48))), 'Behind spawn must have 0 trees');
      assert(md.lamps.every((l) => !(l.z < -215 || (l.z < -211 && Math.abs(l.x) < 48))), 'Behind spawn must have 0 lamps');

      // Verify smooth Space + WASD keeps rolling briskly (no stall!)
      const freeSim = new GameSimulation(20261224);
      const braceSim = new GameSimulation(20261224);
      for (const s of [freeSim, braceSim]) {
        s.ball.x = -88;
        s.ball.z = -35;
        s.wind.state = 'calm';
        s.wind.timer = 999;
      }
      for (let i = 0; i < 60; i++) {
        freeSim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI, brace: false });
        braceSim.step(CONFIG.fixedDt, { forward: 1, right: 0, cameraYaw: Math.PI, brace: true });
      }
      const freeSpd = Math.hypot(freeSim.ball.vx, freeSim.ball.vz);
      const braceSpd = Math.hypot(braceSim.ball.vx, braceSim.ball.vz);
      assert(braceSpd > freeSpd * 0.72, `Holding W+Space must not stall movement (brace=${braceSpd.toFixed(2)}, free=${freeSpd.toFixed(2)})`);

      // Verify smoothstep storm transitions have zero discontinuities
      const wSim = new GameSimulation(20261224);
      wSim.wind.timer = 0.01;
      let prevStr = 0;
      let maxJump = 0;
      for (let i = 0; i < 900; i++) {
        wSim.step(CONFIG.fixedDt, { forward: 0, right: 0, cameraYaw: Math.PI });
        maxJump = Math.max(maxJump, Math.abs(wSim.wind.strength - prevStr));
        prevStr = wSim.wind.strength;
      }
      assert(maxJump < 0.04, `Wind strength must transition smoothly (maxJump=${maxJump.toFixed(4)})`);
    },
  },
  {
    name: 'over-pushing opposite the wind during a gust tips mouse off the upwind side',
    run() {
      const sim = new GameSimulation(20261224);
      sim.wind.state = 'gust';
      sim.wind.timer = 10.0;
      sim.wind.dirX = 1;
      sim.wind.dirZ = 0;
      sim.wind.strength = 0.65;
      sim.wind.warningLevel = 1.0;

      // Keep gust pinned while pushing full opposite (-X => right=+1 at yaw=PI)
      for (let i = 0; i < 180 && !sim.gameOver; i++) {
        sim.wind.state = 'gust';
        sim.wind.timer = 10.0;
        sim.wind.strength = 0.65;
        sim.step(CONFIG.fixedDt, { forward: 0, right: 1, cameraYaw: Math.PI, brace: false });
      }
      assert(sim.gameOver && sim.failReason === 'fell', `Expected upwind fall, got gameOver=${sim.gameOver}, reason=${sim.failReason}, bx=${sim.mouse.bx}`);
      assert(sim.mouse.bx < -0.95, `Mouse must tip off the opposite (upwind, -X) side of the gust, got bx=${sim.mouse.bx}`);
    },
  },
];

const isNode = typeof process !== 'undefined' && !!process.versions?.node;
if (isNode) {
  const { test } = await import('node:test');
  for (const t of SIM_TESTS) {
    test(t.name, () => t.run());
  }
}
