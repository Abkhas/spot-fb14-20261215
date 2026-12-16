// Temporary debug: print an ASCII map of where original and copy differ inside one ring.
import { buildWorld, PANEL } from '../game/src/layout.js';
import { paintParts } from '../game/src/paint.js';

const [sceneId, recordIndex] = process.argv.slice(2);

// a minimal exact rasterizer, same as the validator's, but it returns a grey image
function draw(parts) {
  const pixels = new Uint8ClampedArray(PANEL.W * PANEL.H * 4);
  const stack = [];
  const state = { t: [1, 0, 0, 1, 0, 0], alpha: 1, fill: '#000', stroke: '#000', lw: 1 };
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const inv = (t) => { const d = t[0] * t[3] - t[1] * t[2]; const a = t[3] / d, b = -t[1] / d, c = -t[2] / d, e = t[0] / d; return [a, b, c, e, -(a * t[4] + c * t[5]), -(b * t[4] + e * t[5])]; };
  const ap = (t, x, y) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
  const parse = (v) => { if (typeof v !== 'string') return [0, 0, 0, 0]; if (v[0] === '#') { const r = v.slice(1); const f = r.length === 3 ? r.split('').map((c) => c + c).join('') : r; return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16), 255]; } const m = v.match(/^rgba?\(([^)]+)\)$/); if (m) { const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], Math.round((p[3] ?? 1) * 255)]; } return [0, 0, 0, 0]; };
  const blend = (x, y, c) => { if (x < 0 || y < 0 || x >= PANEL.W || y >= PANEL.H) return; const i = (y * PANEL.W + x) * 4; const a = (c[3] / 255) * state.alpha; for (let k = 0; k < 3; k += 1) pixels[i + k] = pixels[i + k] * (1 - a) + c[k] * a; pixels[i + 3] = 255; };
  let stops = [];
  let axis = [0, 0, 0, 1];
  const gradientAt = (lx, ly) => {
    const [x0, y0, x1, y1] = axis;
    const t = Math.max(0, Math.min(1, ((lx - x0) * (x1 - x0) + (ly - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2 || 1)));
    if (!stops.length) return [0, 0, 0, 0];
    if (t <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i += 1) if (t <= stops[i][0]) { const [o0, c0] = stops[i - 1], [o1, c1] = stops[i]; const u = (t - o0) / (o1 - o0 || 1); return c0.map((v, k) => v + (c1[k] - v) * u); }
    return stops[stops.length - 1][1];
  };
  const shape = (box, member, colourAt) => {
    const cs = [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]].map(([x, y]) => ap(state.t, x, y));
    const x0 = Math.max(0, Math.floor(Math.min(...cs.map((c) => c[0])))), x1 = Math.min(PANEL.W - 1, Math.ceil(Math.max(...cs.map((c) => c[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...cs.map((c) => c[1])))), y1 = Math.min(PANEL.H - 1, Math.ceil(Math.max(...cs.map((c) => c[1]))));
    const it = inv(state.t);
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const [lx, ly] = ap(it, x + 0.5, y + 0.5); if (member(lx, ly)) blend(x, y, colourAt(lx, ly)); }
  };
  let path = [];
  let roundShape = null;
  const ctx = {
    set globalAlpha(v) { state.alpha = v; }, get globalAlpha() { return state.alpha; },
    set fillStyle(v) { state.fill = v; }, get fillStyle() { return state.fill; },
    set strokeStyle(v) { state.stroke = v; }, get strokeStyle() { return state.stroke; },
    set lineWidth(v) { state.lw = v; }, get lineWidth() { return state.lw; },
    lineCap: 'round',
    save() { stack.push({ ...state, t: [...state.t] }); },
    restore() { Object.assign(state, stack.pop()); },
    translate(x, y) { state.t = mul(state.t, [1, 0, 0, 1, x, y]); },
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); state.t = mul(state.t, [c, s, -s, c, 0, 0]); },
    createLinearGradient(x0, y0, x1, y1) { stops = []; axis = [x0, y0, x1, y1]; return { addColorStop(o, c) { stops.push([o, parse(c)]); } }; },
    createRadialGradient(cx, cy, r0, cx1, cy1, r1) { stops = []; axis = [cx, cy, cx1, cy1]; return { addColorStop(o, c) { stops.push([o, parse(c)]); } }; },
    beginPath() { path = []; },
    moveTo(x, y) { path.push([x, y]); },
    lineTo(x, y) { path.push([x, y]); },
    closePath() { if (path.length) path.push(path[0]); },
    roundRect(x, y, w, h, r = 0) {
      const rr = Math.max(0, Math.min(r, w / 2, h / 2));
      path = [[x + rr, y], [x + w - rr, y], [x + w, y + rr], [x + w, y + h - rr], [x + w - rr, y + h], [x + rr, y + h], [x, y + h - rr], [x, y + rr]];
      roundShape = (lx, ly) => {
        if (lx < x || lx > x + w || ly < y || ly > y + h) return false;
        const qx = Math.max(x + rr, Math.min(x + w - rr, lx));
        const qy = Math.max(y + rr, Math.min(y + h - rr, ly));
        return (lx - qx) ** 2 + (ly - qy) ** 2 <= rr * rr;
      };
    },
    fillRect(x, y, w, h) { const f = state.fill; shape([x, y, x + w, y + h], (lx, ly) => lx >= x && lx <= x + w && ly >= y && ly <= y + h, (lx, ly) => (typeof f === 'string' ? parse(f) : gradientAt(lx, ly))); },
    ellipse(cx, cy, rx, ry) { const f = state.fill; shape([cx - rx, cy - ry, cx + rx, cy + ry], (lx, ly) => ((lx - cx) / Math.max(0.1, rx)) ** 2 + ((ly - cy) / Math.max(0.1, ry)) ** 2 <= 1, (lx, ly) => (typeof f === 'string' ? parse(f) : gradientAt(lx, ly))); },
    arc(cx, cy, r) { ctx.ellipse(cx, cy, r, r); },
    fill() { if (path.length < 3) return; const f = state.fill; const inside = roundShape ?? ((px, py) => { let r = false; for (let i = 0, j = path.length - 1; i < path.length; j = i, i += 1) { const [xi, yi] = path[i], [xj, yj] = path[j]; if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) r = !r; } return r; }); roundShape = null; const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]); shape([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], inside, (lx, ly) => (typeof f === 'string' ? parse(f) : gradientAt(lx, ly))); },
    stroke() { if (path.length < 2) return; const half = state.lw / 2; const dist = (px, py) => { let best = Infinity; for (let i = 0; i + 1 < path.length; i += 1) { const [x0, y0] = path[i], [x1, y1] = path[i + 1]; const dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len)); best = Math.min(best, Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t))); } return best; }; const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]); shape([Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half], (lx, ly) => dist(lx, ly) <= half + 0.35, () => parse(state.stroke)); },
  };
  paintParts(ctx, parts);
  return pixels;
}

