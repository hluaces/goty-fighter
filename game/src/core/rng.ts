export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;

/** Reparte todos los elementos en cada vuelta y no da dos veces seguidas el mismo. */
export class Bag<T> {
  private left: T[] = [];
  private last?: T;
  constructor(private items: readonly T[], private rng: Rng) {}
  next(): T {
    if (!this.left.length) this.left = [...this.items];
    const others = this.left.filter((x) => x !== this.last);
    this.last = pick(this.rng, others.length ? others : this.left);
    this.left.splice(this.left.indexOf(this.last), 1);
    return this.last;
  }
}
