// The mail plane and how it flies: throttle, pitch, banked turns, rudder,
// flaps, retractable gear, stall buffet, fuel burn, ground roll, touchdown
// judgement, rough-field damage and runway servicing. stepAircraft mutates
// the plane and returns event names the main loop turns into sound, score
// and messages. Speeds are metres per second; the HUD converts to knots.

import { clamp, lerp, wrapRadians } from "./math.js";
import { PLANE_LIMITS } from "./config.js";
import { terrainHeight, runwayAt, clampToWorld } from "./world.js";

export function createAircraft(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.heading || 0,
    pitch: spawn.pitch || 0,
    roll: 0,
    speed: spawn.speed || 0,
    throttle: spawn.throttle ?? 0,
    fuel: spawn.fuel ?? 100,
    hull: spawn.hull ?? 100,
    gear: spawn.gear ?? 1, gearTarget: spawn.gear ?? 1,
    flaps: spawn.flaps ?? 0,
    onGround: Boolean(spawn.onGround),
    verticalSpeed: 0,
    stalled: false,
    engineOn: true,
    servicing: 0,
    propAngle: 0,
    buffet: 0,
    lastTouchdown: null,
  };
}

// One physics step. `controls` carries -1..1 pitch/roll/rudder demands, a
// throttle rate, brake and one-shot toggles already consumed by input.
export function stepAircraft(plane, controls, dt, wind) {
  const events = [];
  const limits = PLANE_LIMITS;

  // --- controls move the airframe -------------------------------------------
  if (controls.toggleGear && !plane.onGround) {
    plane.gearTarget = plane.gearTarget > 0.5 ? 0 : 1;
    events.push(plane.gearTarget ? "gearDown" : "gearUp");
  }
  if (controls.cycleFlaps) {
    plane.flaps = (plane.flaps + 1) % 3;
    events.push("flaps");
  }
  plane.gear = clamp(plane.gear + Math.sign(plane.gearTarget - plane.gear) * dt * 0.45, 0, 1);
  plane.throttle = clamp(plane.throttle + controls.throttleRate * dt, 0, 1);
  if (plane.fuel <= 0 && plane.engineOn) { plane.engineOn = false; events.push("fuelEmpty"); }

  const authority = clamp(plane.speed / 42, 0.25, 1.15); // controls bite with airflow
  const targetRoll = controls.roll * limits.maxRoll;
  plane.roll = lerp(plane.roll, targetRoll, 1 - Math.exp(-dt * 3.2));
  if (!plane.onGround) {
    const pitchRate = controls.pitch * 0.55 * authority;
    plane.pitch = clamp(plane.pitch + pitchRate * dt, -limits.maxPitch, limits.maxPitch);
    if (Math.abs(controls.pitch) < 0.05) plane.pitch = lerp(plane.pitch, 0, 1 - Math.exp(-dt * 0.35));
  }

  // --- forces along the flight path -----------------------------------------
  const flapLift = plane.flaps * 3.2;
  const stallSpeed = limits.stallSpeed - flapLift;
  plane.stalled = !plane.onGround && plane.speed < stallSpeed && plane.pitch > -0.18;
  plane.buffet = plane.stalled ? Math.min(1, plane.buffet + dt * 3) : Math.max(0, plane.buffet - dt * 2);

  const thrust = plane.engineOn ? plane.throttle * 7.2 : 0;
  const drag = 0.00135 * plane.speed * plane.speed
    + plane.gear * 0.55 + plane.flaps * 0.5
    + Math.abs(plane.roll) * 0.8;
  const gravityAlongPath = plane.onGround ? 0 : Math.sin(plane.pitch) * 9.81;
  plane.speed = clamp(plane.speed + (thrust - drag - gravityAlongPath) * dt, 0, 135);
  if (plane.speed > limits.maxSpeed && !plane.onGround) {
    plane.hull = Math.max(0, plane.hull - dt * 1.6);
    if (!plane.overspeedWarned) { events.push("overspeed"); plane.overspeedWarned = true; }
  } else plane.overspeedWarned = false;

  // Fuel burns with throttle; a parked plane on a runway gets serviced.
  if (plane.engineOn) plane.fuel = Math.max(0, plane.fuel - plane.throttle * limits.fuelBurnPerSecond * dt);

  // --- heading: bank turns the plane, rudder yaws it -------------------------
  if (!plane.onGround) {
    const turnRate = (9.81 * Math.tan(clamp(plane.roll, -1.1, 1.1))) / Math.max(plane.speed, 24);
    plane.heading = wrapRadians(plane.heading + turnRate * dt + controls.rudder * 0.16 * authority * dt);
    if (plane.stalled) plane.pitch = clamp(plane.pitch - dt * 0.55, -limits.maxPitch, limits.maxPitch);
  } else {
    plane.heading = wrapRadians(plane.heading + controls.rudder * clamp(plane.speed / 26, 0, 1) * 0.5 * dt);
    plane.roll = lerp(plane.roll, 0, 1 - Math.exp(-dt * 5));
    plane.pitch = lerp(plane.pitch, controls.pitch * 0.1, 1 - Math.exp(-dt * 4));
  }

  // --- move through the world, with wind drift -------------------------------
  const climb = plane.onGround ? 0 : Math.sin(plane.pitch) * plane.speed
    - (plane.stalled ? 7.5 : 0)
    - Math.max(0, stallSpeed - plane.speed) * 0.22;
  plane.verticalSpeed = lerp(plane.verticalSpeed, climb, 1 - Math.exp(-dt * 6));
  const groundSpeed = Math.cos(plane.pitch) * plane.speed;
  plane.x = clampToWorld(plane.x + (Math.sin(plane.heading) * groundSpeed + (plane.onGround ? 0 : wind.x)) * dt);
  plane.z = clampToWorld(plane.z + (Math.cos(plane.heading) * groundSpeed + (plane.onGround ? 0 : wind.z)) * dt);
  plane.y += climb * dt;
  plane.propAngle += dt * (plane.engineOn ? 14 + plane.throttle * 46 : Math.max(0, plane.speed * 0.4));

  // --- ground contact ---------------------------------------------------------
  const ground = Math.max(terrainHeight(plane.x, plane.z), 0);
  const wheelY = ground + limits.gearHeight * plane.gear + (1 - plane.gear) * 0.7;
  if (plane.y <= wheelY) {
    const paved = runwayAt(plane.x, plane.z);
    if (!plane.onGround) {
      const sink = -plane.verticalSpeed;
      plane.lastTouchdown = judgeTouchdown(plane, paved, sink);
      events.push(plane.lastTouchdown.crash ? "crash" : "touchdown");
      plane.hull = Math.max(0, plane.hull - plane.lastTouchdown.damage);
    }
    plane.y = wheelY;
    plane.onGround = true;
    plane.verticalSpeed = 0;
    // Rolling resistance, brakes, and rough ground chewing the gear.
    const rough = paved ? 0 : 2.6;
    plane.speed = Math.max(0, plane.speed - (0.35 + rough + (controls.brake ? 5.2 : 0)) * dt);
    if (!paved && plane.speed > 16) plane.hull = Math.max(0, plane.hull - dt * 5);
    if (ground <= 0.2 && plane.speed > 8) { events.push("ditching"); plane.hull = 0; }
    // Lift off again once fast enough with the nose raised.
    if (plane.speed > limits.rotateSpeed - plane.flaps * 2 && controls.pitch > 0.25) {
      plane.onGround = false;
      plane.pitch = Math.max(plane.pitch, 0.14);
      events.push("liftoff");
    }
    // Stopped on a runway: the ground crew refuels and patches the hull.
    if (paved && plane.speed < 0.6 && (plane.fuel < 99.5 || plane.hull < 99.5)) {
      plane.servicing += dt;
      plane.fuel = Math.min(100, plane.fuel + dt * 26);
      plane.hull = Math.min(100, plane.hull + dt * 20);
      if (plane.fuel >= 99.5 && plane.hull >= 99.5 && plane.servicing > 0.4) {
        events.push("serviced");
        plane.servicing = 0;
        plane.engineOn = true;
      }
    } else plane.servicing = 0;
  } else if (plane.y > wheelY + 1.2) {
    plane.onGround = false;
  }
  return events;
}

