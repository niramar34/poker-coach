// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Random number helpers. The engine never calls Math.random directly:
 * every function that needs randomness takes an `Rng`, so tests can use a
 * seeded generator and reproduce any hand exactly.
 */

import type { Card } from './cards';
import { fullDeck } from './cards';

/** Returns a float in [0, 1). */
export type Rng = () => number;

/** Default RNG: crypto-quality when available, Math.random otherwise. */
export const defaultRng: Rng = (() => {
  const c = typeof globalThis !== 'undefined' ? (globalThis as { crypto?: Crypto }).crypto : undefined;
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    return () => {
      c.getRandomValues(buf);
      return buf[0] / 4294967296;
    };
  }
  return Math.random;
})();

/** Small, fast, seedable PRNG (mulberry32) for tests and simulations. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n). */
export const randInt = (rng: Rng, n: number): number => Math.floor(rng() * n);

/** In-place Fisher–Yates shuffle. Every permutation is equally likely. */
export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** A freshly shuffled 52-card deck. Cards are dealt from the end (pop). */
export const shuffledDeck = (rng: Rng): Card[] => shuffle(fullDeck(), rng);
