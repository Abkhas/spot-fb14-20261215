// Drawing only: the game's state in, pixels out, on one canvas at a fixed 1024x640 logical frame
// scaled to fit the window. Both twin panels come from the same scene parts: the left panel paints
// them as they are, the right panel paints the copy, where each difference record changes one part.
// Nothing here decides anything; every number it shows is read from the state or counted from it.
import { FONT_STACK, FRAME, LAYOUT, MONO_STACK } from './config.js';
import { paintParts } from './paint.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_ATLAS = 'atlas';

const PANEL = { W: 478, H: 437 };

const COLOURS = {
  frame: '#2A1F17',
  frameIn: '#5B432F',
  tab: '#F1DCB0',
  tabActive: '#F7C948',
  ink: '#2A1F17',
  paper: '#F6E8C8',
  paperDeep: '#E9D3A6',
  gold: '#F7C948',
  goldDeep: '#C9902B',
  red: '#C0392B',
  green: '#2E7D4F',
  teal: '#1D6F73',
  shadow: 'rgba(42, 31, 23, 0.35)',
};

function hexA(hex, alpha) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Round a number the way the scoreboard shows it: no decimals for whole values. */
export function fmt(value) {
  return Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FRAME.width, height / FRAME.height);
    view.x = (width - FRAME.width * view.scale) / 2;
    view.y = (height - FRAME.height * view.scale) / 2;
  }

  function text(value, x, y, size, colour, align = 'left', weight = 'normal', mono = false) {
    context.font = `${weight} ${size}px ${mono ? MONO_STACK : FONT_STACK}`;
    context.fillStyle = colour;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r, fill, stroke, lineWidth = 1) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
    if (fill) {
      context.fillStyle = fill;
      context.fill();
    }
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = lineWidth;
      context.stroke();
    }
  }

  function circle(cx, cy, r, fill, stroke, lineWidth = 1) {
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    if (fill) {
      context.fillStyle = fill;
      context.fill();
    }
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = lineWidth;
      context.stroke();
    }
  }

  // ---- header ------------------------------------------------------------------------------

  function drawHeader(state) {
    const set = state.set;
    roundRect(0, 0, FRAME.width, LAYOUT.header, 0, COLOURS.frame);
    text('TWIN DESERT CARAVAN OASIS', LAYOUT.left + 4, 31, 19, COLOURS.tab, 'left', 'bold');
    text(`set ${state.setIndex + 1}/10`, 356, 22, 11, '#CDB68A', 'left', 'bold');
    text(set.name, 356, 37, 12, '#EFD9AC', 'left');

    // found / left, the count in the big size
    let x = 512;
    text('FOUND', x, 20, 11, '#CDB68A', 'left', 'bold');
    text(String(state.found), x, 42, 25, COLOURS.gold, 'left', 'bold');
    x += 30 + String(state.found).length * 15;
    text('LEFT', x, 20, 11, '#CDB68A', 'left', 'bold');
    text(String(state.left), x, 42, 25, COLOURS.paper, 'left', 'bold');

    // streak dots and multiplier
    x = 648;
    text('STREAK', x, 20, 11, '#CDB68A', 'left', 'bold');
    for (let i = 0; i < Math.min(state.streak, 6); i += 1) circle(x + 5 + i * 13, 33, 5, COLOURS.gold);
    text(`x${fmt(state.multiplier)}`, x + 84, 38, 15, COLOURS.gold, 'left', 'bold');

    // time bar, clock and the wrong-click rule
    const barX = 752;
    const barW = 120;
    const share = Math.max(0, Math.min(1, state.timeLeft / state.timeMax));
    roundRect(barX, 14, barW, 9, 4, '#4A382A');
    roundRect(barX, 14, barW * share, 9, 4, share > 0.3 ? COLOURS.gold : COLOURS.red);
    text('TIME', barX, 38, 10, '#CDB68A', 'left', 'bold');
    text(`${Math.floor(state.timeLeft / 60)}:${String(Math.floor(state.timeLeft % 60)).padStart(2, '0')}`, barX + 30, 38, 13, COLOURS.paper, 'left', 'bold', true);
    text('WRONG −5s', barX + 74, 38, 9, '#E8A0A0', 'left', 'bold');

    // points, top right
    text(String(state.points), FRAME.width - LAYOUT.left - 6, 42, 32, COLOURS.gold, 'right', 'bold');
    text('POINTS', FRAME.width - LAYOUT.left - 6, 20, 11, '#CDB68A', 'right', 'bold');
  }

  // ---- panels ------------------------------------------------------------------------------

  function panelOrigin(side) {
    const x = LAYOUT.left + side * (LAYOUT.panelW + LAYOUT.gutter);
    return { x, y: LAYOUT.top - LAYOUT.tab };
  }

  /** One panel: tab, frame, the scene, and every mark the state puts on this side. */
  function drawPanel(state, side) {
    const { x, y } = panelOrigin(side);
    const scene = state.scene;
    const tabLabel = side === 0 ? 'ORIGINAL' : 'COPY';
    roundRect(x, y, LAYOUT.panelW, LAYOUT.tab + LAYOUT.panelH, 12, COLOURS.frame);
    roundRect(x + 4, y + 4, 96, LAYOUT.tab + 4, 8, side === 0 ? COLOURS.tabActive : COLOURS.tab);
    text(tabLabel, x + 52, y + 17, 11, COLOURS.ink, 'center', 'bold');

    const ix = x + LAYOUT.frame;
    const iy = y + LAYOUT.tab + LAYOUT.frame;
    context.save();
    context.beginPath();
    context.rect(ix, iy, PANEL.W, PANEL.H);
    context.clip();
    context.fillStyle = scene.sky;
    context.fillRect(ix, iy, PANEL.W, PANEL.H);
    context.translate(ix, iy);
    const parts = side === 0 ? scene.parts : scene.copyParts;
    paintParts(context, parts);
    context.restore();

    // the seal on the copy panel's corner
    if (side === 1) {
      circle(x + LAYOUT.panelW - 30, y + LAYOUT.tab + 28, 17, hexA(COLOURS.gold, 0.9), COLOURS.ink, 2);
      text('T', x + LAYOUT.panelW - 30, y + LAYOUT.tab + 34, 17, COLOURS.ink, 'center', 'bold');
    }

    // gold ring pairs: every found difference is ringed on both panels
    for (const record of scene.records) {
      if (!record.found) continue;
      circle(ix + record.x, iy + record.y, record.radius, null, COLOURS.gold, 3);
    }
    // the hint: a wide dashed ellipse on the panel that still hides something
    if (state.hint && side === state.hint.side && state.hint.record && !state.hint.record.found) {
      context.save();
      context.setLineDash([8, 6]);
      circle(ix + state.hint.record.x, iy + state.hint.record.y, state.hint.record.radius + 8, null, COLOURS.paper, 3);
      context.restore();
    }
    // a wrong click: a red X where it landed
    if (state.miss && side === state.miss.side) {
      const mx = ix + state.miss.x;
      const my = iy + state.miss.y;
      circle(mx, my, 15, hexA(COLOURS.red, 0.2), COLOURS.red, 3);
      context.strokeStyle = COLOURS.red;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(mx - 7, my - 7);
      context.lineTo(mx + 7, my + 7);
      context.moveTo(mx + 7, my - 7);
      context.lineTo(mx - 7, my + 7);
      context.stroke();
      text('−5s', mx + 20, my + 6, 15, COLOURS.red, 'left', 'bold');
    }
    // the +pop pill beside the last find, with the points it earned
    if (state.pop && state.pop.side === side) {
      const px = Math.min(ix + state.pop.x + 22, ix + PANEL.W - 74);
      const py = Math.max(iy + state.pop.y - 40, iy + 4);
      roundRect(px, py, 72, 34, 17, COLOURS.gold, COLOURS.ink, 2);
      text(`+${state.pop.points}`, px + 36, py + 23, 17, COLOURS.ink, 'center', 'bold');
    }
  }

  function drawPanels(state) {
    drawPanel(state, 0);
    drawPanel(state, 1);
    // the scene label on the bottom edge of each panel
    for (const side of [0, 1]) {
      const { x } = panelOrigin(side);
      const label = `${state.scene.name.toLowerCase()} · scene ${state.sceneIndex + 1}/${state.set.scenes.length}`;
      roundRect(x + 136, LAYOUT.top + LAYOUT.panelH - 14, LAYOUT.panelW - 272, 20, 8, hexA(COLOURS.frame, 0.92));
      text(label, x + LAYOUT.panelW / 2, LAYOUT.top + LAYOUT.panelH, 10, COLOURS.tab, 'center', 'bold');
    }
  }

  // ---- footer ------------------------------------------------------------------------------

  function drawFooter(state) {
    const top = FRAME.height - LAYOUT.footer;
    roundRect(0, top, FRAME.width, LAYOUT.footer, 0, COLOURS.paper);
    roundRect(0, top, FRAME.width, 3, 0, COLOURS.goldDeep);

    // last find: medallions and the why / fix sentence
    text('LAST FIND', LAYOUT.left + 4, top + 18, 11, COLOURS.ink, 'left', 'bold');
    const last = state.lastRecord;
    for (let i = 0; i < 3; i += 1) {
      const mx = LAYOUT.left + 50 + i * 78;
      const my = top + 46;
      circle(mx, my, 33, COLOURS.paperDeep, COLOURS.goldDeep, 2);
      const rec = last && i < last.medallions.length ? last.medallions[i] : null;
      if (rec) {
        text(rec.changeType.toUpperCase(), mx, my - 3, 9, COLOURS.ink, 'center', 'bold');
        text(rec.hideClass.split('-')[0], mx, my + 10, 8, COLOURS.ink, 'center');
      } else text('?', mx, my + 7, 18, hexA(COLOURS.ink, 0.35), 'center', 'bold');
    }
    if (last) {
      text(last.record.whySentence, 300, top + 32, 12, COLOURS.ink, 'left', 'bold');
      text(last.record.fixSentence, 300, top + 50, 12, COLOURS.teal, 'left');
      text(`earned +${last.points} points`, 300, top + 68, 11, COLOURS.goldDeep, 'left', 'bold');
    } else {
      text('Click a difference in either panel. A correct pair rings gold on both sides.', 300, top + 40, 12, hexA(COLOURS.ink, 0.7));
    }

    // find-value table
    const tx = 640;
    text('FIND VALUE', tx, top + 18, 11, COLOURS.ink, 'left', 'bold');
    const rows = [
      ['base', `${state.valueBase}`],
      ['streak x', `${fmt(state.multiplier)}`],
      ['next find', `${state.valueNext}`],
      ['stake', state.stake ? `${state.stake} at risk` : 'none'],
    ];
    rows.forEach(([label, value], i) => {
      text(label, tx, top + 34 + i * 13, 10, hexA(COLOURS.ink, 0.75));
      text(value, tx + 74, top + 34 + i * 13, 10, COLOURS.ink, 'left', 'bold', true);
    });

    // hide-class cell
    const hx = 730;
    text('HIDE CLASS', hx, top + 18, 11, COLOURS.ink, 'left', 'bold');
    if (last) {
      text(last.record.hideClass, hx, top + 34, 10, COLOURS.teal, 'left', 'bold');
      text(last.record.changeType, hx, top + 47, 10, hexA(COLOURS.ink, 0.75));
      text(`r ${Math.round(last.record.radius)}px`, hx, top + 60, 10, hexA(COLOURS.ink, 0.75), 'left', 'normal', true);
    } else text('–', hx, top + 34, 10, hexA(COLOURS.ink, 0.5));

    // tools cell
    const kx = 820;
    text('TOOLS', kx, top + 18, 11, COLOURS.ink, 'left', 'bold');
    state.tools.forEach((tool, i) => {
      const on = tool.charges > 0;
      roundRect(kx, top + 26 + i * 18, 26, 14, 5, on ? COLOURS.teal : hexA(COLOURS.ink, 0.18));
      text(tool.key, kx + 4, top + 37 + i * 18, 10, COLOURS.paper, 'left', 'bold');
      text(tool.name, kx + 31, top + 37 + i * 18, 9, COLOURS.ink);
      for (let d = 0; d < tool.charges; d += 1) circle(kx + 88 + d * 9, top + 33 + i * 18, 3, COLOURS.teal);
    });

    // set progress cell
    const sx = 950;
    text('SETS', sx, top + 18, 11, COLOURS.ink, 'left', 'bold');
    for (let i = 0; i < 10; i += 1) {
      const done = i < state.setIndex;
      const here = i === state.setIndex;
      roundRect(sx + (i % 5) * 13, top + 26 + Math.floor(i / 5) * 13, 10, 10, 3, done ? COLOURS.goldDeep : here ? COLOURS.red : hexA(COLOURS.ink, 0.15));
    }
    text(`${state.solved}/${state.totalScenes} scenes`, sx, top + 68, 9, hexA(COLOURS.ink, 0.7));

    // bottom line: instruction left, scale strip right
    text(state.message ?? 'Find every difference before the clock runs out.', LAYOUT.left + 4, top + 86, 11, COLOURS.ink);
    let rx = FRAME.width - LAYOUT.left - 4;
    text(`10 sets · 30 scenes · ${state.totalDifferences} differences`, rx, top + 86, 10, COLOURS.ink, 'right', 'bold');
    rx -= 232;
    roundRect(rx, top + 79, 222, 8, 4, hexA(COLOURS.red, 0.18));
    roundRect(rx, top + 79, 222 * (state.found / state.totalDifferences), 8, 4, COLOURS.red);
  }

  // ---- overlays ----------------------------------------------------------------------------

  function drawOverlay(state) {
    if (state.overlay === 'fork') {
      roundRect(262, 150, 500, 300, 14, COLOURS.paper, COLOURS.frame, 3);
      text('ROUTE FORK', 512, 188, 22, COLOURS.ink, 'center', 'bold');
      text('Pick the road for this set. The rival scout takes the other.', 512, 212, 12, hexA(COLOURS.ink, 0.8), 'center');
      const cards = [
        { title: 'DUNE PASS', line1: '+20% points', line2: 'rival 20% faster', line3: 'hint double', hot: state.forkChoice === 0 },
        { title: 'WELL ROAD', line1: 'normal points', line2: 'rival 20% slower', line3: '+1 hint charge', hot: state.forkChoice === 1 },
      ];
      cards.forEach((card, i) => {
        const cx = 286 + i * 246;
        roundRect(cx, 232, 226, 150, 10, card.hot ? hexA(COLOURS.gold, 0.5) : COLOURS.paperDeep, card.hot ? COLOURS.goldDeep : hexA(COLOURS.ink, 0.2), 2);
        text(card.title, cx + 113, 262, 16, COLOURS.ink, 'center', 'bold');
        text(card.line1, cx + 113, 292, 12, COLOURS.ink, 'center');
        text(card.line2, cx + 113, 311, 12, COLOURS.ink, 'center');
        text(card.line3, cx + 113, 330, 12, COLOURS.teal, 'center', 'bold');
        text(`press ${i + 1}`, cx + 113, 362, 11, COLOURS.goldDeep, 'center', 'bold');
      });
      text('Enter confirms', 512, 418, 11, hexA(COLOURS.ink, 0.7), 'center');
    }
    if (state.overlay === 'finale') {
      roundRect(212, 120, 600, 330, 14, COLOURS.paper, COLOURS.frame, 3);
      text('SET FINALE', 512, 156, 22, COLOURS.ink, 'center', 'bold');
      text(`${state.set.name}: all ${state.scene.records.length} differences found`, 512, 180, 12, hexA(COLOURS.ink, 0.8), 'center');
      text(`bank ${state.bank} points`, 512, 216, 18, COLOURS.goldDeep, 'center', 'bold');
      text(`accuse +${state.accuseBonus} if right, ${state.accuseLoss} if wrong`, 512, 240, 13, COLOURS.ink, 'center');
      text(`blind-tap expected value: ${state.blindEv}`, 512, 274, 13, COLOURS.red, 'center', 'bold');
      text(`time left ${Math.ceil(state.timeLeft)}s · stake ${state.stake || 'none'}`, 512, 298, 12, COLOURS.ink, 'center');
      text('B banks · A accuses', 512, 336, 14, COLOURS.teal, 'center', 'bold');
      text('1 banks, 2 accuses', 512, 360, 11, hexA(COLOURS.ink, 0.7), 'center');
      // the validator's stamp: its real result, never a hand-written claim
      if (state.stamp) {
        roundRect(232, 392, 560, 40, 8, hexA(COLOURS.teal, 0.12), COLOURS.teal, 2);
        text(state.stamp, 512, 411, 11, COLOURS.teal, 'center', 'bold');
        text('tools/validate.mjs · out/validator-report.json', 512, 425, 9, hexA(COLOURS.ink, 0.6), 'center');
      }
    }
    if (state.overlay === 'stake') {
      roundRect(312, 190, 400, 220, 14, COLOURS.paper, COLOURS.frame, 3);
      text('STAKE FOR THIS SET', 512, 226, 18, COLOURS.ink, 'center', 'bold');
      state.stakes.forEach((value, i) => {
        const hot = state.stakeChoice === i;
        roundRect(348 + i * 104, 250, 92, 56, 10, hot ? COLOURS.gold : COLOURS.paperDeep, hot ? COLOURS.goldDeep : hexA(COLOURS.ink, 0.2), 2);
        text(String(value), 394 + i * 104, 282, 20, COLOURS.ink, 'center', 'bold', true);
        text(`press ${i + 1}`, 394 + i * 104, 298, 10, hexA(COLOURS.ink, 0.7), 'center');
      });
      text('A stake pays double when the set is cleared and is lost on a miss.', 512, 340, 11, hexA(COLOURS.ink, 0.8), 'center');
      text('Enter confirms', 512, 380, 11, hexA(COLOURS.ink, 0.7), 'center');
    }
    if (state.overlay === 'atlas') {
      roundRect(102, 70, 820, 500, 14, COLOURS.paper, COLOURS.frame, 3);
      text('SCENE ATLAS', 512, 104, 22, COLOURS.ink, 'center', 'bold');
      text('every scene · its difference count · its strongest hide class', 512, 126, 11, hexA(COLOURS.ink, 0.75), 'center');
      let n = 0;
      for (let s = 0; s < state.world.length; s += 1) {
        for (let k = 0; k < state.world[s].scenes.length; k += 1) {
          const sc = state.world[s].scenes[k];
          const tx = 122 + (n % 10) * 78;
          const ty = 146 + Math.floor(n / 10) * 116;
          roundRect(tx, ty, 70, 86, 6, COLOURS.paperDeep, hexA(COLOURS.ink, 0.2));
          context.save();
          context.beginPath();
          context.rect(tx + 4, ty + 4, 62, 42);
          context.clip();
          context.fillStyle = sc.sky;
          context.fillRect(tx + 4, ty + 4, 62, 42);
          context.translate(tx + 4, ty + 4);
          context.scale(62 / PANEL.W, 42 / PANEL.H);
          paintParts(context, sc.parts);
          context.restore();
          text(String(sc.records.length), tx + 35, ty + 64, 16, COLOURS.red, 'center', 'bold');
          const cls = sc.classes[0] ?? '';
          circle(tx + 13, ty + 76, 5, COLOURS.teal);
          text(cls.split('-')[0], tx + 22, ty + 80, 8, COLOURS.ink);
          n += 1;
        }
      }
      text('M closes', 512, 556, 11, hexA(COLOURS.ink, 0.7), 'center');
    }
    if (state.overlay === 'paused') {
      roundRect(362, 220, 300, 140, 14, COLOURS.paper, COLOURS.frame, 3);
      text('PAUSED', 512, 262, 24, COLOURS.ink, 'center', 'bold');
      text('P resumes · M atlas · R restarts the set', 512, 300, 12, hexA(COLOURS.ink, 0.8), 'center');
    }
  }

  function drawTitle(state) {
    roundRect(0, 0, FRAME.width, FRAME.height, 0, '#2A1F17');
    roundRect(112, 90, 800, 460, 16, COLOURS.paper, COLOURS.frame, 4);
    text('TWIN DESERT', 512, 190, 54, COLOURS.ink, 'center', 'bold');
    text('CARAVAN OASIS', 512, 248, 54, COLOURS.ink, 'center', 'bold');
    text('a spot-the-difference game · 10 sets · 30 hand-built scenes', 512, 288, 14, COLOURS.teal, 'center');
    text(`${state.totalDifferences} differences`, 512, 312, 14, COLOURS.red, 'center', 'bold');
    text('Click each difference in either panel: it rings gold on both sides.', 512, 366, 13, COLOURS.ink, 'center');
    text('Arrow keys move · Enter picks · H hint · L lens · 1/2/3 tools · R restart · M atlas', 512, 388, 12, hexA(COLOURS.ink, 0.8), 'center');
    text('Press Enter or click to start', 512, 448, 18, COLOURS.goldDeep, 'center', 'bold');
    text(`best ${state.best}`, 512, 488, 13, hexA(COLOURS.ink, 0.7), 'center');
  }

  /** Paint one frame of the whole game. */
  function draw(state) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#14100C';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    if (state.screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    drawHeader(state);
    drawPanels(state);
    drawFooter(state);
    if (state.screen === SCREEN_ATLAS) drawOverlay({ ...state, overlay: 'atlas' });
    else if (state.overlay) drawOverlay(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize, view };
}
