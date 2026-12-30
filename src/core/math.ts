export const RAD = Math.PI / 180;
export const GRAVITY = 9.81;
export const SEA_DENSITY = 1025;

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Share of the way to a target after dt, the same at any frame rate. */
export const approach = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** Shortest signed turn from a to b, in radians. */
export const turnBetween = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));
