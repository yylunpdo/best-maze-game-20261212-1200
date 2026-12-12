// All drawing for Lumen Deep: the lantern-lit board, the cartographer's
// sidebar with its filling minimap, and the title / pause / clear / lost
// screens. Pure canvas, no images: every wall, wisp and key is drawn here.
//
// Readability rules the art follows: the whole maze is always faintly
// visible, charted corridors glow warm, the exit burns gold with a light
// pillar you can find at a glance, and the sidebar carries the run's numbers
// (clock, steps against par, keys, gems, charted share) in type big enough
// to read shrunk to a thumbnail.

import { BOARD, FIELD, FONT, PALETTE, SIDEBAR } from './config.js';
import { WALL_E, WALL_N, WALL_S, WALL_W, cellIndex } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WON = 'won';
export const SCREEN_LOST = 'lost';

const GEM_COLOURS = ['#7df0ff', '#ff8fd6', '#a8ff8f', '#ffd94d'];

/** Board geometry for a maze: cell size and the board's top-left corner. */
export function boardGeometry(maze) {
  const cell = Math.min(BOARD.width / maze.cols, BOARD.height / maze.rows);
  return {
    cell,
    x: BOARD.x + (BOARD.width - cell * maze.cols) / 2,
    y: BOARD.y + (BOARD.height - cell * maze.rows) / 2,
    width: cell * maze.cols,
    height: cell * maze.rows,
  };
}

/** Which maze cell a logical point falls in, or null outside the board. */
export function cellAtPoint(maze, px, py) {
  const g = boardGeometry(maze);
  const cx = Math.floor((px - g.x) / g.cell);
  const cy = Math.floor((py - g.y) / g.cell);
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return null;
  return { x: cx, y: cy };
}

function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = PALETTE.text, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function formatClock(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function drawGame(ctx, world, screen, best, now) {
  drawBackdrop(ctx, now);
  drawHeader(ctx, world, best);
  const g = boardGeometry(world.maze);
  ctx.save();
  if (world.shake > 0) {
    const amount = world.shake * 14;
    ctx.translate(Math.sin(now * 61) * amount, Math.cos(now * 53) * amount * 0.7);
  }
  drawBoard(ctx, world, g, now);
  ctx.restore();
  drawSidebar(ctx, world, now);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, best, now);
  else if (screen === SCREEN_PAUSED) drawPause(ctx);
  else if (screen === SCREEN_WON) drawClear(ctx, world, now);
  else if (screen === SCREEN_LOST) drawLost(ctx, world);
}

function drawBackdrop(ctx, now) {
  const gradient = ctx.createRadialGradient(FIELD.width / 2, 300, 120, FIELD.width / 2, 380, 900);
  gradient.addColorStop(0, '#16203c');
  gradient.addColorStop(0.6, '#0d1428');
  gradient.addColorStop(1, PALETTE.backdrop);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Drifting dust motes in the dark.
  ctx.fillStyle = 'rgba(180,205,255,0.35)';
  for (let i = 0; i < 46; i += 1) {
    const x = ((i * 173.3 + now * (4 + (i % 5))) % FIELD.width);
    const y = (i * 97.7 + Math.sin(now * 0.6 + i) * 9) % FIELD.height;
    ctx.globalAlpha = 0.12 + (i % 4) * 0.07;
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHeader(ctx, world, best) {
  text(ctx, '✦ LUMEN DEEP', 28, 34, 30, PALETTE.gold);
  text(ctx, `Depth ${world.level} · ${world.recipe.name}`, 28, 62, 17, PALETTE.muted, 'left', 600);
  text(ctx, `SCORE ${world.score.toLocaleString('en-US')}`, FIELD.width - 28, 34, 28, PALETTE.text, 'right');
  text(ctx, best > 0 ? `best ${best.toLocaleString('en-US')}` : 'chart the deep, find the gate', FIELD.width - 28, 62, 15, PALETTE.muted, 'right', 600);
}

function drawBoard(ctx, world, g, now) {
  const { maze, recipe } = world;
  const theme = recipe.theme;
  panel(ctx, g.x - 12, g.y - 12, g.width + 24, g.height + 24, '#0d1526');

  // Floors: charted corridors warm and clear, uncharted stone in the gloom.
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const charted = world.explored[cellIndex(maze, x, y)] === 1;
      ctx.fillStyle = charted
        ? ((x + y) % 2 === 0 ? theme.floor : theme.floorAlt)
        : ((x + y) % 2 === 0 ? '#18263f' : '#141f35');
      ctx.fillRect(g.x + x * g.cell, g.y + y * g.cell, g.cell + 0.5, g.cell + 0.5);
    }
  }

  drawExit(ctx, world, g, now);
  drawStartMarker(ctx, world, g);
  drawPickups(ctx, world, g, now);
  drawChalk(ctx, world, g);
  drawWaypoint(ctx, world, g, now);
  drawWalls(ctx, world, g);
  drawSentries(ctx, world, g, now);
  drawPlayer(ctx, world, g, now);
  drawParticles(ctx, world, g);
  drawLanternDarkness(ctx, world, g, now);
  drawFloaters(ctx, world, g);
}

