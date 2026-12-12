// The simulation of Lumen Deep: one run down through the depths.
//
// The player moves continuously (cells are the unit; positions are floats)
// and collides with the maze walls as solid tiles. Wisps patrol between two
// posts along real corridors and hunt by line of sight. The lantern charts
// the map: cells it has lit stay charted on the minimap forever, which is
// the cartographer's whole job. A run is timed and counted — the clock,
// your steps against par, keys, gems and hearts are all on the sidebar.
//
// step() returns an event bitmask so sound and juice can react without the
// simulation knowing anything about either.

import { LEVELS, PLAYER, SCORE, SENTRY } from './config.js';
import { bfs, cellIndex, findPath, generateMaze, lineOfSight, placeFeatures } from './maze.js';
import { levelSeed, makeRandom } from './random.js';

export const EVENT_GEM = 1;
export const EVENT_KEY = 2;
export const EVENT_HOURGLASS = 4;
export const EVENT_FLARE = 8;
export const EVENT_HEART = 16;
export const EVENT_HIT = 32;
export const EVENT_WIN = 64;
export const EVENT_LOSE = 128;
export const EVENT_GATE_LOCKED = 256;
export const EVENT_DASH = 512;
export const EVENT_ALERT = 1024;
export const EVENT_CHALK = 2048;

/** Half the wall thickness, in cells: collision matches the drawn stone. */
const WALL_HALF = 0.085;

/** Recipe for a depth: the eight named ones, then the deep keeps scaling. */
export function recipeForLevel(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const base = LEVELS[LEVELS.length - 1];
  const extra = level - LEVELS.length;
  return {
    ...base,
    name: `The Deep Below ${extra}`,
    cols: Math.min(41, base.cols + extra * 2),
    rows: Math.min(27, base.rows + extra),
    sentries: Math.min(9, base.sentries + Math.floor(extra / 2)),
    gems: base.gems + extra * 2,
    clock: Math.max(1.45, base.clock - extra * 0.05),
  };
}

export class World {
  constructor(runSeed) {
    this.runSeed = runSeed >>> 0;
    this.level = 1;
    this.score = 0;
    this.totalGems = 0;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.loadLevel(1);
  }

  loadLevel(level) {
    this.level = level;
    const recipe = recipeForLevel(level);
    this.recipe = recipe;
    const rng = makeRandom(levelSeed(this.runSeed, level));
    this.maze = generateMaze(recipe.cols, recipe.rows, recipe.braid, rng);
    this.wallSegments = this.buildWallSegments();
    const placed = placeFeatures(this.maze, recipe, rng);
    this.start = placed.start;
    this.exit = placed.exit;
    this.par = placed.par;
    this.keys = placed.keys.map((c) => ({ ...c, taken: false }));
    this.gems = placed.gems.map((c, i) => ({ ...c, taken: false, hue: i % 4 }));
    this.hourglasses = placed.hourglasses.map((c) => ({ ...c, taken: false }));
    this.flares = placed.flares.map((c) => ({ ...c, taken: false }));
    this.heartPickups = placed.hearts.map((c) => ({ ...c, taken: false }));

    this.player = {
      x: this.start.x + 0.5,
      y: this.start.y + 0.5,
      cellX: this.start.x,
      cellY: this.start.y,
      facing: 0,           // radians, for the lantern cone and the sprite
      moving: false,
      walkPhase: 0,
      hearts: PLAYER.hearts,
      invulnerable: 0,
      dashLeft: 0,
      dashCooldown: 0,
      dashDx: 1,
      dashDy: 0,
    };
    this.sentries = placed.sentries.map((post, i) => ({
      x: post.home.x + 0.5,
      y: post.home.y + 0.5,
      home: post.home,
      partner: post.partner,
      goal: post.partner,
      path: findPath(this.maze, post.home.x, post.home.y, post.partner.x, post.partner.y) || [],
      mode: 'patrol',      // patrol | chase
      stun: 0,
      repath: i * 0.13,
      phase: rng.range(0, Math.PI * 2),
      alert: 0,
    }));

    this.explored = new Uint8Array(this.maze.cols * this.maze.rows);
    this.chalk = new Set();
    this.chalkLeft = 6;
    this.keysHeld = 0;
    this.gemsHeld = 0;
    this.steps = 0;
    this.elapsed = 0;
    this.clock = Math.round(this.par * recipe.clock + 15);
    this.clockTotal = this.clock;
    this.phase = 'play';   // play | won | lost
    this.loseReason = '';
    this.waypoint = null;
    this.waypointPath = [];
    this.flareFlash = 0;
    this.gateWarnCooldown = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.bonus = null;
    this.shake = 0;
    this.particles = [];
    this.floaters = [];
    this.revealAround(this.start.x, this.start.y, recipe.lantern + 0.6);
  }

