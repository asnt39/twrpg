import { PALETTE } from './palette.js';
import { ITEMS } from './state.js';
import { assets, ANIMATED_TILES, HERO_WALK_LOOP } from './assets.js';
import { TILE_SIZE } from './map.js';
import { getNpcDef } from './npcs.js';
import { VIEW_W, VIEW_H } from './view.js';
import { drawDecor } from './decor.js';
import { DEAD_HOLD_TIME, DEAD_FADE } from './slimes.js';

// World rendering for the current area: tiles, y-sorted props and actors,
// then effects. Reads game state only; never mutates it.

const ROCK_DROP_HEIGHT = 110;

// Colors for the Act 1 ground art. With the tile sheet loaded the terrain is
// the sheet's muted greens and browns; without it the Sweetie 16 fallback
// tiles are used, so edges and shadows pick the matching set.
const GROUND_SHADOW = '#2a3d2a';
const SHEET_GROUND = Object.freeze({
  grass: '#528947',
  grassLight: '#6f9e53',
  dirtEdge: '#86613c',
  cliffBase: '#55555c',
  cliffStrata: '#484951',
  cliffLight: '#636369',
  cliffLip: '#818185',
  cliffDeep: '#14121c',
});
const FALLBACK_GROUND = Object.freeze({
  grass: PALETTE.GREEN,
  grassLight: PALETTE.LIME,
  dirtEdge: PALETTE.ORANGE,
  cliffBase: PALETTE.SLATE,
  cliffStrata: PALETTE.DARK_SLATE,
  cliffLight: PALETTE.SILVER,
  cliffLip: PALETTE.SILVER,
  cliffDeep: PALETTE.VOID,
});

// Stable pseudo-random value in [0, 1) from tile coordinates.
function hash(x, y, salt) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const FONT_STACK = "'Galmuri9', 'DungGeunMoFallback', 'Courier New', monospace";
const FONT_BODY = `10px ${FONT_STACK}`; // Galmuri9 is only pixel-crisp at 10px (see ui.js)

// NPC draw sizes calibrated against native 32x32 Hero (28px tall body)
// so 48x48 NPC sprites (42-47px tall) match hero proportions naturally.
const NPC_DRAW_SIZE = Object.freeze({
  elder: 32,         // chief (~30px body)
  blacksmith: 32,    // blacksmith (~30px body)
  village_guard: 32, // guard (~31px body)
  farmer: 32,        // villager (~30px body)
  kid: 26,           // boy (~23px body)
  guard: 32,         // skeleton_guard (~31px body)
  demon_king: 40,    // demonlord (~36px body, imposing boss)
});

function facingVector(dir) {
  switch (dir) {
    case 'up': return { x: 0, y: -1 };
    case 'left': return { x: -1, y: 0 };
    case 'right': return { x: 1, y: 0 };
    default: return { x: 0, y: 1 };
  }
}

