// Lumen Deep — the cartographer's maze.
//
// Explore a lantern-lit maze that charts itself onto your map as you walk,
// gather the brass keys hidden in its dead ends, dodge the wisp sentries
// that hunt by line of sight, and reach the golden exit gate before the
// lantern clock dies. Eight named depths, then the deep below, forever.
// Every run is timed and counted: clock, steps against par, keys, gems and
// charted share all live on the sidebar.
//
// This file is the glue: canvas scaling, the fixed-step loop, screen flow,
// and turning simulation events into sound. Rules live in world.js, maze
// generation in maze.js, drawing in render.js.

import { SoundBank } from './audio.js';
import { BEST_KEY, FIELD, STEP } from './config.js';
import { Input } from './input.js';
import { SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON, cellAtPoint, drawGame } from './render.js';
import { stageShot } from './shots.js';
import {
  EVENT_ALERT, EVENT_CHALK, EVENT_DASH, EVENT_FLARE, EVENT_GATE_LOCKED, EVENT_GEM,
  EVENT_HEART, EVENT_HIT, EVENT_HOURGLASS, EVENT_KEY, EVENT_LOSE, EVENT_WIN, World,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261212;
const shot = params.get('shot');

const world = new World(seed);
const sound = new SoundBank();
let screen = SCREEN_TITLE;
let best = Number(localStorage.getItem(BEST_KEY)) || 0;

if (shot) {
  const staged = stageShot(shot, world);
  screen = staged.screen;
  best = Math.max(best, staged.best);
}

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(FIELD.width * scale * dpr);
  canvas.height = Math.round(FIELD.height * scale * dpr);
  canvas.style.width = `${FIELD.width * scale}px`;
  canvas.style.height = `${FIELD.height * scale}px`;
  canvas.style.left = `${(window.innerWidth - FIELD.width * scale) / 2}px`;
  canvas.style.top = `${(window.innerHeight - FIELD.height * scale) / 2}px`;
  canvas.style.position = 'fixed';
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const input = new Input(canvas, (clientX, clientY) => {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) / rect.width * FIELD.width,
    y: (clientY - rect.top) / rect.height * FIELD.height,
  };
});

function announce(message) {
  status.textContent = message;
}

function saveBest() {
  if (world.score > best) {
    best = world.score;
    localStorage.setItem(BEST_KEY, String(best));
  }
}

function startRun() {
  world.score = 0;
  world.totalGems = 0;
  world.totalSteps = 0;
  world.totalTime = 0;
  world.loadLevel(1);
  screen = SCREEN_PLAY;
  announce(`Depth 1, ${world.recipe.name}. Find ${world.keysNeeded} key and reach the exit gate.`);
}

function handleAction(action, click) {
  sound.unlock();
  if (action === 'mute') {
    announce(sound.toggleMute() ? 'Sound muted.' : 'Sound on.');
    return;
  }
  if (screen === SCREEN_TITLE) {
    if (action === 'advance' || action === 'click') startRun();
    return;
  }
  if (screen === SCREEN_WON) {
    if (action === 'advance' || action === 'click') {
      world.loadLevel(world.level + 1);
      screen = SCREEN_PLAY;
      announce(`Depth ${world.level}, ${world.recipe.name}.`);
    }
    return;
  }
  if (screen === SCREEN_LOST) {
    if (action === 'advance' || action === 'click' || action === 'restart') {
      world.loadLevel(world.level);
      screen = SCREEN_PLAY;
    } else if (action === 'title') {
      startRun();
      screen = SCREEN_TITLE;
    }
    return;
  }
  if (action === 'pause') {
    screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
    return;
  }
  if (screen !== SCREEN_PLAY) return;
  if (action === 'restart') {
    world.loadLevel(world.level);
    announce(`Depth ${world.level} restarted.`);
  } else if (action === 'chalk') {
    if (world.dropChalk() & EVENT_CHALK) sound.chalk();
  } else if (action === 'click' && click) {
    const cell = cellAtPoint(world.maze, click.x, click.y);
    if (cell) world.setWaypoint(cell.x, cell.y);
  }
}

function playEvents(events) {
  if (events & EVENT_GEM) sound.gem(world.combo);
  if (events & EVENT_KEY) { sound.key(); announce(world.gateOpen ? 'Gate unlocked. Reach the exit.' : `Key ${world.keysHeld} of ${world.keysNeeded}.`); }
  if (events & EVENT_HOURGLASS) sound.hourglass();
  if (events & EVENT_FLARE) sound.flare();
  if (events & EVENT_HEART) sound.heart();
  if (events & EVENT_DASH) sound.dash();
  if (events & EVENT_ALERT) sound.alert();
  if (events & EVENT_GATE_LOCKED) { sound.gateLocked(); announce('The gate is locked. Find the remaining keys.'); }
  if (events & EVENT_HIT) { sound.hit(); announce(`A wisp hit you. ${world.player.hearts} hearts left.`); }
  if (events & EVENT_WIN) {
    sound.win();
    saveBest();
    screen = SCREEN_WON;
    announce(`Depth ${world.level} cleared with ${world.stars()} stars.`);
  }
  if (events & EVENT_LOSE) {
    sound.lose();
    saveBest();
    screen = SCREEN_LOST;
    announce(world.loseReason);
  }
}

let last = performance.now();
let accumulator = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = shot ? 12.5 : nowMs / 1000;
  let dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (shot) dt = 0;

  const { actions, click } = input.drain();
  for (const action of actions) handleAction(action, click);

  if (screen === SCREEN_PLAY && !shot) {
    accumulator += dt;
    const intent = input.direction();
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      accumulator -= STEP;
      guard += 1;
      playEvents(world.step(STEP, intent));
      if (screen !== SCREEN_PLAY) { accumulator = 0; break; }
    }
    sound.updateAmbient(dt, true);
  } else if (!shot) {
    world.updateFx(dt);
  }

  drawGame(ctx, world, screen, best, now);
}
requestAnimationFrame(frame);
