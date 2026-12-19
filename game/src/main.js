// Aurora Post boot and game loop: owns the state machine (mission board,
// flying, paused, results, crashed), the chase/cockpit cameras with lag so
// they never fight the pilot, wind and gusts, event announcements, and the
// wiring between input, physics, missions, rendering, HUD and sound.

import { clamp, lerp, wrapRadians, DEG, formatKnots } from "./math.js";
import { buildWorld, terrainHeight } from "./world.js";
import { createAircraft, stepAircraft } from "./aircraft.js";
import { MISSIONS, createMissionRun, updateMission, currentObjective } from "./missions.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { drawScene, createScene, makeProjector } from "./render.js";
import { drawChasePlane, drawCockpit } from "./planeArt.js";
import { drawHud, drawMenu, drawResults, drawPauseHelp, missionCardRects } from "./hud.js";
import { shotFromQuery } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusLine = document.getElementById("status");
const input = createInput(canvas);
const audio = createAudio();
const world = buildWorld(7);
const scene = createScene();

const state = {
  mode: "menu",
  selected: 0,
  plane: createAircraft({ x: -850, y: 320, z: -2200, heading: 0.1, speed: 56, throttle: 0.7 }),
  run: createMissionRun(MISSIONS[0]),
  cameraMode: "chase",
  camera: { x: -2600, y: 430, z: -2700, heading: 0.62, pitch: -0.04, roll: 0 },
  cameraYaw: 0,
  toast: null,
  time: 0,
  frozen: false,
  pendingResults: 0,
  stallWarnTimer: 0,
  exhaustTimer: 0,
  hintUntil: 16,
};

function announce(title, sub = "") {
  state.toast = { title, sub, age: 0 };
  statusLine.textContent = sub ? `${title}. ${sub}` : title;
}

function startMission(index) {
  state.selected = index;
  const mission = MISSIONS[index];
  state.run = createMissionRun(mission);
  state.plane = createAircraft(mission.spawn());
  state.mode = "flying";
  state.cameraMode = "chase";
  state.cameraYaw = 0;
  state.pendingResults = 0;
  state.hintUntil = state.time + 16;
  snapCameraToPlane();
  const objective = currentObjective(state.run);
  announce(mission.title, objective ? objective.label : mission.goal);
  audio.unlock();
}

function snapCameraToPlane() {
  const plane = state.plane;
  state.camera.heading = plane.heading;
  state.camera.pitch = plane.pitch * 0.6;
  state.camera.roll = plane.roll * 0.45;
  placeChaseCamera(1);
}

function placeChaseCamera(blend) {
  const plane = state.plane;
  const heading = state.camera.heading + state.cameraYaw;
  const back = state.mode === "results" || state.mode === "crashed" ? 62 : 47;
  const targetX = plane.x - Math.sin(heading) * back;
  const targetZ = plane.z - Math.cos(heading) * back;
  const targetY = plane.y + 11.5 - plane.pitch * 16;
  state.camera.x = lerp(state.camera.x, targetX, blend);
  state.camera.z = lerp(state.camera.z, targetZ, blend);
  state.camera.y = lerp(state.camera.y, Math.max(targetY, terrainHeight(targetX, targetZ) + 6), blend);
}

function updateCamera(dt) {
  if (state.mode === "menu") {
    const t = state.time * 0.021;
    state.camera.x = -300 + Math.sin(t) * 2750;
    state.camera.z = 300 + Math.cos(t) * 2750;
    state.camera.y = 470 + Math.sin(state.time * 0.13) * 45;
    state.camera.heading = Math.atan2(-state.camera.x + 200, -state.camera.z + 500);
    state.camera.pitch = -0.055;
    state.camera.roll = Math.sin(state.time * 0.09) * 0.03;
    state.plane.x = state.camera.x;
    state.plane.z = state.camera.z;
    state.plane.y = state.camera.y;
    return;
  }
  const plane = state.plane;
  if (state.cameraMode === "cockpit" && state.mode === "flying") {
    state.camera.x = plane.x;
    state.camera.y = plane.y + 2.4;
    state.camera.z = plane.z;
    state.camera.heading = plane.heading;
    state.camera.pitch = plane.pitch * 0.88;
    state.camera.roll = plane.roll * 0.82;
    return;
  }
  const turnBlend = 1 - Math.exp(-dt * 3.4);
  state.camera.heading += wrapRadians(plane.heading - state.camera.heading) * turnBlend;
  state.camera.pitch = lerp(state.camera.pitch, plane.pitch * 0.6, 1 - Math.exp(-dt * 3));
  state.camera.roll = lerp(state.camera.roll, plane.roll * 0.45, 1 - Math.exp(-dt * 3.2));
  placeChaseCamera(1 - Math.exp(-dt * 5.5));
}