export function renderWorld(game, ctx, drawPixelText) {
  ctx.imageSmoothingEnabled = false;
  const s = game.state;
  const map = game.map;
  const area = game.area;

  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Pixel-snapped camera + screen shake offset
  let shakeX = 0;
  let shakeY = 0;
  if (s.shakeTime > 0) {
    shakeX = Math.round((Math.random() * 2 - 1) * s.shakeIntensity);
    shakeY = Math.round((Math.random() * 2 - 1) * s.shakeIntensity);
  }
  const camX = Math.round(s.camera.x) + shakeX;
  const camY = Math.round(s.camera.y) + shakeY;

  ctx.save();
  ctx.translate(-camX, -camY);

  // Props and actors, painter-sorted by the y of their ground contact so
  // the player can walk behind roofs, the well, trees and villagers.
  const layers = [];
  drawTiles(ctx, s, map, camX, camY, layers);
  for (const b of area.buildings) {
    drawRectShadow(ctx, b.col.x + 4, b.col.y + b.col.h - 4, b.col.w + 2, 9, GROUND_SHADOW);
  }

  if (area.portal) drawPortal(ctx, s, area.portal);
  if (area.gate) drawGate(ctx, s, area.gate);
  if (area.battleZone && !s.flags.slimeBattleDone) drawSlimeBars(ctx, area.battleZone.seal);

  for (const r of s.rocks) drawRockShadow(ctx, s, r);

  for (const b of area.buildings) {
    layers.push({
      baseY: b.col.y + b.col.h,
      draw: () => {
        if (assets.hasSheet('tiles')) {
          // Door in house sprite aligns with trigger at b.x + 15..27 when drawn 56x54 at b.x + 4
          assets.drawTileProp(ctx, 'house', b.x + 4, b.y - 8, 56, 54);
        } else {
          assets.drawSprite(ctx, 'house', 'house', b.x, b.y, b.w, b.h);
        }
      },
    });
  }
  for (const prop of area.props) {
    const draw = PROP_DRAWERS[prop.type];
    if (!draw) continue;
    const footprintH = prop.type === 'well' ? 2 : 1;
    layers.push({ baseY: (prop.tileY + footprintH) * TILE_SIZE, draw: () => draw(ctx, s, prop) });
  }
  const shadow = area.darkFloor ? PALETTE.VOID : GROUND_SHADOW;
  for (const npc of game.areaNpcs()) {
    layers.push({ baseY: npc.y + 16, draw: () => drawNpc(ctx, s, npc, drawPixelText, shadow) });
  }
  if (area.pasture && s.fieldPig.present) {
    layers.push({ baseY: s.fieldPig.y + 16, draw: () => drawFieldPig(ctx, s.fieldPig) });
  }
  for (const gi of s.groundItems) {
    if (gi.areaId !== area.id) continue;
    layers.push({ baseY: gi.y, draw: () => drawGroundItem(ctx, s, gi, shadow) });
  }
  for (const sl of s.slimes) {
    layers.push({ baseY: sl.y, draw: () => drawSlimeActor(ctx, s, sl, shadow) });
  }
  layers.push({ baseY: s.player.y + 16, draw: () => drawPlayer(ctx, s, shadow) });
  layers.sort((a, b) => a.baseY - b.baseY);
  for (const layer of layers) layer.draw();

  // Rocks are in the air, so above everyone.
  for (const r of s.rocks) drawFallingRock(ctx, r);

  // Spinning pig projectiles
  for (const proj of s.projectiles) {
    const frame = Math.floor(proj.spinTimer) % 4;
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(Math.round(proj.x + 4), Math.round(proj.y + 14), 8, 2);
    assets.drawSprite(ctx, 'pig', `pig_spin_${frame}`, proj.x - 2, proj.y - 1, 20, 16, false, frame);
  }

  for (const pt of s.particles) {
    if (pt.bee) {
      // Tiny 2-tone striped pixel bee
      const bx = Math.round(pt.x);
      const by = Math.round(pt.y);
      ctx.fillStyle = '#14121c';
      ctx.fillRect(bx - 1, by, 4, 2);
      ctx.fillStyle = PALETTE.GOLD;
      ctx.fillRect(bx, by, 1, 2);
      ctx.fillRect(bx + 2, by, 1, 2);
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(bx, by - 1, 2, 1);
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
  }

  if (s.nearbyInteractable && !s.dialogue && !s.inventoryOpen) {
    drawInteractBubble(ctx, s, s.nearbyInteractable);
  }

  // World notification floating texts with translucent dark backdrop box for readability on grass/dirt
  for (const ft of s.floatingTexts) {
    drawFloatingNotification(ctx, ft, drawPixelText);
  }

  ctx.restore();
}

function drawFloatingNotification(ctx, ft, drawPixelText) {
  ctx.font = FONT_BODY;
  const tw = Math.ceil(ctx.measureText(ft.text).width);
  const padX = 4;
  const padY = 2;
  const boxW = tw + padX * 2;
  const boxH = 13;
  const bx = Math.round(ft.x - boxW / 2);
  const by = Math.round(ft.y - padY);

  ctx.save();
  // Translucent dark box + crisp 1px pixel frame
  ctx.fillStyle = 'rgba(20, 18, 28, 0.78)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.fillStyle = 'rgba(20, 18, 28, 0.95)';
  ctx.fillRect(bx, by, boxW, 1);
  ctx.fillRect(bx, by + boxH - 1, boxW, 1);
  ctx.fillRect(bx, by, 1, boxH);
  ctx.fillRect(bx + boxW - 1, by, 1, boxH);
  ctx.restore();

  drawPixelText(ctx, ft.text, Math.round(ft.x), Math.round(ft.y), ft.color, 'center', 9, true);
}

const TREE_SIZES = [[18, 20], [20, 22], [22, 24]];

function isPathTile(t) {
  return t === 'path' || t === 'path_scratched';
}

const ANIMATED_TILE_ENTRIES = Object.entries(ANIMATED_TILES);
const _frameKeys = {};
const _cliffDitherCache = new Map();

function getCliffDither(color, density) {
  const key = `${color}|${density}`;
  let c = _cliffDitherCache.get(key);
  if (c) return c;
  if (typeof document === 'undefined') return null;
  c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = color;
  for (let dy = 0; dy < 16; dy++) {
    for (let dx = 0; dx < 16; dx++) {
      const keep = density === 1 ? (dx + dy) % 4 === 0 : density === 2 ? (dx + dy) % 2 === 0 : (dx + dy) % 2 === 0 || dx % 2 === 0;
      if (keep) g.fillRect(dx, dy, 1, 1);
    }
  }
  _cliffDitherCache.set(key, c);
  return c;
}

function drawTiles(ctx, s, map, camX, camY, layers) {
  const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
  const endCol = Math.min(map.cols - 1, Math.ceil((camX + VIEW_W) / TILE_SIZE) + 1);
  const startRow = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
  const endRow = Math.min(map.rows - 1, Math.ceil((camY + VIEW_H) / TILE_SIZE) + 1);
  const sheetArt = assets.hasSheet('tiles');
  const ground = sheetArt ? SHEET_GROUND : FALLBACK_GROUND;

  for (let i = 0; i < ANIMATED_TILE_ENTRIES.length; i++) {
    const [key, fps] = ANIMATED_TILE_ENTRIES[i];
    _frameKeys[key] = `${key}_${Math.floor(s.elapsed * fps) % 2}`;
  }

  const foamPhase = Math.floor(s.elapsed * 2) % 2;
  for (let ty = startRow; ty <= endRow; ty++) {
    const row = map.tiles[ty];
    for (let tx = startCol; tx <= endCol; tx++) {
      const tileKey = row[tx];
      if (tileKey === 'void') continue; // background fill is already void
      const x = tx * TILE_SIZE;
      const y = ty * TILE_SIZE;

      if (tileKey === 'tree' && sheetArt) {
        // Ground now, canopy later: trees are depth-sorted with the actors so
        // the hero can stand behind one, and neighbours can't clip its edge.
        assets.drawTile(ctx, 'grass_0', x, y);
        drawBlobShadow(ctx, x + 9, y + 14, 7, 2, GROUND_SHADOW);
        const [tw, th] = TREE_SIZES[Math.floor(hash(tx, ty, 21) * TREE_SIZES.length)];
        layers.push({
          baseY: y + TILE_SIZE,
          draw: () => assets.drawTileProp(ctx, 'tree', x + 8 - tw / 2, y + TILE_SIZE - th, tw, th),
        });
        continue;
      }

      assets.drawTile(ctx, _frameKeys[tileKey] || tileKey, x, y);
      if (tileKey === 'water') drawShore(ctx, map, tx, ty, foamPhase);
      else if (isPathTile(tileKey)) drawPathEdges(ctx, map, tx, ty, ground);
      else if (tileKey === 'cliff_wall') drawCliff(ctx, map, tx, ty, ground);
      else if (tileKey === 'bush') drawBlobShadow(ctx, x + 8, y + 14, 7, 2, GROUND_SHADOW);
      else if (tileKey === 'signpost') drawBlobShadow(ctx, x + 9, y + 14, 5, 1, GROUND_SHADOW);
    }
  }

  if (!map.area.noDecor) drawDecor(ctx, map, s.elapsed, sheetArt, camX, camY, VIEW_W, VIEW_H);

  // Sunlight from windows lands on the floor row below them.
  for (let ty = startRow; ty <= endRow; ty++) {
    for (let tx = startCol; tx <= endCol; tx++) {
      if (map.tiles[ty][tx] === 'window' && ty + 1 < map.rows && map.tiles[ty + 1][tx] === 'floor_wood') {
        drawWindowLight(ctx, tx * TILE_SIZE, (ty + 1) * TILE_SIZE);
      }
    }
  }
}

// Shadows are dithered rather than alpha-blended: a solid core with a
// checkerboard rim reads as soft but keeps every pixel an exact color.
function drawBlobShadow(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy * dy) / ((ry + 0.5) * (ry + 0.5))));
    if (half < 0) continue;
    if (Math.abs(dy) === ry) {
      for (let dx = -half; dx <= half; dx++) {
        if ((dx + dy) % 2 === 0) ctx.fillRect(cx + dx, cy + dy, 1, 1);
      }
      continue;
    }
    const leftEnd = Math.min(half, -half + 1);
    for (let dx = -half; dx <= leftEnd; dx++) {
      if ((dx + dy) % 2 === 0) ctx.fillRect(cx + dx, cy + dy, 1, 1);
    }
    const coreL = -half + 2;
    const coreR = half - 2;
    if (coreL <= coreR) ctx.fillRect(cx + coreL, cy + dy, coreR - coreL + 1, 1);
    for (let dx = Math.max(-half + 2, half - 1); dx <= half; dx++) {
      if ((dx + dy) % 2 === 0) ctx.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

function drawRectShadow(ctx, x, y, w, h, color) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  for (let dy = 0; dy < h; dy++) {
    if (dy === 0 || dy === h - 1) {
      for (let dx = 0; dx < w; dx++) {
        if ((dx + dy) % 2 === 0) ctx.fillRect(x + dx, y + dy, 1, 1);
      }
      continue;
    }
    if (dy % 2 === 0) ctx.fillRect(x, y + dy, 1, 1);
    if (w > 2) ctx.fillRect(x + 1, y + dy, w - 2, 1);
    if (w > 1 && (w - 1 + dy) % 2 === 0) ctx.fillRect(x + w - 1, y + dy, 1, 1);
  }
}

