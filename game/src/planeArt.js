// The aircraft as drawn: a cream-and-teal high-wing mail plane seen from the
// chase camera (tapered fuselage, strutted wing, spinning prop blur, canopy
// glass, mail stripe, nav lights, gear and flaps that move), and the cockpit
// view (lit round gauges, yoke, throttle quadrant, nose and prop ahead).
// Both are pure canvas paths — the plane is built, not pasted.

import { clamp, lerp, DEG, headingDegrees, formatKnots } from "./math.js";
import { PALETTE } from "./config.js";

function roundedPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], mx, my);
  }
  ctx.lineTo(points[points.length - 1][0], points[points.length - 1][1]);
  ctx.closePath();
}

// Chase view. `view` carries screen centre, scale, bank and pitch offsets;
// the caller has already rolled the world part-way, so the plane banks the
// rest and always reads against the horizon.
export function drawChasePlane(ctx, plane, view, time) {
  const { cx, cy, scale } = view;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.1) * 2.2 * scale + plane.buffet * Math.sin(time * 47) * 3);
  ctx.rotate(-plane.roll * 0.62);
  ctx.scale(scale, scale * 0.9);
  const flapDrop = plane.flaps * 5;
  const gearDrop = plane.gear;

  // Propeller blur disc ahead of the nose, with two ghost blades.
  ctx.save();
  ctx.translate(0, -34);
  const blur = ctx.createRadialGradient(0, 0, 6, 0, 0, 58);
  blur.addColorStop(0, "rgba(240,240,235,0.05)");
  blur.addColorStop(0.78, "rgba(235,238,240,0.16)");
  blur.addColorStop(0.96, "rgba(220,225,230,0.34)");
  blur.addColorStop(1, "rgba(220,225,230,0)");
  ctx.fillStyle = blur;
  ctx.beginPath(); ctx.ellipse(0, 0, 58, 58, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = "rgba(40,38,44,0.35)";
  for (const side of [0, Math.PI]) {
    ctx.save(); ctx.rotate(side);
    ctx.beginPath(); ctx.ellipse(0, -30, 5.5, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Main wing: long high wing with teal tips, slight dihedral, flap sections.
  for (const side of [-1, 1]) {
    const tipX = side * 196, tipY = -46 - 10;
    ctx.fillStyle = PALETTE.planeCream;
    roundedPath(ctx, [[side * 16, -58], [tipX, tipY - 9], [tipX + side * 4, tipY + 7], [side * 30, -26], [side * 14, -34]]);
    ctx.fill();
    ctx.strokeStyle = "rgba(70,60,40,0.35)"; ctx.lineWidth = 1.4; ctx.stroke();
    // Teal tip cap and orange cheatline along the trailing edge.
    ctx.fillStyle = PALETTE.planeTeal;
    roundedPath(ctx, [[side * 158, -57], [tipX, tipY - 9], [tipX + side * 4, tipY + 7], [side * 158, -38]]);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeStripe;
    ctx.fillRect(Math.min(side * 34, side * 156), -34 + flapDrop * 0.4, 122, 4.5);
    // Aileron hinge line and flap panel that droops with flap setting.
    ctx.strokeStyle = "rgba(90,80,60,0.5)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(side * 108, -52); ctx.lineTo(side * 108, -33); ctx.stroke();
    ctx.fillStyle = "#e8dcc0";
    roundedPath(ctx, [[side * 34, -30], [side * 106, -33], [side * 106, -26 + flapDrop], [side * 34, -22 + flapDrop]]);
    ctx.fill(); ctx.stroke();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = "#8a7a5c"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(side * 96, -40); ctx.lineTo(side * 24, 26); ctx.stroke();
    ctx.strokeStyle = "rgba(255,250,235,0.6)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(side * 96, -42); ctx.lineTo(side * 24, 24); ctx.stroke();
  }

  // Fuselage: tapered body from tail (near camera, low) to nose (far, high).
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, "#b7a888"); body.addColorStop(0.32, PALETTE.planeCream);
  body.addColorStop(0.52, "#fff8e6"); body.addColorStop(0.78, "#e3d3ae"); body.addColorStop(1, "#a08c66");
  ctx.fillStyle = body;
  roundedPath(ctx, [[-13, 74], [-24, 34], [-27, -6], [-19, -44], [-9, -66], [0, -72], [9, -66], [19, -44], [27, -6], [24, 34], [13, 74], [0, 82]]);
  ctx.fill();
  ctx.strokeStyle = "rgba(80,66,44,0.45)"; ctx.lineWidth = 1.6; ctx.stroke();
  // Teal belly band and orange mail stripe running the length of the body.
  ctx.fillStyle = PALETTE.planeTeal;
  roundedPath(ctx, [[-24, 36], [24, 36], [18, 66], [0, 80], [-18, 66]]);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.fillRect(-25, 26, 50, 7);
  // Envelope emblem on the rear fuselage.
  ctx.save(); ctx.translate(0, 52);
  ctx.fillStyle = "#fff8e6"; ctx.fillRect(-11, -7, 22, 14);
  ctx.strokeStyle = PALETTE.planeStripe; ctx.lineWidth = 1.8; ctx.strokeRect(-11, -7, 22, 14);
  ctx.beginPath(); ctx.moveTo(-11, -7); ctx.lineTo(0, 3); ctx.lineTo(11, -7); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#274b5e";
  ctx.font = "700 10px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("AP-07", 0, 24);

  // Canopy glass with an aurora sheen, framed in teal.
  const glass = ctx.createLinearGradient(-16, -58, 16, -18);
  glass.addColorStop(0, "#d9f4fb"); glass.addColorStop(0.45, PALETTE.glass); glass.addColorStop(1, "#3d7d96");
  ctx.fillStyle = glass;
  roundedPath(ctx, [[-15, -20], [-16, -44], [-8, -58], [8, -58], [16, -44], [15, -20], [0, -14]]);
  ctx.fill();
  ctx.strokeStyle = PALETTE.planeTeal; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = "rgba(120,255,205,0.75)"; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-11, -50); ctx.quadraticCurveTo(0, -42, 11, -52); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-9, -54); ctx.lineTo(-3, -24); ctx.stroke();
  // Pilot silhouette, headrest and mail sacks behind the seats.
  ctx.fillStyle = "rgba(38,52,66,0.85)";
  ctx.beginPath(); ctx.arc(0, -34, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -20, 10, 7, 0, 0, Math.PI * 2); ctx.fill();

  // Engine cowling, spinner and exhausts at the nose.
  ctx.fillStyle = PALETTE.planeTeal;
  roundedPath(ctx, [[-12, -58], [12, -58], [9, -74], [-9, -74]]);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.beginPath(); ctx.ellipse(0, -72, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(60,55,50,0.8)";
  ctx.fillRect(-15, -56, 5, 8); ctx.fillRect(10, -56, 5, 8);

  // Tail: fin with teal flash, horizontal stabiliser, rudder hinge.
  ctx.fillStyle = PALETTE.planeCream;
  roundedPath(ctx, [[-66, 58], [66, 58], [58, 74], [-58, 74]]);
  ctx.fill(); ctx.strokeStyle = "rgba(80,66,44,0.4)"; ctx.stroke();
  ctx.fillStyle = PALETTE.planeTeal;
  roundedPath(ctx, [[-66, 58], [-44, 58], [-40, 74], [-58, 74]]);
  ctx.fill();
  roundedPath(ctx, [[66, 58], [44, 58], [40, 74], [58, 74]]);
  ctx.fill();
  const fin = ctx.createLinearGradient(0, 6, 0, 74);
  fin.addColorStop(0, PALETTE.planeTeal); fin.addColorStop(1, "#0d4c59");
  ctx.fillStyle = fin;
  roundedPath(ctx, [[-4, 72], [-5, 22], [0, 8], [6, 20], [7, 72]]);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.fillRect(-5, 34, 12, 6);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "700 9px system-ui, sans-serif";
  ctx.fillText("✉", 1, 30);

  // Landing gear: legs, spats and wheels that fold away as gear retracts.
  if (gearDrop > 0.04) {
    ctx.save();
    ctx.globalAlpha = clamp(gearDrop * 1.6, 0, 1);
    for (const side of [-1, 1]) {
      const legY = 34 + gearDrop * 34;
      ctx.strokeStyle = "#5c5648"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(side * 18, 30); ctx.lineTo(side * 40, legY); ctx.stroke();
      ctx.fillStyle = PALETTE.planeTeal;
      roundedPath(ctx, [[side * 40 - 9, legY - 4], [side * 40 + 9, legY - 4], [side * 40 + 7, legY + 15], [side * 40 - 7, legY + 15]]);
      ctx.fill();
      ctx.fillStyle = "#22242a";
      ctx.beginPath(); ctx.ellipse(side * 40, legY + 15, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#cfd6da";
      ctx.beginPath(); ctx.arc(side * 40, legY + 15, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "#5c5648"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 74); ctx.lineTo(0, 74 + gearDrop * 16); ctx.stroke();
    ctx.fillStyle = "#22242a";
    ctx.beginPath(); ctx.ellipse(0, 78 + gearDrop * 16, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Navigation lights: red left, green right, white tail strobe that blinks.
  const glow = (x, y, colour, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  glow(-198, -52, "rgba(255,70,60,0.9)", 15);
  glow(198, -52, "rgba(70,255,140,0.9)", 15);
  if (time % 1.4 < 0.09) glow(0, 80, "rgba(255,255,255,0.95)", 20);
  ctx.restore();
}

// One round gauge with a lit face, tick marks, needle and label.
function drawGauge(ctx, x, y, r, label, value01, needleAngle, unit) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "#17222e";
  ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#3d5a6e"; ctx.lineWidth = 2; ctx.stroke();
  const face = ctx.createRadialGradient(0, -r * 0.3, r * 0.2, 0, 0, r);
  face.addColorStop(0, "#24384a"); face.addColorStop(1, "#101c28");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,205,120,0.85)"; ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    ctx.lineTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  if (value01 !== null) {
    ctx.strokeStyle = PALETTE.hudGreen; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, Math.PI * 0.75, Math.PI * 0.75 + clamp(value01, 0, 1) * Math.PI * 1.5);
    ctx.stroke();
  }
  ctx.save(); ctx.rotate(needleAngle);
  ctx.fillStyle = "#ffb84d";
  ctx.beginPath(); ctx.moveTo(-2.4, r * 0.22); ctx.lineTo(0, -r * 0.82); ctx.lineTo(2.4, r * 0.22); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#d7e6ee";
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#9fc4d4";
  ctx.font = `700 ${Math.max(9, r * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, 0, r * 0.52);
  if (unit) { ctx.fillStyle = "#eaf7ff"; ctx.font = `700 ${Math.max(10, r * 0.3)}px system-ui, sans-serif`; ctx.fillText(unit, 0, r * 0.78); }
  ctx.restore();
}

// Cockpit view: windshield pillars, nose and prop ahead, a panel of lit
// gauges, warning lamps, throttle quadrant and a yoke that follows the bank.
export function drawCockpit(ctx, plane, view, time) {
  const { width, height } = view;
  const horizonY = height * 0.52 + plane.pitch * height * 0.5;
  // Nose and prop blur low in the windshield.
  ctx.save();
  ctx.translate(width / 2, horizonY + height * 0.16);
  const blur = ctx.createRadialGradient(0, 0, 10, 0, 0, height * 0.22);
  blur.addColorStop(0, "rgba(240,240,235,0.04)");
  blur.addColorStop(0.9, "rgba(230,235,238,0.2)");
  blur.addColorStop(1, "rgba(230,235,238,0)");
  ctx.fillStyle = blur;
  ctx.beginPath(); ctx.ellipse(0, 0, height * 0.22, height * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.planeTeal;
  roundedPath(ctx, [[-width * 0.09, height * 0.2], [-width * 0.045, -height * 0.02], [0, -height * 0.045], [width * 0.045, -height * 0.02], [width * 0.09, height * 0.2]]);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.fillRect(-width * 0.055, height * 0.045, width * 0.11, 5);
  ctx.restore();

  // Windshield frame and pillars.
  ctx.strokeStyle = "#12242f"; ctx.lineWidth = Math.max(14, width * 0.016);
  ctx.beginPath(); ctx.moveTo(0, height * 0.06); ctx.quadraticCurveTo(width / 2, -height * 0.05, width, height * 0.06); ctx.stroke();
  ctx.lineWidth = Math.max(16, width * 0.02);
  ctx.beginPath(); ctx.moveTo(width * 0.015, height); ctx.lineTo(width * 0.1, height * 0.02); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(width * 0.985, height); ctx.lineTo(width * 0.9, height * 0.02); ctx.stroke();
  ctx.lineWidth = Math.max(7, width * 0.008);
  ctx.beginPath(); ctx.moveTo(width / 2, 0); ctx.lineTo(width / 2, height * 0.1); ctx.stroke();

  // Instrument panel across the bottom, amber-lit.
  const panelY = height * 0.74;
  const panel = ctx.createLinearGradient(0, panelY, 0, height);
  panel.addColorStop(0, "#22384a"); panel.addColorStop(0.12, "#16263600"); panel.addColorStop(0.14, "#162636"); panel.addColorStop(1, "#0b1622");
  ctx.fillStyle = "#162636";
  ctx.beginPath();
  ctx.moveTo(0, height); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26);
  ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,190,110,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, panelY + 26); ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26); ctx.stroke();
  ctx.fillStyle = "rgba(255,170,80,0.08)";
  ctx.fillRect(0, panelY + 20, width, height - panelY);

  const r = Math.min(width, height) * 0.062;
  const gy = panelY + height * 0.115;
  const speed01 = clamp(formatKnots(plane.speed) / 210, 0, 1);
  drawGauge(ctx, width * 0.3, gy, r, "AIRSPEED", speed01, Math.PI * 1.25 + speed01 * Math.PI * 1.5, `${formatKnots(plane.speed)} KT`);
  // Artificial horizon gauge in the centre.
  ctx.save(); ctx.translate(width * 0.42, gy);
  ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, Math.PI * 2); ctx.fillStyle = "#17222e"; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
  ctx.rotate(-plane.roll);
  ctx.translate(0, plane.pitch * r * 1.5);
  ctx.fillStyle = "#3a6ea8"; ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6);
  ctx.fillStyle = "#7a5a38"; ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, 0); ctx.lineTo(r * 1.6, 0); ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.translate(width * 0.42, gy);
  ctx.strokeStyle = PALETTE.hudAmber; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 0.62, 0); ctx.lineTo(-r * 0.18, 0); ctx.lineTo(0, r * 0.16); ctx.lineTo(r * 0.18, 0); ctx.lineTo(r * 0.62, 0); ctx.stroke();
  ctx.fillStyle = "#9fc4d4"; ctx.font = `700 ${r * 0.26}px system-ui, sans-serif`; ctx.textAlign = "center";
  ctx.fillText("HORIZON", 0, r * 0.66);
  ctx.restore();

  const altFt = plane.y * 3.28084;
  drawGauge(ctx, width * 0.54, gy, r, "ALTITUDE", null, (altFt % 1000) / 1000 * Math.PI * 2, `${Math.round(altFt).toLocaleString("en-US")}`);
  drawGauge(ctx, width * 0.66, gy, r, "HEADING", null, headingDegrees(plane.heading) * DEG, `${String(Math.round(headingDegrees(plane.heading))).padStart(3, "0")}°`);
  drawGauge(ctx, width * 0.78, gy, r, "FUEL", plane.fuel / 100, Math.PI * 1.25 + (plane.fuel / 100) * Math.PI * 1.5, `${Math.round(plane.fuel)}%`);
  drawGauge(ctx, width * 0.18, gy, r, "HULL", plane.hull / 100, Math.PI * 1.25 + (plane.hull / 100) * Math.PI * 1.5, `${Math.round(plane.hull)}%`);

  // Warning lamps row.
  const lamps = [
    ["STALL", plane.stalled, PALETTE.hudRed],
    ["GEAR", plane.gear > 0.85, PALETTE.hudGreen],
    ["FLAPS", plane.flaps > 0, PALETTE.hudAmber],
    ["FUEL", plane.fuel < 22, PALETTE.hudRed],
  ];
  ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "center";
  lamps.forEach(([label, lit, colour], i) => {
    const x = width * (0.36 + i * 0.09), y = panelY + height * 0.028;
    ctx.fillStyle = lit ? colour : "rgba(90,110,125,0.5)";
    if (lit && label === "STALL" && time % 0.5 < 0.25) ctx.fillStyle = "#5a201c";
    ctx.beginPath(); ctx.arc(x - 26, y - 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lit ? "#eaf7ff" : "#7d99a8";
    ctx.fillText(label, x + 8, y);
  });

  // Yoke that turns with the bank, and the throttle quadrant beside it.
  ctx.save();
  ctx.translate(width * 0.5, height * 0.99);
  ctx.rotate(plane.roll * 0.8);
  ctx.strokeStyle = "#0d1a26"; ctx.lineWidth = 15; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-width * 0.085, -height * 0.1); ctx.quadraticCurveTo(0, -height * 0.045, width * 0.085, -height * 0.1); ctx.stroke();
  ctx.strokeStyle = "#2c4a5e"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-width * 0.085, -height * 0.105); ctx.quadraticCurveTo(0, -height * 0.05, width * 0.085, -height * 0.105); ctx.stroke();
  ctx.restore();
  const quadX = width * 0.88, quadY = panelY + height * 0.05;
  ctx.fillStyle = "#0d1a26";
  ctx.fillRect(quadX, quadY, 16, height * 0.15);
  ctx.fillStyle = PALETTE.planeStripe;
  const leverY = quadY + (1 - plane.throttle) * height * 0.13;
  ctx.beginPath(); ctx.arc(quadX + 8, leverY, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#eaf7ff"; ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillText("THR", quadX + 8, quadY - 10);
  ctx.fillStyle = "#9fc4d4"; ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText("AURORA POST · AP-07", width * 0.5, height - 12);
}
