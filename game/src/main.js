// Boot and the one loop: input becomes actions, the clock advances the run in real seconds, and
// the renderer paints what the run holds. ?shot=cover|tools|atlas|finale stages one of the four
// screenshot scenes, paints it, and sets window.__shotReady for the capture.
import { FRAME, LAYOUT } from './config.js';
import { createRun } from './engine.js';
import { createInput } from './input.js';
import { buildWorld } from './layout.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = buildWorld();
const run = createRun(world);
const renderer = createRenderer(canvas);

const PANEL_W = 478;
const PANEL_H = 437;

/** Which panel a click in the frame lands in, and where inside it (panel-local coordinates). */
function panelAt(x, y) {
  const top = LAYOUT.top - LAYOUT.tab + LAYOUT.tab + LAYOUT.frame;
  for (const side of [0, 1]) {
    const left = LAYOUT.left + side * (LAYOUT.panelW + LAYOUT.gutter) + LAYOUT.frame;
    if (x >= left && x < left + PANEL_W && y >= top && y < top + PANEL_H) {
      return { side, x: x - left, y: y - top };
    }
  }
  return null;
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem('twin-desert-caravan-oasis.best') ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem('twin-desert-caravan-oasis.best', String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runGame() {
  run.state.best = readBest();

  function announce() {
    const s = run.state;
    status.textContent = `${s.found} found, ${s.left} left, ${s.points} points. ${s.message ?? ''}`;
  }

  createInput(
    canvas,
    FRAME,
    renderer.view,
    (name) => {
      run.action(name);
      if (run.state.screen === 'over' && run.state.points > run.state.best) {
        run.state.best = run.state.points;
        saveBest(run.state.best);
      }
      announce();
    },
    (x, y) => {
      const spot = panelAt(x, y);
      if (spot) run.click(spot.side, spot.x, spot.y);
      else if (run.state.screen === 'title') run.action('confirm');
      announce();
    },
  );

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    run.tick(dt);
    renderer.draw(run.state);
  }
  announce();
  requestAnimationFrame(frame);
}

async function runShot(name) {
  // the validator's report (copied next to the game by tools/capture.mjs); the finale stamp then
  // shows its real result, and stays away when the file is not there
  try {
    const response = await fetch('./validator-report.json');
    if (response.ok) globalThis.__validatorReport = await response.json();
  } catch {
    // not served: the finale simply has no stamp
  }
  stageShot(name, run);
  renderer.draw(run.state);
  // The exact frame, as a data URL: tools/capture.mjs reads it from the DOM and writes the PNG.
  // (A headless screen capture of this canvas comes out blank, so the pixels are exported here.)
  const png = canvas.toDataURL('image/png');
  const pre = document.createElement('pre');
  pre.id = 'shot';
  pre.hidden = true;
  pre.textContent = png;
  document.body.appendChild(pre);
  document.title = `shot ${name} ${run.state.found}/${run.state.left} overlay=${run.state.overlay}`;
  window.__shotReady = true;
}

export function runBoot() {
  if (shot) runShot(shot).catch((error) => { document.title = `ERR ${error.message}`; });
  else runGame();
}