  get keysNeeded() { return this.keys.length; }
  get gateOpen() { return this.keysHeld >= this.keysNeeded; }
  get exploredShare() {
    let seen = 0;
    for (const cell of this.explored) seen += cell;
    return seen / this.explored.length;
  }

  /** Chart every cell the lantern can reach within radius (through corridors). */
  revealAround(cx, cy, radius) {
    const { dist } = bfs(this.maze, cx, cy);
    const reach = Math.ceil(radius);
    for (let y = Math.max(0, cy - reach); y <= Math.min(this.maze.rows - 1, cy + reach); y += 1) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(this.maze.cols - 1, cx + reach); x += 1) {
        const i = cellIndex(this.maze, x, y);
        const straight = Math.hypot(x - cx, y - cy);
        if (straight <= radius && dist[i] !== -1 && dist[i] <= radius + 1.5) this.explored[i] = 1;
      }
    }
  }

  /** Mouse control: walk to a cell along the shortest corridor route. */
  setWaypoint(cellX, cellY) {
    const path = findPath(this.maze, this.player.cellX, this.player.cellY, cellX, cellY);
    if (path && path.length > 0) {
      this.waypoint = { x: cellX, y: cellY };
      this.waypointPath = path;
    }
  }

  clearWaypoint() {
    this.waypoint = null;
    this.waypointPath = [];
  }

  /** Drop a chalk arrow on the current cell: a mark your future self can read. */
  dropChalk() {
    if (this.phase !== 'play' || this.chalkLeft <= 0) return 0;
    const at = cellIndex(this.maze, this.player.cellX, this.player.cellY);
    if (this.chalk.has(at)) return 0;
    this.chalk.add(at);
    this.chalkLeft -= 1;
    this.burst(this.player.x, this.player.y, '#e8f2ff', 8, 1.4);
    return EVENT_CHALK;
  }

  burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + this.elapsed;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed * (0.5 + (i % 3) * 0.3),
        vy: Math.sin(angle) * speed * (0.5 + (i % 3) * 0.3) - 0.6,
        life: 0.55, maxLife: 0.55, colour, size: 0.05 + (i % 3) * 0.02,
      });
    }
    if (this.particles.length > 320) this.particles.splice(0, this.particles.length - 320);
  }

  floater(x, y, text, colour) {
    this.floaters.push({ x, y, text, colour, life: 1.15 });
  }

  /**
   * Wall segments in cell coordinates, built once per depth. A wall is a
   * capsule: the segment between two cell corners, thickened by WALL_HALF,
   * so corridors stay a full cell wide and corners are round pillars.
   */
  buildWallSegments() {
    const { cols, rows, walls } = this.maze;
    const segments = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const cell = walls[cellIndex(this.maze, x, y)];
        if (cell & 1) segments.push({ x1: x, y1: y, x2: x + 1, y2: y });         // north
        if (cell & 8) segments.push({ x1: x, y1: y, x2: x, y2: y + 1 });         // west
        if (y === rows - 1 && (cell & 4)) segments.push({ x1: x, y1: y + 1, x2: x + 1, y2: y + 1 });
        if (x === cols - 1 && (cell & 2)) segments.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1 });
      }
    }
    return segments;
  }

  /** Move a circle by (dx,dy) cells, sliding along walls. Returns distance moved. */
  moveCircle(body, dx, dy, radius) {
    const beforeX = body.x;
    const beforeY = body.y;
    // Substep so a fast dash or a wisp's knockback can never tunnel a wall.
    const substeps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.07));
    for (let i = 0; i < substeps; i += 1) {
      body.x += dx / substeps;
      this.resolveWalls(body, radius);
      body.y += dy / substeps;
      this.resolveWalls(body, radius);
    }
    return Math.hypot(body.x - beforeX, body.y - beforeY);
  }

  resolveWalls(body, radius) {
    const reach = radius + WALL_HALF;
    for (let pass = 0; pass < 2; pass += 1) {
      for (const seg of this.wallSegments) {
        if (seg.x2 < body.x - reach - 0.01 || seg.x1 > body.x + reach + 0.01) continue;
        if (seg.y2 < body.y - reach - 0.01 || seg.y1 > body.y + reach + 0.01) continue;
        const vx = seg.x2 - seg.x1;
        const vy = seg.y2 - seg.y1;
        const t = Math.max(0, Math.min(1, ((body.x - seg.x1) * vx + (body.y - seg.y1) * vy) / (vx * vx + vy * vy)));
        const closestX = seg.x1 + vx * t;
        const closestY = seg.y1 + vy * t;
        let ox = body.x - closestX;
        let oy = body.y - closestY;
        const d2 = ox * ox + oy * oy;
        if (d2 >= reach * reach) continue;
        if (d2 < 1e-9) { ox = -vy; oy = vx; }
        const d = Math.sqrt(Math.max(d2, 1e-9));
        body.x = closestX + (ox / d) * reach;
        body.y = closestY + (oy / d) * reach;
      }
    }
  }

  step(dt, input) {
    let events = 0;
    this.updateFx(dt);
    if (this.phase !== 'play') return events;
    this.elapsed += dt;
    this.totalTime += dt;
    this.clock -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.clock <= 0) {
      this.clock = 0;
      return this.lose('The lantern clock ran out.');
    }

    const p = this.player;
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    this.gateWarnCooldown = Math.max(0, this.gateWarnCooldown - dt);
    this.flareFlash = Math.max(0, this.flareFlash - dt);

    // --- movement: keys beat the mouse waypoint; dash beats both briefly.
    let dx = input.dx;
    let dy = input.dy;
    if (dx !== 0 || dy !== 0) this.clearWaypoint();
    else if (this.waypointPath.length > 0) {
      const next = this.waypointPath[0];
      const tx = next.x + 0.5 - p.x;
      const ty = next.y + 0.5 - p.y;
      if (Math.hypot(tx, ty) < 0.14) this.waypointPath.shift();
      else { dx = tx; dy = ty; }
      if (this.waypointPath.length === 0) this.waypoint = null;
    }
    const length = Math.hypot(dx, dy);
    p.moving = length > 0.01;
    if (input.dash && p.dashCooldown <= 0 && p.moving) {
      p.dashLeft = PLAYER.dashTime;
      p.dashCooldown = PLAYER.dashCooldown;
      p.dashDx = dx / length;
      p.dashDy = dy / length;
      events |= EVENT_DASH;
    }
    if (p.moving) {
      const speed = p.dashLeft > 0 ? PLAYER.dashSpeed : PLAYER.speed;
      const mx = p.dashLeft > 0 ? p.dashDx : dx / length;
      const my = p.dashLeft > 0 ? p.dashDy : dy / length;
      p.facing = Math.atan2(my, mx);
      this.moveCircle(p, mx * speed * dt, my * speed * dt, PLAYER.radius);
      p.walkPhase += dt * (p.dashLeft > 0 ? 16 : 10);
      if (p.dashLeft > 0) this.burst(p.x, p.y, this.recipe.theme.accent, 2, 0.5);
    }
    p.dashLeft = Math.max(0, p.dashLeft - dt);

    // --- charting: entering a cell counts a step and lights the map around it.
    const cellX = Math.max(0, Math.min(this.maze.cols - 1, Math.floor(p.x)));
    const cellY = Math.max(0, Math.min(this.maze.rows - 1, Math.floor(p.y)));
    if (cellX !== p.cellX || cellY !== p.cellY) {
      p.cellX = cellX;
      p.cellY = cellY;
      this.steps += 1;
      this.totalSteps += 1;
      this.revealAround(cellX, cellY, this.recipe.lantern + 0.6);
    }

    events |= this.collectPickups();
    events |= this.updateSentries(dt);
    if (this.phase !== 'play') return events;

    // --- the exit gate.
    const exitDist = Math.hypot(p.x - (this.exit.x + 0.5), p.y - (this.exit.y + 0.5));
    if (exitDist < 0.5) {
      if (this.gateOpen) return events | this.win();
      if (this.gateWarnCooldown <= 0) {
        this.gateWarnCooldown = 2.2;
        this.floater(this.exit.x + 0.5, this.exit.y, `Locked — ${this.keysNeeded - this.keysHeld} key${this.keysNeeded - this.keysHeld === 1 ? '' : 's'} to find`, '#ffd94d');
        events |= EVENT_GATE_LOCKED;
      }
    }
    return events;
  }

  collectPickups() {
    let events = 0;
    const p = this.player;
    const near = (item) => !item.taken && Math.hypot(p.x - (item.x + 0.5), p.y - (item.y + 0.5)) < 0.52;
    for (const gem of this.gems) {
      if (!near(gem)) continue;
      gem.taken = true;
      this.gemsHeld += 1;
      this.totalGems += 1;
      this.combo += 1;
      this.comboTimer = 4;
      const points = SCORE.gem + (this.combo - 1) * 10;
      this.score += points;
      this.floater(gem.x + 0.5, gem.y + 0.2, `+${points}`, '#7df0ff');
      this.burst(gem.x + 0.5, gem.y + 0.5, '#7df0ff', 10, 1.6);
      events |= EVENT_GEM;
    }
    for (const key of this.keys) {
      if (!near(key)) continue;
      key.taken = true;
      this.keysHeld += 1;
      this.score += SCORE.key;
      this.floater(key.x + 0.5, key.y + 0.2, this.gateOpen ? 'Gate unlocked!' : `Key ${this.keysHeld}/${this.keysNeeded}`, '#ffd94d');
      this.burst(key.x + 0.5, key.y + 0.5, '#ffd94d', 16, 2);
      events |= EVENT_KEY;
    }
    for (const glass of this.hourglasses) {
      if (!near(glass)) continue;
      glass.taken = true;
      this.clock += 12;
      this.score += SCORE.hourglass;
      this.floater(glass.x + 0.5, glass.y + 0.2, '+12s', '#57e6a9');
      this.burst(glass.x + 0.5, glass.y + 0.5, '#57e6a9', 10, 1.5);
      events |= EVENT_HOURGLASS;
    }
    for (const flare of this.flares) {
      if (!near(flare)) continue;
      flare.taken = true;
      this.score += SCORE.flare;
      this.flareFlash = 1.2;
      this.revealAround(p.cellX, p.cellY, 7.5);
      this.floater(flare.x + 0.5, flare.y + 0.2, 'Flare! Map charted', '#ffb35c');
      this.burst(flare.x + 0.5, flare.y + 0.5, '#ffb35c', 22, 2.6);
      events |= EVENT_FLARE;
    }
    for (const heart of this.heartPickups) {
      if (!near(heart)) continue;
      heart.taken = true;
      p.hearts = Math.min(5, p.hearts + 1);
      this.score += SCORE.heart;
      this.floater(heart.x + 0.5, heart.y + 0.2, '+1 heart', '#ff8fa3');
      this.burst(heart.x + 0.5, heart.y + 0.5, '#ff8fa3', 12, 1.6);
      events |= EVENT_HEART;
    }
    return events;
  }

  updateSentries(dt) {
    let events = 0;
    const p = this.player;
    for (const sentry of this.sentries) {
      sentry.alert = Math.max(0, sentry.alert - dt);
      if (sentry.stun > 0) { sentry.stun -= dt; continue; }
      const cellX = Math.floor(sentry.x);
      const cellY = Math.floor(sentry.y);
      const seesPlayer = Math.hypot(p.x - sentry.x, p.y - sentry.y) <= SENTRY.sight
        && lineOfSight(this.maze, cellX, cellY, p.cellX, p.cellY);
      if (seesPlayer && sentry.mode !== 'chase') {
        sentry.mode = 'chase';
        sentry.alert = 0.9;
        sentry.repath = 0;
        events |= EVENT_ALERT;
      } else if (!seesPlayer && sentry.mode === 'chase') {
        sentry.mode = 'patrol';
        sentry.goal = sentry.goal === sentry.home ? sentry.partner : sentry.home;
        sentry.path = findPath(this.maze, cellX, cellY, sentry.goal.x, sentry.goal.y) || [];
      }

      sentry.repath -= dt;
      if (sentry.mode === 'chase' && sentry.repath <= 0) {
        sentry.repath = 0.35;
        sentry.path = findPath(this.maze, cellX, cellY, p.cellX, p.cellY) || [];
      }

      const speed = sentry.mode === 'chase' ? SENTRY.chaseSpeed : SENTRY.patrolSpeed;
      let target = null;
      if (sentry.mode === 'chase' && cellX === p.cellX && cellY === p.cellY) {
        target = { x: p.x, y: p.y };
      } else if (sentry.path.length > 0) {
        const next = sentry.path[0];
        target = { x: next.x + 0.5, y: next.y + 0.5 };
        if (Math.hypot(target.x - sentry.x, target.y - sentry.y) < 0.12) {
          sentry.path.shift();
          target = null;
        }
      } else if (sentry.mode === 'patrol') {
        sentry.goal = sentry.goal === sentry.home ? sentry.partner : sentry.home;
        sentry.path = findPath(this.maze, cellX, cellY, sentry.goal.x, sentry.goal.y) || [];
      }
      if (target) {
        const dx = target.x - sentry.x;
        const dy = target.y - sentry.y;
        const d = Math.hypot(dx, dy) || 1;
        sentry.x += (dx / d) * speed * dt;
        sentry.y += (dy / d) * speed * dt;
      }

      // A wisp's touch burns a heart and eight seconds off the clock.
      if (p.invulnerable <= 0 && Math.hypot(p.x - sentry.x, p.y - sentry.y) < SENTRY.touch) {
        p.hearts -= 1;
        p.invulnerable = PLAYER.invulnerable;
        sentry.stun = 2.2;   // the wisp recoils, giving you a real escape window
        sentry.mode = 'patrol';
        this.clock = Math.max(0, this.clock - SENTRY.timePenalty);
        this.combo = 0;
        this.shake = 0.45;
        this.clearWaypoint();
        const away = Math.atan2(p.y - sentry.y, p.x - sentry.x);
        this.moveCircle(p, Math.cos(away) * 0.9, Math.sin(away) * 0.9, PLAYER.radius);
        this.floater(p.x, p.y - 0.5, `-${SENTRY.timePenalty}s`, '#ff5c6e');
        this.burst(p.x, p.y, '#ff5c6e', 16, 2.2);
        events |= EVENT_HIT;
        if (p.hearts <= 0) return events | this.lose('The wisps snuffed your lantern.');
        if (this.clock <= 0) return events | this.lose('The lantern clock ran out.');
      }
    }
    return events;
  }

  win() {
    this.phase = 'won';
    const timeBonus = Math.floor(this.clock) * SCORE.secondLeft;
    const stepBonus = Math.max(0, this.par - this.steps) * SCORE.underParStep;
    const chartBonus = Math.round(this.exploredShare * 200);
    this.bonus = { clear: SCORE.levelClear, timeBonus, stepBonus, chartBonus };
    this.score += SCORE.levelClear + timeBonus + stepBonus + chartBonus;
    this.burst(this.exit.x + 0.5, this.exit.y + 0.5, '#ffd94d', 42, 3.2);
    this.burst(this.exit.x + 0.5, this.exit.y + 0.5, this.recipe.theme.accent, 30, 2.4);
    return EVENT_WIN;
  }

  lose(reason) {
    this.phase = 'lost';
    this.loseReason = reason;
    this.shake = Math.max(this.shake, 0.3);
    return EVENT_LOSE;
  }

  /** 1-3 stars for a cleared depth: finish, finish fast, finish charted. */
  stars() {
    if (this.phase !== 'won') return 0;
    let stars = 1;
    if (this.clock > this.clockTotal * 0.25) stars += 1;
    if (this.exploredShare > 0.55 || this.gemsHeld >= Math.ceil(this.gems.length * 0.6)) stars += 1;
    return stars;
  }

  updateFx(dt) {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.92;
      particle.vy = particle.vy * 0.92 - dt * 0.8;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
    for (const floater of this.floaters) {
      floater.life -= dt;
      floater.y -= dt * 0.55;
    }
    this.floaters = this.floaters.filter((floater) => floater.life > 0);
  }
}
