import { PALETTE } from './palette.js';
import { assets, ANIMATED_TILES } from './assets.js';
import { TILE_SIZE } from './map.js';
import { getNpcDef } from './npcs.js';
import { VIEW_W, VIEW_H } from './view.js';

// World rendering for the current area: tiles, y-sorted props and actors,
// then effects. Reads game state only; never mutates it.

const ROCK_DROP_HEIGHT = 110;

function facingVector(dir) {
  switch (dir) {
    case 'up': return { x: 0, y: -1 };
    case 'left': return { x: -1, y: 0 };
    case 'right': return { x: 1, y: 0 };
    default: return { x: 0, y: 1 };
  }
}

export function renderWorld(game, ctx, drawPixelText) {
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

  drawTiles(ctx, s, map, camX, camY);

  if (area.portal) drawPortal(ctx, s, area.portal);
  if (area.gate) drawGate(ctx, s, area.gate);

  for (const r of s.rocks) drawRockShadow(ctx, s, r);

  // Props and actors, painter-sorted by the y of their ground contact so
  // the player can walk behind roofs, the well and villagers.
  const layers = [];
  for (const b of area.buildings) {
    layers.push({ baseY: b.col.y + b.col.h, draw: () => assets.drawSprite(ctx, 'house', 'house', b.x, b.y, b.w, b.h) });
  }
  for (const prop of area.props) {
    const draw = PROP_DRAWERS[prop.type];
    if (!draw) continue;
    const footprintH = prop.type === 'well' ? 2 : 1;
    layers.push({ baseY: (prop.tileY + footprintH) * TILE_SIZE, draw: () => draw(ctx, s, prop) });
  }
  const shadow = area.darkFloor ? PALETTE.VOID : PALETTE.DARK_SLATE;
  for (const npc of game.areaNpcs()) {
    layers.push({ baseY: npc.y + 16, draw: () => drawNpc(ctx, s, npc, drawPixelText, shadow) });
  }
  if (area.pasture && s.fieldPig.present) {
    layers.push({ baseY: s.fieldPig.y + 16, draw: () => drawFieldPig(ctx, s.fieldPig) });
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
    assets.drawSprite(ctx, 'pig', `pig_spin_${frame}`, proj.x, proj.y, 16, 16);
  }

  for (const pt of s.particles) {
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }

  if (s.nearbyInteractable && !s.dialogue && !s.inventoryOpen) {
    drawInteractBubble(ctx, s, s.nearbyInteractable);
  }

  for (const ft of s.floatingTexts) {
    drawPixelText(ctx, ft.text, Math.round(ft.x), Math.round(ft.y), ft.color, 'center', 9);
  }

  ctx.restore();
}

function drawTiles(ctx, s, map, camX, camY) {
  const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
  const endCol = Math.min(map.cols - 1, Math.ceil((camX + VIEW_W) / TILE_SIZE) + 1);
  const startRow = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
  const endRow = Math.min(map.rows - 1, Math.ceil((camY + VIEW_H) / TILE_SIZE) + 1);

  const frameKeys = {};
  for (const [key, fps] of Object.entries(ANIMATED_TILES)) {
    frameKeys[key] = `${key}_${Math.floor(s.elapsed * fps) % 2}`;
  }

  const foamPhase = Math.floor(s.elapsed * 2) % 2;
  for (let ty = startRow; ty <= endRow; ty++) {
    const row = map.tiles[ty];
    for (let tx = startCol; tx <= endCol; tx++) {
      const tileKey = row[tx];
      if (tileKey === 'void') continue; // background fill is already void
      assets.drawTile(ctx, frameKeys[tileKey] || tileKey, tx * TILE_SIZE, ty * TILE_SIZE);
      if (tileKey === 'water') drawShore(ctx, map, tx, ty, foamPhase);
    }
  }

  // Sunlight from windows lands on the floor row below them.
  for (let ty = startRow; ty <= endRow; ty++) {
    for (let tx = startCol; tx <= endCol; tx++) {
      if (map.tiles[ty][tx] === 'window' && ty + 1 < map.rows && map.tiles[ty + 1][tx] === 'floor_wood') {
        drawWindowLight(ctx, tx * TILE_SIZE, (ty + 1) * TILE_SIZE);
      }
    }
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
  const px = (ax, ay, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + ax, y + ay, w, h);
  };
  const n = !isWaterAt(map, tx, ty - 1);
  const sth = !isWaterAt(map, tx, ty + 1);
  const w = !isWaterAt(map, tx - 1, ty);
  const e = !isWaterAt(map, tx + 1, ty);

  if (n) {
    px(0, 0, 16, 2, PALETTE.GREEN);
    for (let i = 1; i < 16; i += 4) px(i, 2, 2, 1, PALETTE.GREEN);
    px(0, 3, 16, 1, PALETTE.BLUE);
    for (let i = phase * 2; i < 16; i += 5) px(i, 3, 2, 1, PALETTE.CYAN);
  }
  if (sth) {
    for (let i = (1 - phase) * 2; i < 16; i += 5) px(i, 12, 2, 1, PALETTE.CYAN);
    px(0, 13, 16, 1, PALETTE.SKY);
    px(0, 14, 16, 2, PALETTE.GREEN);
    for (let i = 3; i < 16; i += 4) px(i, 13, 1, 1, PALETTE.GREEN);
  }
  if (w) {
    px(0, 0, 2, 16, PALETTE.GREEN);
    for (let i = 2; i < 16; i += 4) px(2, i, 1, 2, PALETTE.GREEN);
    for (let i = phase * 2; i < 16; i += 5) px(3, i, 1, 2, PALETTE.CYAN);
  }
  if (e) {
    px(14, 0, 2, 16, PALETTE.GREEN);
    for (let i = 0; i < 16; i += 4) px(13, i, 1, 2, PALETTE.GREEN);
    for (let i = (1 - phase) * 2; i < 16; i += 5) px(12, i, 1, 2, PALETTE.CYAN);
  }
}

