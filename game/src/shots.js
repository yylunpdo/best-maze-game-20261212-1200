// The screenshot scenes behind ?shot=play|title|deep|win. Each one plays the
// real rules forward from a fresh world with a pathfinding autopilot (the
// same mouse-waypoint route a player would click: nearest key first, a gem
// detour, then the gate), so every frame is what a real run looks like and
// the same seed always gives the same frame.

import { STEP } from './config.js';
import { bfs, cellIndex } from './maze.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const IDLE = { dx: 0, dy: 0, dash: false };

/** Nearest unclaimed key by corridor distance, or null when the gate is open. */
function nextKey(world) {
  const { dist } = bfs(world.maze, world.player.cellX, world.player.cellY);
  let best = null;
  let bestDist = Infinity;
  for (const key of world.keys) {
    if (key.taken) continue;
    const d = dist[cellIndex(world.maze, key.x, key.y)];
    if (d !== -1 && d < bestDist) { bestDist = d; best = key; }
  }
  return best;
}

/** Nearest unclaimed gem within reach, for a believable detour. */
function nearbyGem(world, maxDist) {
  const { dist } = bfs(world.maze, world.player.cellX, world.player.cellY);
  let best = null;
  let bestDist = maxDist;
  for (const gem of world.gems) {
    if (gem.taken) continue;
    const d = dist[cellIndex(world.maze, gem.x, gem.y)];
    if (d !== -1 && d < bestDist) { bestDist = d; best = gem; }
  }
  return best;
}

/**
 * Walk the autopilot toward its current objective for up to maxSeconds,
 * stopping early when done(world) says the scene is staged.
 */
function autopilotRun(world, maxSeconds, done) {
  let chalkDropped = false;
  for (let t = 0; t < maxSeconds; t += STEP) {
    if (world.phase !== 'play' || done(world)) break;
    if (!world.waypoint) {
      const key = nextKey(world);
      const gem = key ? nearbyGem(world, 7) : nearbyGem(world, 5);
      const target = gem || key || world.exit;
      world.setWaypoint(target.x, target.y);
      if (!world.waypoint) break;
    }
    world.step(STEP, IDLE);
    if (!chalkDropped && world.steps > 14) {
      world.dropChalk();
      chalkDropped = true;
    }
  }
}

/**
 * Set `world` to the named scene and return the screen to draw and the best
 * score to show. Unknown names stage the cover scene.
 */
export function stageShot(name, world) {
  if (name === 'title') {
    world.loadLevel(1);
    autopilotRun(world, 9, (w) => w.exploredShare > 0.30);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'deep') {
    world.score = 2450;
    world.loadLevel(5);
    world.clock = Math.round(world.clockTotal * 0.62);
    world.player.hearts = 5;
    autopilotRun(world, 55, (w) => w.exploredShare > 0.44 && w.keysHeld >= 1);
    world.player.hearts = Math.min(world.player.hearts, 3);
    return { screen: SCREEN_PLAY, best: 2450 };
  }
  if (name === 'win') {
    world.loadLevel(1);
    world.player.hearts = 9;
    autopilotRun(world, 240, () => false);
    if (world.phase !== 'won') {
      // A stubborn wisp can end the staged run; walk it again with the
      // clock topped up so the clear screen is what gets photographed.
      world.loadLevel(1);
      world.player.hearts = 9;
      world.clock = world.clockTotal * 2;
      autopilotRun(world, 240, () => false);
    }
    world.player.hearts = Math.min(world.player.hearts, 3);
    return { screen: world.phase === 'won' ? SCREEN_WON : SCREEN_PLAY, best: world.score };
  }
  // play (the cover): mid-run on depth 1 — key in hand, map half charted,
  // gems banked, clock ticking, gate still to reach.
  world.loadLevel(1);
  world.player.hearts = 5;
  autopilotRun(world, 70, (w) => w.exploredShare > 0.38 && w.keysHeld >= 1 && w.gemsHeld >= 2 && Math.hypot(w.exit.x - w.player.cellX, w.exit.y - w.player.cellY) > 5);
  world.player.hearts = Math.min(world.player.hearts, 3);
  world.floaters = [];
  return { screen: SCREEN_PLAY, best: 0 };
}
