import { PALETTE } from './palette.js';
import { TILE_SIZE } from './map.js';

// Ground decoration: tufts, weeds, flowers, pebbles. It is purely visual:
// nothing here collides, can be touched or can be destroyed on purpose, so it
// lives outside the tile map. Placement is a pure function of the layout
// (hashed from tile coordinates), so the village looks the same on every run
// and no random state has to be saved.
//
// A decoration is only drawn while the tile under it is still plain grass, so
// scratching the ground with sword boots wipes the flowers away with it.

const GRASS_TILES = new Set(['grass_0', 'grass_1']);

// Colors that sit well on the Act 1 tile sheet's muted greens. Without the
// sheet the fallback tiles are Sweetie 16, so decoration falls back to it too.
const SHEET_COLORS = Object.freeze({
  grassDark: '#3f7440',
  grassLight: '#74b259',
  stemDark: '#2e4e2c',
  petals: ['#e0d8a0', '#e8c15a', '#d9728a', '#7fa4e6', '#c9504f'],
  heart: '#e8c15a',
  pebbleLight: '#8a8a90',
  pebbleDark: '#5c5c64',
});

const SWEETIE_COLORS = Object.freeze({
  grassDark: PALETTE.TEAL,
  grassLight: PALETTE.LIME,
  stemDark: PALETTE.TEAL,
  petals: [PALETTE.WHITE, PALETTE.GOLD, PALETTE.CRIMSON, PALETTE.SKY, PALETTE.ORANGE],
  heart: PALETTE.GOLD,
  pebbleLight: PALETTE.SILVER,
  pebbleDark: PALETTE.SLATE,
});

// Stable pseudo-random value in [0, 1) for a tile and a purpose.
function hash(x, y, salt) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Tile kinds that should not get decoration crowding right up against them.
const KEEP_CLEAR = new Set(['path', 'dark_floor', 'signpost', 'tree', 'bush', 'water']);

// Weighted so that most grass stays calm: a patch every few tiles, with
// flowers clumping where a low-frequency noise value is high.
function chooseKind(tx, ty) {
  const patch = hash(Math.floor(tx / 3), Math.floor(ty / 3), 7); // meadow zone
  const roll = hash(tx, ty, 1);
  const density = 0.28 + patch * 0.4;
  if (roll > density) return null;
  const pick = hash(tx, ty, 2);
  if (patch > 0.62) {
    // Flower meadow
    if (pick < 0.55) return 'flowers';
    if (pick < 0.8) return 'tuft';
    return 'weed';
  }
  if (pick < 0.42) return 'tuft';
  if (pick < 0.72) return 'weed';
  if (pick < 0.9) return 'flowers';
  return 'pebble';
}

function isNearSolid(map, tx, ty) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx;
      const y = ty + dy;
      if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) continue;
      if (map.blocked.has(`${x},${y}`)) return true;
    }
  }
  return false;
}

function insideBuildings(area, px, py) {
  for (const b of area.buildings) {
    if (px >= b.x - 4 && px < b.x + b.w + 4 && py >= b.y - 12 && py < b.y + b.h + 8) return true;
  }
  return false;
}

// Built once per area map and cached on it.
export function getDecor(map) {
  if (map.decor) return map.decor;
  const list = [];
  const area = map.area;
  for (let ty = 0; ty < map.rows; ty++) {
    for (let tx = 0; tx < map.cols; tx++) {
      if (!GRASS_TILES.has(map.tiles[ty][tx])) continue;
      if (area.noDecor) continue;
      if (isNearSolid(map, tx, ty)) continue;
      if (insideBuildings(area, tx * TILE_SIZE + 8, ty * TILE_SIZE + 8)) continue;
      const kind = chooseKind(tx, ty);
      if (!kind) continue;
      // Skip tiles that sit right on a road edge or interactable so the
      // road and prompts stay readable.
      let crowded = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue;
        const t = map.tiles[ny][nx];
        if (t === 'dark_floor' || t === 'signpost') crowded = true;
      }
      if (crowded) continue;
      list.push({
        tx,
        ty,
        kind,
        // Offset inside the tile so rows of tiles don't read as a grid.
        ox: 2 + Math.floor(hash(tx, ty, 3) * 10),
        oy: 3 + Math.floor(hash(tx, ty, 4) * 9),
        variant: Math.floor(hash(tx, ty, 5) * 5),
        phase: hash(tx, ty, 6) * Math.PI * 2,
      });
    }
  }
  map.decor = list;
  return list;
}

