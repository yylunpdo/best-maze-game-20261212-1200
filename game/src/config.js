// Every tuning number, level recipe and colour for Lumen Deep in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

/** The maze board (left) and the cartographer's sidebar (right), in logical pixels. */
export const BOARD = { x: 28, y: 84, width: 872, height: 608 };
export const SIDEBAR = { x: 924, y: 84, width: 328, height: 608 };

export const PLAYER = {
  radius: 0.30,          // in cells
  speed: 5.0,            // cells per second
  dashSpeed: 8.6,
  dashTime: 0.22,
  dashCooldown: 1.1,
  invulnerable: 1.6,
  hearts: 3,
  lantern: 3.4,          // sight radius in cells
};

export const SENTRY = {
  patrolSpeed: 1.7,     // cells per second
  chaseSpeed: 2.95,
  sight: 4.2,            // cells; needs line of sight down a corridor
  touch: 0.55,           // cells
  timePenalty: 8,        // seconds burned off the clock on a hit
};

export const SCORE = {
  gem: 50,
  key: 150,
  hourglass: 25,
  flare: 25,
  heart: 100,
  secondLeft: 10,
  underParStep: 4,
  levelClear: 500,
};

/**
 * The eight named depths. Each is harder for a reason: bigger boards, more keys
 * between you and the gate, faster and keener wisps, tighter clocks, and from
 * depth 4 the lantern itself shrinks. Past depth 8 the deep keeps going,
 * procedurally, with the last recipe scaled up.
 */
export const LEVELS = [
  { name: 'The Sunken Steps',   cols: 17, rows: 13, keys: 1, sentries: 1, gems: 8,  braid: 0.10, clock: 0.58, lantern: 3.6,
    theme: { floor: '#2a4258', floorAlt: '#324e68', wall: '#5b93bd', wallTop: '#6fb3d9', glow: '#ffd97a', accent: '#57e6c9' } },
  { name: 'Mosslight Hollow',   cols: 19, rows: 13, keys: 1, sentries: 2, gems: 10, braid: 0.12, clock: 0.55, lantern: 3.5,
    theme: { floor: '#294636', floorAlt: '#32543f', wall: '#5da374', wallTop: '#7fd79a', glow: '#ffe28a', accent: '#a8e063' } },
  { name: 'The Ember Vaults',   cols: 21, rows: 15, keys: 2, sentries: 2, gems: 12, braid: 0.12, clock: 0.52, lantern: 3.4,
    theme: { floor: '#453026', floorAlt: '#553a2c', wall: '#b87a58', wallTop: '#e09a6f', glow: '#ffc46b', accent: '#ff8a5c' } },
  { name: 'Violet Undercroft',  cols: 23, rows: 15, keys: 2, sentries: 3, gems: 14, braid: 0.14, clock: 0.50, lantern: 3.2,
    theme: { floor: '#382c54', floorAlt: '#46386a', wall: '#8468c4', wallTop: '#a58ae0', glow: '#ffe9a3', accent: '#c792ff' } },
  { name: 'The Drowned Archive', cols: 25, rows: 17, keys: 2, sentries: 3, gems: 16, braid: 0.15, clock: 0.48, lantern: 3.1,
    theme: { floor: '#22404c', floorAlt: '#2b505e', wall: '#4593a6', wallTop: '#5fc4d6', glow: '#fff0b3', accent: '#4de3ff' } },
  { name: 'Gilded Catacombs',   cols: 27, rows: 17, keys: 3, sentries: 4, gems: 18, braid: 0.16, clock: 0.46, lantern: 3.0,
    theme: { floor: '#42371f', floorAlt: '#524529', wall: '#b08f42', wallTop: '#e3c169', glow: '#fff3c4', accent: '#ffd94d' } },
  { name: 'The Howling Deep',   cols: 29, rows: 19, keys: 3, sentries: 5, gems: 20, braid: 0.17, clock: 0.44, lantern: 2.9,
    theme: { floor: '#402733', floorAlt: '#503240', wall: '#a65376', wallTop: '#d67ba3', glow: '#ffe6b3', accent: '#ff6b9d' } },
  { name: 'Heart of the Maze',  cols: 31, rows: 21, keys: 3, sentries: 6, gems: 24, braid: 0.18, clock: 0.42, lantern: 2.8,
    theme: { floor: '#22304e', floorAlt: '#2c3e63', wall: '#567ec2', wallTop: '#7ba7e8', glow: '#fff6cf', accent: '#6be8ff' } },
];

export const PALETTE = {
  backdrop: '#0a0e1a',
  panel: '#121a2e',
  panelEdge: '#2a3a5f',
  text: '#f2f5ff',
  muted: '#93a4c4',
  gold: '#ffd94d',
  danger: '#ff5c6e',
  good: '#57e6a9',
  ink: '#0a0e1a',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'lumen-deep.best';
