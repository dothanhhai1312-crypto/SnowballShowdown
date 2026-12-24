// Deterministic PRNG using Mulberry32 (pure JS, no external deps)

function normalizeSeed(seed) {
  if (typeof seed === 'string') {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  const n = Number(seed);
  if (!Number.isFinite(n)) return 0x9e3779b9;
  return (Math.floor(n) >>> 0) || 0x9e3779b9;
}

export function createRng(seed = 20261224) {
  let state = normalizeSeed(seed);

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + (max - min) * next();
  }

  function int(min, maxInclusive) {
    const lo = Math.ceil(min);
    const hi = Math.floor(maxInclusive);
    return lo + Math.floor(next() * (hi - lo + 1));
  }

  function pick(list) {
    if (!Array.isArray(list) || list.length === 0) return undefined;
    return list[Math.floor(next() * list.length)];
  }

  return { next, range, int, pick };
}

export function hashChunkSeed(worldSeed, chunkIndex) {
  let h = (normalizeSeed(worldSeed) ^ Math.imul(chunkIndex + 0x9e37, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
