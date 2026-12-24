// Frostpaw Roll v3 — Pickup-only Katamari (up to 12m), escalating 2nd-order physics & NYC traffic lights
// Pure JS ES module, ZERO Three.js/DOM dependencies.

export const CONFIG = {
  fixedDt: 1 / 60,

  ball: {
    startRadius: 0.42,
    minRadius: 0.22,
    maxRadius: 6.0, // 12.0 m max diameter!
    // Central Park South overlooking Midtown skyline & Empire State Building (+Z South)
    startX: 0,
    startZ: -214,
    startCameraYaw: Math.PI, // looking South (+Z)
    startHeading: 0, // nose facing South (+Z)
    absorbRatio: 1.0,

    // Tasty Planet cubic volume growth curve: tiny outgrown items (ratio >= 3.0) give 0 growth; snow fades out cleanly at r>=0.95m!
    growthPerMeter: 0.011,
    snowGrowthTaper: 0.32,
    snowGrowthMaxRadius: 0.95,
    tinyNoGrowthRatio: 3.0,
    volumeCubicScale: 1.05,
    volumeGrowthScale: 5.6, // legacy ref
    pickupExponent: 0.35, // kept for metadata/legacy refs
    repairPerSecond: 0.055,
    dryPerSecond: 0.14,

    // Salt patch & ConEd steam vent erosion
    saltMeltRate: 0.048,
    saltIntegrityDrain: 0.16,
    saltWetRate: 0.42,
    steamMeltRate: 0.085,
    steamIntegrityDrain: 0.22,
    steamWetRate: 0.72,

    // Locomotion, carving, scurry sprint & bouncy hop physics
    maxSpeedBase: 12.2,
    maxSpeedBonusPerRadius: 1.15,
    accelBase: 21.5,
    pawPushBase: 7.8,
    sprintSpeedMult: 1.32,
    sprintAccelMult: 1.48,
    sprintToppleMult: 1.18,
    sprintRampRate: 8.5,
    hopVelocity: 9.2,
    hopRadiusBonus: 0.45,
    hopRampMult: 1.32,
    hopGravity: 26.0,
    hopCooldown: 1.15,
    hopCoyoteTime: 0.10,
    hopBufferTime: 0.12,
    slopeGravity: 22.0, // thrilling rolling sphere downhill gravity (Central Park & TKTS!)
    dragSnow: 1.25,
    dragIce: 0.18,
    dragSalt: 1.75,
    dragSteam: 1.85,
    braceBrakeDrag: 1.15, // smooth braking ONLY when releasing WASD (no jerky stall on Space!)
    lateralGripSnow: 3.8,
    lateralGripIce: 0.28,

    // Impacts & damage
    bumpMinSpeed: 1.5,
    shatterImpactSpeed: 8.6,
    wallBounce: 0.44,
    propBounce: 0.48,
    bumpRadiusLoss: 0.018,
    bumpIntegrityScale: 0.052,
    bumpBalanceKick: 1.35,

    // Attached debris & trail history
    maxStuckDebris: 64,
    maxTrailPoints: 220,
    trailSampleDist: 0.35,
  },

  balance: {
    warningThreshold: 0.72,
    slipThreshold: 0.86,
    fallThreshold: 1.0,

    // Moderately eased v5 exploration balance (still slipperier & harder on larger balls!)
    inputRampRate: 11.5,
    moveTarget: 0.42,
    gravityTopple: 4.1, // scales UP: * (1 + sizeFactor * 0.52)
    footworkSpring: 28.0, // scales DOWN: * (1 - sizeFactor * 0.24)
    dampingBase: 9.2,
    rimFalloffStart: 0.35,
    rimFalloffEnd: 1.0,
    rimMinControl: 0.54,

    inertialKick: 0.105, // scales UP: * (1 + sizeFactor * 0.36)
    slopeTilt: 1.85,
    curbKick: 0.16,
    iceControlFactor: 0.42,
    iceDampingFactor: 0.52,
    iceDriftBoost: 1.25,

    // Size escalation multipliers (sizeFactor ∈ [0, 1] from startRadius to maxRadius)
    sizeToppleScale: 0.52,
    sizeInertialScale: 0.36,
    sizeFootworkPenalty: 0.24,
    sizeDampPenalty: 0.40,
    slipShearScale: 0.13,

    // Brace / Crouch (Space / Shift) — Smooth Active Clinging!
    braceRampRate: 6.8,
    braceDampingMin: 1.55,
    braceDampingMaxSize: 1.05,
    bracePassiveCenterSmall: 0.72,
    bracePassiveCenterLarge: 0.44,
    braceActiveSteerBoost: 1.28,
    braceWindMult: 0.45,
    braceToppleMult: 0.62,

    // Wind gust topple acceleration on (vbx, vbz)
    windPushBase: 9.6,
    windPushPerRadius: 2.1,
    windPushMax: 16.5,
    // Allow walking all the way past the crest when countering/opposing wind (so over-holding tips off the opposite side!)
    windCounterWalkTarget: 1.48,
    windWalkAuthorityBoost: 1.45,

    fallGraceTime: 0.12,
    slipIntegrityDrain: 0.085,
    maxOffsetClamp: 1.12,
    maxVelClamp: 4.5,
  },

  wind: {
    initialCalm: 7.5,
    calmMin: 7.5,
    calmMax: 20.0,
    warningMin: 2.4,
    warningMax: 4.2,
    gustMin: 3.2,
    gustMax: 6.2,
    peakMin: 0.48,
    peakMax: 1.0,
    gustRampIn: 2.0,
    gustRampOut: 2.8,
    lateralAccelBase: 0.75,
    lateralAccelPerRadius: 0.45,
    warningBreezeFactor: 0.12,
  },

  santa: {
    initialTimer: 45.0,
    minInterval: 75.0,
    maxInterval: 115.0,
    altMin: 22,
    altMax: 28,
    speed: 22.0,
    absorbRadius: 4.2,
    landDurationMin: 3.8,
    landDurationMax: 4.5,
    takeoffDuration: 5.5,
    giftGravity: 14.0,
    giftBonus: 0.12,
    giftHeal: 0.35,
    maxLandedGifts: 12,
  },

  softEdge: {
    innerX: 204,
    outerX: 232,
    innerZ: 234,
    outerZ: 254,
    pushAccel: 18.5,
  },

  traffic: {
    cornerRadius: 8.0,
    cornerSubdivisions: 8,
    cornerSpeedFactor: 0.52,
    turnSignalDistance: 22.0,
    greenDuration: 8.5,
    yellowDuration: 2.2,
    allRedDuration: 1.0,
    stopLineMin: 10.5,
    stopLineMax: 23.0,
    vehicleRespawnDelay: 12.0,
    maxYawRate: 3.1, // smooth rad/s steering limit (zero 90° snap!)
  },

  world: {
    chunkLength: 36,
    curbHeight: 0.18,
    curbTransitionWidth: 0.36,
    spatialCellSize: 24,
    wallMargin: 0.5,
    lampRadius: 0.24,
    lampHeight: 6.2,
    lampArmLength: 1.55,
    lampAbsorbRadius: 2.35,
    lampBonus: 0.15,
    treeRadius: 0.42,
    treeHeight: 5.5,
    treeAbsorbRadius: 2.0,
    treeBonus: 0.14,
    baseSeed: 20261224,
    bounds: { minX: -240, maxX: 240, minZ: -260, maxZ: 260 },
  },

  // 5-tier NYC Christmas Eve pickup ladder (0.84 m -> 12.0 m diameter!) — 0 trash spawned on map
  propTypes: {
    // Tier 1: Quà & Đồ Noel nhỏ (0.30 - 0.38)
    gift: { radius: 0.20, height: 0.26, absorbRadius: 0.32, bonus: 0.042, color: 0xdc2626 },
    candycane: { radius: 0.15, height: 0.40, absorbRadius: 0.32, bonus: 0.040, color: 0xef4444 },
    bauble: { radius: 0.16, height: 0.32, absorbRadius: 0.32, bonus: 0.042, color: 0xfbbf24 },
    star_orn: { radius: 0.17, height: 0.34, absorbRadius: 0.32, bonus: 0.044, color: 0xfde047 },
    bell: { radius: 0.17, height: 0.32, absorbRadius: 0.34, bonus: 0.042, color: 0xf59e0b },
    gingerbread: { radius: 0.19, height: 0.36, absorbRadius: 0.36, bonus: 0.046, color: 0xb45309 },
    // Legacy defs retained for unit test/compatibility only (NEVER spawned on v6 map)
    bottle: { radius: 0.10, height: 0.28, absorbRadius: 0.30, bonus: 0.036, color: 0x22c55e },
    plasticbottle: { radius: 0.09, height: 0.25, absorbRadius: 0.30, bonus: 0.034, color: 0x38bdf8 },
    can: { radius: 0.12, height: 0.24, absorbRadius: 0.32, bonus: 0.038, color: 0xd94848 },
    coffee: { radius: 0.11, height: 0.22, absorbRadius: 0.32, bonus: 0.036, color: 0x3b82f6 },
    newspaper: { radius: 0.16, height: 0.08, absorbRadius: 0.34, bonus: 0.038, color: 0xe5e7eb },
    pizzabox: { radius: 0.22, height: 0.09, absorbRadius: 0.38, bonus: 0.044, color: 0xf8fafc },
    trashbag: { radius: 0.34, height: 0.52, absorbRadius: 0.40, bonus: 0.046, color: 0x1e2430 },
    brick: { radius: 0.15, height: 0.15, absorbRadius: 0.42, bonus: 0.048, color: 0xa45a3d },

    // Tier 2: Đồ trang trí phố (0.50 - 1.10)
    cardboard: { radius: 0.26, height: 0.34, absorbRadius: 0.50, bonus: 0.052, color: 0xb68452 },
    biggift: { radius: 0.38, height: 0.48, absorbRadius: 0.52, bonus: 0.078, color: 0x059669 },
    cone: { radius: 0.24, height: 0.72, absorbRadius: 0.56, bonus: 0.072, color: 0xff6b2b },
    wreath: { radius: 0.36, height: 0.72, absorbRadius: 0.62, bonus: 0.092, color: 0x15803d },
    nutcracker: { radius: 0.28, height: 0.92, absorbRadius: 0.66, bonus: 0.095, color: 0xdc2626 },
    crate: { radius: 0.34, height: 0.52, absorbRadius: 0.68, bonus: 0.090, color: 0xb07d4f },
    lantern: { radius: 0.32, height: 0.86, absorbRadius: 0.74, bonus: 0.108, color: 0xfbbf24 },
    present_stack: { radius: 0.42, height: 0.78, absorbRadius: 0.78, bonus: 0.115, color: 0x059669 },
    trashbin: { radius: 0.34, height: 0.92, absorbRadius: 0.82, bonus: 0.112, color: 0x4b6375 },
    bollard: { radius: 0.18, height: 0.74, absorbRadius: 0.92, bonus: 0.105, color: 0xdc2626 },
    hydrant: { radius: 0.24, height: 0.80, absorbRadius: 1.02, bonus: 0.122, color: 0xd13834 },
    mailbox: { radius: 0.32, height: 1.18, absorbRadius: 1.10, bonus: 0.135, color: 0x1d4e89 },

    // Tier 3: Người tuyết, Cây & Đèn (+ tree 2.0, lamp 2.35, trafficlight 2.55)
    snowman: { radius: 0.62, height: 1.65, absorbRadius: 1.30, bonus: 0.190, color: 0xf8fafc },
    bench: { radius: 0.76, height: 0.90, absorbRadius: 1.35, bonus: 0.175, color: 0x6e4f3a },
    xmas_tree: { radius: 0.72, height: 2.20, absorbRadius: 1.55, bonus: 0.175, color: 0x166534 },
    hotdogcart: { radius: 0.92, height: 2.45, absorbRadius: 1.60, bonus: 0.180, color: 0xe63946 },
    newsstand: { radius: 1.35, height: 2.75, absorbRadius: 1.85, bonus: 0.195, color: 0x1f5c43 },

    // Tier 4: Xe cộ NYC (+ moving taxi/sedan 3.10, plow 3.90) — 1:1 with Yellow Taxi
    parkedcar: { radius: 1.28, height: 1.52, absorbRadius: 2.75, bonus: 0.200, color: 0x475569 },

    // Tier 5: Ki-ốt & Quảng trường lớn
    kiosk: { radius: 1.95, height: 3.45, absorbRadius: 4.30, bonus: 0.280, color: 0x8b4513 },
    ornament: { radius: 1.60, height: 3.20, absorbRadius: 4.60, bonus: 0.300, color: 0xdc2626 },
  },

  vehicleTypes: {
    taxi: {
      halfWidth: 0.96,
      halfLength: 2.22,
      height: 1.52,
      speedMin: 9.2,
      speedMax: 13.4,
      absorbRadius: 3.1,
      bonus: 0.20,
      colors: [0xf4b400, 0xf2a900, 0xffbe0b],
    },
    sedan: {
      halfWidth: 0.94,
      halfLength: 2.18,
      height: 1.46,
      speedMin: 9.8,
      speedMax: 14.2,
      absorbRadius: 3.1,
      bonus: 0.20,
      colors: [0x1b2434, 0x2a3140, 0x3b2630, 0x1d352e],
    },
    plow: {
      halfWidth: 1.28,
      halfLength: 3.15,
      height: 2.55,
      speedMin: 6.4,
      speedMax: 9.2,
      absorbRadius: 3.9,
      bonus: 0.26,
      colors: [0xd98a22, 0xc75c24],
    },
    truck: {
      halfWidth: 1.24,
      halfLength: 3.45,
      height: 2.95,
      speedMin: 7.5,
      speedMax: 10.6,
      absorbRadius: 3.65,
      bonus: 0.28,
      colors: [0xf1f5f9, 0xdc2626, 0x166534],
    },
    holiday_truck: {
      halfWidth: 1.38,
      halfLength: 4.55,
      height: 3.40,
      speedMin: 6.5,
      speedMax: 9.0,
      absorbRadius: 4.45,
      bonus: 0.42,
      colors: [0xb91c1c, 0x991b1b],
    },
  },
};

export function getPickupTier(radius) {
  if (radius < 0.52) {
    return { tier: 1, label: 'Small Gifts & Ornaments', nextLabel: 'Street Decor', nextDiameter: 1.04 };
  }
  if (radius < 1.30) {
    return { tier: 2, label: 'Street Decor', nextLabel: 'Snowmen, Trees & Lamps', nextDiameter: 2.60 };
  }
  if (radius < 2.75) {
    return { tier: 3, label: 'Snowmen, Trees & Lamps', nextLabel: 'Cars, Taxis & Trucks', nextDiameter: 5.50 };
  }
  if (radius < 4.30) {
    return { tier: 4, label: 'Cars, Taxis & Trucks', nextLabel: 'Holiday Semis & Plaza Giants', nextDiameter: 8.60 };
  }
  return { tier: 5, label: 'Holiday Semis & Plaza Giants', nextLabel: null, nextDiameter: null };
}