// Ragged grass bank along every side of a road tile that borders grass, with
// the corners rounded off, so roads stop looking like painted rectangles.
function drawPathEdges(ctx, map, tx, ty, ground) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const isOpenGrass = (nx, ny) => {
    if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) return false;
    const t = map.tiles[ny][nx];
    return t === 'grass_0' || t === 'grass_1' || t === 'flower_0' || t === 'bush_cut' || t === 'grass_scratched' || t === 'bush';
  };
  const sides = [
    { open: isOpenGrass(tx, ty - 1), horiz: true, edge: 0, dir: 1 },
    { open: isOpenGrass(tx, ty + 1), horiz: true, edge: 15, dir: -1 },
    { open: isOpenGrass(tx - 1, ty), horiz: false, edge: 0, dir: 1 },
    { open: isOpenGrass(tx + 1, ty), horiz: false, edge: 15, dir: -1 },
  ];

  sides.forEach((side, si) => {
    if (!side.open) return;
    for (let i = 0; i < 16; i += 2) {
      const r = hash(tx * 16 + i, ty, 40 + si);
      const depth = 1 + (r < 0.5 ? 1 : 0) + (r < 0.16 ? 1 : 0);
      for (let d = 0; d < depth; d++) {
        const off = side.edge + side.dir * d;
        ctx.fillStyle = d === 0 && r > 0.8 ? ground.grassLight : ground.grass;
        if (side.horiz) ctx.fillRect(x + i, y + off, 2, 1);
        else ctx.fillRect(x + off, y + i, 1, 2);
      }
      // A thin darker rim where the dirt meets the bank gives it some depth.
      ctx.fillStyle = ground.dirtEdge;
      const rim = side.edge + side.dir * depth;
      if (side.horiz) ctx.fillRect(x + i, y + rim, 2, 1);
      else ctx.fillRect(x + rim, y + i, 1, 2);
    }
  });

  // Rounded outside corners: clear the sharp pixel with grass.
  const corner = (a, b, cx, cy) => {
    if (!(sides[a].open && sides[b].open)) return;
    ctx.fillStyle = ground.grass;
    ctx.fillRect(x + cx, y + cy, cx === 0 ? 2 : -2, cy === 0 ? 2 : -2);
  };
  corner(0, 2, 0, 0);
  corner(0, 3, 16, 0);
  corner(1, 2, 0, 16);
  corner(1, 3, 16, 16);
}

// The cliff south of the village: low-contrast strata that darken with
// depth, topped by a lit lip, so the stone gate is the thing that stands out.
function drawCliff(ctx, map, tx, ty, ground) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  let depth = 0;
  while (ty - depth - 1 >= 0 && map.tiles[ty - depth - 1][tx] === 'cliff_wall') depth++;

  ctx.fillStyle = ground.cliffBase;
  ctx.fillRect(x, y, 16, 16);
  // Strata: broken horizontal lines at hashed heights.
  for (let band = 0; band < 3; band++) {
    const by = 2 + band * 5 + Math.floor(hash(tx, ty + band, 50) * 3);
    const start = Math.floor(hash(tx, ty, 51 + band) * 6);
    ctx.fillStyle = ground.cliffStrata;
    ctx.fillRect(x + start, y + by, 7 + Math.floor(hash(tx, ty, 54 + band) * 6), 1);
    ctx.fillStyle = ground.cliffLight;
    ctx.fillRect(x + start + 1, y + by + 1, 3, 1);
  }
  // Deeper rows fade towards black through a dither so the foot of the wall
  // recedes instead of competing with the gate.
  if (depth > 0) {
    const density = Math.min(3, depth);
    const cached = getCliffDither(ground.cliffDeep, density);
    if (cached) {
      ctx.drawImage(cached, x, y);
    } else {
      ctx.fillStyle = ground.cliffDeep;
      for (let dy = 0; dy < 16; dy++) {
        for (let dx = 0; dx < 16; dx++) {
          const keep = density === 1 ? (dx + dy) % 4 === 0 : density === 2 ? (dx + dy) % 2 === 0 : (dx + dy) % 2 === 0 || dx % 2 === 0;
          if (keep) ctx.fillRect(x + dx, y + dy, 1, 1);
        }
      }
    }
  } else {
    // Lit lip on the very top row, with a shadow line under it.
    ctx.fillStyle = ground.cliffLip;
    ctx.fillRect(x, y, 16, 2);
    ctx.fillStyle = ground.cliffDeep;
    ctx.fillRect(x, y + 2, 16, 1);
    for (let i = 0; i < 16; i += 3) ctx.fillRect(x + i + (ty % 2), y + 3, 1, 1);
  }
}

function isWaterAt(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.cols || ty >= map.rows) return true; // no bank at the map edge
  return map.tiles[ty][tx] === 'water';
}

// Grass bank plus a line of foam on every side of a water tile that touches
// land, so the pond has an edge instead of a hard tile seam.
function drawShore(ctx, map, tx, ty, phase) {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE;
  const bankColor = assets.hasSheet('tiles') ? '#55874a' : PALETTE.GREEN;
  const px = (ax, ay, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + ax, y + ay, w, h);
  };
  const n = !isWaterAt(map, tx, ty - 1);
  const sth = !isWaterAt(map, tx, ty + 1);
  const w = !isWaterAt(map, tx - 1, ty);
  const e = !isWaterAt(map, tx + 1, ty);

  if (n) {
    px(0, 0, 16, 2, bankColor);
    for (let i = 1; i < 16; i += 4) px(i, 2, 2, 1, bankColor);
    px(0, 3, 16, 1, PALETTE.BLUE);
    for (let i = phase * 2; i < 16; i += 5) px(i, 3, 2, 1, PALETTE.CYAN);
  }
  if (sth) {
    for (let i = (1 - phase) * 2; i < 16; i += 5) px(i, 12, 2, 1, PALETTE.CYAN);
    px(0, 13, 16, 1, PALETTE.SKY);
    px(0, 14, 16, 2, bankColor);
    for (let i = 3; i < 16; i += 4) px(i, 13, 1, 1, bankColor);
  }
  if (w) {
    px(0, 0, 2, 16, bankColor);
    for (let i = 2; i < 16; i += 4) px(2, i, 1, 2, bankColor);
    for (let i = phase * 2; i < 16; i += 5) px(3, i, 1, 2, PALETTE.CYAN);
  }
  if (e) {
    px(14, 0, 2, 16, bankColor);
    for (let i = 0; i < 16; i += 4) px(13, i, 1, 2, bankColor);
    for (let i = (1 - phase) * 2; i < 16; i += 5) px(12, i, 1, 2, PALETTE.CYAN);
  }
}

