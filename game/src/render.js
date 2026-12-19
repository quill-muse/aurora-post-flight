// Drawing the world: a hand-rolled 3D projection (no library) renders the
// dusk sky with aurora ribbons, the sea, a shaded heightfield mesh of the
// archipelago, runways with markings and lights, towns, pine forest,
// landmarks, clouds, birds, glowing objective rings and particles. The
// camera rolls only part-way with the plane, so the horizon stays honest
// and the aircraft banks against it.

import { clamp, lerp, hash2, DEG } from "./math.js";
import { PALETTE, WORLD } from "./config.js";
import { terrainHeight, RUNWAYS, runwayLocal } from "./world.js";
import { currentObjective } from "./missions.js";

// Build a projector for one camera: world point -> screen point + depth,
// or null when the point is behind the camera.
export function makeProjector(camera, width, height) {
  const focal = height * 1.12;
  const sinH = Math.sin(camera.heading), cosH = Math.cos(camera.heading);
  const sinP = Math.sin(camera.pitch), cosP = Math.cos(camera.pitch);
  const forward = { x: sinH * cosP, y: sinP, z: cosH * cosP };
  const right = { x: cosH, y: 0, z: -sinH };
  const up = {
    x: forward.y * right.z - forward.z * right.y,
    y: forward.z * right.x - forward.x * right.z,
    z: forward.x * right.y - forward.y * right.x,
  };
  const rollCos = Math.cos(camera.roll), rollSin = Math.sin(camera.roll);
  return {
    focal, forward,
    project(x, y, z) {
      const dx = x - camera.x, dy = y - camera.y, dz = z - camera.z;
      const cz = dx * forward.x + dy * forward.y + dz * forward.z;
      if (cz < 4) return null;
      let sx = (dx * right.x + dy * right.y + dz * right.z) / cz * focal;
      let sy = -(dx * up.x + dy * up.y + dz * up.z) / cz * focal;
      const rx = sx * rollCos - sy * rollSin;
      const ry = sx * rollSin + sy * rollCos;
      return { x: width / 2 + rx, y: height / 2 + ry, depth: cz, scale: focal / cz };
    },
    // Direction-only projection for the sun and moon.
    projectDirection(azimuth, elevation) {
      const dir = {
        x: Math.sin(azimuth) * Math.cos(elevation),
        y: Math.sin(elevation),
        z: Math.cos(azimuth) * Math.cos(elevation),
      };
      const cz = dir.x * forward.x + dir.y * forward.y + dir.z * forward.z;
      if (cz < 0.08) return null;
      let sx = (dir.x * right.x + dir.z * right.z) / cz * focal;
      let sy = -(dir.x * up.x + dir.y * up.y + dir.z * up.z) / cz * focal;
      const rx = sx * rollCos - sy * rollSin;
      const ry = sx * rollSin + sy * rollCos;
      return { x: width / 2 + rx, y: height / 2 + ry };
    },
  };
}

const heightCache = new Map();
function cachedHeight(gx, gz) {
  const key = gx * 100003 + gz;
  let h = heightCache.get(key);
  if (h === undefined) {
    if (heightCache.size > 42000) heightCache.clear();
    h = terrainHeight(gx * WORLD.meshStep, gz * WORLD.meshStep);
    heightCache.set(key, h);
  }
  return h;
}

const RGB = {
  seaDeep: [20, 52, 79], seaShallow: [31, 104, 125], sand: [217, 183, 124],
  fieldA: [127, 166, 83], fieldB: [169, 185, 92], fieldC: [201, 180, 88],
  grass: [93, 143, 78], forest: [47, 93, 58], rock: [109, 106, 114], snow: [232, 236, 242],
  haze: [242, 166, 90],
};
function shadedColour(base, light, hazeAmount) {
  const r = Math.round(lerp(base[0] * light, RGB.haze[0], hazeAmount));
  const g = Math.round(lerp(base[1] * light, RGB.haze[1], hazeAmount));
  const b = Math.round(lerp(base[2] * light, RGB.haze[2], hazeAmount));
  return `rgb(${r},${g},${b})`;
}

