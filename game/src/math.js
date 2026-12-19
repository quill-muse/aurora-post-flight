// Small numeric helpers shared by every Aurora Post module: clamping,
// interpolation, angle wrapping, a seeded random generator (so shot presets
// and the archipelago are identical on every load) and display formatting.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const DEG = Math.PI / 180;
export const wrapRadians = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
export const headingDegrees = (rad) => ((rad / DEG) % 360 + 360) % 360;
export const pad3 = (n) => String(Math.round(n) % 360).padStart(3, "0");
export const formatFeet = (metres) => Math.round(metres * 3.28084).toLocaleString("en-US");
export const formatKnots = (metresPerSecond) => Math.round(metresPerSecond * 1.94384);
export const formatClock = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const formatDistance = (metres) =>
  metres < 950 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1852).toFixed(1)} nm`;

// Deterministic PRNG (mulberry32) so trees, houses and clouds never shuffle.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stable 2D hash in [0,1) for field patchwork and water sparkle.
export function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise for terrain detail, sampled on a coarse lattice.
export function valueNoise(x, z, cell) {
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const fx = smoothstep(0, 1, x / cell - gx), fz = smoothstep(0, 1, z / cell - gz);
  const a = hash2(gx, gz), b = hash2(gx + 1, gz), c = hash2(gx, gz + 1), d = hash2(gx + 1, gz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz) * 2 - 1;
}