// A slanted patch of dithered gold: light without alpha blending.
function drawWindowLight(ctx, x, y) {
  ctx.fillStyle = PALETTE.GOLD;
  for (let ly = 0; ly < 11; ly++) {
    const shift = Math.floor(ly / 2);
    for (let lx = 3; lx < 12; lx++) {
      if ((lx + ly) % 2 === 0) ctx.fillRect(x + lx + shift, y + ly, 1, 1);
    }
  }
}

function drawPortal(ctx, s, portal) {
  const px = portal.tileX * TILE_SIZE;
  const py = portal.tileY * TILE_SIZE;
  const frame = Math.floor(s.elapsed * 6) % 4;
  assets.drawSprite(ctx, 'portal', `portal_${frame}`, px, py, 32, 16);
  const moteY = py + 2 + Math.round(Math.sin(s.elapsed * 5) * 2);
  ctx.fillStyle = PALETTE.CYAN;
  ctx.fillRect(px + 6, moteY, 1, 1);
  ctx.fillRect(px + 24, moteY + 2, 1, 1);
}

// 4 stages: 0 intact, 1 cracked, 2 heavy cracks, 3 rubble
function drawGate(ctx, s, gate) {
  const stage = s.gate.destroyed ? 3 : Math.min(2, s.gate.maxHp - s.gate.hp);
  const gx = gate.tileX * TILE_SIZE;
  const gy = gate.tileY * TILE_SIZE;
  assets.drawStoneGate(ctx, gx - 2, gy - 4, 36, 36, stage);
  if (s.gate.flashTimer > 0 && !s.gate.destroyed) {
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(gx, gy - 2, 32, 2);
    ctx.fillRect(gx, gy + 29, 32, 2);
    ctx.fillRect(gx, gy - 2, 2, 32);
    ctx.fillRect(gx + 30, gy - 2, 2, 32);
  }
}

// ----------------------------------------------------------------- props

function drawMiniBee(ctx, x, y) {
  const bx = Math.round(x);
  const by = Math.round(y);
  ctx.fillStyle = '#14121c';
  ctx.fillRect(bx, by, 3, 2);
  ctx.fillStyle = PALETTE.GOLD;
  ctx.fillRect(bx + 1, by, 1, 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(bx + 1, by - 1, 1, 1);
}


// Scenery props: solid, not interactive. Drawn procedurally so they match the
// sheet's muted wood/stone tones, with Sweetie 16 stand-ins when there's no sheet.
function sceneryColors() {
  return assets.hasSheet('tiles')
    ? { wood: '#9a7449', woodDark: '#6b4f30', woodLight: '#b58d5a', line: '#14121c', leaf: '#548744', metal: '#66666c', glow: '#e8c15a' }
    : { wood: PALETTE.ORANGE, woodDark: PALETTE.PLUM, woodLight: PALETTE.GOLD, line: PALETTE.VOID, leaf: PALETTE.GREEN, metal: PALETTE.SLATE, glow: PALETTE.GOLD };
}

const SCENERY_DRAWERS = {
  keg(ctx, s, prop) {
    const c = sceneryColors();
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 2, y + 14, 12, GROUND_SHADOW);
    ctx.fillStyle = c.line; ctx.fillRect(x + 3, y + 2, 10, 13);
    ctx.fillStyle = c.wood; ctx.fillRect(x + 4, y + 3, 8, 11);
    ctx.fillStyle = c.woodLight; ctx.fillRect(x + 5, y + 3, 2, 11);
    ctx.fillStyle = c.metal; ctx.fillRect(x + 4, y + 5, 8, 1); ctx.fillRect(x + 4, y + 11, 8, 1);
  },
  crates(ctx, s, prop) {
    const c = sceneryColors();
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 1, y + 14, 14, GROUND_SHADOW);
    ctx.fillStyle = c.line; ctx.fillRect(x + 1, y + 6, 10, 9); ctx.fillRect(x + 8, y + 1, 7, 8);
    ctx.fillStyle = c.wood; ctx.fillRect(x + 2, y + 7, 8, 7); ctx.fillRect(x + 9, y + 2, 5, 6);
    ctx.fillStyle = c.woodDark; ctx.fillRect(x + 2, y + 10, 8, 1); ctx.fillRect(x + 9, y + 5, 5, 1);
  },
  lamp(ctx, s, prop) {
    const c = sceneryColors();
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 4, y + 14, 8, GROUND_SHADOW);
    ctx.fillStyle = c.line; ctx.fillRect(x + 7, y - 6, 2, 21); ctx.fillRect(x + 5, y - 10, 6, 6);
    ctx.fillStyle = c.woodDark; ctx.fillRect(x + 7, y - 5, 1, 19);
    ctx.fillStyle = c.glow; ctx.fillRect(x + 6, y - 9, 4, 4);
    if (Math.floor(s.elapsed * 3) % 5 === 0) { ctx.fillStyle = c.wood; ctx.fillRect(x + 7, y - 8, 2, 2); }
  },
  woodpile(ctx, s, prop) {
    const c = sceneryColors();
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 1, y + 14, 30, GROUND_SHADOW);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6 - row; i++) {
        const lx = x + 2 + i * 5 + row * 2;
        const ly = y + 11 - row * 4;
        ctx.fillStyle = c.line; ctx.fillRect(lx, ly, 6, 5);
        ctx.fillStyle = (i + row) % 2 ? c.wood : c.woodLight; ctx.fillRect(lx + 1, ly + 1, 4, 3);
        ctx.fillStyle = c.woodDark; ctx.fillRect(lx + 2, ly + 2, 2, 1);
      }
    }
  },
  veg_patch(ctx, s, prop) {
    const c = sceneryColors();
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    ctx.fillStyle = c.line; ctx.fillRect(x, y + 3, 32, 12);
    ctx.fillStyle = c.woodDark; ctx.fillRect(x + 1, y + 4, 30, 10);
    // Two furrows of leafy rows.
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 6; i++) {
        const sway = Math.round(Math.sin(s.elapsed * 2 + i + row) * 0.6);
        const px = x + 3 + i * 5;
        const py = y + 5 + row * 5;
        ctx.fillStyle = c.leaf; ctx.fillRect(px + sway, py, 3, 2); ctx.fillRect(px, py + 2, 4, 2);
        if ((i + row) % 3 === 0) { ctx.fillStyle = c.glow; ctx.fillRect(px + 1, py + 1, 1, 1); }
      }
    }
  },
  bench(ctx, s, prop) {
    const c = sceneryColors();
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 1, y + 14, 30, GROUND_SHADOW);
    ctx.fillStyle = c.line; ctx.fillRect(x + 1, y + 5, 30, 4); ctx.fillRect(x + 2, y + 9, 3, 6); ctx.fillRect(x + 27, y + 9, 3, 6);
    ctx.fillStyle = c.woodLight; ctx.fillRect(x + 2, y + 6, 28, 2);
    ctx.fillStyle = c.wood; ctx.fillRect(x + 3, y + 9, 1, 5); ctx.fillRect(x + 28, y + 9, 1, 5);
  },
};