// Colour of one terrain quad from its height, slope, field patch and light.
function quadColour(h, slope, gx, gz, light, haze) {
  let base;
  if (h < -14) base = RGB.seaDeep;
  else if (h < 1.6) base = RGB.seaShallow;
  else if (h < 5) base = RGB.sand;
  else if (h > 278) base = RGB.snow;
  else if (slope > 0.62 || h > 225) base = RGB.rock;
  else if (h < 74 && slope < 0.3) {
    const patch = hash2(Math.floor(gx / 3), Math.floor(gz / 3));
    base = patch < 0.42 ? RGB.fieldA : patch < 0.72 ? RGB.fieldB : patch < 0.88 ? RGB.fieldC : RGB.grass;
  } else if (h < 200) base = hash2(gx, gz) < 0.55 ? RGB.forest : RGB.grass;
  else base = RGB.rock;
  return shadedColour(base, light, haze);
}

export function createScene() {
  const particles = [];
  return {
    particles,
    burst(x, y, z, colour, count = 42, spread = 26) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
        const speed = spread * (0.35 + Math.random() * 0.85);
        particles.push({
          x, y, z,
          vx: Math.cos(a) * Math.cos(b) * speed, vy: Math.sin(b) * speed + 7, vz: Math.sin(a) * Math.cos(b) * speed,
          life: 1.15 + Math.random() * 0.8, age: 0, colour, size: 2.2 + Math.random() * 3.4, gravity: 15,
        });
      }
    },
    puff(x, y, z, colour, size = 5) {
      particles.push({
        x, y, z, vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 3,
        life: 1.5, age: 0, colour, size, gravity: -2,
      });
    },
    updateParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) { particles.splice(i, 1); continue; }
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
    },
  };
}

