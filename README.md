# Lumen Deep — The Cartographer's Maze

![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)
![rank](https://make.fun/badge/best-maze-game-20261212-1200/yylunpdo/best-maze-game-20261212-1200/rank.svg)
![reward](https://make.fun/badge/best-maze-game-20261212-1200/yylunpdo/best-maze-game-20261212-1200/reward.svg)

An entry for the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) (100 USDC pot).

Chart the dark. Gather the brass keys. Outrun the wisps.

You are a cartographer descending into a lantern-lit maze that charts itself
onto your map as you walk. The exit gate burns gold at the far end of the
longest route — but it is locked, and its keys hide in dead ends worth
detouring for. Wisp sentries patrol the corridors and hunt by line of sight;
a touch burns a heart and eight seconds off the lantern clock. Every run is
timed and counted: clock, steps against par, keys, gems and charted share
all live on the sidebar next to the filling minimap.

## How to play

- **WASD / arrow keys** — walk (smooth, wall-sliding movement)
- **Mouse click** — pathfind to that corridor
- **Shift / Space** — dash (shake off a chasing wisp, cross its sight line)
- **C** — drop a chalk mark your future self can read, on the board and the map
- **P / Esc** pause · **R** restart depth · **M** mute · **Enter** advance

Tools change the route: **flares** chart a burst of map around you,
**hourglasses** add 12 seconds, **gems** build a combo multiplier, and a
**heart** waits somewhere deep. Wrong turns cost clock, and the wisps make
backtracking a decision, not a formality.

## The depths

Eight named depths, each harder for a reason — bigger boards, more keys
between you and the gate, faster and keener wisps, tighter clocks, and from
depth 4 the lantern itself shrinks:

1. The Sunken Steps · 2. Mosslight Hollow · 3. The Ember Vaults ·
4. Violet Undercroft · 5. The Drowned Archive · 6. Gilded Catacombs ·
7. The Howling Deep · 8. Heart of the Maze — then the deep below, forever.

Mazes are generated per run from a seed (recursive backtracker, braided with
escape loops); the exit, keys, gems and sentry posts are placed from real
corridor distances, and par is the true shortest route that takes every key
and leaves. Clearing a depth earns 1–3 stars for finishing fast and charted.

## Run it

Static files, no build step, no network, no dependencies:

```sh
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html`.
Add `?seed=<n>` for a reproducible maze. Sound is synthesised with WebAudio;
all art is drawn on canvas. Pure standard library throughout.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning, level recipes, palettes
- `game/src/maze.js` — generation, BFS routes, feature placement, par
- `game/src/world.js` — simulation: movement, wisps, pickups, clock, score
- `game/src/render.js` — board, lantern darkness, minimap, HUD, screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound and cavern pad
- `game/src/shots.js` — staged screenshot scenes (`?shot=play|title|deep|win`)
- `game/src/main.js` — loop and screen flow
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the dossier)
- `screenshots/` — real renders of the game, cover first

Screenshots in `screenshots/` are real renders of the game itself, staged
with its own autopilot (`?shot=play|title|deep|win&seed=13`): the cover is a
mid-run depth 1 with the gate open, the map 64% charted and a wisp closing
in; then the title, depth 5, and a three-star clear.

MIT licensed. Built for [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200).
