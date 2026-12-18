export const TILE_SIZE = 16;
export const MAP_COLS = 32;
export const MAP_ROWS = 24;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE;   // 512
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 384

// Tile legend:
// T tree · . grass · f flower · P stone path · W pond water
// B bush (solid until cut) · H/V fence · C cliff · D portal chamber floor
// S signpost · G gate floor (solid until the gate breaks)
//
// Houses, the well, the pedestal and the chest are props placed on top of
// grass/path tiles; see BUILDINGS / WELL / state.js.
const LAYOUT = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 1
  'TTT........TTTTTTTT..........TTT', // 2  elder house 3..6, farmer house 22..25
  'TT.......BB..TTTT..f..........TT', // 3
  'TT........................BB..TT', // 4
  'TT..PPPPPPPPPPPPPPPPPPPP......TT', // 5
  'TT.............PP..........f..TT', // 6  elder 6,6 · spawn 9,6 · pedestal 12,6
  'TT.f...........PP...f.........TT', // 7
  'TT........f..PPPPPP..HHHHHHHH.TT', // 8
  'TT..WWW......PPPPPP..V......V.TT', // 9  well 15..16 × 9..10, farmer 20,9
  'TTWWWWWPPPPPPPPPPPP..V......V.TT', // 10
  'TTWWWWW......PPPPPPPP.......V.TT', // 11 pasture opening at col 21
  'TT.WWWW........PP...S.......V.TT', // 12
  'TT..WW.f....f..PP....V......V.TT', // 13
  'TT.BBB.....B...PP.f..V......V.TT', // 14
  'TTBBBBB.S...B.SPP..B.HHHHHHHH.TT', // 15
  'TTB.BBB........PP...B.....B...TT', // 16 chest 3,16 inside the thicket
  'TTBBBBB.BBf....PP.......BB....TT', // 17
  'TTT..f.........PP.......f...TTTT', // 18
  'CCCCCCCCCCCCCCCGGCCCCCCCCCCCCCCC', // 19 stone gate 15..16 × 19..20
  'CCCCCCCCCCCCCCCGGCCCCCCCCCCCCCCC', // 20
  'CCCCCCCCCCCCCCDDDDCCCCCCCCCCCCCC', // 21 portal 15..16
  'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', // 22
  'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', // 23
];

const CHAR_TO_TILE = {
  T: 'tree',
  '.': 'grass_0',
  f: 'flower_0',
  P: 'path',
  W: 'water',
  B: 'bush',
  H: 'fence_h',
  V: 'fence_v',
  C: 'cliff_wall',
  D: 'dark_floor',
  S: 'signpost',
  G: 'path',
};

const SOLID_TILES = new Set(['tree', 'fence_h', 'fence_v', 'cliff_wall', 'signpost', 'bush', 'water']);

const HOUSE_W = 64;
const HOUSE_H = 48;

function house(tileX, tileY) {
  const x = tileX * TILE_SIZE;
  const y = tileY * TILE_SIZE;
  return Object.freeze({
    x,
    y,
    w: HOUSE_W,
    h: HOUSE_H,
    // Covers the roof too: houses back onto the tree line, and a gap there
    // would let the player vanish completely behind the roof.
    col: Object.freeze({ x: x + 4, y: y + 4, w: 56, h: 40 }),
  });
}

export const BUILDINGS = Object.freeze([
  house(3, 2),
  house(22, 2),
]);

export const WELL = Object.freeze({ tileX: 15, tileY: 9 });

// Pig stays inside the fenced pasture (pixel rect for its 16x16 top-left).
export const PASTURE = Object.freeze({
  minX: 22 * TILE_SIZE,
  maxX: 26 * TILE_SIZE,
  minY: 9 * TILE_SIZE,
  maxY: 13 * TILE_SIZE + 8,
});

export const SIGNS = Object.freeze([
  {
    tileX: 14,
    tileY: 15,
    pages: ['[남쪽 돌문 → 마왕성]', '※ 경고: 돌문이 매우 단단함. 일반 철검 주의.'],
  },
  {
    tileX: 20,
    tileY: 12,
    pages: ['[순돌이 목장]', '돼지를 함부로 주워 가지 마시오. 진짜로. — 목장 주인'],
  },
  {
    tileX: 8,
    tileY: 15,
    pages: ['[출입 금지]', '덤불 너머에서 뭔가 반짝인다. 베고 들어갈 수만 있다면...'],
  },
]);

export function createVillageMap() {
  const tiles = [];
  for (let y = 0; y < MAP_ROWS; y++) {
    const line = LAYOUT[y];
    const row = [];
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

function isPropTile(state, tx, ty) {
  if (tx === state.swordPedestal.tileX && ty === state.swordPedestal.tileY) return true;
  if (tx === state.chest.tileX && ty === state.chest.tileY) return true;
  return tx >= WELL.tileX && tx <= WELL.tileX + 1 && ty >= WELL.tileY && ty <= WELL.tileY + 1;
}

export function isTileSolid(map, state, tx, ty, options = {}) {
  const { ignoreBushes = false, ignoreWater = false } = options;
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return true;
  if (!state.gate.destroyed && isGateTile(state, tx, ty)) return true;
  if (isPropTile(state, tx, ty)) return true;

  const t = map.tiles[ty][tx];
  if (ignoreBushes && t === 'bush') return false;
  if (ignoreWater && t === 'water') return false;
  return SOLID_TILES.has(t);
}

export function rectOverlaps(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// Feet-level body box shared by every 16x16 villager.
export function npcBody(npc) {
  return { x: npc.x + 3, y: npc.y + 7, w: 10, h: 8 };
}

export function collidesWorld(map, state, x, y, w, h, options = {}) {
  const { ignoreEntities = false, ignoreNpcId = null } = options;

  for (const b of BUILDINGS) {
    if (rectOverlaps(x, y, w, h, b.col.x, b.col.y, b.col.w, b.col.h)) return true;
  }

  if (!ignoreEntities) {
    for (const npc of state.npcs) {
      if (npc.id === ignoreNpcId) continue;
      const body = npcBody(npc);
      if (rectOverlaps(x, y, w, h, body.x, body.y, body.w, body.h)) return true;
    }
  }

  const minTx = Math.floor(x / TILE_SIZE);
  const maxTx = Math.floor((x + w - 0.01) / TILE_SIZE);
  const minTy = Math.floor(y / TILE_SIZE);
  const maxTy = Math.floor((y + h - 0.01) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isTileSolid(map, state, tx, ty, options)) return true;
    }
  }
  return false;
}
