// Everything the pilot reads: compass tape, airspeed and altitude tapes with
// digital readouts, artificial horizon, fuel/hull/throttle bars, gear and
// flap lamps, the mission card, a circular minimap of the archipelago,
// objective markers, warnings, toasts, and the mission board / results /
// pause panels. Drawn over the world in the same dusk palette.

import { clamp, DEG, headingDegrees, pad3, formatFeet, formatKnots, formatClock, formatDistance } from "./math.js";
import { PALETTE, GAME_TITLE, GAME_SUBTITLE } from "./config.js";
import { RUNWAYS } from "./world.js";
import { currentObjective, gradeMission, MISSIONS } from "./missions.js";
import { heightAboveGround } from "./aircraft.js";

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill(); ctx.stroke();
}

function text(ctx, value, x, y, size, colour = PALETTE.hudText, weight = 700, align = "left") {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y);
}

function drawCompassTape(ctx, width, plane) {
  const w = Math.min(500, width * 0.42), x = width / 2 - w / 2, y = 14, h = 46;
  panel(ctx, x, y, w, h, 10);
  const heading = headingDegrees(plane.heading);
  const pxPerDeg = w / 90;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8); ctx.clip();
  for (let deg = Math.floor((heading - 50) / 5) * 5; deg <= heading + 50; deg += 5) {
    const shown = ((deg % 360) + 360) % 360;
    const sx = width / 2 + (deg - heading) * pxPerDeg;
    const major = shown % 30 === 0;
    ctx.strokeStyle = major ? PALETTE.hudText : PALETTE.hudDim;
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath(); ctx.moveTo(sx, y + h - 8); ctx.lineTo(sx, y + h - (major ? 20 : 14)); ctx.stroke();
    if (major) {
      const label = shown === 0 ? "N" : shown === 90 ? "E" : shown === 180 ? "S" : shown === 270 ? "W" : String(shown / 10).padStart(2, "0");
      text(ctx, label, sx, y + 15, 15, shown % 90 === 0 ? PALETTE.hudAmber : PALETTE.hudText, 800, "center");
    }
  }
  ctx.restore();
  // Heading bug and digital readout.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + h + 1); ctx.lineTo(width / 2 + 8, y + h + 1); ctx.lineTo(width / 2, y + h - 9);
  ctx.closePath(); ctx.fill();
  panel(ctx, width / 2 - 44, y + h + 6, 88, 30, 8);
  text(ctx, `HDG ${pad3(heading)}°`, width / 2, y + h + 22, 17, PALETTE.hudAmber, 800, "center");
}

function drawTape(ctx, x, y, h, value, step, label, digital, dangerBelow = null) {
  const w = 76;
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8); ctx.clip();
  const pxPerUnit = h / (step * 6);
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v <= value + step * 3.4; v += step) {
    if (v < 0) continue;
    const sy = y + h / 2 - (v - value) * pxPerUnit;
    const danger = dangerBelow !== null && v < dangerBelow;
    ctx.strokeStyle = danger ? PALETTE.hudRed : PALETTE.hudDim;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + w - 16, sy); ctx.lineTo(x + w - 6, sy); ctx.stroke();
    text(ctx, String(Math.round(v)), x + w - 22, sy, 14, danger ? PALETTE.hudRed : PALETTE.hudText, 700, "right");
  }
  ctx.restore();
  // Current-value caret and digital box.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(x + w + 2, y + h / 2 - 9); ctx.lineTo(x + w + 14, y + h / 2); ctx.lineTo(x + w + 2, y + h / 2 + 9);
  ctx.closePath(); ctx.fill();
  panel(ctx, x - 6, y + h + 8, w + 12, 44, 9);
  text(ctx, label, x + w / 2, y + h + 21, 11, PALETTE.hudDim, 800, "center");
  text(ctx, digital, x + w / 2, y + h + 39, 19, PALETTE.hudText, 800, "center");
}

function drawArtificialHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  ctx.translate(0, plane.pitch * r * 1.45);
  ctx.fillStyle = "#3a6ea8"; ctx.fillRect(-r * 1.7, -r * 1.7, r * 3.4, r * 1.7);
  ctx.fillStyle = "#7a5a38"; ctx.fillRect(-r * 1.7, 0, r * 3.4, r * 1.7);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.7, 0); ctx.lineTo(r * 1.7, 0); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.6;
  for (const mark of [-20, -10, 10, 20]) {
    const my = -mark * DEG * r * 1.45;
    ctx.beginPath(); ctx.moveTo(-r * 0.34, my); ctx.lineTo(r * 0.34, my); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.hudEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.66, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.17);
  ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.66, y);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
}

function drawBar(ctx, x, y, w, label, value01, colour) {
  text(ctx, label, x, y, 11.5, PALETTE.hudDim, 800);
  ctx.fillStyle = "rgba(20,44,62,0.9)";
  ctx.beginPath(); ctx.roundRect(x + 44, y - 6, w, 12, 6); ctx.fill();
  ctx.fillStyle = value01 < 0.22 ? PALETTE.hudRed : colour;
  if (value01 > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 44, y - 6, Math.max(10, w * clamp(value01, 0, 1)), 12, 6); ctx.fill();
  }
  text(ctx, `${Math.round(value01 * 100)}%`, x + 52 + w, y, 12.5, PALETTE.hudText, 800);
}

