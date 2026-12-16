// The rules of a run, with no drawing in it: which set and scene is on, how a click is judged,
// what it pays, the streak, the tools, the route, the rival scout, the stake and the set finale.
// render.js paints whatever this state holds; main.js feeds it input and the clock.
import { POINTS, ROUTES, SETS, STAKES, TOOLS } from './catalog.js';
import { TIME } from './config.js';

export const SIDE_LEFT = 0;
export const SIDE_RIGHT = 1;

/** Base points for a find, from how many differences were still left before it. */
export function baseFor(left) {
  let base = POINTS.tiers[0].base;
  POINTS.tierAt.forEach((at, i) => {
    if (left <= at) base = POINTS.tiers[i + 1].base;
  });
  return base;
}

/** The streak multiplier: the highest x whose streak is reached. */
export function multiplierFor(streak) {
  let x = 1;
  for (const step of POINTS.multipliers) if (streak >= step.streak) x = step.x;
  return x;
}

/**
 * Where a click lands: the record whose ring holds it, or the nearest one when rings cross.
 * The panels are drawn at the same records, so a click on either side judges the same record.
 */
export function recordAt(scene, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const record of scene.records) {
    const d = Math.hypot(record.x - x, record.y - y);
    if (d <= record.radius && d < bestD) {
      best = record;
      bestD = d;
    }
  }
  return best;
}

/**
 * A run over the built world. `world` is layout.js's array of sets; `clock` seconds are added by
 * tick(). Every number the screens show is a field here, computed as the run goes.
 */
