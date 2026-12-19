export const TILE_SIZE = 16;

// Layout characters → tile keys. See areas.js for what each one means.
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
  X: 'void',
  N: 'wall_wood',
  _: 'floor_wood',
  M: 'doormat',
  K: 'bookshelf',
  I: 'window',
  O: 'stove',
  U: 'barrel',
  R: 'bed_head',
  r: 'bed_foot',
  Y: 'table',
  h: 'hay',
  Z: 'castle_wall',
  c: 'castle_floor',
  q: 'carpet',
  '^': 'spikes',
  L: 'torch',
  A: 'throne_base',
  J: 'castle_sign',
};

const SOLID_TILES = new Set([
  'tree', 'fence_h', 'fence_v', 'cliff_wall', 'signpost', 'bush', 'water',
  'void', 'wall_wood', 'window', 'bookshelf', 'stove', 'barrel', 'bed_head', 'bed_foot', 'table',
  'castle_wall', 'torch', 'throne_base', 'castle_sign',
]);

// Tiles that props occupy on top of the layout and that must block movement.
const PROP_FOOTPRINT = {
  well: { w: 2, h: 2 },
  pedestal: { w: 1, h: 1 },
  chest: { w: 1, h: 1 },
  bucket: { w: 1, h: 1 },
  anvil: { w: 1, h: 1 },
  rock: { w: 1, h: 1 },
  keg: { w: 1, h: 1 },
  crates: { w: 1, h: 1 },
  lamp: { w: 1, h: 1 },
  woodpile: { w: 2, h: 1 },
  veg_patch: { w: 2, h: 1 },
  bench: { w: 2, h: 1 },
  pillar: { w: 1, h: 1 },
};

export function createAreaMap(area) {
  const rows = area.layout.length;
  const cols = area.layout[0].length;
  const tiles = [];
  for (let y = 0; y < rows; y++) {
    const line = area.layout[y];
    const row = [];
    for (let x = 0; x < cols; x++) {
      let tile = CHAR_TO_TILE[line[x]] || 'void';
      if (tile === 'grass_0' && (x * 7 + y * 13) % 3 === 0) tile = 'grass_1';
      row.push(tile);
    }
    tiles.push(row);
  }

  const blocked = new Set();
  for (const prop of area.props) {
    const fp = PROP_FOOTPRINT[prop.type];
    if (!fp) continue;
    for (let dy = 0; dy < fp.h; dy++) {
      for (let dx = 0; dx < fp.w; dx++) blocked.add(`${prop.tileX + dx},${prop.tileY + dy}`);
    }
  }

  return { area, cols, rows, tiles, blocked };
}

export function getTile(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return 'void';
  return map.tiles[ty][tx];
}

export function setTile(map, tx, ty, tileName) {
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return;
  map.tiles[ty][tx] = tileName;
}

export function isGateTile(map, tx, ty) {
  const g = map.area.gate;
  return !!g && tx >= g.tileX && tx <= g.tileX + 1 && ty >= g.tileY && ty <= g.tileY + 1;
}

export function isTileSolid(map, state, tx, ty, options = {}) {
  const { ignoreBushes = false, ignoreWater = false } = options;
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return true;
  if (!state.gate.destroyed && isGateTile(map, tx, ty)) return true;
  if (map.blocked.has(`${tx},${ty}`)) return true;
  if (isSealTile(map, state, tx, ty)) return true;

  // Dynamic collectible props (beehive, haybale) block only while still on the ground
  for (const prop of map.area.props) {
    if ((prop.type === 'beehive' || prop.type === 'haybale') && prop.tileX === tx && prop.tileY === ty) {
      if (state.props[prop.id]?.present) return true;
    }
  }

  const t = map.tiles[ty][tx];
  if (ignoreBushes && t === 'bush') return false;
  if (ignoreWater && t === 'water') return false;
  return SOLID_TILES.has(t);
}

// The slime room's north bars: solid until the fight is won.
export function isSealTile(map, state, tx, ty) {
  const seal = map.area.battleZone && map.area.battleZone.seal;
  if (!seal || state.flags.slimeBattleDone) return false;
  return ty === seal.row && tx >= seal.fromX && tx <= seal.toX;
}

export function rectOverlaps(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// Feet-level body box shared by every 16x16 villager. An NPC can carry its
// own `body` offset rect (the demon king keeps the player at arm's length).
export function npcBody(npc) {
  const b = npc.body;
  if (b) return { x: npc.x + b.x, y: npc.y + b.y, w: b.w, h: b.h };
  return { x: npc.x + 3, y: npc.y + 7, w: 10, h: 8 };
}

export function collidesWorld(map, state, x, y, w, h, options = {}) {
  const { ignoreEntities = false, ignoreNpcId = null } = options;

  for (const b of map.area.buildings) {
    if (rectOverlaps(x, y, w, h, b.col.x, b.col.y, b.col.w, b.col.h)) return true;
  }

  if (!ignoreEntities) {
    for (const npc of state.npcs) {
      if (npc.area !== map.area.id || npc.hidden || npc.id === ignoreNpcId) continue;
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
