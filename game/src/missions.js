// The day's work for the Aurora Post: four missions with different goals
// (a ring courier run, a timed town-to-town delivery, a low-altitude photo
// survey and a gusty landing challenge) plus free flight. Each objective is
// a ring to thread, a low gate over a landmark, or a runway to stop on;
// updateMission watches the plane and reports completions for score and sound.

import { DEG } from "./math.js";
import { RUNWAYS, runwayPoint } from "./world.js";
import { heightAboveGround } from "./aircraft.js";

const ring = (x, y, z, label, radius = 58) => ({ kind: "ring", x, y, z, label, radius, done: false });
const gate = (x, y, z, label, maxAgl) => ({ kind: "gate", x, y, z, label, radius: 95, maxAgl, done: false });
const land = (runwayId, label) => {
  const runway = RUNWAYS.find((r) => r.id === runwayId);
  return { kind: "land", x: runway.x, y: runway.elev, z: runway.z, label, radius: runway.length / 2, runway, done: false };
};

export const MISSIONS = [
  {
    id: "courier", title: "Ring Courier Run", tag: "THREAD THE RINGS",
    brief: "Carry the morning mail east: thread every gold ring from Aurora Field to Pine Cay, then land and stop on the strip.",
    goal: "8 rings · land Pine Cay",
    spawn: () => ({ x: -850, y: 300, z: -2050, heading: 6 * DEG, speed: 56, throttle: 0.72 }),
    wind: { x: 1.5, z: 0.5 }, timeLimit: 0,
    objectives: () => [
      ring(-760, 310, -1050, "Harbour ring"),
      ring(-160, 350, -180, "Aurora Town ring"),
      ring(650, 410, 620, "Windmill ring"),
      ring(1420, 520, 1320, "Peak ring"),
      ring(2280, 430, 1980, "Channel ring"),
      ring(3250, 340, 2050, "Pine approach ring"),
      ring(3980, 260, 1620, "Village ring"),
      ring(4200, 190, 1180, "Final ring"),
      land("pine", "Land at Pine Cay Strip"),
    ],
  },
  {
    id: "delivery", title: "Timed Island Delivery", tag: "BEAT THE CLOCK",
    brief: "Take off from Aurora Field, drop mail low over three towns, and be back on the home runway before the clock runs out.",
    goal: "3 drop gates · home in 7:00",
    spawn: () => { const p = runwayPoint(RUNWAYS[0], -380, 2.2); return { ...p, heading: 0, speed: 0, throttle: 0, onGround: true, flaps: 1 }; },
    wind: { x: -2, z: 1 }, timeLimit: 420,
    objectives: () => [
      gate(-1780, 120, -980, "Drop: Harbour Lights", 190),
      gate(-3450, 150, 2950, "Drop: Lantern Port", 200),
      gate(3850, 190, 2150, "Drop: Pine Village", 210),
      land("home", "Return to Aurora Field"),
    ],
  },
  {
    id: "survey", title: "Low Survey Flight", tag: "STAY UNDER 450 FT",
    brief: "Photograph six landmarks for the new chart. Each shot only counts below 450 ft above the ground — mind the peak.",
    goal: "6 photo gates · below 450 ft AGL",
    spawn: () => ({ x: -1500, y: 210, z: -1900, heading: 18 * DEG, speed: 54, throttle: 0.68 }),
    wind: { x: 2.5, z: -1 }, timeLimit: 0,
    objectives: () => [
      gate(-2150, 90, -1250, "Photo: Harbour Lighthouse", 137),
      gate(620, 150, -620, "Photo: Old Windmill", 137),
      gate(1050, 330, 900, "Photo: Silver Falls", 137),
      gate(1550, 560, 1450, "Photo: Peak Observatory", 137),
      gate(-250, 230, 720, "Photo: Aurora Town", 137),
      gate(2350, 140, -2950, "Photo: Gull Holm Village", 137),
      land("home", "Land back at Aurora Field"),
    ],
  },
  {
    id: "landing", title: "Gusty Landing Challenge", tag: "ONE APPROACH",
    brief: "A crosswind is worrying the windsock at Aurora Field. Fly one tidy approach, touch down gently near the centreline, and stop.",
    goal: "Land & stop · judged touchdown",
    spawn: () => ({ x: -1150, y: 430, z: -4300, heading: 4 * DEG, speed: 52, throttle: 0.55, gear: 1, flaps: 1 }),
    wind: { x: 7.5, z: 1.5 }, timeLimit: 0, gusty: true,
    objectives: () => [land("home", "Land at Aurora Field and stop")],
  },
  {
    id: "free", title: "Free Flight", tag: "NO ORDERS",
    brief: "The whole archipelago, a full tank and no schedule. Land anywhere with a strip to refuel and repair.",
    goal: "Explore · Esc for the board",
    spawn: () => ({ x: -850, y: 340, z: -2300, heading: 10 * DEG, speed: 57, throttle: 0.7 }),
    wind: { x: 1, z: 0 }, timeLimit: 0,
    objectives: () => [],
  },
];

