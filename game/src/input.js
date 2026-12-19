// Keyboard and mouse for the pilot: arrows (or mouse position) pitch and
// bank, A/D rudder, Shift/Ctrl or W/S throttle, mouse wheel trims throttle,
// G gear, F flaps, Space brakes, C camera, P pause, R restart, H help.
// One-shot keys are queued and consumed once by the main loop.

import { clamp } from "./math.js";

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    mouseSteer: false,
    mouseX: 0.5, mouseY: 0.5,
    wheelThrottle: 0,
    click: null,
    anyInteraction: false,
  };

  addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
    input.anyInteraction = true;
  });
  addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());

  canvas.addEventListener("mousemove", (event) => {
    input.mouseX = event.clientX / innerWidth;
    input.mouseY = event.clientY / innerHeight;
    input.mouseSteer = true;
    input.anyInteraction = true;
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    input.wheelThrottle += event.deltaY < 0 ? 0.06 : -0.06;
    input.anyInteraction = true;
  }, { passive: false });
  canvas.addEventListener("mousedown", (event) => {
    input.click = { x: event.clientX, y: event.clientY };
    input.anyInteraction = true;
  });

  const held = (...names) => names.some((name) => keys.has(name));

  // Translate raw devices into the control demands stepAircraft expects.
  input.readControls = () => {
    let pitch = (held("arrowup") ? 1 : 0) - (held("arrowdown") ? 1 : 0);
    let roll = (held("arrowright") ? 1 : 0) - (held("arrowleft") ? 1 : 0);
    if (input.mouseSteer && pitch === 0 && roll === 0) {
      roll = clamp((input.mouseX - 0.5) * 2.6, -1, 1);
      pitch = clamp((0.5 - input.mouseY) * 2.4, -1, 1);
      if (Math.abs(roll) < 0.08) roll = 0;
      if (Math.abs(pitch) < 0.08) pitch = 0;
    }
    let throttleRate = 0;
    if (held("shift", "w")) throttleRate += 0.55;
    if (held("control", "s")) throttleRate -= 0.55;
    throttleRate += input.wheelThrottle * 6;
    input.wheelThrottle = 0;
    return {
      pitch, roll,
      rudder: (held("d") ? 1 : 0) - (held("a") ? 1 : 0),
      throttleRate,
      brake: held(" ", "b"),
      toggleGear: pressed.has("g"),
      cycleFlaps: pressed.has("f"),
    };
  };

  input.wasPressed = (key) => pressed.has(key);
  input.endFrame = () => { pressed.clear(); input.click = null; };
  return input;
}
