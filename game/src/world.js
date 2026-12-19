// The archipelago itself: a heightfield of dusk islands (main island with a
// peak, Pine Cay, Lantern Rock, Gull Holm and friends), four flattened
// runways, towns with lit windows, pine forest, clouds, birds and landmarks
// (lighthouse, windmill, observatory). Everything is placed from a seed, so
// the world is the same on every load and in every screenshot.

import { clamp, lerp, smoothstep, seededRandom, valueNoise, DEG } from "./math.js";

// Island bumps: centre, height and spread of each gaussian landmass.
const ISLANDS = [
  { x: 0, z: 0, height: 175, spread: 1500 },        // main island
  { x: 1550, z: 1450, height: 330, spread: 950 },   // Aurora Peak
  { x: -1900, z: 950, height: 130, spread: 900 },   // west shoulder
  { x: 4200, z: 1800, height: 175, spread: 820 },   // Pine Cay
  { x: -3800, z: 2600, height: 155, spread: 720 },  // Lantern Rock
  { x: 2600, z: -3200, height: 125, spread: 680 },  // Gull Holm
  { x: -600, z: 5300, height: 265, spread: 1150 },  // far north island
  { x: -2700, z: -3400, height: 95, spread: 620 },  // south islet
  { x: 5600, z: -900, height: 110, spread: 700 },   // east skerry
];

export const RUNWAYS = [
  { id: "home", name: "Aurora Field", x: -850, z: 0, heading: 0, length: 980, width: 48, elev: 68, designator: "36" },
  { id: "pine", name: "Pine Cay Strip", x: 4200, z: 1450, heading: 40 * DEG, length: 720, width: 40, elev: 42, designator: "04" },
  { id: "lantern", name: "Lantern Rock", x: -3800, z: 2350, heading: -30 * DEG, length: 680, width: 38, elev: 38, designator: "33" },
  { id: "gull", name: "Gull Holm", x: 2600, z: -3200, heading: 80 * DEG, length: 620, width: 36, elev: 28, designator: "08" },
];

export const TOWNS = [
  { name: "Aurora Town", x: -250, z: 720, houses: 46, radius: 330 },
  { name: "Harbour Lights", x: -1780, z: -980, houses: 30, radius: 260 },
  { name: "Pine Village", x: 3850, z: 2150, houses: 26, radius: 230 },
  { name: "Lantern Port", x: -3450, z: 2950, houses: 24, radius: 220 },
  { name: "Gull Holm Village", x: 2350, z: -2950, houses: 18, radius: 190 },
];

export const LANDMARKS = [
  { kind: "lighthouse", name: "Harbour Lighthouse", x: -2150, z: -1250 },
  { kind: "observatory", name: "Aurora Peak Observatory", x: 1550, z: 1450 },
  { kind: "windmill", name: "Old Windmill", x: 620, z: -620 },
  { kind: "waterfall", name: "Silver Falls", x: 1050, z: 900 },
];

// Raw island height before runway flattening. Detail noise grows with
// altitude so beaches stay smooth and the peak gets crags.
function islandHeight(x, z) {
  let h = -30;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    h += isle.height * Math.exp(-(dx * dx + dz * dz) / (2 * isle.spread * isle.spread));
  }
  const detail = valueNoise(x, z, 420) * 16 + valueNoise(x, z, 150) * 6;
  return h + detail * smoothstep(4, 90, h);
}

// Local coordinates of a point in a runway's frame: along the strip and
// across it, both in metres from the centre.
export function runwayLocal(runway, x, z) {
  const dx = x - runway.x, dz = z - runway.z;
  const sin = Math.sin(runway.heading), cos = Math.cos(runway.heading);
  return { along: dx * sin + dz * cos, across: dx * cos - dz * sin };
}

// Ground height anywhere: islands, blended flat around each runway so the
// strip sits on a gentle plateau instead of a cliff.
export function terrainHeight(x, z) {
  let h = islandHeight(x, z);
  for (const runway of RUNWAYS) {
    const { along, across } = runwayLocal(runway, x, z);
    const da = Math.max(0, Math.abs(along) - runway.length / 2);
    const dc = Math.max(0, Math.abs(across) - runway.width / 2);
    const outside = Math.hypot(da, dc);
    if (outside < 650) {
      const t = 1 - smoothstep(0, 650, outside);
      h = lerp(h, runway.elev, t * t);
    }
  }
  return h;
}

// The runway a point is over (within the paved rectangle), or null.
export function runwayAt(x, z) {
  for (const runway of RUNWAYS) {
    const { along, across } = runwayLocal(runway, x, z);
    if (Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2) {
      return { runway, along, across };
    }
  }
  return null;
}

// Slope estimate for shading and for deciding where trees can grow.
export function terrainSlope(x, z) {
  const e = 60;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

// Build the seeded dressing: houses, pines, clouds and bird flocks. Houses
// and trees only settle on gentle land above the beach and off the runways.
export function buildWorld(seed = 7) {
  const rng = seededRandom(seed);
  const houses = [];
  for (const town of TOWNS) {
    for (let i = 0; i < town.houses; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * town.radius;
      const x = town.x + Math.cos(angle) * dist;
      const z = town.z + Math.sin(angle) * dist;
      const y = terrainHeight(x, z);
      if (y < 3 || runwayAt(x, z)) continue;
      houses.push({ x, z, y, w: 14 + rng() * 16, d: 12 + rng() * 14, h: 9 + rng() * 13, rot: rng() * Math.PI, lit: rng() });
    }
  }
  const trees = [];
  for (let i = 0; i < 2600 && trees.length < 1100; i++) {
    const x = (rng() - 0.5) * 13000, z = (rng() - 0.5) * 13000;
    const y = terrainHeight(x, z);
    if (y < 6 || y > 215 || runwayAt(x, z)) continue;
    if (terrainSlope(x, z) > 0.55) continue;
    trees.push({ x, z, y, size: 13 + rng() * 15, tone: rng() });
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 15000, z: (rng() - 0.5) * 15000,
      y: 520 + rng() * 420, scale: 130 + rng() * 260, puffs: 4 + Math.floor(rng() * 4), seed: rng() * 10,
    });
  }
  const flocks = [];
  for (let i = 0; i < 5; i++) {
    flocks.push({ x: (rng() - 0.5) * 6000, z: (rng() - 0.5) * 6000, y: 240 + rng() * 180, heading: rng() * Math.PI * 2, phase: rng() * 9 });
  }
  const landmarks = LANDMARKS.map((mark) => ({ ...mark, y: Math.max(2, terrainHeight(mark.x, mark.z)) }));
  return { houses, trees, clouds, flocks, landmarks };
}

// A point on a runway centreline, for spawns and approach presets.
export function runwayPoint(runway, along, heightAbove = 0) {
  return {
    x: runway.x + Math.sin(runway.heading) * along,
    z: runway.z + Math.cos(runway.heading) * along,
    y: runway.elev + heightAbove,
  };
}

export const clampToWorld = (v) => clamp(v, -9500, 9500);
