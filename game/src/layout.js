// Builds every painted scene and the difference records over it.
// One scene description renders both panels: the left from `parts`, the right from
// `copyParts`, which is `parts` changed only at the recorded differences.
// No window here: Node imports it too (tools/validate.mjs).
import { CHANGE_TYPES, HIDE_CLASSES, SETS } from './catalog.js';

export const PANEL = { W: 478, H: 437 };
const HORIZON = 268;

// ---- colours, each with the name a record's sentence uses ----
const C = {
  sandLight: '#F2D49B',
  sand: '#E4B978',
  sandDeep: '#C98F4E',
  sandShade: '#A9713B',
  cream: '#F8EBCB',
  terracotta: '#C4602E',
  terracottaDark: '#8F3E22',
  paprika: '#C8452A',
  rust: '#B8452F',
  turquoise: '#2FA8A0',
  turquoiseLight: '#7BD6C9',
  turquoiseDeep: '#1D6F73',
  indigo: '#3A3F86',
  indigoDeep: '#232653',
  night: '#1C2140',
  gold: '#EFB83E',
  saffron: '#F0A32B',
  palm: '#2F7D52',
  palmDark: '#1F5638',
  white: '#FBF7EC',
  rock: '#B66A4A',
  rockDark: '#7E3F2C',
  ochre: '#C08A3E',
  sky: '#F6E3C4',
  skyTop: '#6FB9C4',
  shadow: 'rgba(84, 52, 30, 0.18)',
  waterDark: 'rgba(20, 82, 88, 0.45)',
  moon: '#EDE7D2',
};
const COLOUR_NAMES = new Map();
for (const [name, hex] of Object.entries(C)) {
  if (!hex.startsWith('rgba') && !COLOUR_NAMES.has(hex)) COLOUR_NAMES.set(hex, name.replace(/([A-Z])/g, ' $1').toLowerCase());
}
const SWAP_COLOURS = [C.terracotta, C.turquoise, C.indigo, C.gold, C.palm, C.paprika, C.cream, C.rust, C.turquoiseLight, C.saffron, C.indigoDeep, C.sandDeep];
const SKY_PAIRS = [
  ['#F8D9A8', '#8FD0CE'],
  ['#F3C9A0', '#7CC4C8'],
  ['#8FB6D8', '#F6D9AE'],
  ['#2E3566', '#C9855C'],
  ['#242A52', '#6FA8A6'],
  ['#37406F', '#B67A5C'],
];

function colourName(hex) {
  return COLOUR_NAMES.get(hex) ?? 'other hue';
}

