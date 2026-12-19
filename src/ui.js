import { PALETTE } from './palette.js';
import { ITEMS, EQUIP_SLOTS, getExportableGameState } from './state.js';
import { assets } from './assets.js';
import { VIEW_W, VIEW_H } from './view.js';

const FONT_STACK = "'Galmuri9', 'DungGeunMoFallback', 'Courier New', monospace";

// Galmuri only renders pixel-crisp at its own em size, which is NOT the number
// in its name: Galmuri9 is sharp at 10px, Galmuri11 at 12px. At any other size
// the canvas anti-aliases the 1px strokes and the 4x upscale turns them to mush.
export const FONT_BODY = `10px ${FONT_STACK}`;
export const FONT_TITLE = `12px 'Galmuri11', ${FONT_STACK}`;
export function fontFor(size) {
  return size <= 9 ? FONT_BODY : FONT_TITLE;
}

export function drawPixelBox(ctx, x, y, w, h, bg = PALETTE.NAVY, borderOuter = PALETTE.VOID, borderInner = PALETTE.SILVER) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Outer 1px void border
  ctx.fillStyle = borderOuter;
  ctx.fillRect(rx, ry, rw, rh);
  // Inner 1px pixel bevel border
  ctx.fillStyle = borderInner;
  ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);
  // Fill body
  ctx.fillStyle = bg;
  ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
  // Subtle top highlight pixels inside corners
  ctx.fillStyle = PALETTE.DARK_SLATE;
  ctx.fillRect(rx + 2, ry + rh - 3, rw - 4, 1);
}