const PROP_DRAWERS = {
  ...SCENERY_DRAWERS,

  // Castle hall column: drawn code-side in Sweetie 16 slate, like the castle tiles.
  pillar(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 1, y + 13, 14, PALETTE.VOID);
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(x + 1, y - 18, 14, 33);
    ctx.fillStyle = PALETTE.SLATE;
    ctx.fillRect(x + 2, y - 17, 12, 4); // capital
    ctx.fillRect(x + 2, y + 10, 12, 4); // base
    ctx.fillStyle = PALETTE.DARK_SLATE;
    ctx.fillRect(x + 3, y - 13, 10, 23); // shaft
    ctx.fillStyle = PALETTE.SILVER;
    ctx.fillRect(x + 2, y - 17, 12, 1);
    ctx.fillRect(x + 4, y - 13, 1, 23); // lit edge
    ctx.fillStyle = PALETTE.SLATE;
    ctx.fillRect(x + 6, y - 13, 1, 23);
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(x + 11, y - 13, 1, 23); // shade
    for (let k = 0; k < 3; k++) ctx.fillRect(x + 3, y - 6 + k * 6, 10, 1);
  },
  well(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    if (assets.hasSheet('tiles')) {
      assets.drawTileProp(ctx, 'well', x + 2, y - 6, 28, 38);
    } else {
      assets.drawSprite(ctx, 'well', 'well', x, y, 32, 32);
    }
  },

  pedestal(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'pedestal', 'pedestal', x, y, 16, 16);
    if (!s.props[prop.id].hasSword) return;
    const bob = Math.round(Math.sin(s.elapsed * 4.5) * 1.5);
    if (Math.floor(s.elapsed * 6) % 2 === 0) {
      ctx.fillStyle = PALETTE.GOLD;
      ctx.fillRect(x + 1, y - 9 + bob, 1, 1);
      ctx.fillRect(x + 14, y - 4 + bob, 1, 1);
    }
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', x - 1, y - 11 + bob, 18, 18);
  },

  chest(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    const opened = s.props[prop.id].opened;
    assets.drawSprite(ctx, 'chest', opened ? 'chest_open' : 'chest_closed', x, y, 16, 16);
    // Occasional glint so the chest is spottable through the thicket.
    if (!opened && Math.floor(s.elapsed * 1.5) % 3 === 0) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(x + 11, y + 3, 1, 3);
      ctx.fillRect(x + 10, y + 4, 3, 1);
    }
  },

  stove(ctx, s, prop) {
    if (!s.props[prop.id].hasPot) return;
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'iron_pot', 'iron_pot', x - 1, y - 9, 18, 18);
    // A wisp of steam now and then.
    const t = (s.elapsed * 0.9) % 1;
    if (t < 0.6) {
      ctx.fillStyle = PALETTE.SILVER;
      ctx.fillRect(x + 7 + Math.round(Math.sin(t * 9)), y - 6 - Math.round(t * 10), 1, 2);
    }
  },

  bucket(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 3, y + 13, 10, GROUND_SHADOW);
    assets.drawSprite(ctx, 'bucket', 'bucket', x + 1, y - 2, 14, 17);
  },

  anvil(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 1, y + 13, 14, GROUND_SHADOW);
    assets.drawSprite(ctx, 'anvil', 'anvil', x - 1, y + 1, 18, 15);
  },

  rock(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'rock', 'rock', x - 1, y + 1, 18, 15);
  },

  beehive(ctx, s, prop) {
    if (!s.props[prop.id]?.present) return;
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    const sway = Math.round(Math.sin(s.elapsed * 3.2) * 0.8);
    drawShadow(ctx, x + 3, y + 14, 10, GROUND_SHADOW);
    assets.drawSprite(ctx, 'beehive', 'beehive', x - 1 + sway, y - 3, 18, 19);
    // Buzzing bees orbiting the hive
    const a1 = s.elapsed * 5.2;
    const a2 = s.elapsed * 4.3 + 2.4;
    drawMiniBee(ctx, x + 8 + Math.cos(a1) * 10, y + 3 + Math.sin(a1 * 1.4) * 5);
    drawMiniBee(ctx, x + 8 + Math.cos(a2) * 8, y + 1 + Math.sin(a2 * 1.7) * 6);
  },

  haybale(ctx, s, prop) {
    if (!s.props[prop.id]?.present) return;
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    drawShadow(ctx, x + 1, y + 13, 14, GROUND_SHADOW);
    assets.drawSprite(ctx, 'haybale', 'haybale', x - 2, y - 1, 20, 17);
  },

  throne(ctx, s, prop) {
    assets.drawSprite(ctx, 'throne', 'throne', prop.tileX * TILE_SIZE, prop.tileY * TILE_SIZE - 16, 32, 32);
  },
};

// ---------------------------------------------------------------- actors

// 3-row rounded blob under an actor's feet.
function drawShadow(ctx, x, y, w, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y, w - 2, 3);
  ctx.fillRect(x, y + 1, w, 1);
}

function drawNpc(ctx, s, npc, drawPixelText, shadow) {
  const def = getNpcDef(npc.id);
  const moving = npc.vx !== 0 || npc.vy !== 0;
  const rate = npc.asleep ? 0.8 : 2;
  const frame = moving
    ? Math.floor(npc.animTimer) % 2
    : Math.floor(s.elapsed * rate + npc.idlePhase) % 2;
  const x = Math.round(npc.x);
  const y = Math.round(npc.y);

  const drawSize = NPC_DRAW_SIZE[npc.id] || 32;
  const shadowW = npc.id === 'demon_king' ? 18 : npc.id === 'kid' ? 10 : 12;
  drawShadow(ctx, x + 8 - Math.floor(shadowW / 2), y + 13, shadowW, shadow);

  if (assets.hasSheet('npcs')) {
    const bob = moving ? (frame === 1 ? -1 : 0) : (frame === 1 ? 1 : 0);
    const sleepOffset = npc.asleep ? 2 : 0;
    const dx = Math.round(x + 8 - drawSize / 2);
    const dy = Math.round(y + 16 - drawSize + bob + sleepOffset);
    const flipX = moving && npc.vx < 0;
    assets.drawNpc(ctx, def.sprite, dx, dy, drawSize, drawSize, flipX);
  } else {
    let key = `${npc.asleep ? `${def.sprite}_sleep` : def.sprite}_${frame}`;
    if (moving && assets.hasFallback(`${def.sprite}_walk_${frame}`)) key = `${def.sprite}_walk_${frame}`;
    assets.drawSprite(ctx, def.sprite, key, x, y, 16, 16);
  }

  if (npc.asleep) {
    // Two z's drifting up and to the right on a loop.
    for (let i = 0; i < 2; i++) {
      const t = (s.elapsed * 0.6 + i * 0.5) % 1;
      const zx = x + 12 + Math.round(t * 6);
      const zy = y - 14 - Math.round(t * 10);
      drawPixelText(ctx, 'z', zx, zy, t < 0.8 ? PALETTE.SILVER : PALETTE.SLATE, 'left', 9);
    }
  }
}

