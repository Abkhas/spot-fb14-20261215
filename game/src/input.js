// Keyboard and pointer input. Keys and clicks map onto the game's named actions and panel
// coordinates; nothing here knows the game's rules.

const KEYS = {
  Enter: 'confirm',
  Space: 'confirm',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyH: 'hint',
  KeyL: 'lens',
  Digit1: 'one',
  Digit2: 'two',
  Digit3: 'three',
  KeyR: 'restart',
  KeyP: 'pause',
  KeyM: 'atlas',
  KeyB: 'one',
  KeyA: 'two',
  Escape: 'pause',
};

/**
 * Listen on window for keys and on canvas for clicks. `onAction(name)` gets each named action;
 * `onClick(x, y)` gets a click in the 1024x640 frame's coordinates.
 */
export function createInput(canvas, frame, view, onAction, onClick) {
  window.addEventListener('keydown', (event) => {
    const name = KEYS[event.code];
    if (!name) return;
    event.preventDefault();
    if (!event.repeat) onAction(name);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const ratio = canvas.width / rect.width;
    const fx = ((event.clientX - rect.left) * ratio - view.x) / view.scale;
    const fy = ((event.clientY - rect.top) * ratio - view.y) / view.scale;
    if (fx >= 0 && fx <= frame.width && fy >= 0 && fy <= frame.height) onClick(fx, fy);
  });
}