const MAP_ISLANDS = [
  [0, 0, 27], [1550, 1450, 17], [-1900, 950, 16], [4200, 1800, 15],
  [-3800, 2600, 13], [2600, -3200, 12], [-600, 5300, 20], [-2700, -3400, 11], [5600, -900, 12],
];
function drawMinimap(ctx, cx, cy, r, plane, objective, time) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "rgba(13,42,64,0.88)";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const scale = r / 8400;
  const mapX = (x) => cx + (x - plane.x * 0.35) * scale;
  const mapY = (z) => cy - (z - plane.z * 0.35) * scale;
  for (const [x, z, size] of MAP_ISLANDS) {
    ctx.fillStyle = "#4d7d52";
    ctx.beginPath(); ctx.ellipse(mapX(x), mapY(z), size * 1.35, size, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7fa653";
    ctx.beginPath(); ctx.ellipse(mapX(x) - 3, mapY(z) - 3, size, size * 0.62, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "#e8ecf2"; ctx.lineWidth = 2.4;
  for (const runway of RUNWAYS) {
    const dx = Math.sin(runway.heading) * runway.length / 2 * scale;
    const dy = -Math.cos(runway.heading) * runway.length / 2 * scale;
    ctx.beginPath();
    ctx.moveTo(mapX(runway.x) - dx, mapY(runway.z) - dy);
    ctx.lineTo(mapX(runway.x) + dx, mapY(runway.z) + dy);
    ctx.stroke();
  }
  if (objective) {
    const ox = clamp(mapX(objective.x), cx - r + 12, cx + r - 12);
    const oy = clamp(mapY(objective.z), cy - r + 12, cy + r - 12);
    ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(ox, oy, 7 + Math.sin(time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.beginPath(); ctx.arc(ox, oy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = "rgba(255,200,69,0.65)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(mapX(plane.x), mapY(plane.z)); ctx.lineTo(ox, oy); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Own aircraft arrow.
  ctx.save();
  ctx.translate(mapX(plane.x), mapY(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = PALETTE.planeStripe; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = PALETTE.hudEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  text(ctx, "N", cx, cy - r - 11, 14, PALETTE.hudAmber, 800, "center");
  text(ctx, "ARCHIPELAGO", cx, cy + r + 13, 10.5, PALETTE.hudDim, 800, "center");
}

function drawMissionCard(ctx, run, plane, wind) {
  const x = 16, y = 14, w = 318, h = run.mission.timeLimit ? 128 : 112;
  panel(ctx, x, y, w, h, 13);
  text(ctx, `✉ ${run.mission.title.toUpperCase()}`, x + 16, y + 22, 16.5, PALETTE.hudAmber, 800);
  const objective = currentObjective(run);
  if (objective) {
    const dist = Math.hypot(plane.x - objective.x, plane.z - objective.z);
    text(ctx, objective.label, x + 16, y + 48, 16, PALETTE.hudText, 700);
    text(ctx, formatDistance(dist), x + w - 16, y + 48, 16, PALETTE.ringTeal, 800, "right");
  } else {
    text(ctx, run.mission.id === "free" ? "No orders — enjoy the dusk" : "All objectives complete", x + 16, y + 48, 16, PALETTE.hudText, 700);
  }
  // Progress pips.
  run.objectives.forEach((obj, i) => {
    const px = x + 20 + i * 24, py = y + 74;
    ctx.fillStyle = obj.done ? PALETTE.hudGreen : i === run.index ? PALETTE.hudAmber : "rgba(130,165,185,0.55)";
    ctx.beginPath(); ctx.arc(px, py, i === run.index ? 7 : 5.5, 0, Math.PI * 2); ctx.fill();
    if (obj.done) text(ctx, "✓", px, py + 0.5, 10, "#0b2a1c", 900, "center");
  });
  text(ctx, `SCORE ${run.score.toLocaleString("en-US")}`, x + w - 16, y + 74, 16, PALETTE.hudText, 800, "right");
  const windKt = Math.round(Math.hypot(wind.x, wind.z) * 1.94384);
  const windFrom = pad3(headingDegrees(Math.atan2(-wind.x, -wind.z)));
  text(ctx, `WIND ${windFrom}° / ${windKt} KT${run.mission.gusty ? " GUSTING" : ""}`, x + 16, y + 97, 12.5, PALETTE.hudDim, 700);
  if (run.mission.timeLimit) {
    const left = run.mission.timeLimit - run.elapsed;
    text(ctx, `⏱ ${formatClock(left)}`, x + w - 16, y + 101, 19, left < 60 ? PALETTE.hudRed : PALETTE.hudAmber, 800, "right");
  } else {
    text(ctx, formatClock(run.elapsed), x + w - 16, y + 97, 14, PALETTE.hudDim, 700, "right");
  }
}

// The full in-flight HUD. `marker` is the objective's screen position (or
// null), `toast` a transient announcement, `showHint` the controls strip.
export function drawHud(ctx, view, plane, run, wind, marker, toast, time, showHint, cockpitMode = false) {
  const { width, height } = view;
  drawMissionCard(ctx, run, plane, wind);
  drawCompassTape(ctx, width, plane);
  const tapeY = height * 0.3, tapeH = height * 0.34;
  drawTape(ctx, 18, tapeY, tapeH, formatKnots(plane.speed), 20, "SPEED KT", `${formatKnots(plane.speed)} KT`, 52);
  drawTape(ctx, width - 94, tapeY, tapeH, plane.y * 3.28084, 200, "ALTITUDE FT", `${formatFeet(plane.y)} FT`);
  // Vertical speed and radio altitude beside the altimeter.
  const vsi = Math.round(plane.verticalSpeed * 196.85 / 50) * 50;
  if (!cockpitMode) {
  panel(ctx, 358, height - 168, 164, 62, 9);
  text(ctx, `VSI ${vsi > 0 ? "+" : ""}${vsi} FPM`, 440, height - 148, 15, vsi < -700 ? PALETTE.hudRed : PALETTE.hudText, 800, "center");
  text(ctx, `AGL ${formatFeet(heightAboveGround(plane))} FT`, 440, height - 122, 15, PALETTE.ringTeal, 800, "center");
  }

  // Bottom-left instrument cluster (the cockpit panel replaces it in
  // cockpit view, where the gauges themselves are lit).
  const clusterY = height - 168;
  if (!cockpitMode) {
  panel(ctx, 16, clusterY, 330, 152, 13);
  drawArtificialHorizon(ctx, 84, clusterY + 76, 56, plane);
  drawBar(ctx, 158, clusterY + 34, 104, "FUEL", plane.fuel / 100, PALETTE.ringTeal);
  drawBar(ctx, 158, clusterY + 62, 104, "HULL", plane.hull / 100, PALETTE.hudGreen);
  drawBar(ctx, 158, clusterY + 90, 104, "THR", plane.throttle, PALETTE.hudAmber);
  const gearText = plane.gear > 0.85 ? "GEAR ▼ DOWN" : plane.gear < 0.15 ? "GEAR ▲ UP" : "GEAR … MOVING";
  text(ctx, gearText, 158, clusterY + 120, 14, plane.gear > 0.85 ? PALETTE.hudGreen : PALETTE.hudDim, 800);
  text(ctx, `FLAPS ${["UP", "1", "2 · FULL"][plane.flaps]}`, 262, clusterY + 120, 14, plane.flaps ? PALETTE.hudAmber : PALETTE.hudDim, 800);
  text(ctx, plane.onGround ? "ON GROUND" : plane.stalled ? "STALL!" : "AIRBORNE", 84, clusterY + 144, 11.5,
    plane.stalled ? PALETTE.hudRed : PALETTE.hudDim, 800, "center");

  }
  if (!cockpitMode) drawMinimap(ctx, width - 108, height - 118, 84, plane, currentObjective(run), time);

  // Objective marker diamond, clamped to the screen edge with an arrow feel.
  const objective = currentObjective(run);
  if (objective && marker) {
    const mx = clamp(marker.x, 70, width - 70);
    const my = clamp(marker.y, 120, height - 130);
    const dist = Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.z - objective.z);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 3;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.beginPath(); ctx.arc(mx, my, 3.4, 0, Math.PI * 2); ctx.fill();
    panel(ctx, mx - 62, my + 52, 124, 30, 8);
    text(ctx, formatDistance(dist), mx, my + 68, 15, PALETTE.hudAmber, 800, "center");
  }

  // Warnings that must not be missed.
  const warnings = [];
  if (plane.stalled) warnings.push(["⚠ STALL — NOSE DOWN, ADD POWER", PALETTE.hudRed]);
  else if (!plane.onGround && plane.fuel < 18) warnings.push(["⚠ LOW FUEL — LAND TO REFUEL", PALETTE.hudAmber]);
  else if (!plane.onGround && heightAboveGround(plane) < 55 && plane.gear < 0.5 && plane.verticalSpeed < -1) {
    warnings.push(["⚠ GEAR UP — PRESS G", PALETTE.hudAmber]);
  }
  warnings.forEach(([label, colour], i) => {
    const w = 430;
    const blink = label.includes("STALL") && time % 0.6 < 0.3;
    panel(ctx, width / 2 - w / 2, 112 + i * 44, w, 38, 10);
    text(ctx, label, width / 2, 132 + i * 44, 18, blink ? "#ffffff" : colour, 900, "center");
  });

  if (toast && toast.age < 3.2) {
    const alpha = clamp(1 - Math.max(0, toast.age - 2.4) / 0.8, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    text(ctx, toast.title, width / 2, height * 0.24, 34, PALETTE.hudAmber, 900, "center");
    if (toast.sub) text(ctx, toast.sub, width / 2, height * 0.24 + 36, 18, PALETTE.hudText, 700, "center");
    ctx.restore();
  }
  if (run.flash > 0.02) {
    ctx.fillStyle = `rgba(255,252,240,${run.flash * 0.55})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (showHint) {
    panel(ctx, width / 2 - 430, height - 46, 860, 34, 10);
    text(ctx, "Arrows / mouse fly · Shift/Ctrl throttle · A/D rudder · G gear · F flaps · Space brake · C cockpit · P pause · H help",
      width / 2, height - 28, 14.5, PALETTE.hudText, 700, "center");
  }
}

// Mission card rectangles on the board, shared by drawing and clicking.
export function missionCardRects(width, height) {
  const cardW = Math.min(238, (width - 80) / 5 - 12);
  const cardH = Math.min(238, height * 0.36);
  const totalW = cardW * 5 + 12 * 4;
  const startX = width / 2 - totalW / 2;
  const y = height - cardH - 64;
  return MISSIONS.map((mission, i) => ({ mission, x: startX + i * (cardW + 12), y, w: cardW, h: cardH }));
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, size, colour, weight = 600, align = "left") {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const words = value.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, y + lines * lineHeight, size, colour, weight, align);
      line = word; lines++;
    } else line = trial;
  }
  if (line) text(ctx, line, x, y + lines * lineHeight, size, colour, weight, align);
  return lines + 1;
}

// The mission board over the live dusk scene.
export function drawMenu(ctx, view, selected, time) {
  const { width, height } = view;
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(8,18,34,0.55)");
  shade.addColorStop(0.45, "rgba(8,18,34,0.08)");
  shade.addColorStop(1, "rgba(8,18,34,0.72)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  text(ctx, `✉ ${GAME_TITLE}`, width / 2, height * 0.115, Math.min(74, width * 0.062), "#fff3d6", 900, "center");
  ctx.restore();
  text(ctx, GAME_SUBTITLE.toUpperCase(), width / 2, height * 0.115 + 52, 19, PALETTE.ringTeal, 800, "center");
  text(ctx, "Fly the mail through gold rings, mind your fuel and hull, and put her down gently on island strips.",
    width / 2, height * 0.115 + 84, 16.5, PALETTE.hudText, 600, "center");

  const rects = missionCardRects(width, height);
  rects.forEach((rect, i) => {
    const { mission } = rect;
    const isSelected = i === selected;
    ctx.save();
    if (isSelected) { ctx.shadowColor = "rgba(255,200,69,0.65)"; ctx.shadowBlur = 26; }
    ctx.fillStyle = isSelected ? "rgba(16,44,58,0.94)" : "rgba(10,28,44,0.86)";
    ctx.strokeStyle = isSelected ? PALETTE.hudAmber : PALETTE.hudEdge;
    ctx.lineWidth = isSelected ? 3 : 1.5;
    ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 16); ctx.fill(); ctx.stroke();
    ctx.restore();
    text(ctx, `${i + 1}`, rect.x + 22, rect.y + 28, 21, PALETTE.hudAmber, 900, "center");
    text(ctx, mission.tag, rect.x + rect.w - 14, rect.y + 28, 11, PALETTE.ringTeal, 800, "right");
    wrapText(ctx, mission.title, rect.x + 16, rect.y + 62, rect.w - 32, 24, 20, "#ffffff", 800);
    wrapText(ctx, mission.brief, rect.x + 16, rect.y + 118, rect.w - 32, 19, 13.5, PALETTE.hudDim, 600);
    text(ctx, mission.goal, rect.x + 16, rect.y + rect.h - 20, 12, PALETTE.hudAmber, 800);
    if (isSelected) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 5);
      ctx.save(); ctx.globalAlpha = pulse;
      text(ctx, "ENTER ▸ FLY", rect.x + rect.w - 14, rect.y + rect.h - 20, 13, PALETTE.hudGreen, 900, "right");
      ctx.restore();
    }
  });
  panel(ctx, width / 2 - 470, height - 50, 940, 36, 10);
  text(ctx, "Click a mission or press 1–5, then Enter · Arrows/mouse fly · Shift/Ctrl throttle · G gear · F flaps · C cockpit",
    width / 2, height - 31, 15, PALETTE.hudText, 700, "center");
}

// Results, crash and pause panels.
export function drawResults(ctx, view, plane, run, crashed) {
  const { width, height } = view;
  ctx.fillStyle = "rgba(6,16,30,0.45)";
  ctx.fillRect(0, 0, width, height);
  const w = 520, h = 478, x = crashed ? width / 2 - w / 2 : Math.min(width - w - 36, width / 2 + 56), y = height / 2 - h / 2;
  ctx.fillStyle = "rgba(8,24,38,0.93)";
  ctx.strokeStyle = PALETTE.hudEdge; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.fill(); ctx.stroke();
  if (crashed) {
    text(ctx, "💥 CRASHED", width / 2, y + 58, 42, PALETTE.hudRed, 900, "center");
    text(ctx, "The mail is scattered over the archipelago.", width / 2, y + 104, 17, PALETTE.hudText, 600, "center");
    text(ctx, `Score kept: ${run.score.toLocaleString("en-US")}`, width / 2, y + 150, 19, PALETTE.hudAmber, 800, "center");
    text(ctx, "R — fly it again        Esc — mission board", width / 2, y + h - 52, 17, PALETTE.hudText, 800, "center");
    return;
  }
  const grade = gradeMission(run, plane);
  text(ctx, run.failed ? "⏱ OUT OF TIME" : "✉ MISSION COMPLETE", x + w / 2, y + 52, 34, PALETTE.hudAmber, 900, "center");
  text(ctx, run.mission.title, x + w / 2, y + 90, 18, PALETTE.hudDim, 700, "center");
  ctx.save();
  ctx.shadowColor = "rgba(255,200,69,0.8)"; ctx.shadowBlur = 30;
  text(ctx, grade.letter, x + w / 2, y + 168, 104, PALETTE.hudAmber, 900, "center");
  ctx.restore();
  text(ctx, grade.word, x + w / 2, y + 228, 18, PALETTE.ringTeal, 800, "center");
  const rows = [
    ["Score", run.score.toLocaleString("en-US")],
    ["Time", formatClock(run.elapsed)],
    ["Hull remaining", `${Math.round(plane.hull)}%`],
    ["Fuel remaining", `${Math.round(plane.fuel)}%`],
    ["Touchdown", plane.lastTouchdown ? plane.lastTouchdown.quality : "—"],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x + 70, y + 268 + i * 29, 16, PALETTE.hudDim, 700);
    text(ctx, value, x + w - 70, y + 268 + i * 29, 16, PALETTE.hudText, 800, "right");
  });
  text(ctx, "Enter — next mission   R — fly again   Esc — board", x + w / 2, y + h - 32, 16, PALETTE.hudText, 800, "center");
}

export function drawPauseHelp(ctx, view) {
  const { width, height } = view;
  ctx.fillStyle = "rgba(6,16,30,0.55)";
  ctx.fillRect(0, 0, width, height);
  const w = 640, h = 500, x = width / 2 - w / 2, y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  text(ctx, "✈ PILOT'S NOTES", width / 2, y + 46, 30, PALETTE.hudAmber, 900, "center");
  const lines = [
    ["↑ / ↓  or mouse", "Pitch — nose up / down"],
    ["← / →  or mouse", "Bank — banked turns turn you"],
    ["Shift / Ctrl · W / S · wheel", "Throttle up / down"],
    ["A / D", "Rudder (and nosewheel steering)"],
    ["G · F", "Landing gear · flaps (cycle)"],
    ["Space / B", "Wheel brakes"],
    ["C", "Chase ⇄ cockpit camera"],
    ["P · R · Esc · M", "Pause · restart · mission board · mute"],
    ["", ""],
    ["Flying well", "Slow + nose-high = stall. Bank to turn,"],
    ["", "throttle to climb, pitch for speed."],
    ["Landing", "Gear down, flaps out, ~70 kt, gentle sink,"],
    ["", "aim for the centreline, brake to a stop."],
    ["Service", "Stop on any strip: fuel + repairs are free."],
  ];
  lines.forEach(([key, desc], i) => {
    if (key) text(ctx, key, x + 56, y + 96 + i * 27, 15.5, PALETTE.ringTeal, 800);
    if (desc) text(ctx, desc, x + 292, y + 96 + i * 27, 15.5, PALETTE.hudText, 600);
  });
  text(ctx, "P or H — back to flying", width / 2, y + h - 32, 16, PALETTE.hudAmber, 800, "center");
}

