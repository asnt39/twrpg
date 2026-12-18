export const TILE_SIZE = 16;
export const MAP_COLS = 22;
export const MAP_ROWS = 16;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE;   // 352
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 256

// Tile legend:
// T = tree (solid)
// . = grass_0
// , = grass_1
// f = flower_0
// P = stone path
// B = cuttable bush (solid normally, auto-sliced by sword-boots or sword slash)
// b = bush_cut (walkable)
// H = fence_h (solid)
// V = fence_v (solid)
// C = cliff_wall (solid)
// D = dark_floor (portal chamber behind gate)
// S = signpost (solid, interactable)
// G = gate floor (solid while gate intact, walkable when destroyed)

const BASE_LAYOUT = [
  'TTTTTTTTTTTTTTTTTTTTTT', // 0
  'TT....TTTTTT.....TTTTT', // 1  (House sits at col 2..5, row 1..3)
  'TT....TT..TT..f..TT..T', // 2
  'TT....T....T.....TT..T', // 3
  'TT..PPPPPPPPPPPP..f..T', // 4  (Elder at 8,4; Pedestal at 13,4)
  'TT..P..PPPPPP..P..B..T', // 5  (Player spawns around 11,5)
  'TT..P....PP....P.BB..T', // 6
  'TT.BPHH..PP..HHPP....T', // 7  (Pig roams east pasture col 15..19, row 6..10)
  'TT.BB....PP..V....B..T', // 8
  'TT.BBf...PP..V...BB..T', // 9
  'TT..B...SPP..H..f....T', // 10 (Signpost at 8,10)
  'TT..f...PPPP....BB...T', // 11
  'CCCCCCCCCCGGCCCCCCCCCC', // 12 (Stone Gate occupies col 10..11, row 12..13)
  'CCCCCCCCCCGGCCCCCCCCCC', // 13
  'CCCCCCCCCDDDDCCCCCCCCC', // 14 (Portal centered at col 10..11, row 14)
  'CCCCCCCCCCCCCCCCCCCCCC', // 15
];

const CHAR_TO_TILE = {
  T: 'tree',
  '.': 'grass_0',
  ',': 'grass_1',
  f: 'flower_0',
  P: 'path',
  B: 'bush',
  b: 'bush_cut',
  H: 'fence_h',
  V: 'fence_v',
  C: 'cliff_wall',
  D: 'dark_floor',
  S: 'signpost',
  G: 'path',
};

const SOLID_TILES = new Set(['tree', 'fence_h', 'fence_v', 'cliff_wall', 'signpost', 'bush']);

export const HOUSE_RECT = Object.freeze({
  x: 2 * TILE_SIZE,
  y: 1 * TILE_SIZE,
  w: 64,
  h: 48,
  // Collision footprint covers main walls & roof base
  colX: 2 * TILE_SIZE + 4,
  colY: 1 * TILE_SIZE + 14,
  colW: 56,
  colH: 30,
});

export const SIGNPOST_TILE = Object.freeze({ x: 8, y: 10 });

export function createVillageMap() {
  const tiles = [];
  for (let y = 0; y < MAP_ROWS; y++) {
    const row = [];
    const line = BASE_LAYOUT[y];
    for (let x = 0; x < MAP_COLS; x++) {
      let tile = CHAR_TO_TILE[line[x]] || 'grass_0';
      if (tile === 'grass_0' && (x * 7 + y * 13) % 3 === 0) {
        tile = 'grass_1';
      }
      row.push(tile);
    }
    tiles.push(row);
  }
  return { cols: MAP_COLS, rows: MAP_ROWS, tiles };
}

export function getTile(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return 'cliff_wall';
  return map.tiles[ty][tx];
}

export function setTile(map, tx, ty, tileName) {
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return;
  map.tiles[ty][tx] = tileName;
}

export function isGateTile(state, tx, ty) {
  const g = state.gate;
  return tx >= g.tileX && tx <= g.tileX + 1 && ty >= g.tileY && ty <= g.tileY + 1;
}

export function isTileSolid(map, state, tx, ty, options = {}) {
  const { ignoreBushes = false, ignoreGate = false } = options;
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return true;

  if (!ignoreGate && !state.gate.destroyed && isGateTile(state, tx, ty)) {
    return true;
  }

  // Pedestal tile is solid
  if (tx === state.swordPedestal.tileX && ty === state.swordPedestal.tileY) {
    return true;
  }

  const t = map.tiles[ty][tx];
  if (ignoreBushes && t === 'bush') return false;
  return SOLID_TILES.has(t);
}

export function rectOverlaps(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function collidesWorld(map, state, x, y, w, h, options = {}) {
  const { ignoreBushes = false, ignoreEntities = false } = options;

  // Check house collision box
  if (rectOverlaps(x, y, w, h, HOUSE_RECT.colX, HOUSE_RECT.colY, HOUSE_RECT.colW, HOUSE_RECT.colH)) {
    return true;
  }

  // Check Elder NPC collision
  if (!ignoreEntities) {
    const e = state.elder;
    if (rectOverlaps(x, y, w, h, e.x + 2, e.y + 4, 12, 11)) {
      return true;
    }
  }

  // Check overlapping tiles
  const minTx = Math.floor(x / TILE_SIZE);
  const maxTx = Math.floor((x + w - 0.01) / TILE_SIZE);
  const minTy = Math.floor(y / TILE_SIZE);
  const maxTy = Math.floor((y + h - 0.01) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isTileSolid(map, state, tx, ty, { ignoreBushes })) {
        return true;
      }
    }
  }
  return false;
}
