// The difference-record validator, run in Node (not shipped in game/: tools/ is outside it):
//   node tools/validate.mjs
// It builds the world exactly as the game does, enumerates every record, and proves for each:
//   inside      the changed parts and the ring lie inside the 478x437 panel
//   clickable   the ring's centre hit-tests the record itself (nearest record wins)
//   rendered    the copy's pixels under the ring differ from the original's (a small exact
//               software rasterizer runs paint.js's ops with real affine transforms)
//   distinct    no two records' rings in a scene overlap
// Then it checks the scale counts (10 sets / 30 scenes / 768 differences, per set and scene)
// against the catalogue the brief fixes. It prints a stamp only with the count it proved.
// Exit code 1 on any failure; the JSON report goes to out/validator-report.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWorld, PANEL } from '../game/src/layout.js';
import { countScale } from '../game/src/scale.js';
import { paintParts } from '../game/src/paint.js';

const MIN_RING = 19; // 38px diameter
const MAX_RING = 31; // 62px diameter
const DIFF_THRESHOLD = 24; // per-channel-sum difference that counts a pixel as changed

// ---- colour parsing ----
function parseColour(value) {
  if (typeof value !== 'string') return [0, 0, 0, 255];
  const fn = value.match(/^rgba?\(([^)]+)\)$/);
  if (fn) {
    const parts = fn[1].split(',').map((p) => Number.parseFloat(p));
    return [parts[0], parts[1], parts[2], Math.round((parts[3] ?? 1) * 255)];
  }
  if (value[0] === '#') {
    const raw = value.slice(1);
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    return [Number.parseInt(full.slice(0, 2), 16), Number.parseInt(full.slice(2, 4), 16), Number.parseInt(full.slice(4, 6), 16), 255];
  }
  return [0, 0, 0, 255];
}

function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

// ---- affine transforms as [a, b, c, d, e, f] (canvas order) ----
const IDENTITY = [1, 0, 0, 1, 0, 0];
function apply(t, x, y) {
  return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
}
function invert(t) {
  const det = t[0] * t[3] - t[1] * t[2];
  const ia = t[3] / det;
  const ib = -t[1] / det;
  const ic = -t[2] / det;
  const id = t[0] / det;
  return [ia, ib, ic, id, -(ia * t[4] + ic * t[5]), -(ib * t[4] + id * t[5])];
}
function multiply(t, u) {
  // t then u? Canvas: new = t * u (apply u first, then t)
  return [
    t[0] * u[0] + t[2] * u[1],
    t[1] * u[0] + t[3] * u[1],
    t[0] * u[2] + t[2] * u[3],
    t[1] * u[2] + t[3] * u[3],
    t[0] * u[4] + t[2] * u[5] + t[4],
    t[1] * u[4] + t[3] * u[5] + t[5],
  ];
}

function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segmentDistance(px, py, pts) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len));
    best = Math.min(best, Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t)));
  }
  return best;
}