// On-ground size per item (w, h), roughly matching each sprite's shape.
const GROUND_ITEM_SIZE = Object.freeze({
  iron_sword: [13, 13],
  village_pig: [18, 14],
  iron_pot: [14, 13],
  dentures: [13, 12],
  beehive: [12, 13],
  haybale: [15, 11],
  normal_hat: [15, 10],
  normal_shoes: [14, 11],
});
const DROP_TIME = 0.3;

// An item lying on the ground. Freshly dropped ones fly out of the hero's
// hands in a short arc first.
function drawGroundItem(ctx, s, gi, shadow) {
  const [w, h] = GROUND_ITEM_SIZE[gi.itemId] || [14, 12];
  let gx = gi.x;
  let gy = gi.y;
  let z = 0;
  if (gi.dropAt !== undefined) {
    const t = Math.min(1, Math.max(0, (s.elapsed - gi.dropAt) / DROP_TIME));
    if (t < 1) {
      gx = gi.fromX + (gi.x - gi.fromX) * t;
      gy = gi.fromY + (gi.y - gi.fromY) * t;
      z = Math.sin(Math.PI * t) * 10;
    }
  }
  const x = Math.round(gx - w / 2);
  const y = Math.round(gy - h - z);
  drawShadow(ctx, Math.round(gi.x) - 5, Math.round(gi.y) - 2, 10, shadow);
  const item = ITEMS[gi.itemId];
  const fb = gi.itemId === 'village_pig' ? 'pig_right_0' : item.spriteKey;
  assets.drawSprite(ctx, item.spriteKey, fb, x, y, w, h);
  // A slow glint so dropped things read as "pick me up".
  if (z === 0 && Math.floor(s.elapsed * 1.5 + gi.x * 0.07) % 4 === 0) {
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(x + w - 3, y + 1, 1, 1);
    ctx.fillRect(x + w - 4, y + 2, 3, 1);
    ctx.fillRect(x + w - 3, y + 3, 1, 1);
  }
}

function drawFieldPig(ctx, pig) {
  const frame = (pig.vx !== 0 || pig.vy !== 0) ? Math.floor(pig.animTimer) % 2 : 0;
  const bob = (pig.vx !== 0 || pig.vy !== 0) && frame === 1 ? -1 : 0;
  const x = Math.round(pig.x);
  const y = Math.round(pig.y);
  drawShadow(ctx, x + 2, y + 12, 12, GROUND_SHADOW);
  assets.drawSprite(ctx, 'pig', `pig_${pig.facing}_${frame}`, x - 2, y - 1 + bob, 20, 16, pig.facing === 'left');
}

function drawPotBoots(ctx, x, y) {
  // Two upturned pots, one per foot.
  for (const fx of [x + 1, x + 9]) {
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(fx, y + 11, 7, 5);
    ctx.fillStyle = PALETTE.SLATE;
    ctx.fillRect(fx + 1, y + 12, 5, 3);
    ctx.fillStyle = PALETTE.SILVER;
    ctx.fillRect(fx + 1, y + 12, 5, 1);
    ctx.fillStyle = PALETTE.DARK_SLATE;
    ctx.fillRect(fx + 1, y + 14, 5, 1);
  }
}