export function createRun(world) {
  const totalDifferences = world.reduce((sum, set) => sum + set.scenes.reduce((n, sc) => n + sc.records.length, 0), 0);
  const totalScenes = world.reduce((sum, set) => sum + set.scenes.length, 0);

  const state = {
    screen: 'title',
    overlay: null,
    world,
    setIndex: 0,
    sceneIndex: 0,
    set: world[0].set,
    scene: world[0].scenes[0],
    found: 0,
    left: 0,
    points: 0,
    best: 0,
    streak: 0,
    multiplier: 1,
    timeLeft: TIME.set,
    timeMax: TIME.set,
    solved: 0,
    totalScenes,
    totalDifferences,
    message: null,
    lastRecord: null,
    pop: null,
    miss: null,
    hint: null,
    lens: 0,
    freeze: 0,
    route: ROUTES.well,
    forkChoice: 1,
    stake: 0,
    stakeChoice: 0,
    stakes: STAKES,
    bank: 0,
    accuseBonus: 0,
    accuseLoss: 0,
    blindEv: '0',
    rivalFound: 0,
    rivalTime: 0,
    rivalAhead: false,
    tools: TOOLS.map((tool) => ({ ...tool, charges: tool.charges })),
    valueBase: POINTS.tiers[0].base,
    valueNext: 0,
    popTimer: 0,
    missTimer: 0,
    overlayChoice: 0,
  };

  function scene() {
    return world[state.setIndex].scenes[state.sceneIndex];
  }

  function refreshScene() {
    state.set = world[state.setIndex].set;
    state.scene = scene();
    state.sceneIndexInSet = state.sceneIndex;
    const found = state.scene.records.filter((record) => record.found).length;
    state.found = found;
    state.left = state.scene.records.length - found;
    state.valueBase = baseFor(state.left);
    state.multiplier = multiplierFor(state.streak);
    state.valueNext = Math.round(state.valueBase * state.multiplier * state.route.points);
    state.timeMax = TIME.set;
  }

  function rivalSpeed() {
    return state.route.rival;
  }

  function startSet() {
    state.overlay = null;
    state.timeLeft = TIME.set;
    state.rivalFound = 0;
    state.rivalTime = 0;
    refreshScene();
  }

  function startRun() {
    state.screen = 'play';
    state.points = 0;
    state.streak = 0;
    state.solved = 0;
    state.setIndex = 0;
    state.sceneIndex = 0;
    state.route = ROUTES.well;
    state.stake = 0;
    state.tools = TOOLS.map((tool) => ({ ...tool, charges: tool.charges }));
    for (const set of world) for (const sc of set.scenes) for (const record of sc.records) record.found = false;
    state.overlay = 'fork';
    refreshScene();
  }

  /** Choose a route (0 dune, 1 well) and start the set. */
  function chooseRoute(routeIndex) {
    state.route = routeIndex === 0 ? ROUTES.dune : ROUTES.well;
    state.hintCharges = state.route.hintCost;
    const hint = state.tools.find((tool) => tool.id === 'hint');
    if (state.route.id === 'well') hint.charges += 1;
    startSet();
    state.message = `${state.route.name}: points x${state.route.points}, rival at ${Math.round(state.route.rival * 100)}% speed.`;
  }

  /** A click at (x, y) inside panel `side`. Returns 'hit' | 'miss' | 'found'. */
  function click(side, x, y) {
    if (state.screen !== 'play' || state.overlay) return 'none';
    const sc = scene();
    const record = recordAt(sc, x, y);
    if (record && !record.found) {
      record.found = true;
      state.streak += 1;
      const leftBefore = sc.records.length - sc.records.filter((r) => r.found).length + 1;
      const base = baseFor(leftBefore);
      const x2 = multiplierFor(state.streak);
      const won = Math.round(base * x2 * state.route.points);
      state.points += won;
      state.bank += won;
      state.pop = { side, x: record.x, y: record.y, points: won };
      state.popTimer = 1.1;
      state.miss = null;
      state.hint = null;
      state.lastRecord = {
        record,
        points: won,
        medallions: [record, sc.records.find((r) => r.found && r !== record), sc.records.find((r) => r.found && r !== record && r !== sc.records.find((r2) => r2.found && r2 !== record))].filter(Boolean),
      };
      refreshScene();
      if (state.left === 0) {
        state.solved += 1;
        openFinale();
        return 'found';
      }
      return 'hit';
    }
    state.streak = 0;
    state.timeLeft = Math.max(0, state.timeLeft - TIME.wrongClick);
    state.points = Math.max(0, state.points - POINTS.wrongClick);
    state.miss = { side, x, y };
    state.missTimer = 0.9;
    state.hint = null;
    state.message = `Wrong click: −${TIME.wrongClick}s and −${POINTS.wrongClick} points.`;
    refreshScene();
    if (state.stake) {
      state.points = Math.max(0, state.points - state.stake);
      state.bank = Math.max(0, state.bank - state.stake);
      state.stake = 0;
      state.message += ' Stake lost.';
    }
    return 'miss';
  }

  /** The finale numbers: what banking keeps and what accusing risks, with the blind-tap value. */
  function openFinale() {
    const sc = scene();
    const remaining = sc.records.filter((record) => !record.found).length;
    const share = sc.records.length === 0 ? 0 : remaining / sc.records.length;
    state.overlay = 'finale';
    state.accuseBonus = Math.round(state.bank * 0.5);
    state.accuseLoss = Math.round(state.bank * 0.5);
    // blind tapping the rest: each tap has `share` chance of a find and costs a wrong click otherwise
    const win = state.valueNext;
    const ev = share * win - (1 - share) * (TIME.wrongClick + POINTS.wrongClick);
    state.blindEv = `${ev >= 0 ? '+' : ''}${ev.toFixed(1)} (win ${win} · ${(share * 100).toFixed(0)}% · loss ${TIME.wrongClick + POINTS.wrongClick})`;
    state.overlayChoice = 0;
  }

  /** Take the finale: 0 banks, 1 accuses. */
  function settleFinale(choice) {
    if (state.overlay !== 'finale') return;
    if (choice === 0) {
      state.points += Math.round(state.bank * 0.1);
      state.message = `Banked ${state.bank} points (+${Math.round(state.bank * 0.1)} bonus).`;
    } else {
      state.points += state.accuseBonus;
      state.message = `Accused: +${state.accuseBonus} points.`;
    }
    state.bank = 0;
    state.overlay = null;
    nextScene();
  }

  function nextScene() {
    state.sceneIndex += 1;
    if (state.sceneIndex >= world[state.setIndex].scenes.length) {
      state.sceneIndex = 0;
      state.setIndex += 1;
      if (state.setIndex >= world.length) {
        state.setIndex = world.length - 1;
        state.sceneIndex = world[state.setIndex].scenes.length - 1;
        state.screen = 'over';
        state.message = `All ${state.totalDifferences} differences across ${state.totalScenes} scenes. Final ${state.points} points.`;
        return;
      }
      state.overlay = 'fork';
      state.forkChoice = state.route.id === 'dune' ? 1 : 0;
      refreshScene();
      return;
    }
    state.timeLeft = TIME.set;
    state.rivalFound = 0;
    refreshScene();
  }

  function restartScene() {
    for (const record of scene().records) record.found = false;
    state.timeLeft = TIME.set;
    state.streak = 0;
    state.pop = null;
    state.miss = null;
    state.hint = null;
    refreshScene();
    state.message = 'Scene restarted.';
  }

  /** Use a tool: 'hint' | 'lens' | 'freeze'. */
  function useTool(id) {
    const tool = state.tools.find((entry) => entry.id === id);
    if (!tool || tool.charges <= 0 || state.overlay) return;
    if (id === 'hint') {
      const hidden = scene().records.filter((record) => !record.found);
      if (hidden.length === 0) return;
      const record = hidden[Math.floor(Math.random() * hidden.length)];
      state.hint = { side: Math.random() < 0.5 ? SIDE_LEFT : SIDE_RIGHT, record };
      state.message = 'Hint: the dashed ellipse hides one.';
    } else if (id === 'lens') {
      state.lens = 2.5;
      state.message = 'Lens: both panels brightened for a moment.';
    } else if (id === 'freeze') {
      state.freeze = 5;
      state.message = 'Freeze: the clock and the rival hold for 5s.';
    }
    tool.charges -= 1;
  }

  function cycleTool() {
    const ready = state.tools.filter((tool) => tool.charges > 0);
    if (ready.length === 0) return;
    const current = ready.findIndex((tool) => tool.id === state.toolPick);
    state.toolPick = ready[(current + 1) % ready.length].id;
  }

  /** Advance the clock by dt seconds, plus the rival, the pop and miss timers. */
  function tick(dt) {
    if (state.popTimer > 0) {
      state.popTimer = Math.max(0, state.popTimer - dt);
      if (state.popTimer === 0) state.pop = null;
    }
    if (state.missTimer > 0) {
      state.missTimer = Math.max(0, state.missTimer - dt);
      if (state.missTimer === 0) state.miss = null;
    }
    if (state.lens > 0) state.lens = Math.max(0, state.lens - dt);
    if (state.screen !== 'play' || state.overlay) return;
    if (state.freeze > 0) {
      state.freeze = Math.max(0, state.freeze - dt);
      return;
    }
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    // the rival scout finds at its own pace: faster on the dune pass, slower on the well road
    state.rivalTime += dt * rivalSpeed();
    const pace = TIME.set / (scene().records.length + 2);
    state.rivalFound = Math.min(scene().records.length, Math.floor(state.rivalTime / pace));
    state.rivalAhead = state.rivalFound > state.found;
    if (state.timeLeft === 0) {
      state.message = 'Time: the set closes.';
      openFinale();
    }
  }

  /** Keyboard intents, by name: 'confirm', 'one'..'three', 'pause', 'atlas', 'restart', 'tool'. */
  function action(name) {
    if (state.screen === 'title') {
      if (name === 'confirm') startRun();
      return;
    }
    if (state.overlay === 'fork') {
      if (name === 'one') state.forkChoice = 0;
      else if (name === 'two') state.forkChoice = 1;
      else if (name === 'confirm') chooseRoute(state.forkChoice);
      return;
    }
    if (state.overlay === 'stake') {
      if (name === 'one') state.stakeChoice = 0;
      else if (name === 'two') state.stakeChoice = 1;
      else if (name === 'three') state.stakeChoice = 2;
      else if (name === 'confirm') {
        state.stake = STAKES[state.stakeChoice];
        startSet();
      }
      return;
    }
    if (state.overlay === 'finale') {
      if (name === 'one') settleFinale(0);
      else if (name === 'two') settleFinale(1);
      else if (name === 'confirm') settleFinale(state.overlayChoice);
      return;
    }
    if (name === 'pause') state.overlay = state.overlay === 'paused' ? null : 'paused';
    else if (name === 'atlas') state.screen = state.screen === 'atlas' ? 'play' : 'atlas';
    else if (name === 'restart') restartScene();
    else if (name === 'one') useTool('hint');
    else if (name === 'two') useTool('lens');
    else if (name === 'three') useTool('freeze');
    else if (name === 'tool') cycleTool();
    else if (name === 'hint') useTool('hint');
    else if (name === 'lens') useTool('lens');
    else if (name === 'freeze') useTool('freeze');
  }

  /** Move to a set and scene (screenshot staging and the atlas use it). */
  function goTo(setIndex, sceneIndex) {
    state.setIndex = Math.max(0, Math.min(world.length - 1, setIndex));
    state.sceneIndex = Math.max(0, Math.min(world[state.setIndex].scenes.length - 1, sceneIndex));
    refreshScene();
  }

  refreshScene();
  return { state, action, chooseRoute, click, goTo, settleFinale, startRun, tick, useTool };
}
