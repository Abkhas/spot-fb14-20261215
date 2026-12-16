// Every tuning number and colour in one place. The game is a fixed 1024x640 logical frame; the
// renderer scales it to the window, so no rule depends on the screen size.

export const FRAME = { width: 1024, height: 640 };

/** The simulation's fixed step, in seconds. */
export const STEP = 1 / 60;

/** Header, panels and footer geometry, in frame pixels. */
export const LAYOUT = {
  header: 52,
  gutter: 8,
  frame: 12,
  panelW: 503,
  panelH: 464,
  tab: 24,
  footer: 95,
  left: 8,
  top: 52 + 24,
};

/** Time, in seconds: the clock per set, the penalty for a wrong click, and the hint charge. */
export const TIME = { set: 95, wrongClick: 5 };

/** Base points per find for a scene of `count` differences, by how many are still left. */
export const POINTS = { base: 10, perLeft: 1, streakStep: 2, streakMax: 6 };

export const FONT_STACK = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const MONO_STACK = '"Consolas", "Courier New", monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'twin-desert-caravan-oasis.best';