function drawWalls(ctx, world, g) {
  const { maze, recipe } = world;
  const theme = recipe.theme;
  const thickness = Math.max(4, g.cell * 0.17);
  ctx.lineCap = 'round';
  // Two passes: a dark body, then a lit top edge, so walls read as raised stone.
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? '#0a0f1e' : theme.wall;
    ctx.lineWidth = pass === 0 ? thickness + 3 : thickness;
    ctx.beginPath();
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const walls = maze.walls[cellIndex(maze, x, y)];
        const charted = world.explored[cellIndex(maze, x, y)] === 1;
        if (pass === 1 && !charted) continue;
        const left = g.x + x * g.cell;
        const top = g.y + y * g.cell;
        if (walls & WALL_N) { ctx.moveTo(left, top); ctx.lineTo(left + g.cell, top); }
        if (walls & WALL_W) { ctx.moveTo(left, top); ctx.lineTo(left, top + g.cell); }
        if (y === maze.rows - 1 && (walls & WALL_S)) { ctx.moveTo(left, top + g.cell); ctx.lineTo(left + g.cell, top + g.cell); }
        if (x === maze.cols - 1 && (walls & WALL_E)) { ctx.moveTo(left + g.cell, top); ctx.lineTo(left + g.cell, top + g.cell); }
      }
    }
    ctx.stroke();
  }
  // Uncharted walls: a whisper of the maze's shape, never the detail.
  ctx.strokeStyle = 'rgba(110,145,205,0.48)';
  ctx.lineWidth = Math.max(2.5, thickness * 0.62);
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (world.explored[cellIndex(maze, x, y)] === 1) continue;
      const walls = maze.walls[cellIndex(maze, x, y)];
      const left = g.x + x * g.cell;
      const top = g.y + y * g.cell;
      if (walls & WALL_N) { ctx.moveTo(left, top); ctx.lineTo(left + g.cell, top); }
      if (walls & WALL_W) { ctx.moveTo(left, top); ctx.lineTo(left, top + g.cell); }
      if (y === maze.rows - 1 && (walls & WALL_S)) { ctx.moveTo(left, top + g.cell); ctx.lineTo(left + g.cell, top + g.cell); }
      if (x === maze.cols - 1 && (walls & WALL_E)) { ctx.moveTo(left + g.cell, top); ctx.lineTo(left + g.cell, top + g.cell); }
    }
  }
  ctx.stroke();
  // Lit cap on charted wall tops.
  ctx.strokeStyle = theme.wallTop;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(1.6, thickness * 0.34);
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (world.explored[cellIndex(maze, x, y)] !== 1) continue;
      const walls = maze.walls[cellIndex(maze, x, y)];
      const left = g.x + x * g.cell;
      const top = g.y + y * g.cell;
      if (walls & WALL_N) { ctx.moveTo(left, top - thickness * 0.22); ctx.lineTo(left + g.cell, top - thickness * 0.22); }
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawExit(ctx, world, g, now) {
  const cx = g.x + (world.exit.x + 0.5) * g.cell;
  const cy = g.y + (world.exit.y + 0.5) * g.cell;
  const pulse = 0.5 + Math.sin(now * 3.2) * 0.5;
  // Beacon pillar: the way out advertises itself across the dark.
  const beam = ctx.createLinearGradient(cx, g.y - 6, cx, cy);
  beam.addColorStop(0, 'rgba(255,217,77,0)');
  beam.addColorStop(1, `rgba(255,217,77,${0.20 + pulse * 0.14})`);
  ctx.fillStyle = beam;
  ctx.fillRect(cx - g.cell * 0.30, g.y - 6, g.cell * 0.60, cy - g.y + 6);
  // Portal ring.
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, g.cell * 0.95);
  glow.addColorStop(0, 'rgba(255,240,180,0.95)');
  glow.addColorStop(0.45, 'rgba(255,199,64,0.55)');
  glow.addColorStop(1, 'rgba(255,199,64,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(3, g.cell * 0.10);
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * (0.34 + pulse * 0.03), now * 1.4, now * 1.4 + Math.PI * 1.65);
  ctx.stroke();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = Math.max(2, g.cell * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * 0.22, -now * 2.1, -now * 2.1 + Math.PI * 1.4);
  ctx.stroke();
  const labelY = Math.max(g.y + 15, Math.min(g.y + g.height - 15,
    world.exit.y === 0 ? cy + g.cell * 0.66 : cy - g.cell * 0.60));
  text(ctx, 'EXIT', cx, labelY, Math.max(12, g.cell * 0.34), PALETTE.gold, 'center', 900);
  if (!world.gateOpen) {
    // Padlock + key pips: the gate's price, readable at a glance.
    const s = g.cell * 0.30;
    ctx.fillStyle = '#2a2113';
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - s / 2, cy - s * 0.28, s, s * 0.78, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.28, s * 0.30, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.08, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStartMarker(ctx, world, g) {
  const cx = g.x + (world.start.x + 0.5) * g.cell;
  const cy = g.y + (world.start.y + 0.5) * g.cell;
  ctx.strokeStyle = 'rgba(147,164,196,0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * 0.30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'START', cx, cy + g.cell * 0.52, Math.max(9, g.cell * 0.22), PALETTE.muted, 'center', 800);
}

function drawPickups(ctx, world, g, now) {
  const at = (item) => ({ x: g.x + (item.x + 0.5) * g.cell, y: g.y + (item.y + 0.5) * g.cell });
  const charted = (item) => world.explored[cellIndex(world.maze, item.x, item.y)] === 1;
  for (const gem of world.gems) {
    if (gem.taken || !charted(gem)) continue;
    const { x, y } = at(gem);
    const bob = Math.sin(now * 3 + gem.x * 1.7 + gem.y) * g.cell * 0.05;
    const s = g.cell * 0.20;
    ctx.fillStyle = GEM_COLOURS[gem.hue];
    ctx.shadowColor = GEM_COLOURS[gem.hue];
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(x, y - s + bob);
    ctx.lineTo(x + s * 0.72, y + bob);
    ctx.lineTo(x, y + s + bob);
    ctx.lineTo(x - s * 0.72, y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x - s * 0.2, y - s * 0.3 + bob, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const key of world.keys) {
    if (key.taken) continue;
    const { x, y } = at(key);
    // Keys glint through the dark: worth finding, so they advertise.
    const seen = charted(key);
    const bob = Math.sin(now * 2.6 + key.x) * g.cell * 0.05;
    ctx.globalAlpha = seen ? 1 : 0.55 + Math.sin(now * 4) * 0.25;
    ctx.strokeStyle = PALETTE.gold;
    ctx.fillStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(3, g.cell * 0.09);
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = seen ? 14 : 8;
    ctx.beginPath();
    ctx.arc(x - g.cell * 0.13, y - g.cell * 0.10 + bob, g.cell * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - g.cell * 0.02, y + bob);
    ctx.lineTo(x + g.cell * 0.26, y + g.cell * 0.20 + bob);
    ctx.moveTo(x + g.cell * 0.15, y + g.cell * 0.11 + bob);
    ctx.lineTo(x + g.cell * 0.24, y + g.cell * 0.02 + bob);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    if (seen) text(ctx, 'KEY', x, y - g.cell * 0.48, Math.max(10, g.cell * 0.26), PALETTE.gold, 'center', 900);
  }
  for (const glass of world.hourglasses) {
    if (glass.taken || !charted(glass)) continue;
    const { x, y } = at(glass);
    const s = g.cell * 0.20;
    ctx.strokeStyle = PALETTE.good;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.lineTo(x + s, y + s);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = PALETTE.good;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.6, y + s * 0.75); ctx.lineTo(x + s * 0.6, y + s * 0.75); ctx.lineTo(x, y + s * 0.1);
    ctx.closePath();
    ctx.fill();
    text(ctx, '+12s', x, y - g.cell * 0.46, Math.max(10, g.cell * 0.26), PALETTE.good, 'center', 900);
  }
  for (const flare of world.flares) {
    if (flare.taken || !charted(flare)) continue;
    const { x, y } = at(flare);
    ctx.fillStyle = '#ffb35c';
    ctx.shadowColor = '#ffb35c';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x, y, g.cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffb35c';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + now * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * g.cell * 0.20, y + Math.sin(a) * g.cell * 0.20);
      ctx.lineTo(x + Math.cos(a) * g.cell * 0.30, y + Math.sin(a) * g.cell * 0.30);
      ctx.stroke();
    }
    text(ctx, 'FLARE', x, y - g.cell * 0.48, Math.max(10, g.cell * 0.26), '#ffb35c', 'center', 900);
  }
  for (const heart of world.heartPickups) {
    if (heart.taken || !charted(heart)) continue;
    const { x, y } = at(heart);
    drawHeart(ctx, x, y, g.cell * 0.24, '#ff5c7a');
  }
}