function drawPlayer(ctx, s, shadow) {
  const p = s.player;
  // Blink while recovering from a bonk / bee sting.
  if (p.invulnTimer > 0 && Math.floor(s.elapsed * 20) % 2 === 0) return;

  const eq = s.equipment;
  // Hero 5x4 walk cycle: 0=idle, 1->2->3->4 loop when moving (col 2 & 4 have 1px bounce)
  const walkCol = p.moving ? HERO_WALK_LOOP[Math.floor(p.animTimer) % 4] : 0;
  const bounce = p.moving && (walkCol === 2 || walkCol === 4) ? -1 : 0;
  const x = Math.round(p.x);
  const y = Math.round(p.y);

  drawShadow(ctx, x + 3, y + 13, 10, shadow);

  // Boots that elevate the player under their feet
  const ridingPig = eq.boots === 'village_pig';
  const onHay = eq.boots === 'haybale';
  const yOffset = ridingPig ? -5 : onHay ? -3 : 0;

  if (ridingPig) {
    assets.drawSprite(ctx, 'pig', `pig_${p.facing === 'left' ? 'left' : 'right'}_0`, x - 2, y + 3, 20, 14, p.facing === 'left');
  } else if (onHay) {
    assets.drawSprite(ctx, 'haybale', 'haybale', x - 2, y + 6, 20, 12);
  }

  // Hero 1:1 native 32x32 walk sheet grounded at (x+8, y+16)
  assets.drawHero(ctx, p.facing, walkCol, x - 8, y - 16 + yOffset, 32, 32);

  // Boots drawn over/around feet
  if (eq.boots === 'iron_sword') {
    const glint = Math.floor(s.elapsed * 12) % 2 === 0;
    const sy = y + 13;
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(x - 1, sy, 18, 4);
    ctx.fillStyle = glint ? PALETTE.WHITE : PALETTE.SILVER;
    ctx.fillRect(x, sy + 1, 7, 2);
    ctx.fillRect(x + 9, sy + 1, 7, 2);
    ctx.fillStyle = PALETTE.CYAN;
    ctx.fillRect(x, sy + 1, 3, 1);
    ctx.fillRect(x + 13, sy + 1, 3, 1);
    ctx.fillStyle = PALETTE.GOLD;
    ctx.fillRect(x + 5, sy, 2, 3);
    ctx.fillRect(x + 9, sy, 2, 3);
  } else if (eq.boots === 'iron_pot') {
    drawPotBoots(ctx, x, y + bounce);
  } else if (eq.boots === 'dentures') {
    const chomp = p.moving && (walkCol === 1 || walkCol === 3) ? -1 : 0;
    assets.drawSprite(ctx, 'dentures', 'dentures', x + 1, y + 7 + chomp, 14, 11);
  } else if (eq.boots === 'beehive') {
    assets.drawSprite(ctx, 'beehive', 'beehive', x + 1, y + 6 + bounce, 14, 12);
  } else if (eq.boots === 'normal_shoes') {
    assets.drawSprite(ctx, 'normal_shoes', 'normal_shoes', x + 2, y + 8, 12, 9);
  } else if (eq.boots === 'normal_hat') {
    assets.drawSprite(ctx, 'normal_hat', 'normal_hat', x, y + 9, 16, 8);
  }

  // Head slot (hero top of head sits around y - 12 + yOffset)
  const headBaseY = assets.hasSheet('hero') ? y - 12 + yOffset + bounce : y + yOffset + bounce;
  if (eq.head === 'village_pig') {
    const pigFace = p.facing === 'left' ? 'left' : 'right';
    const headBob = Math.round(Math.sin(s.elapsed * 6) * 0.6);
    assets.drawSprite(ctx, 'pig', `pig_${pigFace}_0`, x - 1, headBaseY - 12 + headBob, 18, 14, pigFace === 'left');
  } else if (eq.head === 'iron_sword') {
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', x + 1, headBaseY - 13, 14, 14);
  } else if (eq.head === 'iron_pot') {
    // Pulled down over the hero's head like a helmet
    assets.drawSprite(ctx, 'iron_pot', 'iron_pot', x - 1, headBaseY - 7, 18, 16);
  } else if (eq.head === 'dentures') {
    const chatter = Math.floor(s.elapsed * 8) % 2 === 0 ? 0 : -1;
    assets.drawSprite(ctx, 'dentures', 'dentures', x + 1, headBaseY - 11 + chatter, 14, 12);
  } else if (eq.head === 'beehive') {
    assets.drawSprite(ctx, 'beehive', 'beehive', x - 1, headBaseY - 9, 18, 18);
    const a = s.elapsed * 7.5;
    drawMiniBee(ctx, x + 8 + Math.cos(a) * 11, headBaseY - 3 + Math.sin(a * 1.5) * 5);
    drawMiniBee(ctx, x + 8 + Math.cos(a + 3.1) * 9, headBaseY - 6 + Math.sin(a * 1.2) * 4);
  } else if (eq.head === 'haybale') {
    assets.drawSprite(ctx, 'haybale', 'haybale', x - 1, headBaseY - 11, 18, 14);
  } else if (eq.head === 'normal_hat') {
    assets.drawSprite(ctx, 'normal_hat', 'normal_hat', x - 2, headBaseY - 7, 20, 13, p.facing === 'left');
  } else if (eq.head === 'normal_shoes') {
    assets.drawSprite(ctx, 'normal_shoes', 'normal_shoes', x + 1, headBaseY - 8, 14, 11, p.facing === 'left');
  }

  // Weapon slot (hero hands sit around y - 2 + yOffset)
  const swinging = p.attackTimer > 0;
  const handY = assets.hasSheet('hero') ? y - 2 + yOffset + bounce : y + 4 + yOffset + bounce;
  if (eq.weapon === 'iron_sword' && swinging) {
    drawSwordSlashArc(ctx, x, y - 4 + yOffset, p.attackDir, p.attackTimer / 0.18);
  } else if (eq.weapon === 'iron_sword') {
    const hx = p.facing === 'left' ? x - 6 : x + 10;
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', hx, handY - 3, 13, 13, p.facing === 'left');
  } else if (eq.weapon === 'village_pig') {
    const px = p.facing === 'left' ? x - 8 : x + 10;
    assets.drawSprite(ctx, 'pig', `pig_${p.facing === 'left' ? 'left' : 'right'}_0`, px, handY - 1, 14, 11, p.facing === 'left');
  } else if (eq.weapon === 'iron_pot') {
    const v = facingVector(swinging ? p.attackDir : p.facing);
    const px = swinging ? x + 2 + v.x * 12 : (p.facing === 'left' ? x - 7 : x + 11);
    const py = swinging ? handY + v.y * 10 : handY;
    assets.drawSprite(ctx, 'iron_pot', 'iron_pot_held', px, py, 12, 12);
    if (swinging) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(px - 3, py + 3, 1, 5);
      ctx.fillRect(px + 14, py + 3, 1, 5);
      ctx.fillRect(px + 3, py - 3, 5, 1);
    }
  } else if (eq.weapon === 'dentures') {
    if (swinging) {
      drawDentureBiteEffect(ctx, x, y - 4 + yOffset, p.attackDir, p.attackTimer / 0.18);
    } else {
      const dx = p.facing === 'left' ? x - 7 : x + 11;
      assets.drawSprite(ctx, 'dentures', 'dentures', dx, handY, 12, 11, p.facing === 'left');
    }
  } else if (eq.weapon === 'beehive') {
    const v = facingVector(swinging ? p.attackDir : p.facing);
    const bx = swinging ? x + 2 + v.x * 11 : (p.facing === 'left' ? x - 7 : x + 11);
    const by = swinging ? handY + v.y * 9 : handY - 1;
    assets.drawSprite(ctx, 'beehive', 'beehive', bx, by, 13, 14);
    const a = s.elapsed * 6.5;
    drawMiniBee(ctx, bx + 6 + Math.cos(a) * 8, by + 5 + Math.sin(a * 1.6) * 5);
  } else if (eq.weapon === 'haybale') {
    const v = facingVector(swinging ? p.attackDir : p.facing);
    const hx = swinging ? x + 1 + v.x * 11 : (p.facing === 'left' ? x - 8 : x + 10);
    const hy = swinging ? handY + v.y * 9 : handY;
    assets.drawSprite(ctx, 'haybale', 'haybale', hx, hy, 14, 11);
  } else if (eq.weapon === 'normal_hat' || eq.weapon === 'normal_shoes') {
    const v = facingVector(swinging ? p.attackDir : p.facing);
    const wx = swinging ? x + 2 + v.x * 11 : (p.facing === 'left' ? x - 7 : x + 10);
    const wy = swinging ? handY + v.y * 9 : handY;
    assets.drawSprite(ctx, eq.weapon, eq.weapon, wx, wy, 12, 9, p.facing === 'left');
  }
}

function drawSwordSlashArc(ctx, x, y, dir, progress) {
  const v = facingVector(dir);
  const cx = x + 8 + v.x * 13;
  const cy = y + 8 + v.y * 13;

  ctx.fillStyle = PALETTE.CYAN;
  if (dir === 'down' || dir === 'up') {
    const ay = dir === 'down' ? cy + 2 : cy - 3;
    ctx.fillRect(cx - 9, ay, 18, 2);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(cx - 7, ay + (dir === 'down' ? -1 : 1), 14, 2);
    ctx.fillStyle = PALETTE.SKY;
    ctx.fillRect(cx - 10, ay - (dir === 'down' ? 2 : -2), 3, 2);
    ctx.fillRect(cx + 7, ay - (dir === 'down' ? 2 : -2), 3, 2);
  } else {
    const ax = dir === 'right' ? cx + 2 : cx - 3;
    ctx.fillRect(ax, cy - 9, 2, 18);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(ax + (dir === 'right' ? -1 : 1), cy - 7, 2, 14);
    ctx.fillStyle = PALETTE.SKY;
    ctx.fillRect(ax - (dir === 'right' ? 2 : -2), cy - 10, 2, 3);
    ctx.fillRect(ax - (dir === 'right' ? 2 : -2), cy + 7, 2, 3);
  }

  if (progress > 0.25) {
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', cx - 7, cy - 7, 14, 14, dir === 'left');
  }
}