function currentWind() {
  const base = state.run.mission.wind;
  if (!state.run.mission.gusty) return base;
  const gust = Math.sin(state.time * 0.9) * 3.4 + Math.sin(state.time * 2.3 + 1.7) * 2.1;
  return { x: base.x + gust, z: base.z + Math.cos(state.time * 1.4) * 1.4 };
}

function handlePlaneEvents(events) {
  const plane = state.plane;
  for (const event of events) {
    if (event === "touchdown") {
      const td = plane.lastTouchdown;
      audio.thud(td.sink > 3);
      scene.burst(plane.x, plane.y - 1, plane.z, "rgba(235,230,220,0.85)", 20, 11);
      announce(td.quality, td.paved ? `Sink ${td.sink.toFixed(1)} m/s · ${Math.abs(Math.round(td.across || 0))} m from centreline` : "Off-strip arrival — hull took the strain");
      if (currentObjective(state.run)?.kind !== "land") state.run.score += Math.round(td.points / 2);
    } else if (event === "crash" || event === "ditching") {
      audio.thud(true);
      scene.burst(plane.x, plane.y, plane.z, "rgba(255,150,80,0.95)", 60, 30);
      scene.burst(plane.x, plane.y + 2, plane.z, "rgba(70,70,78,0.9)", 44, 18);
      state.mode = "crashed";
      announce("Crashed", "The mail is scattered over the archipelago");
    } else if (event === "liftoff") {
      announce("Airborne", currentObjective(state.run)?.label || "Free flight");
    } else if (event === "gearDown" || event === "gearUp") {
      audio.gearClunk();
      announce(event === "gearDown" ? "Gear down" : "Gear up", "");
    } else if (event === "flaps") {
      announce(`Flaps ${["up", "1", "2 · full"][plane.flaps]}`, plane.flaps ? "Slower stall, more drag" : "");
    } else if (event === "fuelEmpty") {
      announce("Engine silent — tank dry", "Glide to a strip; stop to refuel");
    } else if (event === "overspeed") {
      announce("Overspeed!", "The airframe is complaining — ease off");
    } else if (event === "serviced") {
      audio.chime();
      announce("Refuelled & repaired", "Ground crew waves you off");
    }
  }
}

function handleMissionEvents(events) {
  for (const event of events) {
    if (event.type === "objective") {
      const done = state.run.objectives[state.run.index - 1];
      if (done && done.kind !== "land") {
        scene.burst(done.x, done.y, done.z, "#ffc845", 52, 30);
        scene.burst(done.x, done.y, done.z, "#2fe0c8", 30, 22);
      }
      if (done?.kind === "gate") audio.photoClick(); else audio.chime();
      announce(`✉ ${event.label}`, `+${event.points} points${event.remaining ? ` · ${event.remaining} to go` : ""}`);
    } else if (event.type === "ringMissed") {
      announce("Ring missed", "Circle back and thread it cleanly");
    } else if (event.type === "tooHigh") {
      announce("Too high for the photo", "Get below 450 ft above the ground");
    } else if (event.type === "missionComplete") {
      audio.fanfare();
      state.pendingResults = 1.7;
      announce("Mission complete!", "Bringing her to a stop…");
    } else if (event.type === "timeout") {
      state.pendingResults = 0.4;
      announce("Out of time", "The last ferry beat you home");
    }
  }
}

