// A tiny deterministic RNG (mulberry32) so tests and staged screenshots
// reproduce exactly. Gameplay uses one instance seeded per game; the
// screenshot scenes use fixed seeds of their own.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from an rng function. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array from an rng function. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