const world = buildWorld();
let scene = null;
for (const entry of world) for (const s of entry.scenes) if (s.id === sceneId) scene = s;
const record = scene.records[Number(recordIndex)];
const a = draw(scene.parts);
const b = draw(scene.copyParts);
if (process.env.PROBE) {
  const [px, py] = process.env.PROBE.split(',').map(Number);
  const at = (img) => { const i = (Math.round(py) * PANEL.W + Math.round(px)) * 4; return [img[i], img[i + 1], img[i + 2]]; };
  console.log('orig', at(a), 'copy', at(b));
}
console.log(`record #${record.index} ${record.changeType}/${record.hideClass} ring ${record.x.toFixed(1)},${record.y.toFixed(1)} r${record.radius.toFixed(1)} target ${record.targets[0]}`);
const R = Math.ceil(record.radius);
for (let y = record.y - R; y <= record.y + R; y += 2) {
  let row = '';
  for (let x = record.x - R; x <= record.x + R; x += 2) {
    const inRing = (x - record.x) ** 2 + (y - record.y) ** 2 <= record.radius ** 2;
    const i = (Math.round(y) * PANEL.W + Math.round(x)) * 4;
    const diff = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    row += !inRing ? ' ' : diff > 24 ? '#' : diff > 0 ? '+' : '.';
  }
  console.log(row);
}