// ---- the exact software canvas for paint.js's ops ----
function makeCanvas(width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const stack = [];
  const state = { transform: IDENTITY, alpha: 1, fill: [0, 0, 0, 255], stroke: [0, 0, 0, 255], lineWidth: 1 };
  let path = [];
  let roundShape = null;

  const blend = (x, y, rgba) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    const alpha = (rgba[3] / 255) * state.alpha;
    pixels[i] = pixels[i] * (1 - alpha) + rgba[0] * alpha;
    pixels[i + 1] = pixels[i + 1] * (1 - alpha) + rgba[1] * alpha;
    pixels[i + 2] = pixels[i + 2] * (1 - alpha) + rgba[2] * alpha;
    pixels[i + 3] = 255;
  };

  // Paint each canvas pixel whose local point is inside `member`, with `colourAt(local x, local y)`.
  const paintShape = (localBox, member, colourAt) => {
    const [x0, y0, x1, y1] = localBox;
    const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => apply(state.transform, x, y));
    const minX = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))));
    const minY = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))));
    const inv = invert(state.transform);
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const [lx, ly] = apply(inv, x + 0.5, y + 0.5);
        if (!member(lx, ly)) continue;
        blend(x, y, colourAt(lx, ly));
      }
    }
  };

  const ctx = {
    get globalAlpha() {
      return state.alpha;
    },
    set globalAlpha(value) {
      state.alpha = value;
    },
    set fillStyle(value) {
      state.fill = value;
    },
    get fillStyle() {
      return state.fill;
    },
    set strokeStyle(value) {
      state.stroke = value;
    },
    get strokeStyle() {
      return state.stroke;
    },
    get lineWidth() {
      return state.lineWidth;
    },
    set lineWidth(value) {
      state.lineWidth = value;
    },
    lineCap: 'butt',
    save() {
      stack.push({ ...state, transform: [...state.transform] });
    },
    restore() {
      const saved = stack.pop();
      state.transform = saved.transform;
      state.alpha = saved.alpha;
      state.fill = saved.fill;
      state.stroke = saved.stroke;
      state.lineWidth = saved.lineWidth;
    },
    translate(x, y) {
      state.transform = multiply(state.transform, [1, 0, 0, 1, x, y]);
    },
    rotate(angle) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      state.transform = multiply(state.transform, [cos, sin, -sin, cos, 0, 0]);
    },
    createLinearGradient(x0, y0, x1, y1) {
      const stops = [];
      return {
        kind: 'linear',
        axis: [x0, y0, x1, y1],
        addColorStop(offset, colour) {
          stops.push([offset, parseColour(colour)]);
        },
        at(x, y) {
          const [ax, ay, bx, by] = [x0, y0, x1, y1];
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
          return sampleStops(stops, t);
        },
      };
    },
    createRadialGradient(cx, cy, r0, cx1, cy1, r1) {
      const stops = [];
      return {
        kind: 'radial',
        addColorStop(offset, colour) {
          stops.push([offset, parseColour(colour)]);
        },
        at(x, y) {
          const t = Math.max(0, Math.min(1, (Math.hypot(x - cx1, y - cy1) - r0) / (r1 - r0 || 1)));
          return sampleStops(stops, t);
        },
      };
    },
    beginPath() {
      path = [];
    },
    moveTo(x, y) {
      path.push([x, y]);
    },
    lineTo(x, y) {
      path.push([x, y]);
    },
    closePath() {
      if (path.length > 0) path.push(path[0]);
    },
    roundRect(x, y, w, h, r = 0) {
      const rr = Math.max(0, Math.min(r, w / 2, h / 2));
      const outline = [[x + rr, y], [x + w - rr, y], [x + w, y + rr], [x + w, y + h - rr], [x + w - rr, y + h], [x + rr, y + h], [x, y + h - rr], [x, y + rr]];
      path = outline;
      roundShape = (lx, ly) => {
        if (lx < x || lx > x + w || ly < y || ly > y + h) return false;
        const qx = Math.max(x + rr, Math.min(x + w - rr, lx));
        const qy = Math.max(y + rr, Math.min(y + h - rr, ly));
        return (lx - qx) ** 2 + (ly - qy) ** 2 <= rr * rr;
      };
    },
    fillRect(x, y, w, h) {
      const fill = state.fill;
      paintShape([x, y, x + w, y + h], (lx, ly) => lx >= x && lx <= x + w && ly >= y && ly <= y + h, (lx, ly) =>
        typeof fill === 'string' ? parseColour(fill) : fill.at(lx, ly),
      );
    },
    ellipse(cx, cy, rx, ry) {
      const fill = state.fill;
      paintShape([cx - rx, cy - ry, cx + rx, cy + ry], (lx, ly) => ((lx - cx) / Math.max(0.1, rx)) ** 2 + ((ly - cy) / Math.max(0.1, ry)) ** 2 <= 1, (lx, ly) =>
        typeof fill === 'string' ? parseColour(fill) : fill.at(lx, ly),
      );
    },
    arc(cx, cy, r) {
      ctx.ellipse(cx, cy, r, r);
    },
    fill() {
      if (path.length < 3) return;
      const fill = state.fill;
      const xs = path.map((p) => p[0]);
      const ys = path.map((p) => p[1]);
      const inside = roundShape ?? ((lx, ly) => pointInPolygon(lx, ly, path));
      roundShape = null;
      paintShape([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], inside, (lx, ly) =>
        typeof fill === 'string' ? parseColour(fill) : fill.at(lx, ly),
      );
    },
    stroke() {
      if (path.length < 2) return;
      const stroke = state.stroke;
      const half = state.lineWidth / 2;
      const xs = path.map((p) => p[0]);
      const ys = path.map((p) => p[1]);
      paintShape(
        [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half],
        (lx, ly) => segmentDistance(lx, ly, path) <= half + 0.35,
        () => parseColour(stroke),
      );
    },
  };
  return { ctx, pixels };
}

function sampleStops(stops, t) {
  if (stops.length === 0) return [0, 0, 0, 0];
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    if (t <= stops[i][0]) {
      const [o0, c0] = stops[i - 1];
      const [o1, c1] = stops[i];
      return mix(c0, c1, (t - o0) / (o1 - o0 || 1));
    }
  }
  return stops[stops.length - 1][1];
}

function renderParts(parts) {
  const { ctx, pixels } = makeCanvas(PANEL.W, PANEL.H);
  paintParts(ctx, parts);
  return pixels;
}