// A slanted patch of dithered gold: light without alpha blending, so the
// palette stays pure Sweetie 16.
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
  assets.drawSprite(ctx, 'gate', `gate_${stage}`, gx, gy, 32, 32);
  if (s.gate.flashTimer > 0 && !s.gate.destroyed) {
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(gx + 2, gy + 2, 28, 2);
    ctx.fillRect(gx + 2, gy + 27, 28, 2);
    ctx.fillRect(gx + 2, gy + 2, 2, 27);
    ctx.fillRect(gx + 28, gy + 2, 2, 27);
  }
}

// ----------------------------------------------------------------- props

const PROP_DRAWERS = {
  well(ctx, s, prop) {
    assets.drawSprite(ctx, 'well', 'well', prop.tileX * TILE_SIZE, prop.tileY * TILE_SIZE, 32, 32);
  },

  pedestal(ctx, s, prop) {
    const x = prop.tileX * TILE_SIZE;
    const y = prop.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'pedestal', 'pedestal', x, y, 16, 16);
    if (!s.props[prop.id].hasSword) return;
    const bob = Math.round(Math.sin(s.elapsed * 4.5) * 1.5);
    if (Math.floor(s.elapsed * 6) % 2 === 0) {
      ctx.fillStyle = PALETTE.GOLD;
      ctx.fillRect(x + 2, y - 6 + bob, 1, 1);
      ctx.fillRect(x + 13, y - 2 + bob, 1, 1);
    }
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', x, y - 8 + bob, 16, 16);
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
    assets.drawSprite(ctx, 'iron_pot', 'iron_pot', x, y - 7, 16, 16);
    // A wisp of steam now and then.
    const t = (s.elapsed * 0.9) % 1;
    if (t < 0.6) {
      ctx.fillStyle = PALETTE.SILVER;
      ctx.fillRect(x + 7 + Math.round(Math.sin(t * 9)), y - 4 - Math.round(t * 10), 1, 2);
    }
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
  drawShadow(ctx, x + 3, y + 13, 10, shadow);
  let key = `${npc.asleep ? `${def.sprite}_sleep` : def.sprite}_${frame}`;
  if (moving && assets.hasFallback(`${def.sprite}_walk_${frame}`)) key = `${def.sprite}_walk_${frame}`;
  assets.drawSprite(ctx, def.sprite, key, x, y, 16, 16);

  if (npc.asleep) {
    // Two z's drifting up and to the right on a loop.
    for (let i = 0; i < 2; i++) {
      const t = (s.elapsed * 0.6 + i * 0.5) % 1;
      const zx = x + 12 + Math.round(t * 6);
      const zy = y - 2 - Math.round(t * 10);
      drawPixelText(ctx, 'z', zx, zy, t < 0.8 ? PALETTE.SILVER : PALETTE.SLATE, 'left', 9);
    }
  }
}