function stepFlying(dt) {
  const plane = state.plane;
  const controls = input.readControls();
  const wind = currentWind();
  const subSteps = 2;
  for (let i = 0; i < subSteps; i++) {
    plane.prevX = plane.x;
    plane.prevZ = plane.z;
    const events = stepAircraft(plane, controls, dt / subSteps, wind);
    handlePlaneEvents(events);
    if (state.mode !== "flying") return;
    const previous = state.run.objectives[state.run.index - 1] || null;
    handleMissionEvents(updateMission(state.run, plane, dt / subSteps, previous));
  }
  // Exhaust puffs at high power and low speed; wingtip vapour in hard banks.
  state.exhaustTimer -= dt;
  if (state.exhaustTimer <= 0 && plane.engineOn && plane.throttle > 0.55) {
    state.exhaustTimer = 0.09;
    scene.puff(plane.x - Math.sin(plane.heading) * 9, plane.y - 1.4, plane.z - Math.cos(plane.heading) * 9,
      "rgba(225,228,232,0.55)", plane.onGround ? 6 : 3.6);
  }
  if (Math.abs(plane.roll) > 0.72 && !plane.onGround && Math.random() < 0.55) {
    for (const side of [-1, 1]) {
      const wx = plane.x + Math.cos(plane.heading) * side * 11;
      const wz = plane.z - Math.sin(plane.heading) * side * 11;
      scene.puff(wx, plane.y + 1.6, wz, "rgba(245,250,252,0.7)", 2.6);
    }
  }
  if (plane.stalled) {
    state.stallWarnTimer -= dt;
    if (state.stallWarnTimer <= 0) { state.stallWarnTimer = 0.95; audio.stallWarble(); }
  }
  if (state.pendingResults > 0) {
    state.pendingResults -= dt;
    if (state.pendingResults <= 0) state.mode = "results";
  }
}

function handleKeys() {
  if (input.anyInteraction) audio.unlock();
  if (input.wasPressed("m")) announce(audio.toggleMute() ? "Sound off" : "Sound on", "");
  if (state.mode === "menu") {
    for (let i = 0; i < MISSIONS.length; i++) {
      if (input.wasPressed(String(i + 1))) state.selected = i;
    }
    if (input.wasPressed("arrowright")) state.selected = (state.selected + 1) % MISSIONS.length;
    if (input.wasPressed("arrowleft")) state.selected = (state.selected + MISSIONS.length - 1) % MISSIONS.length;
    if (input.click) {
      const rects = missionCardRects(innerWidth, innerHeight);
      const hit = rects.findIndex((r) => input.click.x >= r.x && input.click.x <= r.x + r.w && input.click.y >= r.y && input.click.y <= r.y + r.h);
      if (hit >= 0) startMission(hit);
    }
    if (input.wasPressed("enter")) startMission(state.selected);
  } else if (state.mode === "flying") {
    if (input.wasPressed("c")) {
      state.cameraMode = state.cameraMode === "chase" ? "cockpit" : "chase";
      if (state.cameraMode === "chase") snapCameraToPlane();
      announce(state.cameraMode === "cockpit" ? "Cockpit view" : "Chase view", "");
    }
    if (input.wasPressed("p") || input.wasPressed("h") || input.wasPressed("escape")) state.mode = "paused";
    if (input.wasPressed("r")) startMission(state.selected);
  } else if (state.mode === "paused") {
    if (input.wasPressed("p") || input.wasPressed("h") || input.wasPressed("escape") || input.wasPressed("enter")) state.mode = "flying";
    if (input.wasPressed("r")) startMission(state.selected);
    if (input.wasPressed("q")) state.mode = "menu";
  } else if (state.mode === "results" || state.mode === "crashed") {
    if (input.wasPressed("enter") && state.mode === "results") startMission((state.selected + 1) % 4);
    if (input.wasPressed("r") || (input.wasPressed("enter") && state.mode === "crashed")) startMission(state.selected);
    if (input.wasPressed("escape")) state.mode = "menu";
  }
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize);
resize();