export function createMissionRun(mission) {
  return {
    mission,
    objectives: mission.objectives(),
    index: 0,
    score: 0,
    elapsed: 0,
    finished: false,
    failed: false,
    flash: 0,
    lastBonus: 0,
  };
}

export const currentObjective = (run) => run.objectives[run.index] || null;

// Advance the mission: ring threading is judged by crossing the ring plane
// inside its radius, gates by passing close and low, landings by stopping
// on the named strip. Returns event objects for the main loop to announce.
export function updateMission(run, plane, dt, previous) {
  const events = [];
  if (run.finished || run.failed) return events;
  run.elapsed += dt;
  run.flash = Math.max(0, run.flash - dt * 2);
  if (run.mission.timeLimit && run.elapsed > run.mission.timeLimit) {
    run.failed = true;
    events.push({ type: "timeout" });
    return events;
  }
  const objective = currentObjective(run);
  if (!objective) return events;

  if (objective.kind === "ring") {
    // Direction the ring faces: from the previous point toward this one.
    const from = previous || { x: plane.x, z: plane.z + 1 };
    let nx = objective.x - from.x, nz = objective.z - from.z;
    const len = Math.hypot(nx, nz) || 1; nx /= len; nz /= len;
    const before = (plane.prevX - objective.x) * nx + (plane.prevZ - objective.z) * nz;
    const after = (plane.x - objective.x) * nx + (plane.z - objective.z) * nz;
    const lateral = Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.z - objective.z);
    if (before < 0 && after >= 0 && lateral < objective.radius) {
      const centreBonus = Math.round(150 * (1 - lateral / objective.radius));
      completeObjective(run, objective, 250 + centreBonus, events);
    } else if (before < 0 && after >= 0 && lateral < objective.radius * 2.4) {
      events.push({ type: "ringMissed", label: objective.label });
    }
  } else if (objective.kind === "gate") {
    const dist = Math.hypot(plane.x - objective.x, plane.z - objective.z);
    const agl = heightAboveGround(plane);
    if (dist < objective.radius && agl < objective.maxAgl && !plane.onGround) {
      run.flash = 1;
      completeObjective(run, objective, 400, events);
    } else if (dist < objective.radius && agl >= objective.maxAgl && !objective.warned) {
      objective.warned = true;
      events.push({ type: "tooHigh", label: objective.label });
      setTimeout(() => { objective.warned = false; }, 4000);
    }
  } else if (objective.kind === "land") {
    if (plane.onGround && plane.speed < 0.8) {
      const local = Math.hypot(plane.x - objective.x, plane.z - objective.z);
      if (local < objective.radius) {
        const touchdown = plane.lastTouchdown;
        completeObjective(run, objective, touchdown ? touchdown.points : 400, events);
      }
    }
  }
  return events;
}

function completeObjective(run, objective, points, events) {
  objective.done = true;
  run.index += 1;
  run.score += points;
  run.lastBonus = points;
  events.push({ type: "objective", label: objective.label, points, remaining: run.objectives.length - run.index });
  if (run.index >= run.objectives.length) {
    run.finished = true;
    events.push({ type: "missionComplete" });
  }
}

// Final grade from score share, hull, fuel and (when timed) the clock.
export function gradeMission(run, plane) {
  const maxScore = run.objectives.reduce((sum, o) => sum + (o.kind === "land" ? 1000 : o.kind === "gate" ? 400 : 400), 0) || 1;
  let ratio = run.score / maxScore;
  ratio += (plane.hull - 70) / 600 + plane.fuel / 900;
  if (run.mission.timeLimit) ratio += Math.max(0, 1 - run.elapsed / run.mission.timeLimit) * 0.12;
  if (run.failed) return { letter: "—", word: "Out of time" };
  if (ratio > 0.92) return { letter: "S", word: "Postmaster's pride" };
  if (ratio > 0.78) return { letter: "A", word: "First-class flying" };
  if (ratio > 0.6) return { letter: "B", word: "Mail delivered" };
  if (ratio > 0.42) return { letter: "C", word: "Delivered, mostly" };
  return { letter: "D", word: "The mail survived" };
}