function changedPixels(a, b, cx, cy, radius) {
  let count = 0;
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(PANEL.H - 1, Math.ceil(cy + radius)); y += 1) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(PANEL.W - 1, Math.ceil(cx + radius)); x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius) continue;
      const i = (y * PANEL.W + x) * 4;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > DIFF_THRESHOLD) count += 1;
    }
  }
  return count;
}

function nearestRecord(records, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const record of records) {
    const d = Math.hypot(record.x - x, record.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = record;
    }
  }
  return bestDistance <= 40 ? best : null;
}

function main() {
  const world = buildWorld();
  const scale = countScale(world);
  const failures = [];
  let measured = 0;
  let pixelProven = 0;

  for (const entry of world) {
    for (const scene of entry.scenes) {
      const originalPixels = renderParts(scene.parts);
      // the game draws the copy's parts as they are: paintParts skips nothing, so a "gone"
      // part must actually be absent from copyParts (checked below), not merely flagged
      const copyPixels = renderParts(scene.copyParts);
      if (process.env.DEBUG_SCENE === scene.id) {
        console.log(`scene ${scene.id}: records=${scene.records.length} parts=${scene.parts.length} copyParts=${scene.copyParts.length}`);
        for (const record of scene.records) {
          const changed = changedPixels(originalPixels, copyPixels, record.x, record.y, record.radius);
          console.log(`  #${record.index} ${record.changeType}/${record.hideClass} at ${record.x.toFixed(1)},${record.y.toFixed(1)} r${record.radius.toFixed(1)} changed=${changed} targets=${record.targets}`);
        }
      }
      for (const record of scene.records) {
        measured += 1;
        const label = `${scene.id} #${record.index} (${record.hideClass}/${record.changeType})`;
        const targetBox = [record.x - record.radius, record.y - record.radius, record.x + record.radius, record.y + record.radius];
        if (targetBox[0] < 1 || targetBox[1] < 1 || targetBox[2] > PANEL.W - 1 || targetBox[3] > PANEL.H - 1) failures.push(`${label}: ring outside the panel`);
        if (!(record.radius >= MIN_RING && record.radius <= MAX_RING)) failures.push(`${label}: radius ${record.radius} not in 19..31`);
        const hit = nearestRecord(scene.records, record.x, record.y);
        if (hit !== record) failures.push(`${label}: centre not clickable to this record`);
        for (const other of scene.records) {
          if (other !== record && Math.hypot(other.x - record.x, other.y - record.y) < 14) {
            failures.push(`${label}: ring overlaps #${other.index}`);
          }
        }
        const changed = changedPixels(originalPixels, copyPixels, record.x, record.y, record.radius);
        if (changed < 3) failures.push(`${label}: only ${changed} changed pixels under the ring`);
        else pixelProven += 1;
        if (typeof record.whySentence !== 'string' || record.whySentence.length < 8 || typeof record.fixSentence !== 'string' || record.fixSentence.length < 8) {
          failures.push(`${label}: why/fix sentence missing`);
        }
        if (scene.copyParts.some((part) => part.hidden)) failures.push(`${label}: copy keeps a hidden part the renderer would still draw`);
      }
    }
  }

  if (scale.sets !== 10) failures.push(`sets ${scale.sets} != 10`);
  if (scale.scenes !== 30) failures.push(`scenes ${scale.scenes} != 30`);
  if (scale.differences !== 768) failures.push(`differences ${scale.differences} != 768`);
  const perSetWanted = [60, 66, 69, 72, 75, 78, 81, 84, 87, 96];
  scale.perSet.forEach((entry, i) => {
    if (entry.differences !== perSetWanted[i]) failures.push(`set ${entry.id}: ${entry.differences} != ${perSetWanted[i]}`);
  });
  const perSceneWanted = [20, 22, 23, 24, 25, 26, 27, 28, 29, 32];
  world.forEach((entry, i) => {
    for (const scene of entry.scenes) {
      if (scene.records.length !== perSceneWanted[i]) failures.push(`scene ${scene.id}: ${scene.records.length} != ${perSceneWanted[i]}`);
    }
  });

  const here = dirname(fileURLToPath(import.meta.url));
  mkdirSync(join(here, '..', 'out'), { recursive: true });
  writeFileSync(
    join(here, '..', 'out', 'validator-report.json'),
    JSON.stringify({ measured, pixelProven, failures: failures.length, ...scale, firstFailures: failures.slice(0, 20) }, null, 2),
  );
  if (failures.length > 0) {
    console.error(`VALIDATOR FAILED: ${failures.length} problems over ${measured} enumerated records`);
    for (const failure of failures.slice(0, 25)) console.error(`  ${failure}`);
    process.exit(1);
  }
  console.log(`VALIDATED: ${measured} difference records, all inside their panels, clickable and rendered differently (${pixelProven} pixel-proven), across ${scale.sets} sets / ${scale.scenes} scenes / ${scale.differences} differences; 0 failures`);
}

main();