// Screenshot presets: place the real game in the named state, frozen.
const shot = shotFromQuery(location.search);
if (shot) {
  const preset = shot.preset;
  state.time = 12.4;
  state.frozen = true;
  state.selected = preset.mission;
  state.run = createMissionRun(MISSIONS[preset.mission]);
  state.run.index = preset.objectiveIndex;
  state.run.score = preset.score;
  state.run.elapsed = preset.elapsed;
  state.run.objectives.forEach((obj, i) => { obj.done = i < preset.objectiveIndex; });
  if (preset.mode === "results") state.run.finished = true;
  state.mode = preset.mode;
  state.cameraMode = preset.cameraMode;
  state.cameraYaw = preset.cameraYaw || 0;
  if (preset.plane) {
    state.plane = createAircraft(preset.plane);
    Object.assign(state.plane, preset.plane);
    if (preset.touchdown) state.plane.lastTouchdown = preset.touchdown;
    snapCameraToPlane();
    updateCamera(0.016);
  }
  if (preset.mode === "menu") {
    state.camera = { x: -2050, y: 540, z: -2550, heading: 0.58, pitch: -0.075, roll: 0.02 };
    state.plane.x = state.camera.x; state.plane.y = state.camera.y; state.plane.z = state.camera.z;
  }
  state.toast = preset.toast;
  state.hintUntil = -1;
}

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  if (!state.frozen) {
    state.time += dt;
    handleKeys();
    if (state.mode === "flying") stepFlying(dt);
    if (state.toast) state.toast.age += dt;
    scene.updateParticles(dt);
    updateCamera(dt);
  }
  input.endFrame();

  const view = { width: innerWidth, height: innerHeight, camera: state.camera };
  const projector = drawScene(ctx, view, world, state.plane, state.mode === "menu" ? null : state.run, scene, state.time);

  if (state.mode !== "menu") {
    if (state.cameraMode === "cockpit" && state.mode === "flying") {
      drawCockpit(ctx, state.plane, view, state.time);
    } else {
      const screen = projector.project(state.plane.x, state.plane.y, state.plane.z);
      const cx = screen ? screen.x : view.width / 2;
      const cy = (screen ? screen.y : view.height * 0.58) - view.height * 0.008;
      drawChasePlane(ctx, state.plane, { cx, cy, scale: (view.height / 720) * 0.96 }, state.time);
    }
    const objective = currentObjective(state.run);
    const marker = objective ? projector.project(objective.x, objective.y, objective.z) : null;
    if (state.mode === "flying" || state.mode === "paused") {
      drawHud(ctx, view, state.plane, state.run, currentWind(), marker, state.toast, state.time, state.time < state.hintUntil, state.cameraMode === "cockpit");
    }
  } else {
    drawMenu(ctx, view, state.selected, state.time);
  }
  if (state.mode === "paused") drawPauseHelp(ctx, view);
  if (state.mode === "results" || state.mode === "crashed") {
    drawResults(ctx, view, state.plane, state.run, state.mode === "crashed");
  }

  audio.setEngine(state.plane.throttle, state.plane.speed, state.plane.engineOn, state.mode === "flying");
  // A small live summary for playtests and debugging.
  window.__aurora = {
    mode: state.mode,
    mission: state.run.mission.id,
    score: state.run.score,
    objective: currentObjective(state.run)?.label || null,
    objectiveIndex: state.run.index,
    speedKt: formatKnots(state.plane.speed),
    altitudeFt: Math.round(state.plane.y * 3.28084),
    headingDeg: Math.round(((state.plane.heading / DEG) % 360 + 360) % 360),
    fuel: Math.round(state.plane.fuel),
    hull: Math.round(state.plane.hull),
    onGround: state.plane.onGround,
    x: Math.round(state.plane.x), y: Math.round(state.plane.y), z: Math.round(state.plane.z),
  };
}
requestAnimationFrame(frame);