function hexDistance(a, b) {
  const parse = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

function contrasting(fill) {
  if (!fill || fill.startsWith('rgba')) return C.gold;
  let best = SWAP_COLOURS[0];
  let bestDistance = -1;
  for (const candidate of SWAP_COLOURS) {
    if (candidate === fill) continue;
    const d = hexDistance(fill, candidate);
    if (d > bestDistance) {
      bestDistance = d;
      best = candidate;
    }
  }
  return best;
}

// ---- seeded random ----
function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function between(rand, lo, hi) {
  return lo + (hi - lo) * rand();
}

function pick(rand, list) {
  return list[Math.floor(rand() * list.length) % list.length];
}

// ---- op helpers ----
const E = (cx, cy, rx, ry, fill, rot) => (rot ? { k: 'ellipse', cx, cy, rx, ry, fill, rot } : { k: 'ellipse', cx, cy, rx, ry, fill });
const R = (x, y, w, h, fill, rx, rot) => {
  const op = { k: 'rect', x, y, w, h, fill };
  if (rx) op.rx = rx;
  if (rot) op.rot = rot;
  return op;
};
const G = (x, y, w, h, c0, c1, dir) => ({ k: 'grad', x, y, w, h, c0, c1, dir: dir ?? 'v' });
const P = (pts, fill, rot) => (rot ? { k: 'poly', pts, fill, rot } : { k: 'poly', pts, fill });
const L = (pts, stroke, width) => ({ k: 'line', pts, stroke, width });
const GLOW = (cx, cy, r, c0, c1) => ({ k: 'glow', cx, cy, r, c0, c1 });

// ---- scene assembly ----
function makeSink() {
  const parts = [];
  const add = (group, label, op) => {
    const part = { id: `p${parts.length}`, index: parts.length, group, label, op };
    parts.push(part);
    return part;
  };
  return { parts, add };
}

function sky(add, rand, theme) {
  const pair = theme.sky;
  add('mirage-edge', 'sky band', G(0, 0, PANEL.W, HORIZON + 40, pair[0], pair[1], 'v'));
  add('mirage-edge', 'sun halo', GLOW(theme.sun[0], theme.sun[1], 92, theme.sunGlow, 'rgba(255,255,255,0)'));
  add('mirage-edge', 'sun disc', E(theme.sun[0], theme.sun[1], 22, 22, theme.sunColour));
  if (theme.night) {
    for (let i = 0; i < 16; i += 1) {
      const x = between(rand, 6, PANEL.W - 6);
      const y = between(rand, 6, 180);
      add('mirage-edge', 'star', E(x, y, between(rand, 0.8, 1.8), between(rand, 0.8, 1.8), C.white));
    }
    add('mirage-edge', 'moon', E(PANEL.W - 78, 58, 20, 20, C.moon));
    add('mirage-edge', 'moon shade', E(PANEL.W - 71, 52, 17, 17, theme.sky[1]));
  }
  // far ridges, two layers, each a soft painted band
  add('mirage-edge', 'far ridge', P([[0, HORIZON + 8], [90, HORIZON - 42], [180, HORIZON - 6], [260, HORIZON - 34], [350, HORIZON + 2], [478, HORIZON - 26], [478, HORIZON + 40], [0, HORIZON + 40]], theme.farRidge));
  add('mirage-edge', 'near ridge', P([[0, HORIZON + 34], [120, HORIZON - 8], [220, HORIZON + 20], [330, HORIZON - 4], [478, HORIZON + 22], [478, HORIZON + 60], [0, HORIZON + 60]], theme.nearRidge));
}

function ground(add, theme) {
  add('sand-veil', 'ground plane', G(0, HORIZON + 16, PANEL.W, PANEL.H - HORIZON - 16, theme.ground[0], theme.ground[1], 'v'));
  // isometric ground diamonds: the floor is seen at an angle, never front-on
  add('sand-veil', 'ground diamond', P([[239, HORIZON + 60], [420, HORIZON + 130], [239, PANEL.H - 18], [58, HORIZON + 130]], theme.groundPatch));
  add('shadow-drift', 'floor shadow', E(239, HORIZON + 132, 190, 58, C.shadow));
}

function dune(add, x, y, w, h, fill, shade) {
  add('sand-veil', 'dune', E(x, y, w, h, fill));
  add('sand-veil', 'dune crest', P([[x - w, y], [x - w * 0.2, y - h], [x + w * 0.5, y - h * 0.2], [x + w, y]], shade));
}

function water(add, x, y, rx, ry, deep) {
  add('well-glint', 'pool shadow', E(x + 4, y + 6, rx + 6, ry + 5, C.shadow));
  add('well-glint', 'pool rim', E(x, y, rx + 5, ry + 4, C.sandShade));
  add('well-glint', 'pool', E(x, y, rx, ry, deep ? C.turquoiseDeep : C.turquoise));
  add('well-glint', 'pool light', E(x - rx * 0.25, y - ry * 0.25, rx * 0.55, ry * 0.45, C.turquoiseLight));
  add('well-glint', 'pool ripple', L([[x - rx * 0.6, y], [x - rx * 0.2, y - 3], [x + rx * 0.2, y], [x + rx * 0.55, y - 2]], 'rgba(255,255,255,0.55)', 2));
}

function palm(add, x, y, s, lean) {
  const topX = x + lean;
  add('shadow-drift', 'palm shadow', E(x + 6, y + 2, 18 * s, 5 * s, C.shadow));
  add('palm-cluster', 'palm trunk', L([[x, y], [x + lean * 0.4, y - 30 * s], [topX, y - 58 * s]], C.sandShade, 5 * s));
  add('palm-cluster', 'palm trunk band', L([[x + lean * 0.35, y - 26 * s], [x + lean * 0.5, y - 30 * s]], C.sandDeep, 2 * s));
  for (let i = 0; i < 5; i += 1) {
    const angle = -0.9 + i * 0.45;
    const len = (22 + (i % 2) * 8) * s;
    add('palm-cluster', 'palm frond', E(topX + Math.cos(angle) * len * 0.5, y - 58 * s + Math.sin(angle) * 8 * s, len * 0.6, 5 * s, i % 2 ? C.palm : C.palmDark, angle * 0.5));
  }
  add('palm-cluster', 'date bunch', E(topX + 4, y - 52 * s, 5 * s, 7 * s, C.saffron));
}

function tent(add, x, y, w, h, cloth, stripe, trim) {
  add('shadow-drift', 'tent shadow', E(x + w * 0.1, y + 4, w * 0.62, 8, C.shadow));
  add('pattern-weave', 'tent wall', P([[x - w / 2, y], [x + w / 2, y], [x + w * 0.36, y - h * 0.55], [x - w * 0.36, y - h * 0.55]], cloth));
  add('pattern-weave', 'tent roof', P([[x - w * 0.36, y - h * 0.55], [x + w * 0.36, y - h * 0.55], [x, y - h]], trim));
  add('pattern-weave', 'tent stripe', P([[x - w * 0.2, y], [x - w * 0.08, y], [x - w * 0.14, y - h * 0.55], [x - w * 0.26, y - h * 0.55]], stripe));
  add('pattern-weave', 'tent stripe', P([[x + w * 0.08, y], [x + w * 0.2, y], [x + w * 0.14, y - h * 0.55], [x + w * 0.02, y - h * 0.55]], stripe));
  add('pattern-weave', 'tent door', R(x - 7, y - h * 0.32, 14, h * 0.32, C.indigoDeep, 5));
  add('pattern-weave', 'tent pole', L([[x, y - h], [x, y - h - 14]], C.sandShade, 2));
  add('pattern-weave', 'tent pennant', P([[x, y - h - 14], [x + 16, y - h - 9], [x, y - h - 4]], stripe));
}

function camel(add, x, y, s, body, cloth, turned) {
  const face = turned ? 1 : -1;
  add('shadow-drift', 'camel shadow', E(x, y + 2, 30 * s, 6 * s, C.shadow));
  add('caravan-line', 'camel body', E(x, y - 12 * s, 21 * s, 11 * s, body));
  add('caravan-line', 'camel hump', E(x - 2 * s, y - 23 * s, 10 * s, 8 * s, body));
  add('caravan-line', 'camel hump cloth', E(x - 2 * s, y - 21 * s, 7 * s, 5 * s, cloth));
  add('caravan-line', 'camel neck', L([[x + face * 16 * s, y - 14 * s], [x + face * 22 * s, y - 30 * s]], body, 5 * s));
  add('caravan-line', 'camel head', E(x + face * 24 * s, y - 32 * s, 6 * s, 4 * s, body));
  add('caravan-line', 'camel ear', E(x + face * 26 * s, y - 36 * s, 2 * s, 3 * s, body));
  for (let i = 0; i < 4; i += 1) {
    const lx = x - 14 * s + i * 9 * s;
    add('caravan-line', 'camel leg', L([[lx, y - 4 * s], [lx + (i % 2 ? 2 : -2), y + 6 * s]], body, 3 * s));
  }
  add('caravan-line', 'camel tassel', E(x + face * 18 * s, y - 20 * s, 2.5 * s, 3.5 * s, C.gold));
}

function lantern(add, x, y, s, lit) {
  if (lit) add('lantern-glow', 'lantern halo', GLOW(x, y, 26 * s, 'rgba(255, 200, 92, 0.5)', 'rgba(255, 200, 92, 0)'));
  add('lantern-glow', 'lantern cord', L([[x, y - 22 * s], [x, y - 10 * s]], C.sandShade, 1.5));
  add('lantern-glow', 'lantern body', P([[x - 6 * s, y - 10 * s], [x + 6 * s, y - 10 * s], [x + 8 * s, y + 2 * s], [x, y + 8 * s], [x - 8 * s, y + 2 * s]], lit ? C.gold : C.sandDeep));
  add('lantern-glow', 'lantern core', E(x, y - 2 * s, 3 * s, 4 * s, lit ? C.cream : C.sandShade));
  add('lantern-glow', 'lantern finial', E(x, y + 9 * s, 2 * s, 2.5 * s, C.terracottaDark));
}

function jar(add, x, y, s, fill) {
  add('sand-veil', 'jar', E(x, y, 7 * s, 9 * s, fill));
  add('sand-veil', 'jar neck', R(x - 3 * s, y - 12 * s, 6 * s, 5 * s, fill, 2));
  add('sand-veil', 'jar mouth', E(x, y - 13 * s, 4 * s, 2 * s, C.sandShade));
}

function basket(add, x, y, s, fill) {
  add('pattern-weave', 'basket', P([[x - 12 * s, y - 8 * s], [x + 12 * s, y - 8 * s], [x + 8 * s, y + 4 * s], [x - 8 * s, y + 4 * s]], fill));
  add('pattern-weave', 'basket rim', E(x, y - 8 * s, 12 * s, 3 * s, C.sandShade));
  add('pattern-weave', 'basket weave', L([[x - 9 * s, y - 4 * s], [x + 9 * s, y - 4 * s]], C.sandShade, 1.5));
  add('pattern-weave', 'basket handle', L([[x - 7 * s, y - 9 * s], [x, y - 16 * s], [x + 7 * s, y - 9 * s]], C.sandShade, 2));
}

function bird(add, x, y, s, fill) {
  add('mirage-edge', 'bird wing', L([[x - 8 * s, y], [x - 2 * s, y - 5 * s], [x + 2 * s, y]], fill, 2 * s));
  add('mirage-edge', 'bird wing', L([[x + 2 * s, y], [x + 7 * s, y - 4 * s], [x + 12 * s, y + 1 * s]], fill, 2 * s));
}

function rock(add, x, y, s, fill, shade) {
  add('shadow-drift', 'rock shadow', E(x + 4, y + 2, 20 * s, 5 * s, C.shadow));
  add('sand-veil', 'rock', P([[x - 20 * s, y], [x - 10 * s, y - 16 * s], [x + 6 * s, y - 20 * s], [x + 20 * s, y - 6 * s], [x + 14 * s, y]], fill));
  add('sand-veil', 'rock face', P([[x - 20 * s, y], [x - 10 * s, y - 16 * s], [x - 4 * s, y]], shade));
  add('sand-veil', 'rock cap', E(x - 2 * s, y - 18 * s, 9 * s, 4 * s, shade));
}

function flagPole(add, x, y, h, cloth) {
  add('pattern-weave', 'flag pole', L([[x, y], [x, y - h]], C.sandShade, 2.5));
  add('pattern-weave', 'flag', P([[x, y - h], [x + 26, y - h + 8], [x + 12, y - h + 14], [x, y - h + 8]], cloth));
  add('pattern-weave', 'flag tail', P([[x + 14, y - h + 12], [x + 30, y - h + 19], [x + 16, y - h + 22]], C.gold));
}

function arch(add, x, y, w, h, fill, shade) {
  add('sand-veil', 'arch pier', R(x - w / 2, y - h, w * 0.22, h, fill));
  add('sand-veil', 'arch pier', R(x + w / 2 - w * 0.22, y - h, w * 0.22, h, fill));
  add('sand-veil', 'arch crown', E(x, y - h + 2, w / 2, h * 0.22, fill));
  add('sand-veil', 'arch shadow', E(x, y - h + 6, w * 0.3, h * 0.14, shade));
}

function falcon(add, x, y, s, fill) {
  add('mirage-edge', 'falcon body', E(x, y, 6 * s, 8 * s, fill));
  add('mirage-edge', 'falcon head', E(x + 4 * s, y - 9 * s, 3.5 * s, 3.5 * s, fill));
  add('mirage-edge', 'falcon wing', P([[x - 2 * s, y - 4 * s], [x - 12 * s, y + 2 * s], [x - 4 * s, y + 6 * s]], C.sandShade));
  add('mirage-edge', 'falcon tail', P([[x - 4 * s, y + 6 * s], [x - 10 * s, y + 14 * s], [x - 1 * s, y + 9 * s]], C.sandDeep));
  add('mirage-edge', 'falcon perch', L([[x - 10 * s, y + 10 * s], [x + 8 * s, y + 10 * s]], C.sandShade, 2.5));
}

function rug(add, x, y, w, h, fill, trim) {
  add('pattern-weave', 'rug', P([[x - w / 2, y], [x + w / 2, y], [x + w / 2 - 10, y + h], [x - w / 2 + 10, y + h]], fill));
  add('pattern-weave', 'rug border', L([[x - w / 2 + 5, y + 4], [x + w / 2 - 5, y + 4], [x + w / 2 - 12, y + h - 4], [x - w / 2 + 12, y + h - 4]], trim, 2));
  add('pattern-weave', 'rug diamond', P([[x, y + h * 0.3], [x + 10, y + h * 0.55], [x, y + h * 0.85], [x - 10, y + h * 0.55]], trim));
}

function boat(add, x, y, s, hull, sail) {
  add('well-glint', 'boat shadow', E(x, y + 3 * s, 26 * s, 4 * s, C.waterDark));
  add('well-glint', 'boat hull', P([[x - 26 * s, y - 6 * s], [x + 26 * s, y - 6 * s], [x + 16 * s, y + 5 * s], [x - 16 * s, y + 5 * s]], hull));
  add('well-glint', 'boat mast', L([[x, y - 8 * s], [x, y - 40 * s]], C.sandShade, 2));
  add('well-glint', 'boat sail', P([[x + 1, y - 38 * s], [x + 18 * s, y - 14 * s], [x + 1, y - 10 * s]], sail));
}

function well(add, x, y, s) {
  add('shadow-drift', 'well shadow', E(x, y + 4, 26 * s, 7 * s, C.shadow));
  add('well-glint', 'well curb', E(x, y, 24 * s, 10 * s, C.sandShade));
  add('well-glint', 'well mouth', E(x, y - 2, 17 * s, 6 * s, C.indigoDeep));
  add('well-glint', 'well water', E(x, y - 2, 12 * s, 4 * s, C.turquoise));
  add('well-glint', 'well post', L([[x - 18 * s, y - 2], [x - 18 * s, y - 30 * s]], C.sandDeep, 3));
  add('well-glint', 'well post', L([[x + 18 * s, y - 2], [x + 18 * s, y - 30 * s]], C.sandDeep, 3));
  add('well-glint', 'well beam', L([[x - 20 * s, y - 30 * s], [x + 20 * s, y - 30 * s]], C.sandShade, 3));
  add('well-glint', 'well rope', L([[x, y - 30 * s], [x, y - 10 * s]], C.cream, 1.5));
  add('well-glint', 'well bucket', P([[x - 5 * s, y - 10 * s], [x + 5 * s, y - 10 * s], [x + 4 * s, y - 2 * s], [x - 4 * s, y - 2 * s]], C.terracotta));
}

function spiceMound(add, x, y, s, fill) {
  add('pattern-weave', 'spice bowl', E(x, y, 16 * s, 6 * s, C.cream));
  add('pattern-weave', 'spice mound', E(x, y - 4 * s, 13 * s, 8 * s, fill));
  add('pattern-weave', 'spice peak', E(x - 2 * s, y - 8 * s, 6 * s, 4 * s, C.saffron));
}

function scale(add, x, y, s) {
  add('pattern-weave', 'scale stand', L([[x, y], [x, y - 26 * s]], C.sandShade, 3));
  add('pattern-weave', 'scale beam', L([[x - 18 * s, y - 24 * s], [x + 18 * s, y - 22 * s]], C.gold, 3));
  add('pattern-weave', 'scale pan', E(x - 18 * s, y - 16 * s, 7 * s, 3 * s, C.ochre));
  add('pattern-weave', 'scale pan', E(x + 18 * s, y - 14 * s, 7 * s, 3 * s, C.ochre));
  add('pattern-weave', 'scale weight', E(x + 18 * s, y - 17 * s, 3 * s, 3 * s, C.indigoDeep));
  add('pattern-weave', 'scale base', E(x, y, 8 * s, 3 * s, C.sandDeep));
}

function cactus(add, x, y, s) {
  add('shadow-drift', 'cactus shadow', E(x + 5, y + 2, 12 * s, 3 * s, C.shadow));
  add('palm-cluster', 'cactus trunk', R(x - 4 * s, y - 32 * s, 8 * s, 32 * s, C.palm, 4 * s));
  add('palm-cluster', 'cactus arm', R(x - 14 * s, y - 22 * s, 10 * s, 6 * s, C.palmDark, 3 * s));
  add('palm-cluster', 'cactus arm up', R(x - 14 * s, y - 30 * s, 6 * s, 10 * s, C.palmDark, 3 * s));
  add('palm-cluster', 'cactus flower', E(x, y - 34 * s, 3 * s, 3 * s, C.paprika));
}

function tower(add, x, y, w, h, fill, shade, roof) {
  add('shadow-drift', 'tower shadow', E(x + 10, y + 3, w * 0.7, 8, C.shadow));
  add('sand-veil', 'tower wall', R(x - w / 2, y - h, w, h, fill));
  add('sand-veil', 'tower shade', R(x + w / 2 - 10, y - h, 10, h, shade));
  add('pattern-weave', 'tower band', R(x - w / 2, y - h * 0.6, w, 6, C.terracotta));
  add('pattern-weave', 'tower window', R(x - 6, y - h * 0.78, 12, 14, C.indigoDeep, 6));
  add('pattern-weave', 'tower roof', P([[x - w / 2 - 6, y - h], [x + w / 2 + 6, y - h], [x, y - h - 18]], roof));
}

function spillway(add, x, y, w, h, fill) {
  add('sand-veil', 'spillway wall', P([[x - w / 2, y], [x + w / 2, y], [x + w / 2 - 14, y - h], [x - w / 2 + 14, y - h]], fill));
  add('well-glint', 'spillway water', P([[x - w / 2 + 8, y - 4], [x + w / 2 - 8, y - 4], [x + w / 2 - 20, y - h + 6], [x - w / 2 + 20, y - h + 6]], C.turquoiseLight));
  for (let i = 0; i < 3; i += 1) {
    add('well-glint', 'fall', L([[x - 10 + i * 10, y - h + 10], [x - 12 + i * 10, y - 2]], C.turquoise, 2));
  }
}

// ---- the ten set archetypes, each drawn in three variants ----
const ARCHETYPES = {
  'dawn-camp': (add, rand, v, theme) => {
    water(add, 150 - v * 40, 330, 84, 22, v === 2);
    tent(add, 300 + v * 30, 322, 96, 70, C.cream, C.terracotta, C.rust);
    tent(add, 196 + v * 36, 300, 76, 56, C.sand, C.indigo, C.terracotta);
    tent(add, 120 + v * 66, 348, 64, 44, C.cream, C.turquoise, C.sandDeep);
    palm(add, 62 + v * 12, 352, 0.9, 12);
    palm(add, 392 - v * 18, 358, 1, -10);
    for (let i = 0; i < 3; i += 1) camel(add, 250 + i * 58 - v * 20, 372 + (i % 2) * 10, 0.8, C.sandDeep, i % 2 ? C.indigo : C.terracotta, i === 1);
    add('lantern-glow', 'fire halo', GLOW(210 + v * 20, 380, 34, 'rgba(255, 176, 64, 0.55)', 'rgba(255, 176, 64, 0)'));
    add('lantern-glow', 'camp flame', P([[200 + v * 20, 388], [210 + v * 20, 360], [220 + v * 20, 388]], C.saffron));
    for (let i = 0; i < 4; i += 1) jar(add, 168 + i * 15, 396 + (i % 2) * 6, 0.9, i % 2 ? C.terracotta : C.ochre);
    rug(add, 330 + v * 10, 392, 54, 12, C.paprika, C.cream);
    lantern(add, 250 - v * 10, 286, 0.8, v !== 2);
    if (v === 2) {
      for (let i = 0; i < 5; i += 1) add('pattern-weave', 'pen rail', L([[120 + i * 30, 410], [120 + i * 30, 386]], C.sandDeep, 3));
    }
  },
  'dune-crossing': (add, rand, v, theme) => {
    dune(add, 120 + v * 24, 300, 150, 46, C.sandLight, C.sand);
    dune(add, 340 - v * 30, 320, 170, 54, C.sand, C.sandDeep);
    dune(add, 220, 372, 210, 40, C.sandDeep, C.sandShade);
    for (let i = 0; i < 4; i += 1) camel(add, 90 + i * 82 + v * 12, 286 + i * 6, 0.75, i % 2 ? C.sandShade : C.sandDeep, [C.indigo, C.terracotta, C.turquoise, C.gold][i], i % 2 === 0);
    add('caravan-line', 'caravan rope', L([[70, 282], [150, 272], [240, 282], [330, 270], [410, 280]], C.terracottaDark, 2));
    if (v === 1) {
      for (let i = 0; i < 3; i += 1) add('caravan-line', 'ridge rope post', L([[130 + i * 90, 300], [130 + i * 90, 260]], C.sandDeep, 3));
    }
    if (v === 2) {
      tent(add, 150, 360, 92, 64, C.cream, C.rust, C.terracotta);
      scale(add, 270, 380, 0.9);
      for (let i = 0; i < 3; i += 1) add('pattern-weave', 'saddle', E(340 + i * 34, 374 + i * 4, 16, 8, i % 2 ? C.terracotta : C.indigo));
      add('pattern-weave', 'rope coil', E(120, 392, 14, 6, C.sandDeep));
      add('pattern-weave', 'rope coil top', E(120, 388, 11, 5, C.sandShade));
    }
    cactus(add, 420 - v * 20, 350, 0.9);
    bird(add, 330 + v * 20, 120, 1.1, C.terracottaDark);
    bird(add, 372 + v * 10, 102, 0.8, C.terracottaDark);
  },
  'palm-well': (add, rand, v, theme) => {
    palm(add, 56 + v * 8, 344, 1.05, 14);
    palm(add, 116 + v * 6, 330, 0.85, -8);
    palm(add, 420 - v * 14, 350, 1.1, -16);
    well(add, 250 - v * 30, 360, 1);
    tent(add, 350 + v * 10, 330, 88, 60, C.cream, C.terracotta, C.rust);
    for (let i = 0; i < 4; i += 1) basket(add, 150 + i * 26, 392 + (i % 2) * 8, 0.8, i % 2 ? C.saffron : C.terracotta);
    for (let i = 0; i < 3; i += 1) jar(add, 320 + i * 22, 388, 1, i % 2 ? C.ochre : C.turquoise);
    if (v === 0) {
      rug(add, 180, 410, 60, 14, C.indigo, C.gold);
      camel(add, 400, 400, 0.7, C.sandDeep, C.paprika, false);
    }
    if (v === 1) {
      for (let i = 0; i < 4; i += 1) add('pattern-weave', 'date sack', E(90 + i * 26, 402, 12, 10, i % 2 ? C.terracotta : C.saffron));
    }
    if (v === 2) {
      tent(add, 120, 380, 70, 46, C.sand, C.indigo, C.terracotta);
      for (let i = 0; i < 5; i += 1) add('pattern-weave', 'date tray', E(300 + i * 24, 410, 9, 4, C.ochre));
    }
  },
  'salt-mirage': (add, rand, v, theme) => {
    add('mirage-edge', 'far mirage', P([[20, 262], [120, 240], [220, 258], [320, 236], [460, 256], [460, 272], [20, 272]], 'rgba(255,255,255,0.35)'));
    add('mirage-edge', 'mirage shape', P([[80, 258], [140, 232], [200, 258]], 'rgba(123, 214, 201, 0.35)'));
    add('mirage-edge', 'mirage tent', P([[250, 258], [282, 226], [314, 258]], 'rgba(196, 96, 46, 0.28)'));
    add('sand-veil', 'flat band', G(0, 300, 478, 60, '#FBF7EC', '#EFE2C4', 'v'));
    add('sand-veil', 'flat band', G(0, 350, 478, 90, '#F6EBD2', '#E9D6B0', 'v'));
    water(add, 140 + v * 26, 356, 70, 20, false);
    add('well-glint', 'salt crust', E(140 + v * 26, 356, 78, 25, 'rgba(255,255,255,0.45)'));
    for (let i = 0; i < 3; i += 1) flagPole(add, 300 + i * 40 - v * 16, 350 + i * 4, 70, [C.paprika, C.turquoise, C.indigo][i]);
    tent(add, 380 - v * 20, 330, 76, 54, C.cream, C.paprika, C.terracotta);
    for (let i = 0; i < 3; i += 1) basket(add, 190 + i * 28, 404, 0.75, i % 2 ? C.turquoise : C.saffron);
    add('mirage-edge', 'heat line', L([[40, 318], [140, 314], [240, 320], [340, 312], [440, 318]], 'rgba(255,255,255,0.5)', 2));
    for (let i = 0; i < 6; i += 1) add('sand-veil', 'salt shard', P([[60 + i * 62, 420], [70 + i * 62, 404], [80 + i * 62, 420]], 'rgba(255,255,255,0.7)'));
    for (let i = 0; i < 5; i += 1) add('shadow-drift', 'post shadow', E(120 + i * 58, 392 + (i % 2) * 6, 9, 3, 'rgba(84, 52, 30, 0.16)'));
    for (let i = 0; i < 4; i += 1) add('well-glint', 'brine glint', E(90 + i * 90, 340 + (i % 3) * 8, 7, 3, 'rgba(255,255,255,0.6)'));
    for (let i = 0; i < 5; i += 1) add('sand-veil', 'salt cone', P([[50 + i * 92, 420], [62 + i * 92, 392], [74 + i * 92, 420]], '#FBF7EC'));
    for (let i = 0; i < 4; i += 1) add('sand-veil', 'dry reed', L([[210 + i * 28, 330], [214 + i * 28, 316]], '#8A7A4A', 2));
    if (v === 1) {
      water(add, 320, 380, 54, 14, true);
      add('well-glint', 'brine ring', E(320, 380, 60, 18, 'rgba(255,255,255,0.4)'));
    }
    if (v === 2) {
      for (let i = 0; i < 4; i += 1) add('pattern-weave', 'booth post', L([[100 + i * 46, 408], [100 + i * 46, 372]], C.sandDeep, 3));
      add('pattern-weave', 'booth cloth', P([[80, 376], [270, 376], [250, 396], [100, 396]], C.paprika));
    }
  },
  'canyon-rest': (add, rand, v, theme) => {
    add('sand-veil', 'canyon wall', P([[0, 240], [90, 196], [150, 250], [120, 420], [0, 437]], C.rock));
    add('sand-veil', 'canyon wall shade', P([[0, 240], [60, 214], [96, 260], [70, 437], [0, 437]], C.rockDark));
    add('sand-veil', 'canyon wall', P([[478, 220], [392, 190], [340, 244], [360, 420], [478, 437]], C.rock));
    add('sand-veil', 'canyon wall shade', P([[478, 220], [420, 206], [380, 258], [404, 437], [478, 437]], C.rockDark));
    arch(add, 239, 292, 150, 120, C.cream, C.sandDeep);
    tent(add, 130 + v * 14, 368, 84, 58, C.cream, C.terracotta, C.rust);
    tent(add, 356 - v * 12, 372, 72, 52, C.sand, C.indigo, C.terracotta);
    water(add, 239, 388, 46, 12, false);
    camel(add, 180, 412, 0.7, C.sandDeep, C.turquoise, true);
    camel(add, 300, 414, 0.7, C.sandDeep, C.paprika, false);
    for (let i = 0; i < 4; i += 1) jar(add, 60 + i * 18, 400, 0.9, i % 2 ? C.ochre : C.terracotta);
    if (v === 1) {
      tower(add, 239, 250, 34, 54, C.cream, C.sandDeep, C.terracotta);
      add('well-glint', 'water clock bowl', E(239, 300, 12, 4, C.turquoise));
    }
    if (v === 2) {
      arch(add, 120, 300, 80, 90, C.cream, C.sandDeep);
      arch(add, 360, 300, 80, 90, C.cream, C.sandDeep);
      for (let i = 0; i < 3; i += 1) add('lantern-glow', 'gate lamp', GLOW(120 + i * 120, 236, 14, 'rgba(255, 200, 92, 0.5)', 'rgba(255, 200, 92, 0)'));
    }
  },
  'lantern-wells': (add, rand, v, theme) => {
    water(add, 160 + v * 30, 350, 80, 20, true);
    water(add, 420 - v * 20, 400, 50, 12, true);
    well(add, 250 - v * 20, 360, 0.9);
    palm(add, 60 + v * 10, 350, 0.95, 10);
    palm(add, 430 - v * 10, 356, 0.9, -12);
    for (let i = 0; i < 4; i += 1) lantern(add, 100 + i * 92 - v * 10, 250 + (i % 2) * 18, 0.9, true);
    add('lantern-glow', 'rope', L([[70, 240], [170, 258], [270, 242], [370, 258], [450, 244]], C.sandShade, 1.5));
    tent(add, 330 + v * 20, 330, 80, 56, C.indigo, C.gold, C.terracotta);
    if (v === 1) {
      boat(add, 200, 388, 0.9, C.terracotta, C.cream);
      add('lantern-glow', 'ferry rope', L([[80, 300], [220, 340], [380, 306]], C.cream, 1.5));
    }
    if (v === 2) {
      for (let i = 0; i < 3; i += 1) lantern(add, 140 + i * 60, 396, 0.8, true);
      for (let i = 0; i < 3; i += 1) jar(add, 300 + i * 20, 408, 0.9, i % 2 ? C.turquoise : C.ochre);
    }
    for (let i = 0; i < 4; i += 1) basket(add, 120 + i * 26, 416, 0.7, i % 2 ? C.terracotta : C.saffron);
  },
  aqueduct: (add, rand, v, theme) => {
    add('sand-veil', 'aqueduct wall', R(20, 250, 438, 46, C.ochre));
    add('sand-veil', 'aqueduct shade', R(20, 280, 438, 16, C.sandDeep));
    for (let i = 0; i < 5; i += 1) arch(add, 70 + i * 84, 296, 58, 40, C.ochre, C.sandDeep);
    add('well-glint', 'channel', R(20, 246, 438, 8, C.turquoise));
    add('well-glint', 'channel light', R(20, 246, 438, 3, C.turquoiseLight));
    for (let i = 0; i < 3; i += 1) spillway(add, 120 + i * 120 - v * 20, 340, 30, 70, C.cream);
    water(add, 239, 392, 90, 18, false);
    tent(add, 400 - v * 20, 360, 72, 50, C.cream, C.terracotta, C.rust);
    if (v === 1) {
      for (let i = 0; i < 4; i += 1) add('sand-veil', 'water step', R(150 + i * 40, 400 + i * 6, 90, 8, i % 2 ? C.sand : C.cream));
    }
    if (v === 2) {
      for (let i = 0; i < 4; i += 1) add('well-glint', 'cistern ledge', E(120 + i * 70, 360 + (i % 2) * 12, 28, 8, C.turquoiseDeep));
    }
    cactus(add, 60, 416, 0.8);
    bird(add, 380, 120, 1, C.rust);
  },
  'spice-tents': (add, rand, v, theme) => {
    tent(add, 130 + v * 10, 340, 100, 70, C.paprika, C.gold, C.terracotta);
    tent(add, 300 - v * 8, 320, 90, 62, C.cream, C.paprika, C.rust);
    tent(add, 400, 360, 70, 48, C.indigo, C.saffron, C.terracotta);
    for (let i = 0; i < 4; i += 1) spiceMound(add, 110 + i * 32, 396, 0.9, [C.saffron, C.paprika, C.gold, C.terracotta][i]);
    scale(add, 250 + v * 20, 384, 1);
    for (let i = 0; i < 4; i += 1) basket(add, 330 + i * 30, 410, 0.8, i % 2 ? C.saffron : C.paprika);
    if (v === 1) {
      for (let i = 0; i < 3; i += 1) spiceMound(add, 180 + i * 50, 420, 1.1, [C.paprika, C.gold, C.saffron][i]);
    }
    if (v === 2) {
      for (let i = 0; i < 3; i += 1) {
        add('well-glint', 'dye vat', E(150 + i * 70, 404, 26, 10, C.indigo));
        add('well-glint', 'dye vat rim', E(150 + i * 70, 400, 26, 8, C.indigoDeep));
      }
      for (let i = 0; i < 4; i += 1) add('pattern-weave', 'hanging cloth', R(230 + i * 30, 300, 16, 60, i % 2 ? C.indigo : C.turquoise));
    }
    flagPole(add, 60 + v * 10, 360, 80, C.turquoise);
    lantern(add, 350, 280, 0.8, false);
  },
  'falcon-roost': (add, rand, v, theme) => {
    add('sand-veil', 'cliff', P([[0, 437], [0, 200], [90, 170], [170, 240], [150, 437]], C.ochre));
    add('sand-veil', 'cliff shade', P([[0, 437], [0, 200], [50, 190], [80, 260], [60, 437]], C.sandDeep));
    add('sand-veil', 'cliff', P([[478, 437], [478, 190], [400, 160], [320, 230], [340, 437]], C.ochre));
    add('sand-veil', 'cliff shade', P([[478, 437], [478, 190], [440, 196], [404, 260], [420, 437]], C.sandDeep));
    for (let i = 0; i < 3; i += 1) add('shadow-drift', 'ledge', R(120 + i * 96, 300 + (i % 2) * 26, 70, 9, C.sandDeep));
    falcon(add, 150 + v * 12, 280, 1, C.sandDeep);
    falcon(add, 340 - v * 10, 306, 0.9, C.rust);
    falcon(add, 250, 246 + v * 8, 0.8, C.indigo);
    bird(add, 300, 140, 1.2, C.rust);
    bird(add, 350, 120, 0.9, C.rust);
    // rope walk and hanging bells: more small shapes for the eye to compare
    for (let i = 0; i < 6; i += 1) add('pattern-weave', 'rope walk plank', R(110 + i * 46, 214 + (i % 2) * 4, 30, 6, C.sandDeep));
    for (let i = 0; i < 4; i += 1) {
      add('lantern-glow', 'roost bell', E(150 + i * 64, 232, 5, 7, C.gold));
      add('pattern-weave', 'bell cord', L([[150 + i * 64, 220], [150 + i * 64, 226]], C.sandDeep, 1.5));
    }
    for (let i = 0; i < 5; i += 1) add('mirage-edge', 'heat ripple', E(70 + i * 88, 120 + (i % 3) * 22, 26, 5, 'rgba(255, 236, 198, 0.35)'));
    for (let i = 0; i < 4; i += 1) add('sand-veil', 'roost post', R(120 + i * 84, 340, 8, 60, C.sandDeep, 2));
    for (let i = 0; i < 3; i += 1) add('pattern-weave', 'feather pennant', P([[150 + i * 110, 332], [176 + i * 110, 340], [150 + i * 110, 348]], C.turquoise));
    if (v === 2) {
      for (let i = 0; i < 3; i += 1) {
        add('pattern-weave', 'cage', R(140 + i * 80, 380, 46, 50, 'rgba(0,0,0,0)', 6));
        add('pattern-weave', 'cage bar', L([[140 + i * 80, 382], [140 + i * 80, 428]], C.sandDeep, 2));
      }
      tent(add, 250, 420, 80, 50, C.cream, C.rust, C.terracotta);
    }
    if (v === 1) {
      add('shadow-drift', 'nest', E(246, 262, 24, 8, C.sandShade));
      for (let i = 0; i < 3; i += 1) add('mirage-edge', 'egg', E(236 + i * 11, 258, 5, 6, C.cream));
    }
  },
  'moon-reservoir': (add, rand, v, theme) => {
    add('well-glint', 'reservoir', E(239, 350 - v * 6, 190, 52, C.turquoiseDeep));
    add('well-glint', 'reservoir light', E(190, 336 - v * 6, 120, 30, C.turquoise));
    add('well-glint', 'moon path', E(330, 344 - v * 6, 34, 22, 'rgba(237, 231, 210, 0.55)'));
    add('well-glint', 'moon path light', E(330, 340 - v * 6, 20, 12, 'rgba(237, 231, 210, 0.8)'));
    add('sand-veil', 'reservoir rim', P([[40, 356], [239, 300], [438, 356], [239, 410]], C.sandDeep));
    add('sand-veil', 'reservoir rim front', P([[40, 356], [239, 410], [438, 356], [239, 438]], C.sand));
    for (let i = 0; i < 4; i += 1) lantern(add, 70 + i * 110, 300 + (i % 2) * 14, 0.85, true);
    tower(add, 400, 320, 40, 70, C.sand, C.sandDeep, C.indigo);
    palm(add, 60, 360, 0.9, 10);
    palm(add, 440, 366, 0.8, -8);
    for (let i = 0; i < 5; i += 1) add('well-glint', 'bank stone', E(80 + i * 80, 418, 16, 7, C.sandDeep));
    for (let i = 0; i < 4; i += 1) add('pattern-weave', 'tile', R(104 + i * 30, 400, 18, 12, C.turquoiseDeep));
    for (let i = 0; i < 4; i += 1) add('mirage-edge', 'reed', L([[150 + i * 60, 396], [154 + i * 60, 380]], C.indigoDeep, 2.5));
    for (let i = 0; i < 3; i += 1) add('sand-veil', 'moon gate', R(180 + i * 60, 250, 26, 54, C.sandDeep, 3));
    for (let i = 0; i < 3; i += 1) add('shadow-drift', 'bank shade', E(120 + i * 110, 430, 34, 6, 'rgba(35, 38, 83, 0.22)'));
    if (v === 1) {
      spillway(add, 239, 380, 60, 80, C.sandDeep);
      for (let i = 0; i < 3; i += 1) lantern(add, 170 + i * 70, 400, 0.7, true);
    }
    if (v === 2) {
      tower(add, 120, 360, 44, 90, C.sand, C.sandDeep, C.terracotta);
      camel(add, 300, 420, 0.7, C.sandDeep, C.indigo, true);
      boat(add, 239, 392, 0.7, C.indigoDeep, C.cream);
    }
    bird(add, 120, 120, 1, C.indigoDeep);
  },
};

// ---- themes: sky, sun and ground colours per set ----
function themeFor(setIndex, rand) {
  const night = SETS[setIndex].id === 'lantern-wells' || SETS[setIndex].id === 'moon-reservoir';
  const pair = SKY_PAIRS[(setIndex * 2 + 1) % SKY_PAIRS.length];
  const dayPair = night ? SKY_PAIRS[3 + (setIndex % 3)] : pair;
  return {
    sky: dayPair,
    sun: night ? [420, 70] : [between(rand, 90, 380), between(rand, 60, 120)],
    sunColour: night ? C.moon : '#FFF4D6',
    sunGlow: night ? 'rgba(237, 231, 210, 0.35)' : 'rgba(255, 236, 180, 0.55)',
    night,
    farRidge: night ? '#2A3057' : '#D6A56C',
    nearRidge: night ? '#333B66' : '#C98F4E',
    ground: night ? ['#7E6A4E', '#4E4230'] : ['#E9C188', '#C98F4E'],
    groundPatch: night ? 'rgba(35, 38, 83, 0.35)' : 'rgba(255, 236, 198, 0.5)',
  };
}

// ---- build one scene's parts ----
function buildParts(set, setIndex, sceneIndex) {
  const rand = rng(7919 * (setIndex + 1) + 101 * (sceneIndex + 1));
  const { parts, add } = makeSink();
  const theme = themeFor(setIndex, rand);
  sky(add, rand, theme);
  ground(add, theme);
  ARCHETYPES[set.id](add, rand, sceneIndex, theme);
  // foreground scatter: small tufts and pebbles that fill the floor
  for (let i = 0; i < 12; i += 1) {
    const x = between(rand, 20, PANEL.W - 20);
    const y = between(rand, HORIZON + 90, PANEL.H - 24);
    add('sand-veil', 'grass tuft', L([[x, y], [x - 3, y - 8], [x, y - 12], [x + 3, y - 8]], theme.night ? '#6E7A55' : C.palmDark, 1.6));
    add('sand-veil', 'pebble', E(x + 8, y + 3, 3, 1.6, C.sandShade));
  }
  // middleground scatter: stones and shadows that give the eye more to compare
  for (let i = 0; i < 10; i += 1) {
    const x = between(rand, 24, PANEL.W - 24);
    const y = between(rand, HORIZON + 24, HORIZON + 96);
    add('shadow-drift', 'drift shadow', E(x, y + 4, between(rand, 6, 11), between(rand, 2, 3.5), 'rgba(84, 52, 30, 0.18)'));
    add('sand-veil', 'flat stone', E(x + 10, y, between(rand, 4, 7), between(rand, 2, 3), theme.night ? '#5B5470' : C.sandShade));
  }
  return parts;
}

// ---- differences ----
const GROUP_HIDE = {
  'sand-veil': 'sand-veil',
  'shadow-drift': 'shadow-drift',
  'caravan-line': 'caravan-line',
  'pattern-weave': 'pattern-weave',
  'well-glint': 'well-glint',
  'palm-cluster': 'palm-cluster',
  'lantern-glow': 'lantern-glow',
  'mirage-edge': 'mirage-edge',
};
const HIDE_TYPES = {
  'sand-veil': ['colour', 'size', 'moved', 'gone'],
  'shadow-drift': ['moved', 'gone', 'colour'],
  'caravan-line': ['turned', 'colour', 'gone', 'extra', 'swap'],
  'pattern-weave': ['colour', 'turned', 'size', 'swap'],
  'well-glint': ['moved', 'colour', 'size', 'gone'],
  'palm-cluster': ['turned', 'size', 'gone', 'colour'],
  'lantern-glow': ['gone', 'colour', 'size', 'extra'],
  'mirage-edge': ['moved', 'gone', 'size', 'colour', 'turned'],
};

const clone = (value) => JSON.parse(JSON.stringify(value));

function scaleOp(op, factor) {
  const out = clone(op);
  switch (out.k) {
    case 'rect':
    case 'grad': {
      // grow or shrink from the top-left corner, so the part stays where the ring looks
      out.w = Math.max(2, out.w * factor);
      out.h = Math.max(2, out.h * factor);
      break;
    }
    case 'ellipse':
      out.rx = Math.max(0.8, out.rx * factor);
      out.ry = Math.max(0.8, out.ry * factor);
      out.fill = out.fill ?? C.sand;
      break;
    case 'glow':
      out.r = Math.max(4, out.r * factor);
      out.c0 = out.c0 ?? 'rgba(255, 220, 130, 0.5)';
      out.c1 = out.c1 ?? 'rgba(255, 220, 130, 0)';
      break;
    case 'poly':
      {
        const xs = out.pts.map((p) => p[0]);
        const ys = out.pts.map((p) => p[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        out.pts = out.pts.map(([x, y]) => [cx + (x - cx) * factor, cy + (y - cy) * factor]);
      }
      break;
    case 'line': {
      // a line also grows in length, so the change shows even when the width is already wide
      const mx = (out.pts[0][0] + out.pts[1][0]) / 2;
      const my = (out.pts[0][1] + out.pts[1][1]) / 2;
      out.pts = out.pts.map(([x, y]) => [mx + (x - mx) * factor, my + (y - my) * factor]);
      out.width = Math.max(1, (out.width ?? 2) * factor);
      out.stroke = out.stroke ?? C.ink;
      break;
    }
    default:
      break;
  }
  return out;
}

function moveOp(op, dx, dy) {
  const out = clone(op);
  switch (out.k) {
    case 'rect':
    case 'grad':
      out.x += dx;
      out.y += dy;
      break;
    case 'ellipse':
      out.cx += dx;
      out.cy += dy;
      break;
    case 'glow':
      out.cx += dx;
      out.cy += dy;
      break;
    case 'poly':
    case 'line':
      out.pts = out.pts.map(([x, y]) => [x + dx, y + dy]);
      break;
    default:
      break;
  }
  return out;
}

function recolour(op, hex) {
  const out = clone(op);
  if (typeof hex !== 'string') return out;
  if (out.k === 'grad') {
    out.c0 = hex;
    out.c1 = C.cream;
  } else if (out.k === 'glow') {
    out.c0 = hex.startsWith('rgba') ? out.c0 : hex;
  } else if (out.stroke !== undefined && out.fill === undefined) {
    out.stroke = hex;
  } else {
    out.fill = hex;
  }
  return out;
}

function boundsOf(op) {
  switch (op.k) {
    case 'rect':
    case 'grad':
      return [op.x, op.y, op.x + op.w, op.y + op.h];
    case 'ellipse':
      return [op.cx - op.rx, op.cy - op.ry, op.cx + op.rx, op.cy + op.ry];
    case 'glow':
      return [op.cx - op.r, op.cy - op.r, op.cx + op.r, op.cy + op.r];
    case 'poly': {
      const xs = op.pts.map((p) => p[0]);
      const ys = op.pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    case 'line': {
      const xs = op.pts.map((p) => p[0]);
      const ys = op.pts.map((p) => p[1]);
      const pad = (op.width ?? 2) / 2;
      return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
    }
    default:
      return [0, 0, 0, 0];
  }
}

function unionBounds(list) {
  const boxes = list.map((entry) => (Array.isArray(entry) ? entry : boundsOf(entry)));
  return [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ];
}

function insidePanel(box) {
  return box[0] >= 1 && box[1] >= 1 && box[2] <= PANEL.W - 1 && box[3] <= PANEL.H - 1;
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

// Does op really touch [x, y]? Lines only count near their stroke, glows never hide anything.
function opHits(op, x, y) {
  if (!op || op.k === 'glow') return false;
  if (op.k === 'rect' || op.k === 'grad') return x >= op.x && x <= op.x + op.w && y >= op.y && y <= op.y + op.h;
  if (op.k === 'ellipse') return ((x - op.cx) / Math.max(0.1, op.rx)) ** 2 + ((y - op.cy) / Math.max(0.1, op.ry)) ** 2 <= 1;
  if (op.k === 'poly') return pointInPolygon(x, y, op.pts);
  if (op.k === 'line') {
    const half = (op.width ?? 2) / 2 + 0.5;
    for (let i = 0; i + 1 < op.pts.length; i += 1) {
      const [x0, y0] = op.pts[i];
      const [x1, y1] = op.pts[i + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len));
      if (Math.hypot(x - (x0 + dx * t), y - (y0 + dy * t)) <= half) return true;
    }
  }
  return false;
}

// What share of this shape is covered by parts drawn after index? Glows are see-through.
// Samples are made per later part, so a shape with a huge box costs little.
function coveredShare(parts, index, op) {
  const box = boundsOf(op);
  const points = [];
  for (let gx = 0; gx < 7; gx += 1) {
    for (let gy = 0; gy < 7; gy += 1) {
      const x = box[0] + ((box[2] - box[0]) * (gx + 0.5)) / 7;
      const y = box[1] + ((box[3] - box[1]) * (gy + 0.5)) / 7;
      if (opHits(op, x, y)) points.push([x, y]);
    }
  }
  if (points.length === 0) return 1;
  const hidden = points.map(() => false);
  for (let i = index + 1; i < parts.length; i += 1) {
    const other = parts[i].op;
    if (other.k === 'glow') continue;
    const otherBox = boundsOf(other);
    if (otherBox[2] < box[0] || otherBox[0] > box[2] || otherBox[3] < box[1] || otherBox[1] > box[3]) continue;
    points.forEach(([x, y], n) => {
      if (!hidden[n] && opHits(other, x, y)) hidden[n] = true;
    });
  }
  return hidden.filter(Boolean).length / points.length;
}

// Alpha of a colour string, 0..255.
function opAlpha(colour) {
  if (typeof colour !== 'string') return 255;
  const match = colour.match(/rgba?\([^)]*,\s*([0-9.]+)\s*\)/);
  return match ? Math.round(Number(match[1]) * 255) : 255;
}

function pickTarget(rand, used, parts, records, minGap) {
  const order = parts.map((part, index) => index).filter((index) => !used.has(index) && parts[index].group in GROUP_HIDE);
  // shuffle by the seeded random, then take the first that keeps its distance
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (const index of order) {
    const part = parts[index];
    const box = boundsOf(part.op);
    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    if (cx < 24 || cx > PANEL.W - 24 || cy < 24 || cy > PANEL.H - 24) { continue; }
    // a dot under 2.5px across is too small to be a fair difference
    const partBox = boundsOf(part.op);
    if (Math.min(partBox[2] - partBox[0], partBox[3] - partBox[1]) < 2.5) { continue; }
    // faint washes barely change a pixel, so only solid shapes make good differences
    if (opAlpha(part.op.fill ?? part.op.stroke ?? part.op.c0) < 200) { continue; }
    if (coveredShare(parts, index, part.op) > 0.5) { continue; }
    if (records.some((record) => Math.hypot(record.x - cx, record.y - cy) < record.radius - 8 + minGap)) { continue; }
    return index;
  }
  return -1;
}

function buildDifferences(parts, set, setIndex, sceneIndex) {
  const rand = rng(104729 * (setIndex + 1) + 31 * (sceneIndex + 1));
  const copyParts = clone(parts);
  const records = [];
  const used = new Set();
  const wanted = set.diffs;
  let guard = 0;
  let typeCursor = sceneIndex;

  while (records.length < wanted && guard < wanted * 200) {
    guard += 1;
    const target = pickTarget(rand, used, parts, records, 4);
    
    if (target === -1) continue;
    const part = parts[target];
    const hideClass = GROUP_HIDE[part.group];
    const options = HIDE_TYPES[hideClass];
    const typeId = options[typeCursor % options.length];
    typeCursor += 1;

    let copyOp;
    let beforeBoxes = [boundsOf(part.op)];
    let afterBoxes = [];
    let extra = null;
    let before = '';
    let after = '';
    let why = '';
    let fix = '';

    if (typeId === 'colour') {
      const current = part.op.fill ?? part.op.stroke ?? part.op.c0 ?? C.sand;
      const hex = contrasting(current);
      copyOp = recolour(part.op, hex);
      // a translucent wash over a similar colour is invisible: make the change solid
      if (copyOp.c0 !== undefined) copyOp.c0 = hex;
      if (copyOp.c1 !== undefined) copyOp.c1 = hex;
      if (copyOp.fill !== undefined && opAlpha(copyOp.fill) < 255) copyOp.fill = hex;
      afterBoxes = [boundsOf(copyOp)];
      before = colourName(current);
      after = colourName(hex);
      why = `The ${part.label} is ${before} in the original and ${after} in the copy.`;
      fix = `Match the ${part.label} to the original's ${before}.`;
    } else if (typeId === 'moved') {
      const dx = (rand() < 0.5 ? -1 : 1) * Math.round(between(rand, 7, 13));
      const dy = Math.round(between(rand, -9, 9));
      copyOp = moveOp(part.op, dx, dy);
      afterBoxes = [boundsOf(copyOp)];
      before = 'in place';
      after = `${dx > 0 ? 'right' : 'left'} ${Math.abs(dx)} and ${dy >= 0 ? 'down' : 'up'} ${Math.abs(dy)}`;
      why = `The ${part.label} sits ${after} of where the original has it.`;
      fix = `Slide the ${part.label} back to the original's place.`;
    } else if (typeId === 'turned') {
      // a circle or a thin line looks the same when turned: those change size instead
      const shapeBox = boundsOf(part.op);
      const round = part.op.k === 'ellipse' && Math.abs(part.op.rx - part.op.ry) < 2;
      const thin = Math.min(shapeBox[2] - shapeBox[0], shapeBox[3] - shapeBox[1]) < 6;
      const angle = (rand() < 0.5 ? -1 : 1) * between(rand, 0.5, 0.9);
      copyOp = clone(part.op);
      copyOp.rot = (copyOp.rot ?? 0) + (round || thin ? Math.PI / 4 : angle);
      if (round) copyOp.rx += 4;
      if (thin) copyOp.width = (copyOp.width ?? 2) * 2.2;
      const box = boundsOf(copyOp);
      const cx = (box[0] + box[2]) / 2;
      const cy = (box[1] + box[3]) / 2;
      const w = box[2] - box[0];
      const h = box[3] - box[1];
      afterBoxes = [[cx - w * 0.75, cy - h * 0.75, cx + w * 0.75, cy + h * 0.75]];
      before = 'at rest';
      after = `tilted ${Math.round((angle * 180) / Math.PI)} degrees`;
      why = `The ${part.label} is ${after} in the copy.`;
      fix = `Turn the ${part.label} back to the original's angle.`;
    } else if (typeId === 'size') {
      // a small part shrunk by 30% is invisible, so small parts grow and big parts may shrink
      const box = boundsOf(part.op);
      const small = Math.max(box[2] - box[0], box[3] - box[1]) < 14;
      const hairline = Math.min(box[2] - box[0], box[3] - box[1]) < 6;
      const factor = small || hairline ? 1.8 : rand() < 0.5 ? 0.7 : 1.5;
      copyOp = scaleOp(part.op, factor);
      // a hairline is under a pixel wide: keep it visible whatever the factor
      if (copyOp.width !== undefined) copyOp.width = Math.max(2.5, copyOp.width);
      afterBoxes = [boundsOf(copyOp)];
      before = 'as drawn';
      after = factor > 1 ? 'larger' : 'smaller';
      why = `The ${part.label} is ${after} in the copy than in the original.`;
      fix = `Bring the ${part.label} back to the original's size.`;
    } else if (typeId === 'gone') {
      copyOp = null;
      afterBoxes = [];
      before = 'present';
      after = 'missing';
      why = `A ${part.label} stands in the original but is missing in the copy.`;
      fix = `Find the ${part.label} the copy lost.`;
    } else if (typeId === 'extra') {
      copyOp = null;
      const box = boundsOf(part.op);
      const cx = (box[0] + box[2]) / 2;
      const cy = (box[1] + box[3]) / 2;
      extra = { id: '', index: -1, group: part.group, label: `extra ${part.label}`, op: E(cx + 6, cy + 6, 5, 4, contrasting(part.op.fill ?? C.gold)) };
      afterBoxes = [boundsOf(extra.op)];
      before = 'nothing';
      after = `an extra ${part.label}`;
      why = `The copy adds an extra ${part.label} the original does not have.`;
      fix = `Spot the extra ${part.label} only the copy shows.`;
    } else {
      // swap: exchange colours with the nearest same-group part
      const box = boundsOf(part.op);
      const cx = (box[0] + box[2]) / 2;
      const cy = (box[1] + box[3]) / 2;
      // the colour channel the target shows: lines and strokes wear `stroke`, shapes wear `fill`
      const wear = (op) => (op.fill !== undefined ? 'fill' : op.stroke !== undefined ? 'stroke' : 'c0');
      const channel = wear(part.op);
      let partner = -1;
      let best = Infinity;
      for (let i = 0; i < parts.length; i += 1) {
        if (i === target || used.has(i) || parts[i].group !== part.group) continue;
        if (wear(parts[i].op) !== channel) continue;
        const gap = hexDistance(parts[i].op[channel], part.op[channel]);
        if (!(gap >= 70)) continue;
        const b = boundsOf(parts[i].op);
        const d = Math.hypot((b[0] + b[2]) / 2 - cx, (b[1] + b[3]) / 2 - cy);
        if (d < best) {
          best = d;
          partner = i;
        }
      }
      if (partner === -1 || best > 130) {
        // no partner nearby: a plain recolour instead, so the record is still a real difference
        const current = part.op.fill ?? part.op.stroke ?? part.op.c0 ?? C.sand;
        const hex = contrasting(current);
        copyOp = recolour(part.op, hex);
        if (copyOp.stroke !== undefined) copyOp.stroke = hex;
        afterBoxes = [boundsOf(copyOp)];
        before = colourName(current);
        after = colourName(hex);
        why = `The ${part.label} is ${before} in the original and ${after} in the copy.`;
        fix = `Match the ${part.label} to the original's ${before}.`;
      } else {
        const partnerPart = parts[partner];
        const first = part.op[channel];
        const second = partnerPart.op[channel];
        copyOp = recolour(part.op, second);
        copyOp[channel] = second;
        afterBoxes = [boundsOf(copyOp)];
        before = colourName(first);
        after = colourName(second);
        why = `The ${part.label} wears the ${after} its neighbour does in the original.`;
        fix = `Restore the ${part.label} to the original's ${before}.`;
      }
    }

    const union = unionBounds([...beforeBoxes, ...afterBoxes]);
    const radius = Math.max(20, Math.min(29, Math.max(union[2] - union[0], union[3] - union[1]) / 2 + 8));
    const x = (union[0] + union[2]) / 2;
    const y = (union[1] + union[3]) / 2;
    const circle = [x - radius, y - radius, x + radius, y + radius];
    if (!insidePanel(circle) || !insidePanel(union)) { continue; }
    if (records.some((record) => Math.hypot(record.x - x, record.y - y) < 26)) { continue; }
    // the change itself must be visible in the copy panel
    if (copyOp !== null && coveredShare(parts, target, copyOp) > 0.5) { continue; }
    if (typeId === 'moved' && coveredShare(parts, target, part.op) > 0.5) { continue; }

    if (copyOp === null) {
      if (extra !== null) {
        extra.id = `x${records.length}`;
        copyParts.push(extra);
      } else {
        // a gone part is removed outright: the renderer draws every part it is given
        copyParts[target].op = null;
      }
    } else {
      copyParts[target].op = copyOp;
    }
    used.add(target);
    const type = CHANGE_TYPES.find((entry) => entry.id === typeId);
    const hide = HIDE_CLASSES.find((entry) => entry.id === hideClass);
    records.push({
      scene: `${setIndex}:${sceneIndex}`,
      set: set.id,
      index: records.length,
      x,
      y,
      radius,
      hideClass,
      changeType: typeId,
      before,
      after,
      whySentence: why,
      fixSentence: fix,
      hideNote: hide.note,
      typeName: type.name,
      typeVerb: type.verb,
      targets: [target],
    });
  }
  // draw the changed parts above their neighbours so no change is hidden; only the
  // drawing copy is reordered, never the list the records index into
  const raised = new Set(records.map((record) => record.targets[0]));
  const drawParts = copyParts.filter((part) => part.op !== null);
  const ordered = [...drawParts.filter((part) => !raised.has(part.index)), ...drawParts.filter((part) => raised.has(part.index))];
  return { records, copyParts: ordered };
}

/** Every scene of every set, with its records. */
export function buildWorld() {
  return SETS.map((set, setIndex) => ({
    set,
    setIndex,
    scenes: set.scenes.map((name, sceneIndex) => {
      const parts = buildParts(set, setIndex, sceneIndex);
      const { records, copyParts } = buildDifferences(parts, set, setIndex, sceneIndex);
      // the sky each panel is filled with, and the hide classes this scene uses, most common first
      const sky = parts.find((part) => part.op && part.op.sky)?.op.sky ?? themeFor(setIndex, rng(7919 * (setIndex + 1) + 101 * (sceneIndex + 1))).sky;
      const tally = new Map();
      for (const record of records) tally.set(record.hideClass, (tally.get(record.hideClass) ?? 0) + 1);
      const classes = [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
      return { id: `${setIndex}:${sceneIndex}`, setIndex, sceneIndex, name, parts, copyParts, records, sky, classes };
    }),
  }));
}
