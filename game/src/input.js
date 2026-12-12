// Keyboard and mouse for Lumen Deep.
//
// Held keys give a walk direction (WASD or arrows); Shift/Space dashes;
// C drops chalk; P/Esc pauses; R restarts the depth; M mutes; Enter advances
// screens. A mouse click on the board asks the world to pathfind there, so
// the game is fully playable either way. One-shot presses are queued as
// actions the main loop drains each frame.

const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const KEY_ACTIONS = {
  Enter: 'advance',
  NumpadEnter: 'advance',
  KeyC: 'chalk',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  KeyT: 'title',
};

export class Input {
  constructor(canvas, toLogical) {
    this.held = new Set();
    this.actions = [];
    this.click = null;
    this.toLogical = toLogical;
    window.addEventListener('keydown', (event) => {
      if (KEY_DIRECTIONS[event.code] || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      const action = KEY_ACTIONS[event.code];
      if (action) this.actions.push(action);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('pointerdown', (event) => {
      const point = this.toLogical(event.clientX, event.clientY);
      this.click = point;
      this.actions.push('click');
    });
  }

  /** Current walk intent: {dx, dy, dash} with dx/dy in -1..1. */
  direction() {
    let dx = 0;
    let dy = 0;
    for (const code of this.held) {
      const dir = KEY_DIRECTIONS[code];
      if (dir) { dx += dir[0]; dy += dir[1]; }
    }
    return {
      dx: Math.max(-1, Math.min(1, dx)),
      dy: Math.max(-1, Math.min(1, dy)),
      dash: this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.held.has('Space'),
    };
  }

  /** Take the queued one-shot actions (and the click point, if any). */
  drain() {
    const actions = this.actions;
    this.actions = [];
    const click = this.click;
    this.click = null;
    return { actions, click };
  }
}