function drawFieldPig(ctx, pig) {
  const frame = (pig.vx !== 0 || pig.vy !== 0) ? Math.floor(pig.animTimer) % 2 : 0;
  const x = Math.round(pig.x);
  const y = Math.round(pig.y);
  drawShadow(ctx, x + 3, y + 12, 10, PALETTE.TEAL);
  assets.drawSprite(ctx, 'pig', `pig_${pig.facing}_${frame}`, x, y, 16, 16, pig.facing === 'left');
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
  // Blink while recovering from a bonk.
  if (p.invulnTimer > 0 && Math.floor(s.elapsed * 20) % 2 === 0) return;

  const eq = s.equipment;
  const walkFrame = p.moving ? Math.floor(p.animTimer) % 2 : 0;
  const bob = p.moving ? walkFrame : 0;
  const x = Math.round(p.x);
  const y = Math.round(p.y);

  drawShadow(ctx, x + 3, y + 13, 10, shadow);

  // Village Pig in Boots -> hero riding squished pig under feet
  const ridingPig = eq.boots === 'village_pig';
  const yOffset = ridingPig ? -4 : 0;
  if (ridingPig) {
    assets.drawSprite(ctx, 'pig', `pig_${p.facing === 'left' ? 'left' : 'right'}_${walkFrame}`, x, y + 5, 16, 12, p.facing === 'left');
  }

  assets.drawSprite(ctx, 'player', `player_${p.facing}_${walkFrame}`, x, y + yOffset, 16, 16, p.facing === 'left');

  // Iron Sword in Boots -> twin blades strapped under the feet like skates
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
    drawPotBoots(ctx, x, y + (p.moving ? -walkFrame : 0));
  }

  if (eq.head === 'village_pig') {
    const pigFace = p.facing === 'left' ? 'left' : 'right';
    const headBob = Math.round(Math.sin(s.elapsed * 6) * 0.6) + bob;
    assets.drawSprite(ctx, 'pig', `pig_${pigFace}_0`, x + 1, y - 10 + yOffset + headBob, 14, 13, pigFace === 'left');
  } else if (eq.head === 'iron_sword') {
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', x + 2, y - 12 + yOffset + bob, 12, 12);
  } else if (eq.head === 'iron_pot') {
    // Upside-down pot pulled over the eyes; handles stick out like ears.
    assets.drawSprite(ctx, 'iron_pot', 'iron_pot', x, y - 6 + yOffset + bob, 16, 16);
  }

  const swinging = p.attackTimer > 0;
  if (eq.weapon === 'iron_sword' && swinging) {
    drawSwordSlashArc(ctx, x, y + yOffset, p.attackDir, p.attackTimer / 0.18);
  } else if (eq.weapon === 'iron_sword') {
    const hx = p.facing === 'left' ? x - 2 : x + 11;
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', hx, y + 3 + yOffset, 9, 9);
  } else if (eq.weapon === 'village_pig') {
    const px = p.facing === 'left' ? x - 6 : x + 10;
    const py = y + 4 + yOffset + bob;
    assets.drawSprite(ctx, 'pig', `pig_${p.facing === 'left' ? 'left' : 'right'}_0`, px, py, 10, 10, p.facing === 'left');
  } else if (eq.weapon === 'iron_pot') {
    // Held at the side; slammed out in front while banging.
    const v = facingVector(swinging ? p.attackDir : p.facing);
    const px = swinging ? x + 4 + v.x * 11 : (p.facing === 'left' ? x - 3 : x + 11);
    const py = swinging ? y + 4 + v.y * 9 + yOffset : y + 6 + yOffset + bob;
    assets.drawSprite(ctx, 'iron_pot', 'iron_pot_held', px, py, 8, 8);
    if (swinging) {
      // Ring lines around the pot on impact.
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(px - 3, py + 2, 1, 4);
      ctx.fillRect(px + 10, py + 2, 1, 4);
      ctx.fillRect(px + 2, py - 3, 4, 1);
    }
  }
}

function drawSwordSlashArc(ctx, x, y, dir, progress) {
  const v = facingVector(dir);
  const cx = x + 8 + v.x * 12;
  const cy = y + 8 + v.y * 12;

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
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', cx - 6, cy - 6, 12, 12);
  }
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
  assets.drawSprite(ctx, 'rock', 'rock', r.x - 8, r.y - 10 - h, 16, 16);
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
