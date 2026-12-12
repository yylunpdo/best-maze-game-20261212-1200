// Maze generation and route-finding for Lumen Deep.
//
// A maze is a grid of cells; each cell carries a wall bitmask (N/E/S/W).
// Generation is a recursive backtracker (long winding corridors, honest dead
// ends) followed by "braiding": a share of dead ends are knocked through into
// loops, so a wrong turn is a detour you can escape rather than a full
// backtrack — and a chasing wisp can be shaken off around a loop.
//
// Everything the game needs to place (exit, keys, gems, sentries) is chosen
// from BFS distances over the finished maze, so the exit is genuinely far,
// keys sit in dead ends worth detouring for, and par is the true shortest
// route that collects every key and leaves.

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' },
];

export function cellIndex(maze, x, y) { return y * maze.cols + x; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows; }

/** Can you walk from cell (x,y) in direction dir without crossing a wall? */
export function isOpen(maze, x, y, dir) {
  if (!inBounds(maze, x, y)) return false;
  return (maze.walls[cellIndex(maze, x, y)] & dir.wall) === 0;
}

/** Neighbour cells reachable from (x,y), as {x, y, dir} entries. */
export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inBounds(maze, nx, ny) && isOpen(maze, x, y, dir)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

function carve(maze, x, y, dir) {
  maze.walls[cellIndex(maze, x, y)] &= ~dir.wall;
  maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
}

/** Build a maze of cols x rows cells with the given braid share (0..1). */
export function generateMaze(cols, rows, braid, rng) {
  const maze = { cols, rows, walls: new Uint8Array(cols * rows).fill(15) };
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = rng.pick(options);
    carve(maze, cell.x, cell.y, dir);
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Braiding: knock through a share of dead ends to make escape loops.
  const deadEnds = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (openNeighbours(maze, x, y).length === 1) deadEnds.push({ x, y });
    }
  }
  rng.shuffle(deadEnds);
  const toBraid = Math.floor(deadEnds.length * braid);
  for (let i = 0; i < toBraid; i += 1) {
    const { x, y } = deadEnds[i];
    const closed = DIRS.filter((dir) => inBounds(maze, x + dir.dx, y + dir.dy) && !isOpen(maze, x, y, dir));
    if (closed.length > 0) carve(maze, x, y, rng.pick(closed));
  }
  return maze;
}

/**
 * Breadth-first distances from (sx,sy) over open corridors.
 * Returns { dist: Int32Array (-1 unreachable), prev: Int32Array }.
 */
export function bfs(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head];
    const x = at % maze.cols;
    const y = Math.floor(at / maze.cols);
    for (const n of openNeighbours(maze, x, y)) {
      const ni = cellIndex(maze, n.x, n.y);
      if (dist[ni] === -1) {
        dist[ni] = dist[at] + 1;
        prev[ni] = at;
        queue.push(ni);
      }
    }
  }
  return { dist, prev };
}

/** The shortest cell path from (sx,sy) to (tx,ty), start excluded, target included. */
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const { dist, prev } = bfs(maze, sx, sy);
  let at = cellIndex(maze, tx, ty);
  if (dist[at] === -1) return null;
  const path = [];
  while (at !== cellIndex(maze, sx, sy)) {
    path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
    at = prev[at];
  }
  path.reverse();
  return path;
}

/**
 * True when two cell centres see each other down a straight corridor
 * (same row or column, no wall between). Wisps hunt by this line of sight.
 */
export function lineOfSight(maze, ax, ay, bx, by) {
  if (ax !== bx && ay !== by) return false;
  const stepX = Math.sign(bx - ax);
  const stepY = Math.sign(by - ay);
  let x = ax;
  let y = ay;
  while (x !== bx || y !== by) {
    const dir = DIRS.find((d) => d.dx === stepX && d.dy === stepY);
    if (!isOpen(maze, x, y, dir)) return false;
    x += stepX;
    y += stepY;
  }
  return true;
}

/**
 * Choose where everything lives in a fresh maze: the exit at the far end of
 * the longest route from the start, keys in far-flung dead ends, gems and
 * tools scattered off the main route, sentries posted far from the start.
 * Also returns par: the shortest walk that takes every key and exits.
 */