function drawDentureBiteEffect(ctx, x, y, dir, progress) {
  const v = facingVector(dir);
  const cx = x + 8 + v.x * 14;
  const cy = y + 8 + v.y * 14;
  // Snap scale: jaws open wide then snap shut
  const snap = progress > 0.5 ? 1 : 0;
  const w = snap ? 18 : 16;
  const h = snap ? 17 : 12;
  assets.drawSprite(ctx, 'dentures', 'dentures', cx - w / 2, cy - h / 2, w, h, dir === 'left');
  // Crisp bite impact lines
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(cx - 10, cy - 6, 3, 1);
  ctx.fillRect(cx + 7, cy - 6, 3, 1);
  ctx.fillRect(cx - 10, cy + 5, 3, 1);
  ctx.fillRect(cx + 7, cy + 5, 3, 1);
}

// ---------------------------------------------------------------- slimes

// Scratch canvas for per-slime effects (white hit flash, dither dissolve):
// both need to touch only the slime's own pixels.
let slimeFx = null;
function slimeScratch() {
  if (!slimeFx) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    slimeFx = { c, g };
  }
  return slimeFx;
}

// 4x4 ordered-dither thresholds, 0..15.
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function drawSlimeActor(ctx, s, sl, shadow) {
  let fade = 0;
  if (sl.state === 'dead') {
    fade = Math.min(1, Math.max(0, (sl.deadT - DEAD_HOLD_TIME) / DEAD_FADE));
    if (fade >= 1) return;
  }

  // Hurt: sideways jitter. Wind-up: a smaller nervous tremble.
  let jx = 0;
  if (sl.shake > 0) {
    const amp = sl.state === 'windup' ? 1 : 2;
    jx = Math.floor(s.elapsed * 40) % 2 === 0 ? amp : -amp;
  }
  const x = Math.round(sl.x - 16 + jx);
  const y = Math.round(sl.y - 30 - sl.z);

  // Shadow stays on the ground and shrinks while the slime is in the air.
  if (fade < 0.5) {
    const w = sl.z > 3 ? 12 : 16;
    drawShadow(ctx, Math.round(sl.x - w / 2), Math.round(sl.y - 2), w, shadow);
  }

  const white = sl.flash > 0 && Math.floor(sl.flash * 30) % 2 === 0;
  if (!white && fade === 0) {
    assets.drawSlime(ctx, sl.frame, x, y, 32, sl.dir);
    return;
  }

  const { c, g } = slimeScratch();
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, 32, 32);
  assets.drawSlime(g, sl.frame, 0, 0, 32, sl.dir);
  if (white) {
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = PALETTE.WHITE;
    g.fillRect(0, 0, 32, 32);
  }
  if (fade > 0) {
    // Melt away through an ordered dither, no alpha involved.
    const cut = Math.floor(fade * 16);
    for (let py = 0; py < 32; py++) {
      for (let px = 0; px < 32; px++) {
        if (BAYER4[(py & 3) * 4 + (px & 3)] < cut) g.clearRect(px, py, 1, 1);
      }
    }
  }
  g.globalCompositeOperation = 'source-over';
  ctx.drawImage(c, x, y);
}

// Iron bars across the slime room's north exit, up until the fight is won.
function drawSlimeBars(ctx, seal) {
  const y = seal.row * TILE_SIZE;
  const x0 = seal.fromX * TILE_SIZE;
  const w = (seal.toX - seal.fromX + 1) * TILE_SIZE;
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(x0, y + 1, w, 3);
  ctx.fillRect(x0, y + 10, w, 3);
  for (let bx = x0 + 2; bx < x0 + w; bx += 5) {
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(bx - 1, y - 6, 4, 22);
    ctx.fillStyle = PALETTE.SLATE;
    ctx.fillRect(bx, y - 5, 2, 20);
    ctx.fillStyle = PALETTE.SILVER;
    ctx.fillRect(bx, y - 5, 1, 20);
  }
  ctx.fillStyle = PALETTE.SLATE;
  ctx.fillRect(x0, y + 2, w, 1);
  ctx.fillRect(x0, y + 11, w, 1);
}

// ----------------------------------------------------------------- rocks

function drawRockShadow(ctx, s, r) {
  const k = Math.min(1, r.t / r.duration);
  const w = 4 + Math.round(k * 10);
  const x = Math.round(r.x - w / 2);
  const y = Math.round(r.y);
  // The castle floor is dark, so the shadow gets a lit rim, and flickers
  // right before impact so the timing is readable.
  const late = k > 0.7 && Math.floor(r.t * 30) % 2 === 0;
  ctx.fillStyle = late ? PALETTE.CRIMSON : PALETTE.SLATE;
  ctx.fillRect(x - 1, y - 1, w + 2, 3);
  ctx.fillRect(x, y - 2, w, 5);
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(x, y - 1, w, 3);
  ctx.fillRect(x + 1, y - 2, Math.max(0, w - 2), 5);
  // Grit trickling down from the ceiling above the target.
  ctx.fillStyle = PALETTE.SILVER;
  for (let i = 0; i < 2; i++) {
    const t = (s.elapsed * 3 + i * 0.5 + r.x * 0.01) % 1;
    ctx.fillRect(Math.round(r.x - 3 + i * 5), Math.round(y - 40 + t * 34), 1, 1);
  }
}

function drawFallingRock(ctx, r) {
  const k = Math.min(1, r.t / r.duration);
  const h = ROCK_DROP_HEIGHT * (1 - k * k); // accelerating fall
  assets.drawSprite(ctx, 'rock', 'rock', r.x - 10, r.y - 12 - h, 20, 17);
}

// ---------------------------------------------------------------- bubble

function drawInteractBubble(ctx, s, target) {
  const bob = Math.round(Math.sin(s.elapsed * 7) * 1.5);
  const bx = Math.round(target.x - 7);
  const by = Math.round(target.y - 12 + bob);

  // 14x10 pixel speech bubble (1px dark border, white interior, tiny bottom pointer)
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(bx, by, 14, 9);
  ctx.fillRect(bx + 5, by + 9, 4, 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(bx + 1, by + 1, 12, 7);
  ctx.fillRect(bx + 6, by + 8, 2, 2);

  if (target.bubble === '!') {
    ctx.fillStyle = PALETTE.CRIMSON;
    ctx.fillRect(bx + 6, by + 2, 2, 3);
    ctx.fillRect(bx + 6, by + 6, 2, 1);
  } else {
    ctx.fillStyle = PALETTE.NAVY;
    ctx.fillRect(bx + 3, by + 4, 2, 2);
    ctx.fillRect(bx + 6, by + 4, 2, 2);
    ctx.fillRect(bx + 9, by + 4, 2, 2);
  }
}