export function drawPixelText(ctx, text, x, y, color = PALETTE.WHITE, align = 'left', size = 9, shadow = true) {
  ctx.font = fontFor(size);
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (shadow) {
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillText(text, rx + 1, ry + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
}

function wrapPixelText(ctx, text, maxWidth, size = 9) {
  ctx.font = fontFor(size);
  const lines = [];
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch === ' ' ? '' : ch;
    } else {
      current = test;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

export const UI_LAYOUT = {
  hudBagBtn: { x: 266, y: 4, w: 50, h: 16 },
  // Separated to bottom-right inside inventory panel (far from top-right hudBagBtn at y=4..20)
  invCloseBtn: { x: 248, y: 148, w: 54, h: 20 },
  // Drops the chosen item on the ground in front of the hero.
  invDropBtn: { x: 190, y: 148, w: 54, h: 20 },
  // 8 rows: every item in the game fits in the bag at once.
  invRects: Array.from({ length: 8 }, (_, i) => ({ x: 18, y: 55 + i * 11, w: 132, h: 11 })),
  slotRects: [
    { x: 158, y: 55, w: 144, h: 26 },
    { x: 158, y: 85, w: 144, h: 26 },
    { x: 158, y: 115, w: 144, h: 26 },
  ],
  endingAct3Btn: { x: 24, y: 150, w: 158, h: 20 },
  endingReplayBtn: { x: 194, y: 150, w: 102, h: 20 },
  // TEMPORARY: throne-room shortcut into the road-crossing scene (see Game.launchCrossyShortcut).
  throneCrossyBtn: { x: 214, y: 44, w: 102, h: 16 },
};

// ---------------------------------------------------------------- title

const GAME_TITLE = '장비 칸이 이상한 RPG';
const TITLE_SCALE = 2;

// The title is rendered once, at the pixel font's native size, to a small
// canvas whose pixels are snapped fully on or off, then drawn at 2x: chunky
// and clean. Rebuilt once the font has actually loaded.
let titleCache = null;
function getTitleSprites() {
  const fontReady = !document.fonts || (document.fonts.status === 'loaded' && document.fonts.check(FONT_TITLE));
  if (titleCache && titleCache.fontReady === fontReady) return titleCache;

  const probe = document.createElement('canvas').getContext('2d');
  probe.font = FONT_TITLE;
  const w = Math.ceil(probe.measureText(GAME_TITLE).width) + 2;
  const h = 15;
  const tint = (color) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.font = FONT_TITLE;
    g.textBaseline = 'top';
    g.fillStyle = color;
    g.fillText(GAME_TITLE, 0, 1);
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 128 ? 255 : 0;
    g.putImageData(img, 0, 0);
    return c;
  };
  titleCache = { fontReady, w, h, white: tint(PALETTE.WHITE), shadow: tint(PALETTE.DARK_SLATE) };
  return titleCache;
}

function drawGameTitle(ctx, cy) {
  const t = getTitleSprites();
  const S = TITLE_SCALE;
  const dw = t.w * S;
  const dh = t.h * S;
  const x = Math.round((VIEW_W - dw) / 2);
  const y = Math.round(cy - dh / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(t.shadow, x, y + S, dw, dh);
  ctx.drawImage(t.white, x, y, dw, dh);
}

// Sparse horizontal scan scratches and dust, deterministic per time slice.
function drawTitleNoise(ctx, state) {
  const slice = Math.floor(state.elapsed * 2.5);
  const lines = 7;
  for (let i = 0; i < lines; i++) {
    const seed = (i * 2654435761 + Math.floor(slice / (i % 3 + 1)) * 40503) >>> 0;
    const ly = (seed % 172) + 4;
    const lx = (seed >>> 8) % 300;
    const lw = 8 + ((seed >>> 16) % 30);
    // Keep the scratches out of the centre column where the content sits.
    if (lx + lw > 80 && lx < 240 && ly > 20) continue;
    ctx.fillStyle = i % 3 === 0 ? PALETTE.PURPLE : PALETTE.DARK_SLATE;
    ctx.fillRect(lx, ly, lw, 1);
    if (i % 2 === 0) ctx.fillRect(lx + lw + 3, ly, 2, 1);
  }
  ctx.fillStyle = PALETTE.DARK_SLATE;
  for (let i = 0; i < 9; i++) {
    const seed = (i * 1103515245 + 12345) >>> 0;
    const dx = seed % VIEW_W;
    const dy = (seed >>> 10) % VIEW_H;
    if (Math.floor(state.elapsed * 1.5 + i) % 5 === 0) continue; // faint flicker
    ctx.fillRect(dx, dy, 1, 1);
  }
}

export function renderTitleScreen(ctx, state) {
  ctx.imageSmoothingEnabled = false;
  // Same void as the letterbox, so the title has no visible frame at all.
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawTitleNoise(ctx, state);

  drawGameTitle(ctx, 38);

  // The hero, barefoot, wearing the village pig as a hat: drawn with the
  // same sprites and offsets the game uses for a pig in the head slot.
  const cx = VIEW_W / 2;
  const feetY = 100;
  const px = cx - 8;
  const py = feetY - 16;
  ctx.fillStyle = PALETTE.DARK_SLATE;
  ctx.fillRect(px + 4, py + 13, 8, 3);
  ctx.fillRect(px + 3, py + 14, 10, 1);
  assets.drawHero(ctx, 'down', 0, px - 8, py - 16, 32, 32);
  const headBaseY = assets.hasSheet('hero') ? py - 12 : py;
  const headBob = Math.round(Math.sin(state.elapsed * 6) * 0.6);
  assets.drawSprite(ctx, 'pig', 'pig_right_0', px - 1, headBaseY - 12 + headBob, 18, 14);

  // Three tiny equipment slots: pig in 머, the others empty.
  const slotW = 16;
  const gap = 4;
  const sx0 = Math.round(cx - (slotW * 3 + gap * 2) / 2);
  const sy = 110;
  for (let i = 0; i < EQUIP_SLOTS.length; i++) {
    const slot = EQUIP_SLOTS[i];
    const x = sx0 + i * (slotW + gap);
    const filled = slot.id === 'head';
    drawPixelBox(ctx, x, sy, slotW, slotW, PALETTE.DARK_SLATE, PALETTE.VOID, filled ? PALETTE.SILVER : PALETTE.SLATE);
    if (filled) assets.drawSprite(ctx, 'pig', 'pig_right_0', x + 2, sy + 2, 12, 12);
    drawPixelText(ctx, slot.label[0], x + slotW / 2, sy + slotW + 2, PALETTE.SLATE, 'center', 9, false);
  }

  // Blinking start/continue prompt, then the small grey hint.
  if (Math.floor(state.elapsed * 2.2) % 3 !== 2) {
    drawPixelText(ctx, state.hasSave ? '▶ 이어하기' : '▶ 게임 시작', VIEW_W / 2, 147, PALETTE.WHITE, 'center', 9);
  }
  drawPixelText(ctx, 'PRESS ANY BUTTON OR TAP', VIEW_W / 2, 162, PALETTE.SLATE, 'center', 9, false);
}

// Phones held upright: a pixel phone tipping onto its side, and the ask.
export function renderRotatePrompt(ctx, state) {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  const cy = 70;
  const sideways = Math.floor(state.elapsed / 1.1) % 2 === 1;
  const w = sideways ? 44 : 24;
  const h = sideways ? 24 : 44;
  const x = Math.round(cx - w / 2);
  const y = Math.round(cy - h / 2);
  ctx.fillStyle = PALETTE.SILVER;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = PALETTE.SILVER;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  // Screen, then a speaker slit on the short edge.
  ctx.fillStyle = sideways ? PALETTE.NAVY : PALETTE.DARK_SLATE;
  if (sideways) {
    ctx.fillRect(x + 6, y + 4, w - 12, h - 8);
    ctx.fillStyle = PALETTE.SLATE;
    ctx.fillRect(x + 3, y + h / 2 - 3, 1, 6);
    // a tiny hero on the sideways screen
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(cx - 2, y + 9, 4, 4);
    ctx.fillStyle = PALETTE.SKY;
    ctx.fillRect(cx - 2, y + 13, 4, 2);
  } else {
    ctx.fillRect(x + 4, y + 6, w - 8, h - 12);
    ctx.fillStyle = PALETTE.SLATE;
    ctx.fillRect(x + w / 2 - 3, y + 3, 6, 1);
  }
  // Curved arrow hint, stepped pixels.
  if (!sideways) {
    ctx.fillStyle = PALETTE.GOLD;
    const ax = x + w + 6;
    const ay = y + 6;
    ctx.fillRect(ax, ay, 6, 1);
    ctx.fillRect(ax + 6, ay + 1, 1, 2);
    ctx.fillRect(ax + 7, ay + 3, 1, 6);
    ctx.fillRect(ax + 5, ay + 7, 5, 1);
    ctx.fillRect(ax + 6, ay + 8, 3, 1);
    ctx.fillRect(ax + 7, ay + 9, 1, 1);
  }
  drawPixelText(ctx, '화면을 가로로 돌려주세요', cx, 112, PALETTE.WHITE, 'center', 9, false);
  drawPixelText(ctx, '가로 화면에서만 플레이할 수 있어요', cx, 128, PALETTE.SLATE, 'center', 9, false);
}

// Opening lines on black, typed out one at a time.
export function renderIntro(ctx, state, lines) {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const it = state.intro;
  if (!it) return;
  const line = lines[it.index];
  const shown = line.slice(0, it.chars);
  ctx.font = FONT_BODY;
  const fullW = Math.ceil(ctx.measureText(line).width);
  // Left-aligned at the finished line's start so typing doesn't slide.
  const x = Math.round((VIEW_W - fullW) / 2);
  drawPixelText(ctx, shown, x, 84, PALETTE.WHITE, 'left', 9, false);
  if (it.chars >= line.length && Math.floor(state.elapsed * 2.5) % 2 === 0) {
    drawPixelText(ctx, '▼', VIEW_W / 2, 104, PALETTE.SLATE, 'center', 9, false);
  }
  drawPixelText(ctx, `${it.index + 1}/${lines.length}`, VIEW_W - 8, VIEW_H - 14, PALETTE.DARK_SLATE, 'right', 9, false);
}

export function renderHud(ctx, state) {
  ctx.imageSmoothingEnabled = false;
  // Compact top-left equipment mini-strip
  const eq = state.equipment;
  const startX = 4;
  const startY = 4;

  for (let i = 0; i < EQUIP_SLOTS.length; i++) {
    const slot = EQUIP_SLOTS[i];
    const x = startX + i * 38;
    const itemId = eq[slot.id];
    drawPixelBox(
      ctx,
      x,
      startY,
      36,
      16,
      PALETTE.NAVY,
      PALETTE.VOID,
      itemId ? PALETTE.GOLD : PALETTE.SLATE
    );
    drawPixelText(ctx, slot.label[0], x + 4, startY + 4, itemId ? PALETTE.GOLD : PALETTE.SILVER, 'left', 9);
    if (itemId) {
      const item = ITEMS[itemId];
      const fb = item.spriteKey === 'pig' ? 'pig_right_0' : item.spriteKey;
      assets.drawSprite(ctx, item.spriteKey, fb, x + 17, startY + 2, 12, 12);
    } else {
      ctx.fillStyle = PALETTE.DARK_SLATE;
      ctx.fillRect(x + 19, startY + 7, 9, 2);
    }
  }

  // HP only matters inside the castle, where the slimes are.
  if (state.areaId === 'castle') drawHpBar(ctx, state);

  // TEMPORARY: throne-room shortcut button into the road-crossing scene.
  if (state.areaId === 'castle' && state.player.y < 9 * 16 && !state.inventoryOpen) {
    const tb = UI_LAYOUT.throneCrossyBtn;
    const pulse = Math.floor((state.elapsed || 0) * 2) % 2 === 0;
    drawPixelBox(ctx, tb.x, tb.y, tb.w, tb.h, PALETTE.CRIMSON, PALETTE.VOID, pulse ? PALETTE.GOLD : PALETTE.ORANGE);
    drawPixelText(ctx, '▶ 길건너 친구들 C', tb.x + tb.w / 2, tb.y + 4, PALETTE.WHITE, 'center', 9);
  }

  // Top-right clickable [가방(N)] pixel button
  const bagBtn = UI_LAYOUT.hudBagBtn;
  const hasUnreadItems = state.inventory.length > 0 && !state.inventoryOpen;
  drawPixelBox(
    ctx,
    bagBtn.x,
    bagBtn.y,
    bagBtn.w,
    bagBtn.h,
    state.inventoryOpen ? PALETTE.BLUE : PALETTE.NAVY,
    PALETTE.VOID,
    hasUnreadItems ? PALETTE.GOLD : PALETTE.SILVER
  );
  drawPixelText(
    ctx,
    `가방(${state.inventory.length})`,
    bagBtn.x + bagBtn.w / 2,
    bagBtn.y + 4,
    hasUnreadItems ? PALETTE.GOLD : PALETTE.WHITE,
    'center',
    9
  );

  // Area name card, slides down then fades out
  if (state.areaBanner && !state.inventoryOpen) {
    const b = state.areaBanner;
    ctx.font = FONT_BODY;
    const w = Math.ceil(ctx.measureText(b.text).width) + 24;
    const slide = Math.min(1, (2.4 - b.timer) / 0.2);
    const y = Math.round(44 - (1 - slide) * 8);
    if (b.timer > 0.25 || Math.floor(b.timer * 24) % 2 === 0) {
      const x = Math.round((VIEW_W - w) / 2);
      drawPixelBox(ctx, x, y, w, 17, PALETTE.VOID, PALETTE.VOID, PALETTE.GOLD);
      ctx.fillStyle = PALETTE.GOLD;
      ctx.fillRect(x + 5, y + 8, 3, 1);
      ctx.fillRect(x + w - 8, y + 8, 3, 1);
      drawPixelText(ctx, b.text, VIEW_W / 2, y + 4, PALETTE.WHITE, 'center', 9, false);
    }
  }

  // Toast banner (top-center below HUD) with translucent dark backdrop for crisp readability
  if (state.toast && !state.dialogue && !state.inventoryOpen) {
    ctx.font = FONT_BODY;
    const textW = Math.min(VIEW_W - 16, Math.ceil(ctx.measureText(state.toast.text).width) + 18);
    const tx = Math.round((VIEW_W - textW) / 2);
    const ty = 24;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 18, 28, 0.86)';
    ctx.fillRect(tx, ty, textW, 16);
    ctx.fillStyle = state.toast.color;
    ctx.fillRect(tx, ty, textW, 1);
    ctx.fillRect(tx, ty + 15, textW, 1);
    ctx.fillRect(tx, ty, 1, 16);
    ctx.fillRect(tx + textW - 1, ty, 1, 16);
    ctx.restore();
    drawPixelText(ctx, state.toast.text, VIEW_W / 2, ty + 4, state.toast.color, 'center', 9, true);
  }
}

function drawHpBar(ctx, state) {
  const p = state.player;
  const x = 122;
  const y = 4;
  const cells = p.maxHp;
  const w = 22 + cells * 7;
  const blink = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 20) % 2 === 0;
  drawPixelBox(ctx, x, y, w, 16, PALETTE.NAVY, PALETTE.VOID, blink ? PALETTE.CRIMSON : PALETTE.SLATE);
  drawPixelText(ctx, 'HP', x + 4, y + 4, p.hp <= 3 ? PALETTE.CRIMSON : PALETTE.SILVER, 'left', 9);
  for (let i = 0; i < cells; i++) {
    const cx = x + 19 + i * 7;
    const cy = y + 5;
    const fill = Math.max(0, Math.min(1, p.hp - i)); // 1 full, 0.5 half, 0 empty
    ctx.fillStyle = PALETTE.DARK_SLATE;
    ctx.fillRect(cx, cy, 6, 6);
    if (fill > 0) {
      const fw = fill >= 1 ? 6 : 3;
      ctx.fillStyle = PALETTE.CRIMSON;
      ctx.fillRect(cx, cy, fw, 6);
      ctx.fillStyle = PALETTE.ORANGE;
      ctx.fillRect(cx, cy, fw, 2);
    }
  }
}

// Monster encounter: the screen strobes white, then a name card drops in.
export function renderEncounter(ctx, state) {
  const enc = state.encounter;
  if (!enc) return;
  const t = enc.t;
  if (t < 0.36) {
    const phase = Math.floor(t * 22) % 3;
    if (phase === 0) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (phase === 1) {
      ctx.fillStyle = getLightPattern(ctx);
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    return;
  }
  const text = '슬라임 3마리가 나타났다!';
  ctx.font = FONT_BODY;
  const w = Math.ceil(ctx.measureText(text).width) + 24;
  const slide = Math.min(1, (t - 0.36) / 0.12);
  const bx = Math.round((VIEW_W - w) / 2);
  const by = Math.round(60 - (1 - slide) * 10);
  drawPixelBox(ctx, bx, by, w, 18, PALETTE.VOID, PALETTE.VOID, PALETTE.CRIMSON);
  drawPixelText(ctx, text, VIEW_W / 2, by + 5, PALETTE.WHITE, 'center', 9, false);
}

let lightPattern = null;
function getLightPattern(ctx) {
  if (!lightPattern) {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    const g = c.getContext('2d');
    g.fillStyle = PALETTE.WHITE;
    g.fillRect(0, 0, 1, 1);
    g.fillRect(1, 1, 1, 1);
    lightPattern = ctx.createPattern(c, 'repeat');
  }
  return lightPattern;
}

const DIALOGUE_BOX = { x: 8, y: 124, w: VIEW_W - 16, h: 50 };
const CHOICE_ROW_H = 14;

// Rects (logical coords) of the choice rows of the open dialogue, or [].
export function getChoiceRects(ctx, dlg) {
  if (!dlg || !dlg.choices) return [];
  ctx.font = FONT_BODY;
  const widest = Math.max(...dlg.choices.map((c) => Math.ceil(ctx.measureText(c.label).width)));
  const w = Math.max(64, widest + 28);
  const h = dlg.choices.length * CHOICE_ROW_H + 6;
  const x = DIALOGUE_BOX.x + DIALOGUE_BOX.w - w;
  const top = DIALOGUE_BOX.y - h - 3;
  return dlg.choices.map((_, i) => ({ x: x + 3, y: top + 3 + i * CHOICE_ROW_H, w: w - 6, h: CHOICE_ROW_H, box: { x, y: top, w, h } }));
}

function renderChoices(ctx, state) {
  const dlg = state.dialogue;
  const rects = getChoiceRects(ctx, dlg);
  if (rects.length === 0) return;
  const b = rects[0].box;
  drawPixelBox(ctx, b.x, b.y, b.w, b.h, PALETTE.NAVY, PALETTE.VOID, PALETTE.GOLD);
  rects.forEach((r, i) => {
    const on = i === dlg.choiceIndex;
    if (on) {
      ctx.fillStyle = PALETTE.BLUE;
      ctx.fillRect(r.x, r.y, r.w, r.h - 1);
    }
    drawPixelText(ctx, dlg.choices[i].label, r.x + 16, r.y + 2, on ? PALETTE.GOLD : PALETTE.WHITE, 'left', 9);
    if (on) drawPixelText(ctx, '▶', r.x + 3, r.y + 2, PALETTE.GOLD, 'left', 9);
  });
}

export function renderDialogue(ctx, state) {
  const dlg = state.dialogue;
  if (!dlg) return;

  const boxX = 8;
  const boxY = 124;
  const boxW = VIEW_W - 16;
  const boxH = 50;

  // Speaker nameplate tab
  ctx.font = FONT_BODY;
  const spW = Math.max(46, Math.ceil(ctx.measureText(dlg.speaker).width) + 16);
  drawPixelBox(ctx, boxX + 4, boxY - 13, spW, 15, PALETTE.BLUE, PALETTE.VOID, PALETTE.GOLD);
  drawPixelText(ctx, dlg.speaker, boxX + 4 + spW / 2, boxY - 10, PALETTE.GOLD, 'center', 9);

  // Main dialogue box
  drawPixelBox(ctx, boxX, boxY, boxW, boxH, PALETTE.NAVY, PALETTE.VOID, PALETTE.WHITE);

  const fullText = dlg.pages[dlg.pageIndex];
  const visibleText = fullText.slice(0, dlg.charCount);
  const lines = wrapPixelText(ctx, visibleText, boxW - 20, 9);
  for (let i = 0; i < Math.min(3, lines.length); i++) {
    drawPixelText(ctx, lines[i], boxX + 10, boxY + 8 + i * 12, PALETTE.WHITE, 'left', 9);
  }

  const choosing = dlg.choices && dlg.pageIndex === dlg.pages.length - 1 && dlg.charCount >= fullText.length;
  if (choosing) renderChoices(ctx, state);

  // Blinking next indicator when page finished typing
  if (dlg.charCount >= fullText.length && !dlg.choices) {
    const blink = Math.floor(state.elapsed * 5) % 2 === 0;
    if (blink) {
      drawPixelText(ctx, '▼', boxX + boxW - 14, boxY + boxH - 14, PALETTE.GOLD, 'left', 9);
    }
  }
}

export function renderInventory(ctx, state) {
  if (!state.inventoryOpen) return;
  ctx.imageSmoothingEnabled = false;

  // Checkerboard pixel dim overlay
  ctx.fillStyle = PALETTE.VOID;
  for (let y = 22; y < VIEW_H; y += 2) {
    for (let x = (y % 4 === 0 ? 0 : 1); x < VIEW_W; x += 2) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Outer modal frame starts at y=24, cleanly below top HUD bar (y=4..20)
  drawPixelBox(ctx, 10, 24, 300, 150, PALETTE.NAVY, PALETTE.VOID, PALETTE.WHITE);

  // Title bar
  ctx.fillStyle = PALETTE.BLUE;
  ctx.fillRect(12, 26, 296, 15);
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(12, 41, 296, 1);
  drawPixelText(ctx, '인벤토리 & 장비  [슬롯 제한 없음]', 18, 29, PALETTE.GOLD, 'left', 9);

  // Column labels
  drawPixelText(ctx, '가방 (탭/선택)', 20, 44, PALETTE.CYAN, 'left', 9);
  drawPixelText(ctx, '장비 슬롯 (어디든 장착!)', 160, 44, PALETTE.GOLD, 'left', 9);

  const ui = state.ui;

  // Left: Inventory items (8 compact rows: every item fits without scrolling).
  // Two passes: all row frames first, then icons and names on top, so a
  // name's lowest pixels aren't cut by the next row's frame.
  const rows = UI_LAYOUT.invRects.map((r, i) => {
    const itemId = state.inventory[i];
    return {
      r,
      itemId,
      isFocused: ui.focusArea === 'inventory' && ui.invIndex === i,
      isSelected: !!itemId && ui.selectedItemId === itemId,
      beingDragged: !!(ui.drag && ui.drag.moved && ui.drag.from === 'bag' && ui.drag.itemId === itemId),
    };
  });
  for (const row of rows) {
    const { r } = row;
    drawPixelBox(
      ctx,
      r.x,
      r.y,
      r.w,
      r.h,
      row.isSelected ? PALETTE.PURPLE : PALETTE.DARK_SLATE,
      PALETTE.VOID,
      row.isSelected ? PALETTE.GOLD : row.isFocused ? PALETTE.CYAN : PALETTE.SLATE
    );
  }
  rows.forEach((row, i) => {
    const { r, itemId } = row;
    if (itemId && !row.beingDragged) {
      const item = ITEMS[itemId];
      const fb = item.spriteKey === 'pig' ? 'pig_right_0' : item.spriteKey;
      assets.drawSprite(ctx, item.spriteKey, fb, r.x + 5, r.y + 1, 10, 9);
      drawPixelText(ctx, item.name, r.x + 20, r.y, row.isSelected ? PALETTE.GOLD : PALETTE.WHITE, 'left', 8, false);
      if (row.isSelected) {
        drawPixelText(ctx, '▶', r.x + r.w - 11, r.y, PALETTE.GOLD, 'left', 8, false);
      }
    } else if (i === 0 && state.inventory.length === 0) {
      drawPixelText(ctx, '(비어있음)', r.x + r.w / 2, r.y, PALETTE.SLATE, 'center', 8, false);
    }
  });

  // Right: Equipment slots [머리 / 무기 / 신발]
  for (let i = 0; i < EQUIP_SLOTS.length; i++) {
    const slot = EQUIP_SLOTS[i];
    const r = UI_LAYOUT.slotRects[i];
    const itemId = state.equipment[slot.id];
    const isFocused = ui.focusArea === 'slots' && ui.slotIndex === i;
    const waitingDrop = !!ui.selectedItemId || !!(ui.drag && ui.drag.moved);

    drawPixelBox(
      ctx,
      r.x,
      r.y,
      r.w,
      r.h,
      itemId ? PALETTE.NAVY : PALETTE.DARK_SLATE,
      PALETTE.VOID,
      isFocused ? PALETTE.GOLD : waitingDrop ? PALETTE.LIME : PALETTE.SILVER
    );

    // Slot label tag
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(r.x + 4, r.y + 5, 28, 16);
    ctx.fillStyle = isFocused ? PALETTE.GOLD : PALETTE.BLUE;
    ctx.fillRect(r.x + 5, r.y + 6, 26, 14);
    drawPixelText(ctx, slot.label, r.x + 18, r.y + 8, isFocused ? PALETTE.VOID : PALETTE.WHITE, 'center', 9, !isFocused);

    const slotDragged = !!(ui.drag && ui.drag.moved && ui.drag.from === 'slot' && ui.drag.fromSlot === slot.id);
    if (itemId && !slotDragged) {
      const item = ITEMS[itemId];
      const fb = item.spriteKey === 'pig' ? 'pig_right_0' : item.spriteKey;
      assets.drawSprite(ctx, item.spriteKey, fb, r.x + 36, r.y + 5, 16, 16);
      drawPixelText(ctx, item.name, r.x + 56, r.y + 8, PALETTE.GOLD, 'left', 9);
    } else {
      drawPixelText(
        ctx,
        waitingDrop ? '여기에 장착!' : '(비어있음)',
        r.x + 40,
        r.y + 8,
        waitingDrop ? PALETTE.LIME : PALETTE.SILVER,
        'left',
        9
      );
    }
  }

  // Bottom status / hint bar (left) + Separated Close [X 닫기] button (bottom-right)
  drawPixelBox(ctx, 18, 147, 168, 22, PALETTE.VOID, PALETTE.VOID, PALETTE.SLATE);
  let msg = ui.statusTimer > 0 && ui.statusMsg ? ui.statusMsg : '';
  if (!msg) {
    if (ui.selectedItemId) {
      msg = `[${ITEMS[ui.selectedItemId].name}] 장착할 슬롯을 선택하세요!`;
    } else if (state.inventory.length > 0) {
      msg = '슬롯으로 끌어다 놓자! 버리기로 바닥에 내려놓기';
    } else {
      msg = '슬롯을 다시 누르면 해제 (I / B 닫기)';
    }
  }
  const lines = wrapPixelText(ctx, msg, 158, 8);
  for (let i = 0; i < Math.min(2, lines.length); i++) {
    drawPixelText(ctx, lines[i], 23, 150 + i * 9, PALETTE.LIME, 'left', 8, false);
  }

  // Drop button: lit when there's something to drop
  const dbtn = UI_LAYOUT.invDropBtn;
  const dropArmed = !!(ui.selectedItemId || (ui.drag && ui.drag.moved) ||
    (ui.focusArea === 'slots' ? state.equipment[EQUIP_SLOTS[ui.slotIndex].id] : state.inventory[ui.invIndex]));
  const dropHover = !!(ui.drag && ui.drag.moved && ui.drag.x >= dbtn.x && ui.drag.x <= dbtn.x + dbtn.w && ui.drag.y >= dbtn.y && ui.drag.y <= dbtn.y + dbtn.h);
  drawPixelBox(ctx, dbtn.x, dbtn.y, dbtn.w, dbtn.h,
    dropHover ? PALETTE.ORANGE : dropArmed ? PALETTE.PURPLE : PALETTE.DARK_SLATE, PALETTE.VOID,
    dropArmed ? PALETTE.GOLD : PALETTE.SLATE);
  drawPixelText(ctx, '버리기', dbtn.x + dbtn.w / 2, dbtn.y + 6, dropArmed ? PALETTE.WHITE : PALETTE.SILVER, 'center', 9);

  // Close [X 닫기] button positioned at bottom-right of modal, fully clear of top-right bag button
  const cbtn = UI_LAYOUT.invCloseBtn;
  drawPixelBox(ctx, cbtn.x, cbtn.y, cbtn.w, cbtn.h, PALETTE.CRIMSON, PALETTE.VOID, PALETTE.WHITE);
  drawPixelText(ctx, 'X 닫기', cbtn.x + cbtn.w / 2, cbtn.y + 6, PALETTE.WHITE, 'center', 9);

  // Item being dragged follows the pointer
  if (ui.drag && ui.drag.moved) {
    const item = ITEMS[ui.drag.itemId];
    const fb = item.spriteKey === 'pig' ? 'pig_right_0' : item.spriteKey;
    const gx = Math.round(ui.drag.x) - 8;
    const gy = Math.round(ui.drag.y) - 8;
    ctx.fillStyle = PALETTE.VOID;
    ctx.fillRect(gx - 2, gy - 2, 20, 20);
    ctx.fillStyle = PALETTE.GOLD;
    ctx.fillRect(gx - 1, gy - 1, 18, 18);
    ctx.fillStyle = PALETTE.NAVY;
    ctx.fillRect(gx, gy, 16, 16);
    assets.drawSprite(ctx, item.spriteKey, fb, gx, gy, 16, 16);
  }
}

// 4x4 ordered-dither fade to void: chunky retro steps instead of alpha.
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const fadePatterns = [];

function getFadePattern(ctx, level) {
  if (!fadePatterns[level]) {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const pctx = c.getContext('2d');
    pctx.fillStyle = PALETTE.VOID;
    for (let i = 0; i < 16; i++) {
      if (BAYER_4[i] < level) pctx.fillRect(i % 4, Math.floor(i / 4), 1, 1);
    }
    fadePatterns[level] = ctx.createPattern(c, 'repeat');
  }
  return fadePatterns[level];
}

export function renderFade(ctx, state) {
  const level = Math.round(Math.min(1, Math.max(0, state.fadeLevel)) * 16);
  if (level <= 0) return;
  if (level >= 16) {
    ctx.fillStyle = PALETTE.VOID;
  } else {
    ctx.fillStyle = getFadePattern(ctx, level);
  }
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function renderGlitchTransition(ctx, worldCanvas, state) {
  const progress = Math.min(1, state.glitchTimer / state.glitchDuration);

  // Copy frozen world frame sliced with chaotic horizontal shifts
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const sliceH = 6;
  for (let y = 0; y < VIEW_H; y += sliceH) {
    const jitter = Math.round((Math.random() * 2 - 1) * (10 + progress * 48));
    if (Math.random() > progress * 0.55) {
      ctx.drawImage(worldCanvas, 0, y, VIEW_W, sliceH, jitter, y, VIEW_W, sliceH);
    }
    if (Math.random() < 0.25 + progress * 0.35) {
      const glitchColors = [PALETTE.CYAN, PALETTE.LIME, PALETTE.CRIMSON, PALETTE.GOLD, PALETTE.PURPLE];
      ctx.fillStyle = glitchColors[Math.floor(Math.random() * glitchColors.length)];
      const bx = Math.floor(Math.random() * VIEW_W);
      const bw = 12 + Math.floor(Math.random() * 72);
      ctx.fillRect(bx, y, bw, Math.random() < 0.5 ? 2 : sliceH);
    }
  }

  // CRT scanlines
  ctx.fillStyle = PALETTE.VOID;
  for (let y = 0; y < VIEW_H; y += 3) {
    ctx.fillRect(0, y, VIEW_W, 1);
  }

  // Flashing override banner
  drawPixelBox(ctx, 44, 72, 232, 34, PALETTE.VOID, PALETTE.CYAN, PALETTE.LIME);
  drawPixelText(ctx, 'ACT 2 · 마왕성 진입 중...', VIEW_W / 2, 79, PALETTE.LIME, 'center', 10);
  drawPixelText(ctx, '장비 데이터 보존 중... (ERR_SLOT_RULES)', VIEW_W / 2, 93, PALETTE.CYAN, 'center', 9);
}

// Act 2 -> Act 3 dimension break: 3-hit cross slash, impact flash, diagonal split
// pulling open an ERR_GENRE_MISMATCH abyss. Strictly Sweetie 16, no alpha/rgba.
function drawPixelSlash(ctx, x0, y0, x1, y1, progress, thick, outerColor, coreColor, sparks = 0, seed = 1) {
  const u = Math.max(0, Math.min(1, progress));
  if (u <= 0) return;
  const steps = 96;
  const drawTo = Math.floor(steps * u);
  for (let i = 0; i <= drawTo; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    // Taper sharply at both ends like a sword cut.
    const taper = Math.sin(t * Math.PI);
    const r = Math.max(1, Math.round(thick * (0.35 + 0.65 * taper)));
    ctx.fillStyle = outerColor;
    ctx.fillRect(x - 1, y - r, 3, r * 2 + 1);
    const cr = Math.max(0, r - 2);
    ctx.fillStyle = coreColor;
    ctx.fillRect(x - 1, y - cr, 2, cr * 2 + 1);
  }
  if (sparks > 0 && u > 0.15) {
    const palette = [PALETTE.WHITE, PALETTE.GOLD, PALETTE.ORANGE, PALETTE.CRIMSON];
    for (let k = 0; k < sparks; k++) {
      const h = ((k * 2654435761 + seed * 40503) >>> 0);
      const t = ((h % 1000) / 1000) * u;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      const ang = (((h >>> 10) % 628) / 100);
      const dist = (4 + ((h >>> 20) % 28)) * u;
      const px = Math.round(sx + Math.cos(ang) * dist);
      const py = Math.round(sy + Math.sin(ang) * dist);
      const sz = (h & 3) === 0 ? 2 : 1;
      ctx.fillStyle = palette[k % palette.length];
      ctx.fillRect(px, py, sz, sz);
    }
  }
}

export function renderAct3SlashGlitch(ctx, worldCanvas, state) {
  const dur = state.act3GlitchDuration || 1.45;
  const p = Math.min(1, (state.act3GlitchTimer || 0) / dur);

  // Brief impact flash right as the main cut lands.
  if (p >= 0.14 && p < 0.18) {
    ctx.fillStyle = p < 0.16 ? PALETTE.WHITE : PALETTE.CRIMSON;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawPixelSlash(ctx, 0, 152, VIEW_W, 32, 1, 7, PALETTE.VOID, PALETTE.WHITE, 28, 7);
    return;
  }

  // Deep abyss revealed behind the split halves.
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Vertical abyss cracks / red void blocks behind the torn screen.
  if (p > 0.30) {
    const bp = (p - 0.30) / 0.70;
    const cols = [PALETTE.CRIMSON, PALETTE.PURPLE, PALETTE.DARK_SLATE];
    const bars = 12 + Math.floor(bp * 20);
    for (let i = 0; i < bars; i++) {
      const seed = (i * 1103515245 + Math.floor(p * 30) * 12345) >>> 0;
      const bx = seed % VIEW_W;
      const by = (seed >>> 9) % VIEW_H;
      const bw = 6 + ((seed >>> 17) % 44);
      const bh = 1 + ((seed >>> 22) % 3);
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(bx, by, bw, bh);
    }
  }

  // Split along the main diagonal (0,152) -> (320,32) and slide apart cleanly.
  const splitU = p < 0.30 ? 0 : Math.pow((p - 0.30) / 0.70, 1.45);
  const sepX = Math.round(splitU * 72);
  const sepY = Math.round(splitU * 34);
  const jitter = p > 0.30 && p < 0.85 ? Math.round((Math.random() * 2 - 1) * (1 + splitU * 4)) : 0;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(VIEW_W, 0);
  ctx.lineTo(VIEW_W, 32);
  ctx.lineTo(0, 152);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(worldCanvas, -sepX + jitter, -sepY);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 152);
  ctx.lineTo(VIEW_W, 32);
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.lineTo(0, VIEW_H);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(worldCanvas, sepX - jitter, sepY);
  ctx.restore();

  // Sharp glowing torn edges along the two separated halves.
  if (p >= 0.30 && p < 0.90) {
    drawPixelSlash(ctx, -sepX, 152 - sepY, VIEW_W - sepX, 32 - sepY, 1, 2, PALETTE.CRIMSON, PALETTE.WHITE, 0, 2);
    drawPixelSlash(ctx, sepX, 152 + sepY, VIEW_W + sepX, 32 + sepY, 1, 2, PALETTE.CRIMSON, PALETTE.GOLD, 0, 3);
  }

  // Glitch slices ripping across the screen as the world breaks apart.
  if (p > 0.38) {
    const np = (p - 0.38) / 0.62;
    const sliceH = 5;
    const glitchColors = [PALETTE.CRIMSON, PALETTE.WHITE, PALETTE.PURPLE, PALETTE.GOLD];
    for (let y = 0; y < VIEW_H; y += sliceH) {
      if (Math.random() < 0.14 + np * 0.42) {
        const dx = Math.round((Math.random() * 2 - 1) * (8 + np * 42));
        ctx.drawImage(worldCanvas, 0, y, VIEW_W, sliceH, dx, y, VIEW_W, sliceH);
      }
      if (Math.random() < 0.16 + np * 0.34) {
        ctx.fillStyle = glitchColors[Math.floor(Math.random() * glitchColors.length)];
        const bx = Math.floor(Math.random() * VIEW_W);
        const bw = 12 + Math.floor(Math.random() * 78);
        ctx.fillRect(bx, y, bw, Math.random() < 0.6 ? 2 : sliceH);
      }
    }
  }

  // Stage 1: razor-thin telegraph gleam.
  if (p < 0.14) {
    drawPixelSlash(ctx, 0, 152, VIEW_W, 32, p / 0.14, 1, PALETTE.GOLD, PALETTE.WHITE, 0, 1);
  }
  // Stage 2: dramatic 3-hit cross-slash barrage with pixel sparks.
  if (p >= 0.18 && p < 0.56) {
    const fadeW = p < 0.34 ? 1 : (0.56 - p) / 0.22;
    drawPixelSlash(ctx, 0, 152, VIEW_W, 32, Math.min(1, (p - 0.14) / 0.08), Math.max(1, Math.round(5 * fadeW)), PALETTE.CRIMSON, PALETTE.WHITE, 26, 11);
    drawPixelSlash(ctx, 22, 0, VIEW_W - 22, VIEW_H, Math.min(1, (p - 0.19) / 0.09), Math.max(1, Math.round(4 * fadeW)), PALETTE.PURPLE, PALETTE.GOLD, 18, 23);
    drawPixelSlash(ctx, VIEW_W, 68, 0, 108, Math.min(1, (p - 0.24) / 0.09), Math.max(1, Math.round(3 * fadeW)), PALETTE.CRIMSON, PALETTE.WHITE, 14, 37);
  }

  // Crisp CRT scanlines (solid void pixels).
  ctx.fillStyle = PALETTE.VOID;
  for (let y = 0; y < VIEW_H; y += 3) {
    ctx.fillRect(0, y, VIEW_W, 1);
  }

  // ERR_GENRE_MISMATCH banner sitting inside the torn rift.
  if (p > 0.42 && p < 0.92) {
    const blink = Math.floor(p * 20) % 2 === 0;
    drawPixelBox(ctx, 48, 72, 224, 34, PALETTE.VOID, PALETTE.CRIMSON, blink ? PALETTE.WHITE : PALETTE.CRIMSON);
    drawPixelText(ctx, 'ERR_GENRE_MISMATCH', VIEW_W / 2, 79, PALETTE.CRIMSON, 'center', 10);
    drawPixelText(ctx, '무대 재구성 중... (2D → 3D)', VIEW_W / 2, 93, PALETTE.WHITE, 'center', 9);
  }

  // Final solid 4x4 ordered-dither wipe into black before reveal() snaps to live 3D.
  if (p > 0.84) {
    const level = Math.min(16, Math.round(((p - 0.84) / 0.16) * 16));
    renderFade(ctx, { fadeLevel: level / 16 });
  }
}

export function renderEndingTerminal(ctx, state) {
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Retro CRT terminal border
  drawPixelBox(ctx, 6, 6, VIEW_W - 12, VIEW_H - 12, PALETTE.VOID, PALETTE.DARK_SLATE, PALETTE.GREEN);

  // Subtle scanlines
  ctx.fillStyle = PALETTE.DARK_SLATE;
  for (let y = 10; y < VIEW_H - 10; y += 4) {
    ctx.fillRect(9, y, VIEW_W - 18, 1);
  }

  // Terminal header
  ctx.fillStyle = PALETTE.GREEN;
  ctx.fillRect(10, 10, VIEW_W - 20, 14);
  drawPixelText(ctx, 'ACT 2 CLEAR · ACT 3 LOADING... (장비 데이터 유지됨)', 14, 13, PALETTE.VOID, 'left', 9, false);

  // Build formatted GameState JSON snapshot
  const exported = getExportableGameState(state);
  const eq = exported.equipment;
  const f = exported.flags;
  const itemColor = (id) => (id === 'village_pig' ? PALETTE.ORANGE : id === 'iron_pot' ? PALETTE.SILVER : PALETTE.GOLD);

  const jsonLines = [
    { text: '> GameState.serialize()', color: PALETTE.CYAN },
    { text: '{', color: PALETTE.SILVER },
    { text: `  "head":   ${JSON.stringify(eq.head)},`, color: itemColor(eq.head) },
    { text: `  "weapon": ${JSON.stringify(eq.weapon)},`, color: itemColor(eq.weapon) },
    { text: `  "boots":  ${JSON.stringify(eq.boots)},`, color: itemColor(eq.boots) },
    { text: `  "inventory": ${JSON.stringify(exported.inventory)},`, color: PALETTE.WHITE },
    { text: `  "flags": {`, color: PALETTE.SILVER },
    { text: `    "rockBlockedBy": ${JSON.stringify(f.rockBlockedBy)}, "guardWokenBy": ${JSON.stringify(f.guardWokenBy)},`, color: PALETTE.LIME },
    { text: `    "spikesCrossedWith": ${JSON.stringify(f.spikesCrossedWith)}, "bonks": ${f.rockBonks + f.spikeBonks},`, color: PALETTE.LIME },
    { text: `    "ruleBreaks": ${f.ruleBreaks ?? 0}, "pigCaptured": ${f.pigCaptured}, "potTaken": ${f.potTaken}`, color: PALETTE.LIME },
    { text: `  }`, color: PALETTE.SILVER },
    { text: '}', color: PALETTE.SILVER },
  ];

  for (let i = 0; i < jsonLines.length; i++) {
    drawPixelText(ctx, jsonLines[i].text, 14, 28 + i * 9, jsonLines[i].color, 'left', 8, false);
  }

  // The demon king's verdict, carried into Act 3
  const breaks = f.ruleBreaks ?? 0;
  let comment = `장비 규칙 위반 ${breaks}/3. 마왕이 3막을 기대하는 중.`;
  if (breaks === 3) {
    comment = '규칙 위반 3/3. 마왕이 동맹을 제안했습니다.';
  } else if (breaks === 0) {
    comment = '마왕이 하품했습니다. 3막엔 더 이상하게 입고 오세요.';
  }
  drawPixelText(ctx, comment, VIEW_W / 2, 138, PALETTE.GOLD, 'center', 9, false);

  // Act 3 launch (primary) + replay
  const blink = Math.floor(state.elapsed * 3.5) % 2 === 0;
  const a3 = UI_LAYOUT.endingAct3Btn;
  drawPixelBox(ctx, a3.x, a3.y, a3.w, a3.h, blink ? PALETTE.CRIMSON : PALETTE.PURPLE, PALETTE.VOID, PALETTE.GOLD);
  drawPixelText(ctx, '▶ ACT 3 시작 (Z / TAP)', a3.x + a3.w / 2, a3.y + 6, PALETTE.WHITE, 'center', 9);
  const rp = UI_LAYOUT.endingReplayBtn;
  drawPixelBox(ctx, rp.x, rp.y, rp.w, rp.h, PALETTE.NAVY, PALETTE.VOID, PALETTE.LIME);
  drawPixelText(ctx, '↻ 다시하기 (ESC)', rp.x + rp.w / 2, rp.y + 6, PALETTE.WHITE, 'center', 9);
}