function drawHeart(ctx, x, y, s, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.85);
  ctx.fill();
}

function drawChalk(ctx, world, g) {
  ctx.strokeStyle = 'rgba(232,242,255,0.9)';
  ctx.lineWidth = Math.max(2.4, g.cell * 0.07);
  ctx.lineCap = 'round';
  for (const at of world.chalk) {
    const cx = g.x + ((at % world.maze.cols) + 0.5) * g.cell;
    const cy = g.y + (Math.floor(at / world.maze.cols) + 0.5) * g.cell;
    const s = g.cell * 0.20;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
  }
}

function drawWaypoint(ctx, world, g, now) {
  if (!world.waypoint) return;
  ctx.fillStyle = 'rgba(125,240,255,0.75)';
  for (const cell of world.waypointPath) {
    ctx.beginPath();
    ctx.arc(g.x + (cell.x + 0.5) * g.cell, g.y + (cell.y + 0.5) * g.cell, Math.max(2.5, g.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  const cx = g.x + (world.waypoint.x + 0.5) * g.cell;
  const cy = g.y + (world.waypoint.y + 0.5) * g.cell;
  ctx.strokeStyle = '#7df0ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * (0.30 + Math.sin(now * 5) * 0.05), 0, Math.PI * 2);
  ctx.stroke();
}

function drawSentries(ctx, world, g, now) {
  for (const sentry of world.sentries) {
    const charted = world.explored[cellIndex(world.maze, Math.floor(sentry.x), Math.floor(sentry.y))] === 1;
    if (!charted && sentry.mode !== 'chase') continue;
    const x = g.x + sentry.x * g.cell;
    const y = g.y + sentry.y * g.cell + Math.sin(now * 4 + sentry.phase) * g.cell * 0.05;
    const chase = sentry.mode === 'chase';
    const body = chase ? '#ff5c6e' : '#b48cff';
    const glow = ctx.createRadialGradient(x, y, 2, x, y, g.cell * 0.85);
    glow.addColorStop(0, chase ? 'rgba(255,92,110,0.50)' : 'rgba(150,110,255,0.42)');
    glow.addColorStop(1, 'rgba(120,90,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, g.cell * 0.85, 0, Math.PI * 2);
    ctx.fill();
    // Wisp flame body with a wavy tail.
    const s = g.cell * 0.30;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x, y - s * 1.25);
    ctx.bezierCurveTo(x + s * 0.95, y - s * 0.5, x + s * 0.8, y + s * 0.55, x + s * 0.42, y + s * 1.05);
    ctx.quadraticCurveTo(x + s * 0.14, y + s * 0.62, x, y + s * 1.12);
    ctx.quadraticCurveTo(x - s * 0.14, y + s * 0.62, x - s * 0.42, y + s * 1.05);
    ctx.bezierCurveTo(x - s * 0.8, y + s * 0.55, x - s * 0.95, y - s * 0.5, x, y - s * 1.25);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.ellipse(x, y - s * 0.18, s * 0.42, s * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1030';
    const look = chase ? 0.10 : 0.04;
    ctx.beginPath();
    ctx.arc(x - s * 0.20, y - s * 0.28, s * 0.11, 0, Math.PI * 2);
    ctx.arc(x + s * 0.20, y - s * 0.28, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a1030';
    ctx.lineWidth = Math.max(1.8, s * 0.09);
    ctx.beginPath();
    if (chase) ctx.arc(x, y + s * 0.28, s * 0.20, Math.PI * 1.08, Math.PI * 1.92);
    else ctx.arc(x, y + s * 0.02, s * 0.18, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    void look;
    if (sentry.alert > 0) {
      text(ctx, '!', x, y - s * 1.75, Math.max(18, g.cell * 0.5), PALETTE.danger, 'center', 900);
    }
  }
}

function drawPlayer(ctx, world, g, now) {
  const p = world.player;
  if (p.invulnerable > 0 && Math.floor(now * 14) % 2 === 0 && world.phase === 'play') ctx.globalAlpha = 0.45;
  const x = g.x + p.x * g.cell;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * g.cell * 0.06 : Math.sin(now * 2.4) * g.cell * 0.02;
  const y = g.y + p.y * g.cell - bob;
  const s = g.cell * 0.39;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.40)';
  ctx.beginPath();
  ctx.ellipse(x, g.y + p.y * g.cell + s * 0.95, s * 0.85, s * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const sway = p.moving ? Math.sin(p.walkPhase) * s * 0.10 : 0;
  ctx.fillStyle = '#2e8f86';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.05);
  ctx.bezierCurveTo(x + s * 0.92, y - s * 0.45, x + s * 0.78 + sway, y + s * 0.75, x + s * 0.52, y + s * 1.02);
  ctx.quadraticCurveTo(x, y + s * 0.78, x - s * 0.52, y + s * 1.02);
  ctx.bezierCurveTo(x - s * 0.78 + sway, y + s * 0.75, x - s * 0.92, y - s * 0.45, x, y - s * 1.05);
  ctx.fill();
  ctx.fillStyle = '#3fb8ab';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.05);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 0.6, x + s * 0.48, y + s * 0.4, x + s * 0.30, y + s * 0.92);
  ctx.quadraticCurveTo(x, y + s * 0.72, x - s * 0.30, y + s * 0.92);
  ctx.bezierCurveTo(x - s * 0.48, y + s * 0.4, x - s * 0.55, y - s * 0.6, x, y - s * 1.05);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.52, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f6b63';
  ctx.lineWidth = s * 0.20;
  ctx.beginPath();
  ctx.arc(x, y - s * 0.58, s * 0.50, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  const lookX = Math.cos(p.facing) * s * 0.10;
  const lookY = Math.sin(p.facing) * s * 0.07;
  ctx.fillStyle = '#233044';
  ctx.beginPath();
  ctx.arc(x - s * 0.16 + lookX, y - s * 0.52 + lookY, s * 0.075, 0, Math.PI * 2);
  ctx.arc(x + s * 0.16 + lookX, y - s * 0.52 + lookY, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b36b4d';
  ctx.lineWidth = Math.max(1.6, s * 0.07);
  ctx.beginPath();
  ctx.arc(x + lookX, y - s * 0.36 + lookY, s * 0.14, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // Scarf.
  ctx.fillStyle = '#ffb35c';
  ctx.beginPath();
  ctx.roundRect(x - s * 0.40, y - s * 0.16, s * 0.80, s * 0.24, s * 0.12);
  ctx.fill();
  // The lantern, held toward the facing.
  const lx = x + Math.cos(p.facing) * s * 0.95;
  const ly = y + s * 0.28 + Math.sin(p.facing) * s * 0.45 + Math.sin(now * 5) * s * 0.04;
  ctx.strokeStyle = '#8a6d2f';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(p.facing) * s * 0.45, y + s * 0.10);
  ctx.lineTo(lx, ly - s * 0.30);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a3';
  ctx.shadowColor = '#ffd94d';
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.roundRect(lx - s * 0.20, ly - s * 0.30, s * 0.40, s * 0.52, s * 0.10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8a6d2f';
  ctx.lineWidth = Math.max(1.8, s * 0.07);
  ctx.beginPath();
  ctx.roundRect(lx - s * 0.20, ly - s * 0.30, s * 0.40, s * 0.52, s * 0.10);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, world, g) {
  for (const particle of world.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(g.x + particle.x * g.cell, g.y + particle.y * g.cell, Math.max(1.6, particle.size * g.cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLanternDarkness(ctx, world, g, now) {
  const p = world.player;
  const x = g.x + p.x * g.cell;
  const y = g.y + p.y * g.cell;
  const flicker = 1 + Math.sin(now * 7.3) * 0.015 + Math.sin(now * 13.7) * 0.01;
  const radius = world.recipe.lantern * g.cell * flicker + world.flareFlash * g.cell * 3.2;
  const dark = ctx.createRadialGradient(x, y, radius * 0.35, x, y, radius * 1.85);
  dark.addColorStop(0, 'rgba(4,8,20,0)');
  dark.addColorStop(0.55, 'rgba(4,8,20,0.10)');
  dark.addColorStop(1, 'rgba(4,8,20,0.40)');
  ctx.fillStyle = dark;
  ctx.fillRect(g.x - 12, g.y - 12, g.width + 24, g.height + 24);
  // Warm pool of lantern light.
  const warm = ctx.createRadialGradient(x, y, 4, x, y, radius);
  warm.addColorStop(0, 'rgba(255,217,122,0.26)');
  warm.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(g.x - 12, g.y - 12, g.width + 24, g.height + 24);
  if (world.flareFlash > 0) {
    ctx.fillStyle = `rgba(255,200,110,${world.flareFlash * 0.16})`;
    ctx.fillRect(g.x - 12, g.y - 12, g.width + 24, g.height + 24);
  }
  // Compass to the exit at the lantern's edge: the way out is never a guess.
  if (world.phase === 'play') {
    const angle = Math.atan2(world.exit.y + 0.5 - p.y, world.exit.x + 0.5 - p.x);
    const dist = Math.hypot(world.exit.x + 0.5 - p.x, world.exit.y + 0.5 - p.y);
    if (dist > world.recipe.lantern) {
      const cx = x + Math.cos(angle) * radius * 0.82;
      const cy = y + Math.sin(angle) * radius * 0.82;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(255,217,77,0.92)';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-7, -8);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      text(ctx, 'EXIT', cx, cy - 20, 12, PALETTE.gold, 'center', 900);
    }
  }
}

function drawFloaters(ctx, world, g) {
  for (const floater of world.floaters) {
    ctx.globalAlpha = Math.min(1, floater.life * 1.6);
    text(ctx, floater.text, g.x + floater.x * g.cell, g.y + floater.y * g.cell, Math.max(15, g.cell * 0.42), floater.colour, 'center', 900);
  }
  ctx.globalAlpha = 1;
}

function drawSidebar(ctx, world, now) {
  const { x, y, width } = SIDEBAR;
  panel(ctx, x, y, width, SIDEBAR.height);
  text(ctx, '🗺 CARTOGRAPHER’S MAP', x + width / 2, y + 26, 17, PALETTE.gold, 'center', 900);
  drawMinimap(ctx, world, x + 18, y + 46, width - 36, 172, now);

  let rowY = y + 46 + 172 + 30;
  const stat = (label, value, colour = PALETTE.text, size = 21) => {
    text(ctx, label, x + 22, rowY, 15, PALETTE.muted, 'left', 800);
    text(ctx, value, x + width - 22, rowY, size, colour, 'right', 900);
    rowY += 34;
  };

  // The clock, with its bar: red and pulsing under thirty seconds.
  const urgent = world.clock < 30 && world.phase === 'play';
  stat('⏱ TIME LEFT', formatClock(world.clock), urgent ? PALETTE.danger : PALETTE.text, 30);
  const barW = width - 44;
  ctx.fillStyle = '#1c2947';
  ctx.beginPath();
  ctx.roundRect(x + 22, rowY - 14, barW, 10, 5);
  ctx.fill();
  ctx.fillStyle = urgent ? (Math.floor(now * 4) % 2 ? PALETTE.danger : '#ff9aa5') : PALETTE.good;
  ctx.beginPath();
  ctx.roundRect(x + 22, rowY - 14, Math.max(0, barW * Math.min(1, world.clock / world.clockTotal)), 10, 5);
  ctx.fill();
  rowY += 16;

  stat('👣 STEPS / PAR', `${world.steps} / ${world.par}`, world.steps <= world.par ? PALETTE.good : PALETTE.text);
  stat('🗝 KEYS', `${world.keysHeld} / ${world.keysNeeded}${world.gateOpen ? ' · GATE OPEN' : ''}`, world.gateOpen ? PALETTE.good : PALETTE.gold);
  stat('◆ GEMS', `${world.gemsHeld} / ${world.gems.length}`, '#7df0ff');
  stat('🧭 CHARTED', `${Math.round(world.exploredShare * 100)}%`, world.recipe.theme.accent);
  if (world.combo >= 2) stat('✦ GEM COMBO', `×${world.combo}`, PALETTE.gold);

  // Hearts and tools.
  text(ctx, 'HEARTS', x + 22, rowY, 15, PALETTE.muted, 'left', 800);
  for (let i = 0; i < Math.max(3, world.player.hearts); i += 1) {
    drawHeart(ctx, x + width - 34 - i * 34, rowY, 11, i < world.player.hearts ? '#ff5c7a' : '#33415f');
  }
  rowY += 36;
  text(ctx, `✎ chalk ×${world.chalkLeft} (C)`, x + 22, rowY, 15, PALETTE.muted, 'left', 700);
  const dashReady = world.player.dashCooldown <= 0;
  text(ctx, dashReady ? '💨 dash ready (Shift)' : '💨 dash…', x + width - 22, rowY, 15, dashReady ? PALETTE.good : PALETTE.muted, 'right', 700);
  rowY += 30;

  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 18, rowY);
  ctx.lineTo(x + width - 18, rowY);
  ctx.stroke();
  rowY += 22;
  const controls = [
    'WASD / arrows — walk',
    'Click a corridor — pathfind there',
    'Shift / Space — dash · C — chalk mark',
    'P pause · R restart · M mute',
  ];
  for (const line of controls) {
    text(ctx, line, x + width / 2, rowY, 14.5, PALETTE.muted, 'center', 600);
    rowY += 23;
  }
}

function drawMinimap(ctx, world, x, y, w, h, now) {
  const { maze } = world;
  ctx.fillStyle = '#0a1122';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  const cell = Math.min((w - 16) / maze.cols, (h - 16) / maze.rows);
  const ox = x + (w - cell * maze.cols) / 2;
  const oy = y + (h - cell * maze.rows) / 2;
  // Charted cells fill in as you explore; the rest is blank parchment-dark.
  for (let cy = 0; cy < maze.rows; cy += 1) {
    for (let cx = 0; cx < maze.cols; cx += 1) {
      if (world.explored[cellIndex(maze, cx, cy)] !== 1) continue;
      ctx.fillStyle = (cx + cy) % 2 === 0 ? '#2b4a73' : '#33567f';
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell - 0.5, cell - 0.5);
    }
  }
  // Walls of charted cells, so the map reads as corridors, not blobs.
  ctx.strokeStyle = '#8fc3e8';
  ctx.lineWidth = Math.max(1.2, cell * 0.16);
  ctx.beginPath();
  for (let cy = 0; cy < maze.rows; cy += 1) {
    for (let cx = 0; cx < maze.cols; cx += 1) {
      if (world.explored[cellIndex(maze, cx, cy)] !== 1) continue;
      const walls = maze.walls[cellIndex(maze, cx, cy)];
      const left = ox + cx * cell;
      const top = oy + cy * cell;
      if (walls & WALL_N) { ctx.moveTo(left, top); ctx.lineTo(left + cell, top); }
      if (walls & WALL_W) { ctx.moveTo(left, top); ctx.lineTo(left, top + cell); }
      if (cy === maze.rows - 1 && (walls & WALL_S)) { ctx.moveTo(left, top + cell); ctx.lineTo(left + cell, top + cell); }
      if (cx === maze.cols - 1 && (walls & WALL_E)) { ctx.moveTo(left + cell, top); ctx.lineTo(left + cell, top + cell); }
    }
  }
  ctx.stroke();
  // Chalk marks survive on the map.
  ctx.strokeStyle = '#e8f2ff';
  ctx.lineWidth = 1.8;
  for (const at of world.chalk) {
    const cx = ox + ((at % maze.cols) + 0.5) * cell;
    const cy = oy + (Math.floor(at / maze.cols) + 0.5) * cell;
    const s = Math.max(3, cell * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
  }
  // Exit star and unclaimed keys: goals the map always remembers.
  const exitX = ox + (world.exit.x + 0.5) * cell;
  const exitY = oy + (world.exit.y + 0.5) * cell;
  ctx.fillStyle = PALETTE.gold;
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 9;
  drawStar(ctx, exitX, exitY, Math.max(6, cell * 0.62), now * 0.8);
  ctx.shadowBlur = 0;
  for (const key of world.keys) {
    if (key.taken) continue;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(3, cell * 0.30), 0, Math.PI * 2);
    ctx.fill();
  }
  // You, pulsing.
  const px = ox + world.player.x * cell;
  const py = oy + world.player.y * cell;
  ctx.strokeStyle = 'rgba(87,230,201,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(6, cell * 0.55) + Math.sin(now * 4) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#57e6c9';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.5, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
}

function drawStar(ctx, x, y, radius, rotation) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const a = rotation + (i / 10) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function overlay(ctx, alpha = 0.55) {
  ctx.fillStyle = `rgba(5,8,18,${alpha})`;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawTitle(ctx, world, best, now) {
  overlay(ctx, 0.42);
  const cx = FIELD.width / 2;
  panel(ctx, cx - 430, 92, 860, 536, 'rgba(13,20,40,0.94)');
  text(ctx, '✦ LUMEN DEEP ✦', cx, 168, 74, PALETTE.gold, 'center', 900);
  text(ctx, 'The Cartographer’s Maze', cx, 224, 30, '#7df0ff', 'center', 700);
  text(ctx, 'Chart the dark. Gather the brass keys. Outrun the wisps.', cx, 266, 20, PALETTE.text, 'center', 600);
  text(ctx, 'Reach the golden EXIT gate before the lantern clock dies.', cx, 296, 20, PALETTE.text, 'center', 600);

  const cards = [
    ['🗺', 'MAP FILLS AS YOU GO', 'Your lantern charts every corridor'],
    ['🗝', 'KEYS OPEN THE GATE', 'Dead ends hide them — detour or starve'],
    ['👻', 'WISPS HUNT BY SIGHT', 'A touch burns a heart and 8 seconds'],
    ['⏱', 'TIMED & COUNTED', 'Beat par steps, bank the seconds left'],
  ];
  cards.forEach((card, i) => {
    const x = cx - 400 + i * 202;
    panel(ctx, x, 330, 190, 128, '#16223f');
    text(ctx, card[0], x + 95, 362, 34, PALETTE.text, 'center');
    text(ctx, card[1], x + 95, 398, 14.5, PALETTE.gold, 'center', 900);
    const words = card[2].split(' ');
    let line = '';
    let lineY = 422;
    for (const word of words) {
      if ((line + word).length > 22) { text(ctx, line.trim(), x + 95, lineY, 13.5, PALETTE.muted, 'center', 600); lineY += 18; line = ''; }
      line += `${word} `;
    }
    text(ctx, line.trim(), x + 95, lineY, 13.5, PALETTE.muted, 'center', 600);
  });

  const pulse = 0.75 + Math.sin(now * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Press ENTER or click to descend', cx, 512, 28, PALETTE.good, 'center', 900);
  ctx.globalAlpha = 1;
  text(ctx, 'WASD / arrows walk · click pathfinds · Shift dash · C chalk · 8 depths, then the deep below', cx, 556, 16, PALETTE.muted, 'center', 600);
  if (best > 0) text(ctx, `Best score ${best.toLocaleString('en-US')}`, cx, 590, 16, PALETTE.gold, 'center', 700);
  void world;
}

function drawPause(ctx) {
  overlay(ctx, 0.55);
  const cx = FIELD.width / 2;
  panel(ctx, cx - 260, 240, 520, 240, 'rgba(13,20,40,0.95)');
  text(ctx, '⏸ PAUSED', cx, 310, 46, PALETTE.text, 'center', 900);
  text(ctx, 'The wisps wait. So does the clock.', cx, 362, 19, PALETTE.muted, 'center', 600);
  text(ctx, 'P / Esc resume · R restart depth', cx, 416, 18, PALETTE.good, 'center', 800);
}

function drawClear(ctx, world, now) {
  overlay(ctx, 0.45);
  const cx = FIELD.width / 2;
  panel(ctx, cx - 340, 108, 680, 504, 'rgba(13,20,40,0.95)');
  text(ctx, `Depth ${world.level} cleared!`, cx, 168, 44, PALETTE.good, 'center', 900);
  text(ctx, world.recipe.name, cx, 206, 20, PALETTE.muted, 'center', 700);
  const stars = world.stars();
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < stars ? PALETTE.gold : '#33415f';
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = i < stars ? 16 : 0;
    drawStar(ctx, cx - 78 + i * 78, 262, 34 + (i === 1 ? 8 : 0), Math.sin(now * 2 + i) * 0.08);
  }
  ctx.shadowBlur = 0;
  const rows = [
    ['⏱ Time', `${formatClock(world.elapsed)}  (${formatClock(world.clock)} to spare)`],
    ['👣 Steps', `${world.steps}  (par ${world.par})`],
    ['◆ Gems', `${world.gemsHeld} / ${world.gems.length}`],
    ['🧭 Charted', `${Math.round(world.exploredShare * 100)}% of the maze`],
  ];
  let rowY = 330;
  for (const [label, value] of rows) {
    text(ctx, label, cx - 250, rowY, 20, PALETTE.muted, 'left', 800);
    text(ctx, value, cx + 250, rowY, 21, PALETTE.text, 'right', 900);
    rowY += 40;
  }
  if (world.bonus) {
    const b = world.bonus;
    text(ctx, `Clear ${b.clear} + time ${b.timeBonus} + steps ${b.stepBonus} + chart ${b.chartBonus}`, cx, rowY + 6, 17, PALETTE.gold, 'center', 800);
    rowY += 44;
  }
  text(ctx, `SCORE ${world.score.toLocaleString('en-US')}`, cx, rowY + 8, 30, PALETTE.text, 'center', 900);
  const pulse = 0.75 + Math.sin(now * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, `▶ ENTER — descend to Depth ${world.level + 1}`, cx, 576, 23, PALETTE.good, 'center', 900);
  ctx.globalAlpha = 1;
}

function drawLost(ctx, world) {
  overlay(ctx, 0.58);
  const cx = FIELD.width / 2;
  panel(ctx, cx - 340, 150, 680, 420, 'rgba(24,13,26,0.95)');
  text(ctx, '🌑 The lantern dies', cx, 228, 46, PALETTE.danger, 'center', 900);
  text(ctx, world.loseReason, cx, 282, 21, PALETTE.text, 'center', 700);
  const rows = [
    ['Depth reached', `${world.level} · ${world.recipe.name}`],
    ['👣 Steps', `${world.steps}  (par ${world.par})`],
    ['🧭 Charted', `${Math.round(world.exploredShare * 100)}%`],
    ['◆ Gems gathered', `${world.totalGems}`],
  ];
  let rowY = 344;
  for (const [label, value] of rows) {
    text(ctx, label, cx - 250, rowY, 19, PALETTE.muted, 'left', 800);
    text(ctx, value, cx + 250, rowY, 20, PALETTE.text, 'right', 900);
    rowY += 38;
  }
  text(ctx, `SCORE ${world.score.toLocaleString('en-US')}`, cx, rowY + 14, 30, PALETTE.gold, 'center', 900);
  text(ctx, '▶ ENTER — try the depth again · T — title', cx, 534, 21, PALETTE.good, 'center', 900);
}