function drawSky(ctx, view, projector, time) {
  const { width, height, camera } = view;
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.42, PALETTE.skyMid);
  sky.addColorStop(0.74, PALETTE.skyLow);
  sky.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Stars fading in toward the zenith, drifting with heading.
  const starOffset = -camera.heading * width * 0.55;
  for (let i = 0; i < 150; i++) {
    const sx = ((hash2(i, 11) * width * 1.6 + starOffset) % (width * 1.6) + width * 1.6) % (width * 1.6) - width * 0.3;
    const sy = hash2(i, 23) * height * 0.42;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.7 + i * 2.3));
    ctx.fillStyle = `rgba(235,245,255,${(1 - sy / (height * 0.48)) * 0.85 * twinkle})`;
    ctx.fillRect(sx, sy, hash2(i, 37) < 0.12 ? 2.2 : 1.3, hash2(i, 37) < 0.12 ? 2.2 : 1.3);
  }

  // Aurora ribbons: the post flies under its namesake.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let band = 0; band < 3; band++) {
    const baseY = height * (0.05 + band * 0.055);
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      for (let x = -40; x <= width + 40; x += 26) {
        const wave = Math.sin(x * 0.0042 + time * 0.35 + band * 1.7 + camera.heading * 2) * height * 0.035
          + Math.sin(x * 0.011 - time * 0.22 + band) * height * 0.014;
        const y = baseY + wave + pass * 9;
        if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const colours = ["rgba(70,255,190,", "rgba(90,220,255,", "rgba(190,130,255,"];
      ctx.strokeStyle = `${colours[band]}${0.1 - pass * 0.028})`;
      ctx.lineWidth = 20 - pass * 5;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }
  ctx.restore();

  // Low sun in the west-northwest and a pale moon opposite.
  const sun = projector.projectDirection(-1.12, 0.055);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, height * 0.42);
    glow.addColorStop(0, "rgba(255,230,170,0.95)");
    glow.addColorStop(0.14, PALETTE.sunGlow);
    glow.addColorStop(1, "rgba(255,150,80,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - height * 0.42, sun.y - height * 0.42, height * 0.84, height * 0.84);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, height * 0.032, 0, Math.PI * 2); ctx.fill();
  }
  const moon = projector.projectDirection(2.35, 0.52);
  if (moon) {
    ctx.fillStyle = "rgba(238,244,250,0.92)";
    ctx.beginPath(); ctx.arc(moon.x, moon.y, height * 0.024, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(180,196,214,0.5)";
    ctx.beginPath(); ctx.arc(moon.x - 5, moon.y - 3, height * 0.006, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(moon.x + 6, moon.y + 5, height * 0.004, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSea(ctx, view, projector, time) {
  const { width, height, camera } = view;
  const horizonY = height / 2 + Math.tan(camera.pitch) * projector.focal;
  ctx.save();
  ctx.translate(width / 2, horizonY);
  ctx.rotate(camera.roll);
  const sea = ctx.createLinearGradient(0, 0, 0, height);
  sea.addColorStop(0, "#7d7f9e");
  sea.addColorStop(0.08, "#2c5a76");
  sea.addColorStop(0.45, PALETTE.seaShallow);
  sea.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = sea;
  ctx.fillRect(-width, 0, width * 2, height * 1.6);
  // Sun glitter path on the water.
  const sun = projector.projectDirection(-1.12, 0.055);
  if (sun) {
    const gx = sun.x - width / 2;
    for (let i = 0; i < 70; i++) {
      const t = hash2(i, Math.floor(time * 2) + 5);
      const y = 6 + Math.pow(hash2(i, 71), 1.6) * height * 0.55;
      const spread = 26 + y * 0.55;
      const x = gx + (t - 0.5) * spread * 2;
      ctx.fillStyle = `rgba(255,190,110,${0.5 - y / (height * 1.3)})`;
      ctx.fillRect(x, y, 14 + hash2(i, 83) * 30, 2);
    }
  }
  ctx.restore();
}

function drawTerrain(ctx, view, projector, plane) {
  const { width, height, camera } = view;
  const step = WORLD.meshStep, cells = WORLD.meshCells;
  const centreX = plane.x + Math.sin(camera.heading) * 1500;
  const centreZ = plane.z + Math.cos(camera.heading) * 1500;
  const baseGX = Math.round(centreX / step) - cells / 2;
  const baseGZ = Math.round(centreZ / step) - cells / 2;
  const verts = new Array((cells + 1) * (cells + 1));
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      const gx = baseGX + i, gz = baseGZ + j;
      const h = cachedHeight(gx, gz);
      verts[j * (cells + 1) + i] = { gx, gz, h, p: projector.project(gx * step, Math.max(h, -2), gz * step) };
    }
  }
  const quads = [];
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = verts[j * (cells + 1) + i], b = verts[j * (cells + 1) + i + 1];
      const c = verts[(j + 1) * (cells + 1) + i + 1], d = verts[(j + 1) * (cells + 1) + i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
      if (depth > WORLD.viewDistance) continue;
      const minX = Math.min(a.p.x, b.p.x, c.p.x, d.p.x), maxX = Math.max(a.p.x, b.p.x, c.p.x, d.p.x);
      const minY = Math.min(a.p.y, b.p.y, c.p.y, d.p.y), maxY = Math.max(a.p.y, b.p.y, c.p.y, d.p.y);
      if (maxX < -80 || minX > width + 80 || maxY < -80 || minY > height + 80) continue;
      quads.push({ a, b, c, d, depth });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const { a, b, c, d, depth } of quads) {
    const h = (a.h + b.h + c.h + d.h) / 4;
    const slope = Math.max(Math.abs(b.h - a.h), Math.abs(d.h - a.h)) / step;
    const westLight = clamp(0.86 + ((a.h + d.h) - (b.h + c.h)) / step * 0.55, 0.62, 1.18);
    const haze = clamp((depth - 2600) / 9500, 0, 0.72);
    ctx.fillStyle = quadColour(h, slope, a.gx, a.gz, westLight, haze);
    ctx.beginPath();
    ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y); ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(d.p.x, d.p.y);
    ctx.closePath(); ctx.fill();
    // A hairline stroke in the same colour hides mesh seams.
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1; ctx.stroke();
  }
}

function polygon(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath(); ctx.fill();
}

function drawRunway(ctx, projector, runway, plane, time, isTarget) {
  const sin = Math.sin(runway.heading), cos = Math.cos(runway.heading);
  const point = (along, across, lift = 0.6) => projector.project(
    runway.x + sin * along + cos * across,
    runway.elev + lift,
    runway.z + cos * along - sin * across,
  );
  const hl = runway.length / 2, hw = runway.width / 2;
  const corners = [point(-hl, -hw), point(-hl, hw), point(hl, hw), point(hl, -hw)];
  const centre = point(0, 0);
  const depth = centre ? centre.depth : Math.hypot(plane.x - runway.x, plane.z - runway.z);
  if (depth > 9000) return;
  // Apron and asphalt in strips, so the part of the strip behind or below
  // the camera never takes the whole runway with it.
  for (let along = -hl - 26; along < hl + 26; along += 44) {
    const apron = [point(along, -hw - 22, 0.3), point(along, hw + 22, 0.3), point(along + 44, hw + 22, 0.3), point(along + 44, -hw - 22, 0.3)];
    if (apron.every(Boolean)) polygon(ctx, apron, "#8b8d7a");
  }
  for (let along = -hl; along < hl; along += 44) {
    const strip = [point(along, -hw), point(along, hw), point(along + 44, hw), point(along + 44, -hw)];
    if (strip.every(Boolean)) polygon(ctx, strip, "#33383f");
  }
  if (isTarget && corners.every(Boolean)) {
    ctx.strokeStyle = `rgba(255,200,69,${0.55 + 0.4 * Math.sin(time * 4)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath(); ctx.stroke();
  }
  // Threshold piano keys, centreline dashes and touchdown marks.
  ctx.fillStyle = "rgba(245,248,250,0.92)";
  for (const end of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const across = -hw + 5 + i * ((runway.width - 10) / 5);
      const p1 = point(end * (hl - 34), across - 1.6, 0.9);
      const p2 = point(end * (hl - 34), across + 1.6, 0.9);
      const p3 = point(end * (hl - 8), across + 1.6, 0.9);
      const p4 = point(end * (hl - 8), across - 1.6, 0.9);
      if (p1 && p2 && p3 && p4) polygon(ctx, [p1, p2, p3, p4], "rgba(245,248,250,0.92)");
    }
  }
  for (let along = -hl + 70; along < hl - 50; along += 64) {
    const p1 = point(along, -1.1, 0.9), p2 = point(along, 1.1, 0.9);
    const p3 = point(along + 34, 1.1, 0.9), p4 = point(along + 34, -1.1, 0.9);
    if (p1 && p2 && p3 && p4) polygon(ctx, [p1, p2, p3, p4], "rgba(245,248,250,0.85)");
  }
  // Designator numbers near the near threshold.
  const numPos = point(-hl + 78, 0, 1);
  const numDir = point(-hl + 130, 0, 1);
  if (numPos && numDir && depth < 2600) {
    ctx.save();
    ctx.translate(numPos.x, numPos.y);
    ctx.rotate(Math.atan2(numDir.y - numPos.y, numDir.x - numPos.x) + Math.PI / 2);
    ctx.fillStyle = "rgba(245,248,250,0.95)";
    ctx.font = `800 ${clamp(numPos.scale * 30, 8, 64)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(runway.designator, 0, 0);
    ctx.restore();
  }
  // Edge lights and PAPI glidepath lights beside the near threshold.
  for (let along = -hl; along <= hl; along += 82) {
    for (const side of [-1, 1]) {
      const p = point(along, side * (hw + 3), 1.2);
      if (!p) continue;
      ctx.fillStyle = "rgba(255,220,150,0.95)";
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 1.5, 1, 4), 0, Math.PI * 2); ctx.fill();
    }
  }
  const distToPlane = Math.hypot(plane.x - runway.x, plane.z - runway.z);
  const glide = Math.atan2(Math.max(plane.y - runway.elev, 0), Math.max(distToPlane, 1)) / DEG;
  for (let i = 0; i < 4; i++) {
    const p = point(-hl + 46, -hw - 10 - i * 7, 1.4);
    if (!p) continue;
    const white = glide > 2.4 + i * 0.55;
    ctx.fillStyle = white ? "#ffffff" : "#ff4438";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2, 1.4, 5), 0, Math.PI * 2); ctx.fill();
  }
  // Windsock and a hangar with a lit door at the home field.
  const sockBase = point(-hl + 120, hw + 42, 0);
  const sockTop = point(-hl + 120, hw + 42, 13);
  if (sockBase && sockTop) {
    ctx.strokeStyle = "#d8dee2"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flutter = Math.sin(time * 6) * 3;
    ctx.fillStyle = PALETTE.planeStripe;
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + clamp(sockTop.scale * 11, 6, 30), sockTop.y + 3 + flutter);
    ctx.lineTo(sockTop.x, sockTop.y + clamp(sockTop.scale * 3.4, 3, 9));
    ctx.closePath(); ctx.fill();
  }
  if (runway.id === "home") {
    const hangar = point(-60, hw + 95, 0);
    if (hangar && hangar.depth < 4200) {
      const w = clamp(hangar.scale * 95, 8, 260), hgt = clamp(hangar.scale * 26, 4, 72);
      ctx.fillStyle = "#5d6d74";
      ctx.fillRect(hangar.x - w / 2, hangar.y - hgt, w, hgt);
      ctx.fillStyle = "#43545c";
      ctx.beginPath();
      ctx.moveTo(hangar.x - w / 2 - 4, hangar.y - hgt);
      ctx.quadraticCurveTo(hangar.x, hangar.y - hgt * 1.55, hangar.x + w / 2 + 4, hangar.y - hgt);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,214,140,0.95)";
      ctx.fillRect(hangar.x - w * 0.3, hangar.y - hgt * 0.72, w * 0.6, hgt * 0.72);
      ctx.fillStyle = "#274b5e";
      ctx.font = `800 ${clamp(hangar.scale * 11, 6, 26)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("AURORA POST", hangar.x, hangar.y - hgt * 1.18);
    }
  }
}

function drawHousesAndTrees(ctx, projector, world) {
  const visible = [];
  for (const house of world.houses) {
    const p = projector.project(house.x, house.y, house.z);
    if (p && p.depth < 5200) visible.push({ kind: "house", item: house, p });
  }
  for (const tree of world.trees) {
    const p = projector.project(tree.x, tree.y, tree.z);
    if (p && p.depth < 3400) visible.push({ kind: "tree", item: tree, p });
  }
  visible.sort((a, b) => b.p.depth - a.p.depth);
  for (const { kind, item, p } of visible) {
    if (kind === "tree") {
      const h = clamp(item.size * p.scale, 1.5, 90);
      const w = h * 0.42;
      ctx.fillStyle = "#4a3826";
      ctx.fillRect(p.x - 1, p.y - h * 0.18, 2, h * 0.18);
      ctx.fillStyle = item.tone < 0.5 ? "#24513a" : "#2f6547";
      for (let layer = 0; layer < 3; layer++) {
        const ly = p.y - h * (0.14 + layer * 0.27);
        const lw = w * (1 - layer * 0.26);
        ctx.beginPath();
        ctx.moveTo(p.x - lw / 2, ly); ctx.lineTo(p.x, ly - h * 0.42); ctx.lineTo(p.x + lw / 2, ly);
        ctx.closePath(); ctx.fill();
      }
    } else {
      const w = clamp(item.w * p.scale, 2, 120);
      const h = clamp(item.h * p.scale, 2, 90);
      ctx.fillStyle = item.lit < 0.4 ? "#dcc9a8" : PALETTE.townWall;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = item.lit < 0.5 ? PALETTE.townRoof : "#6e4a52";
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2 - 2, p.y - h);
      ctx.lineTo(p.x, p.y - h - w * 0.34);
      ctx.lineTo(p.x + w / 2 + 2, p.y - h);
      ctx.closePath(); ctx.fill();
      if (p.depth < 2600) {
        ctx.fillStyle = PALETTE.windowLit;
        const cols = Math.max(1, Math.floor(w / 13));
        for (let i = 0; i < cols; i++) {
          if (hash2(Math.round(item.x) + i, Math.round(item.z)) < 0.72) {
            ctx.fillRect(p.x - w / 2 + 4 + i * 13, p.y - h * 0.62, 4.5, 5.5);
          }
        }
      } else {
        ctx.fillStyle = "rgba(255,217,138,0.9)";
        ctx.fillRect(p.x - 1.5, p.y - h * 0.55, 3, 3);
      }
    }
  }
}

function drawLandmarks(ctx, projector, world, time) {
  for (const mark of world.landmarks) {
    const p = projector.project(mark.x, mark.y, mark.z);
    if (!p || p.depth > 9000) continue;
    const s = p.scale;
    if (mark.kind === "lighthouse") {
      const h = clamp(46 * s, 6, 190), w = clamp(9 * s, 2, 34);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? "#f2ede0" : "#c64b3a";
        const segW = w * (1 - i * 0.09);
        ctx.fillRect(p.x - segW / 2, p.y - h * ((i + 1) / 5), segW, h / 5);
      }
      ctx.fillStyle = "#22303c";
      ctx.fillRect(p.x - w * 0.42, p.y - h - clamp(7 * s, 2, 26), w * 0.84, clamp(7 * s, 2, 26));
      const lampY = p.y - h - clamp(3.5 * s, 1, 13);
      const beamAngle = time * 0.7;
      const beam = ctx.createRadialGradient(p.x, lampY, 0, p.x, lampY, clamp(150 * s, 30, 420));
      beam.addColorStop(0, "rgba(255,240,190,0.5)");
      beam.addColorStop(1, "rgba(255,240,190,0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(p.x, lampY);
      ctx.arc(p.x, lampY, clamp(150 * s, 30, 420), beamAngle - 0.09, beamAngle + 0.09);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath(); ctx.arc(p.x, lampY, clamp(3 * s, 1.6, 9), 0, Math.PI * 2); ctx.fill();
    } else if (mark.kind === "observatory") {
      const w = clamp(34 * s, 5, 130), h = clamp(17 * s, 3, 64);
      ctx.fillStyle = "#cfd6da";
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.beginPath(); ctx.arc(p.x, p.y - h, w * 0.34, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#22303c";
      ctx.fillRect(p.x + w * 0.1, p.y - h - w * 0.3, w * 0.09, w * 0.3);
      ctx.fillStyle = PALETTE.windowLit;
      ctx.fillRect(p.x - w * 0.34, p.y - h * 0.6, 4, 5);
      ctx.fillRect(p.x + w * 0.2, p.y - h * 0.6, 4, 5);
    } else if (mark.kind === "windmill") {
      const h = clamp(34 * s, 5, 140), w = clamp(13 * s, 2, 48);
      ctx.fillStyle = "#e6d7bd";
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x - w * 0.3, p.y - h);
      ctx.lineTo(p.x + w * 0.3, p.y - h); ctx.lineTo(p.x + w / 2, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.townRoof;
      ctx.beginPath(); ctx.moveTo(p.x - w * 0.42, p.y - h); ctx.lineTo(p.x, p.y - h * 1.2); ctx.lineTo(p.x + w * 0.42, p.y - h); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(p.x, p.y - h * 0.94); ctx.rotate(time * 0.55);
      ctx.strokeStyle = "#f4ead2"; ctx.lineWidth = clamp(2.4 * s, 1, 7);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -clamp(27 * s, 4, 105)); ctx.stroke();
        ctx.fillStyle = "rgba(244,234,210,0.85)";
        ctx.fillRect(0, -clamp(27 * s, 4, 105), clamp(6 * s, 1, 22), clamp(20 * s, 3, 78));
      }
      ctx.restore();
    } else if (mark.kind === "waterfall") {
      const top = projector.project(mark.x, mark.y + 66, mark.z);
      if (!top) continue;
      ctx.strokeStyle = "rgba(210,240,250,0.85)";
      ctx.lineWidth = clamp(7 * s, 1.4, 24);
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      ctx.quadraticCurveTo(p.x + clamp(10 * s, 2, 36), (top.y + p.y) / 2, p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = "rgba(230,248,252,0.5)";
      ctx.beginPath(); ctx.ellipse(p.x, p.y, clamp(22 * s, 4, 80), clamp(6 * s, 2, 20), 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCloudsAndBirds(ctx, projector, world, time) {
  const clouds = [];
  for (const cloud of world.clouds) {
    const drift = (time * 6 + cloud.seed * 300) % 16000 - 8000;
    const p = projector.project(cloud.x + drift * 0.12, cloud.y, cloud.z);
    if (p && p.depth > 240 && p.depth < 13000) clouds.push({ cloud, p });
  }
  clouds.sort((a, b) => b.p.depth - a.p.depth);
  for (const { cloud, p } of clouds) {
    const w = clamp(cloud.scale * p.scale, 12, 620);
    for (let i = 0; i < cloud.puffs; i++) {
      const offset = (hash2(Math.round(cloud.seed * 10), i) - 0.5) * w * 1.15;
      const lift = (hash2(i, Math.round(cloud.seed * 10)) - 0.5) * w * 0.22;
      const r = w * (0.24 + hash2(i, 7) * 0.2);
      const grad = ctx.createRadialGradient(p.x + offset, p.y + lift - r * 0.3, r * 0.1, p.x + offset, p.y + lift, r);
      grad.addColorStop(0, "rgba(255,236,228,0.42)");
      grad.addColorStop(0.65, "rgba(244,205,205,0.22)");
      grad.addColorStop(1, "rgba(230,190,205,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(p.x + offset, p.y + lift, r * 1.25, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Bird flocks crossing the dusk in loose vees.
  ctx.strokeStyle = "rgba(30,38,52,0.85)";
  ctx.lineWidth = 2;
  for (const flock of world.flocks) {
    const travel = ((time * 15 + flock.phase * 900) % 7000) - 3500;
    const cx = flock.x + Math.sin(flock.heading) * travel;
    const cz = flock.z + Math.cos(flock.heading) * travel;
    for (let i = 0; i < 7; i++) {
      const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2);
      const bx = cx + Math.cos(flock.heading) * side * 16 - Math.sin(flock.heading) * Math.abs(side) * 13;
      const bz = cz - Math.sin(flock.heading) * side * 16 - Math.cos(flock.heading) * Math.abs(side) * 13;
      const p = projector.project(bx, flock.y + Math.sin(time * 2 + i) * 2, bz);
      if (!p || p.depth > 2600) continue;
      const wing = clamp(4.6 * p.scale, 2, 17);
      const flap = Math.sin(time * 9 + i * 1.3) * wing * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - wing, p.y - flap);
      ctx.quadraticCurveTo(p.x, p.y + 2, p.x + wing, p.y - flap);
      ctx.stroke();
    }
  }
}

// One objective ring: a glowing hoop facing the route, with a light pillar
// to the ground so it can be found from far away.
function drawObjectiveRing(ctx, projector, objective, state, time, facing) {
  const centre = projector.project(objective.x, objective.y, objective.z);
  if (!centre) return;
  const groundY = Math.max(terrainHeight(objective.x, objective.z), 0);
  const ground = projector.project(objective.x, groundY, objective.z);
  const colour = state === "next" ? PALETTE.ringGold : state === "done" ? PALETTE.ringDone : PALETTE.ringTeal;
  if (ground && state === "next") {
    const pillar = ctx.createLinearGradient(0, centre.y, 0, ground.y);
    pillar.addColorStop(0, "rgba(255,200,69,0.4)");
    pillar.addColorStop(1, "rgba(255,200,69,0.02)");
    ctx.fillStyle = pillar;
    const w = clamp(centre.scale * 7, 2, 26);
    ctx.fillRect(centre.x - w / 2, centre.y, w, Math.max(0, ground.y - centre.y));
  }
  const radius = objective.kind === "gate" ? 62 : objective.radius;
  const nx = Math.sin(facing), nz = Math.cos(facing);
  const ux = Math.cos(facing), uz = -Math.sin(facing);
  const points = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const px = objective.x + ux * Math.cos(a) * radius;
    const py = objective.y + Math.sin(a) * radius;
    const pz = objective.z + uz * Math.cos(a) * radius;
    const p = projector.project(px, py, pz);
    if (!p) return;
    points.push(p);
  }
  ctx.save();
  ctx.globalAlpha = state === "done" ? 0.4 : state === "next" ? 1 : 0.62;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = state === "next" ? "rgba(255,200,69,0.1)" : "rgba(47,224,200,0.06)";
  ctx.fill();
  ctx.shadowColor = colour;
  ctx.shadowBlur = state === "next" ? 22 : 10;
  ctx.strokeStyle = colour;
  ctx.lineWidth = clamp(centre.scale * 4.6, 2.4, 15);
  if (objective.kind === "gate") ctx.setLineDash([16, 11]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,252,240,0.9)";
  ctx.lineWidth = clamp(centre.scale * 1.5, 1, 4.5);
  ctx.stroke();
  // Rotating chevrons on the next ring point the way through.
  if (state === "next") {
    ctx.fillStyle = colour;
    for (let i = 0; i < 4; i++) {
      const a = time * 1.6 + (i / 4) * Math.PI * 2;
      const px = objective.x + ux * Math.cos(a) * (radius + 13);
      const py = objective.y + Math.sin(a) * (radius + 13);
      const pz = objective.z + uz * Math.cos(a) * (radius + 13);
      const p = projector.project(px, py, pz);
      if (!p) continue;
      const s = clamp(p.scale * 7, 3, 20);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a + Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.7, s * 0.6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Mail envelope floating at the centre of the gold ring.
    const s = clamp(centre.scale * 13, 5, 40);
    ctx.fillStyle = "#fff8e6";
    ctx.fillRect(centre.x - s, centre.y - s * 0.62 + Math.sin(time * 2.4) * 3, s * 2, s * 1.24);
    ctx.strokeStyle = PALETTE.planeStripe; ctx.lineWidth = 2;
    ctx.strokeRect(centre.x - s, centre.y - s * 0.62 + Math.sin(time * 2.4) * 3, s * 2, s * 1.24);
    ctx.beginPath();
    ctx.moveTo(centre.x - s, centre.y - s * 0.62 + Math.sin(time * 2.4) * 3);
    ctx.lineTo(centre.x, centre.y + s * 0.24 + Math.sin(time * 2.4) * 3);
    ctx.lineTo(centre.x + s, centre.y - s * 0.62 + Math.sin(time * 2.4) * 3);
    ctx.stroke();
  }
  ctx.restore();
  void nx; void nz;
}

// The whole scene behind the aircraft and HUD.
export function drawScene(ctx, view, world, plane, run, scene, time) {
  const projector = makeProjector(view.camera, view.width, view.height);
  drawSky(ctx, view, projector, time);
  drawSea(ctx, view, projector, time);
  drawTerrain(ctx, view, projector, plane);
  const objective = run ? currentObjective(run) : null;
  for (const runway of RUNWAYS) {
    drawRunway(ctx, projector, runway, plane, time, objective?.kind === "land" && objective.runway === runway);
  }
  drawHousesAndTrees(ctx, projector, world);
  drawLandmarks(ctx, projector, world, time);

  // Aircraft shadow on the ground below.
  const groundY = Math.max(terrainHeight(plane.x, plane.z), 0);
  const shadow = projector.project(plane.x, groundY + 1, plane.z);
  if (shadow && plane.y - groundY < 420) {
    const size = clamp(shadow.scale * 17, 3, 130);
    ctx.fillStyle = `rgba(10,20,30,${clamp(0.42 - (plane.y - groundY) / 1100, 0.05, 0.42)})`;
    ctx.beginPath(); ctx.ellipse(shadow.x, shadow.y, size, size * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (run) {
    run.objectives.forEach((obj, i) => {
      if (obj.kind === "land") return;
      const prev = run.objectives[i - 1];
      const next = run.objectives[i + 1];
      const from = prev || plane;
      const to = next || obj;
      const facing = Math.atan2(to.x - from.x, to.z - from.z);
      const state = obj.done ? "done" : i === run.index ? "next" : "future";
      drawObjectiveRing(ctx, projector, obj, state, time, facing);
    });
  }

  // Particles (ring confetti, touchdown smoke, exhaust puffs).
  for (const p of scene.particles) {
    const screen = projector.project(p.x, p.y, p.z);
    if (!screen) continue;
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1) * 0.9;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, clamp(p.size * screen.scale * 0.32, 1, 15), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawCloudsAndBirds(ctx, projector, world, time);
  return projector;
}