const px = (ctx, x, y, w, h, color) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

function drawTuft(ctx, d, x, y, c, sway) {
  // Three blades, the outer ones lean with the breeze.
  px(ctx, x + sway, y - 3, 1, 2, c.grassLight);
  px(ctx, x, y - 4, 1, 4, c.grassLight);
  px(ctx, x - sway, y - 3, 1, 2, c.grassLight);
  px(ctx, x - 1, y - 1, 3, 1, c.grassDark);
}

function drawWeed(ctx, d, x, y, c, sway) {
  // Taller, sparser: a stem with two leaves and a seed head.
  px(ctx, x, y - 5, 1, 5, c.stemDark);
  px(ctx, x - 1, y - 3, 1, 1, c.grassLight);
  px(ctx, x + 1, y - 2, 1, 1, c.grassLight);
  px(ctx, x + sway, y - 6, 1, 1, c.grassDark);
  px(ctx, x - 1, y - 1, 3, 1, c.grassDark);
}

function drawFlowers(ctx, d, x, y, c, sway) {
  // A clump of one to three flowers sharing a color family.
  const count = 1 + (d.variant % 3);
  for (let i = 0; i < count; i++) {
    const fx = x + (i - 1) * 3 + (i === 1 ? 1 : 0);
    const fy = y - (i === 1 ? 1 : 0);
    const color = c.petals[(d.variant + i * 2) % c.petals.length];
    px(ctx, fx, fy - 2, 1, 3, c.stemDark);
    px(ctx, fx + (i === 1 ? sway : 0), fy - 4, 1, 1, color);
    px(ctx, fx - 1 + (i === 1 ? sway : 0), fy - 3, 3, 1, color);
    px(ctx, fx + (i === 1 ? sway : 0), fy - 2, 1, 1, c.heart);
  }
}

function drawPebble(ctx, d, x, y, c) {
  px(ctx, x - 1, y - 1, 3, 2, c.pebbleLight);
  px(ctx, x, y, 3, 1, c.pebbleDark);
  if (d.variant % 2) px(ctx, x + 3, y, 1, 1, c.pebbleLight);
}

// Draws every decoration whose tile is in view and still plain grass.
export function drawDecor(ctx, map, elapsed, sheetArt, camX, camY, viewW, viewH) {
  const colors = sheetArt ? SHEET_COLORS : SWEETIE_COLORS;
  const minX = camX - TILE_SIZE;
  const maxX = camX + viewW + TILE_SIZE;
  const minY = camY - TILE_SIZE;
  const maxY = camY + viewH + TILE_SIZE;
  const breeze = elapsed * 1.6;

  for (const d of getDecor(map)) {
    const wx = d.tx * TILE_SIZE;
    const wy = d.ty * TILE_SIZE;
    if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
    if (!GRASS_TILES.has(map.tiles[d.ty][d.tx])) continue;

    // A slow travelling wave, so the sway rolls across the field instead of
    // every tuft moving together.
    const sway = Math.sin(breeze + d.phase + d.tx * 0.35) > 0.55 ? 1 : 0;
    const x = wx + d.ox;
    const y = wy + d.oy;
    switch (d.kind) {
      case 'tuft': drawTuft(ctx, d, x, y, colors, sway); break;
      case 'weed': drawWeed(ctx, d, x, y, colors, sway); break;
      case 'flowers': drawFlowers(ctx, d, x, y, colors, sway); break;
      case 'pebble': drawPebble(ctx, d, x, y, colors); break;
      default: break;
    }
  }
}

export { KEEP_CLEAR };
