// A tiny seeded random source (mulberry32) so a seed always builds the same
// maze: screenshot scenes and shared runs are reproducible, and the simulation
// never reaches for Math.random.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** A whole number in [0, bound). */
    int(bound) { return Math.floor(next() * bound); },
    /** A float in [low, high). */
    range(low, high) { return low + next() * (high - low); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    /** Fisher-Yates, in place, returning the same array. */
    shuffle(list) {
      for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
      }
      return list;
    },
  };
}

/** Mix a run seed with a level number so every depth gets its own maze. */
export function levelSeed(runSeed, level) {
  let h = (runSeed >>> 0) ^ Math.imul(level + 1, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
