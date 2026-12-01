// A small seeded generator so one seed always replays the same sky.
// That keeps the staged screenshot scenes repeatable and lets a player
// retry the exact wave that beat them: the seed is in the page's URL.

function hashCounter(value) {
  let z = value >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

export function makeRandom(seed) {
  let counter = seed >>> 0;
  return function next() {
    counter = (counter + 0x9e3779b9) >>> 0;
    return hashCounter(counter) / 4294967296;
  };
}

/** A float in [low, high). */
export function pickInRange(random, low, high) {
  return low + random() * (high - low);
}

/** A whole number in [low, high], both ends included. */
export function pickWhole(random, low, high) {
  return low + Math.floor(random() * (high - low + 1));
}

/** Pick one item from an array, uniformly. */
export function pickOne(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** True with the given probability, 0..1. */
export function chance(random, probability) {
  return random() < probability;
}
