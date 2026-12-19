// Deterministic screenshot presets (?shot=cover|cockpit|menu|results): each
// places the real game in a representative state — same world, same physics
// state, same renderer — so the entry screenshots are honest browser renders
// of the game itself, reproducible on every load. Physics is frozen in shot
// mode; nothing is composited or edited.

import { DEG } from "./math.js";

export const SHOT_PRESETS = {
  // Cover: chase view banking toward the gold ring over Aurora Town, the
  // home runway below-left, peak and sea beyond, full HUD lit.
  cover: {
    mission: 0, mode: "flying", cameraMode: "chase", objectiveIndex: 1, score: 430, elapsed: 74,
    plane: { x: -315, y: 332, z: -680, heading: 13 * DEG, pitch: 0.035, roll: 0.4, speed: 59, throttle: 0.74, gear: 0, gearTarget: 0, flaps: 0, fuel: 86, hull: 97 },
    toast: null,
  },
  // Cockpit: low over Harbour Lights on the survey, gauges lit, warning
  // lamps and the next photo gate ahead.
  cockpit: {
    mission: 2, mode: "flying", cameraMode: "cockpit", objectiveIndex: 1, score: 400, elapsed: 128,
    plane: { x: -980, y: 205, z: -1120, heading: 52 * DEG, pitch: -0.02, roll: -0.3, speed: 54, throttle: 0.66, gear: 0, gearTarget: 0, flaps: 1, fuel: 78, hull: 100 },
    toast: null,
  },
  // The mission board over the dusk archipelago.
  menu: { mission: 0, mode: "menu", cameraMode: "chase", objectiveIndex: 0, score: 0, elapsed: 0, plane: null, toast: null },
  // Results after a greased landing at Aurora Field, plane stopped on the
  // centreline with the town and peak beyond.
  results: {
    mission: 3, mode: "results", cameraMode: "chase", objectiveIndex: 1, score: 1000, elapsed: 96,
    plane: { x: -846, y: 70.2, z: 130, heading: 1 * DEG, pitch: 0, roll: 0, speed: 0, throttle: 0, gear: 1, gearTarget: 1, flaps: 2, fuel: 63, hull: 96, onGround: true },
    touchdown: { quality: "Greased it!", points: 1000, sink: 0.7, crash: false, paved: true, across: 4 },
    cameraYaw: -0.13,
    toast: null,
  },
};

export function shotFromQuery(search) {
  const params = new URLSearchParams(search);
  const name = params.get("shot");
  return name && SHOT_PRESETS[name] ? { name, preset: SHOT_PRESETS[name] } : null;
}