// Score a landing the moment the wheels meet the ground: sink rate, speed,
// gear, bank and how close to the centreline all count. A crash is a crash.
export function judgeTouchdown(plane, paved, sink) {
  const gearDown = plane.gear > 0.85;
  let damage = 0;
  if (!gearDown) damage += 34;
  if (sink > 3.2) damage += (sink - 3.2) * 9;
  if (Math.abs(plane.roll) > 0.32) damage += 16;
  if (!paved && plane.speed > 34) damage += 22;
  const crash = sink > 8.5 || plane.hull - damage <= 0 || (!gearDown && sink > 5);
  let quality = "Firm arrival";
  let points = 320;
  if (paved && gearDown && sink < 1.1 && Math.abs(paved.across) < 7) { quality = "Greased it!"; points = 1000; }
  else if (paved && sink < 2.0) { quality = "Smooth touchdown"; points = 760; }
  else if (paved) { quality = "Firm arrival"; points = 480; }
  else if (!crash) { quality = "Rough-field landing"; points = 240; }
  if (crash) { quality = "Crash landing"; points = 0; }
  return { sink, damage: Math.round(damage), crash, quality, points, paved: Boolean(paved), across: paved ? paved.across : null };
}

// Height above the ground directly below, for the radio-altimeter readout.
export function heightAboveGround(plane) {
  return plane.y - Math.max(terrainHeight(plane.x, plane.z), 0);
}
