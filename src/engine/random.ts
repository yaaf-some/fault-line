// Seeded randomness that gives the same numbers in every JavaScript engine. Only +, -, *,
// / and Math.imul are used: IEEE 754 fixes their results, but not those of Math.log or
// Math.pow, which differ in the last bits between browsers.

export type Random = () => number;

/** mulberry32: a number in [0, 1). */
export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LN2 = Math.LN2;

/** Natural logarithm of a positive number, by range reduction and a power series. */
export function ln(x: number): number {
  let value = x;
  let twos = 0;
  while (value > 1.5) {
    value /= 2;
    twos += 1;
  }
  while (value < 0.75) {
    value *= 2;
    twos -= 1;
  }
  // ln(value) = 2 * atanh((value - 1) / (value + 1))
  const y = (value - 1) / (value + 1);
  const y2 = y * y;
  let term = y;
  let sum = 0;
  for (let k = 1; k <= 15; k += 2) {
    sum += term / k;
    term *= y2;
  }
  return 2 * sum + twos * LN2;
}

/** A waiting time with the given mean, exponentially distributed. */
export function exponential(random: Random, mean: number): number {
  return -mean * ln(1 - random());
}