export function placeFeatures(maze, recipe, rng) {
  const start = { x: 0, y: maze.rows - 1 };
  const fromStart = bfs(maze, start.x, start.y);
  const distAt = (x, y) => fromStart.dist[cellIndex(maze, x, y)];

  // Exit: among the farthest cells from the start, prefer a dead end.
  let exit = start;
  let exitScore = -1;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const dead = openNeighbours(maze, x, y).length === 1 ? 6 : 0;
      const score = distAt(x, y) + dead + rng.next() * 4;
      if (score > exitScore) { exitScore = score; exit = { x, y }; }
    }
  }

  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);
  const claim = (cell) => { taken.add(cellIndex(maze, cell.x, cell.y)); return cell; };

  // Keys: far dead ends, spread apart so each is its own expedition.
  const deadEnds = [];
  const farCells = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (taken.has(cellIndex(maze, x, y))) continue;
      if (openNeighbours(maze, x, y).length === 1) deadEnds.push({ x, y, d: distAt(x, y) });
      farCells.push({ x, y, d: distAt(x, y) });
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);
  farCells.sort((a, b) => b.d - a.d);
  const keys = [];
  for (const pool of [deadEnds, farCells]) {
    for (const cell of pool) {
      if (keys.length >= recipe.keys) break;
      if (taken.has(cellIndex(maze, cell.x, cell.y))) continue;
      if (keys.some((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) < 6)) continue;
      keys.push(claim({ x: cell.x, y: cell.y }));
    }
    if (keys.length >= recipe.keys) break;
  }
  while (keys.length < recipe.keys && farCells.length > 0) {
    const cell = farCells.shift();
    if (!taken.has(cellIndex(maze, cell.x, cell.y))) keys.push(claim({ x: cell.x, y: cell.y }));
  }

  // Scatter helper: random free cells at least minDist steps from the start.
  const scatter = (count, minDist) => {
    const pool = farCells.filter((c) => c.d >= minDist && !taken.has(cellIndex(maze, c.x, c.y)));
    rng.shuffle(pool);
    const out = [];
    for (const cell of pool) {
      if (out.length >= count) break;
      out.push(claim({ x: cell.x, y: cell.y }));
    }
    return out;
  };

  const gems = scatter(recipe.gems, 4);
  const hourglasses = scatter(2, 8);
  const flares = scatter(2, 6);
  const hearts = scatter(1, 10);

  // Sentry posts: far from the start, spread out, each with a patrol partner.
  const posts = [];
  const postPool = farCells.filter((c) => c.d >= 10);
  rng.shuffle(postPool);
  for (const cell of postPool) {
    if (posts.length >= recipe.sentries) break;
    if (posts.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 7)) continue;
    posts.push({ x: cell.x, y: cell.y });
  }
  const sentries = posts.map((post) => {
    const around = bfs(maze, post.x, post.y);
    let partner = post;
    let best = -1;
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const d = around.dist[cellIndex(maze, x, y)];
        if (d >= 6 && d <= 14 && d + rng.next() * 3 > best) { best = d; partner = { x, y }; }
      }
    }
    return { home: post, partner };
  });

  // Par: shortest route start -> every key (best order) -> exit.
  const stops = [start, ...keys, exit];
  const legDist = (a, b) => bfs(maze, a.x, a.y).dist[cellIndex(maze, b.x, b.y)];
  let par = legDist(start, exit);
  if (keys.length > 0) {
    const orders = permutations(keys.map((_, i) => i));
    par = Infinity;
    for (const order of orders) {
      let total = 0;
      let at = start;
      for (const i of order) { total += legDist(at, keys[i]); at = keys[i]; }
      total += legDist(at, exit);
      if (total < par) par = total;
    }
  }

  return { start, exit, keys, gems, hourglasses, flares, hearts, sentries, par };
}

function permutations(list) {
  if (list.length <= 1) return [list];
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const rest = [...list.slice(0, i), ...list.slice(i + 1)];
    for (const tail of permutations(rest)) out.push([list[i], ...tail]);
  }
  return out;
}
