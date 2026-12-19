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
  titleStartBtn: { x: 86, y: 124, w: 148, h: 22 },
  hudBagBtn: { x: 266, y: 4, w: 50, h: 16 },
  // Separated to bottom-right inside inventory panel (far from top-right hudBagBtn at y=4..20)
  invCloseBtn: { x: 248, y: 148, w: 54, h: 20 },
  invRects: [
    { x: 18, y: 54, w: 132, h: 14 },
    { x: 18, y: 69, w: 132, h: 14 },
    { x: 18, y: 84, w: 132, h: 14 },
    { x: 18, y: 99, w: 132, h: 14 },
    { x: 18, y: 114, w: 132, h: 14 },
    { x: 18, y: 129, w: 132, h: 14 },
  ],
  slotRects: [
    { x: 158, y: 55, w: 144, h: 26 },
    { x: 158, y: 85, w: 144, h: 26 },
    { x: 158, y: 115, w: 144, h: 26 },
  ],
  endingReplayBtn: { x: 100, y: 150, w: 120, h: 20 },
};

export function renderTitleScreen(ctx, state) {
  ctx.imageSmoothingEnabled = false;
  // Deep night sky backdrop
  ctx.fillStyle = PALETTE.VOID;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Subtle pixel starfield & pixel ground strip
  for (let i = 0; i < 24; i++) {
    const sx = (i * 53 + 17) % VIEW_W;
    const sy = (i * 29 + 9) % 108;
    const twinkle = Math.floor(state.elapsed * 3 + i) % 4 === 0;
    ctx.fillStyle = twinkle ? PALETTE.GOLD : i % 2 === 0 ? PALETTE.SLATE : PALETTE.DARK_SLATE;
    ctx.fillRect(sx, sy, 1, 1);
  }

  // Pixel village horizon strip
  ctx.fillStyle = PALETTE.TEAL;
  ctx.fillRect(0, 148, VIEW_W, 32);
  ctx.fillStyle = PALETTE.GREEN;
  ctx.fillRect(0, 150, VIEW_W, 30);
  ctx.fillStyle = PALETTE.DARK_SLATE;
  ctx.fillRect(0, 147, VIEW_W, 1);

  // Title banner frame
  drawPixelBox(ctx, 26, 12, 268, 52, PALETTE.NAVY, PALETTE.VOID, PALETTE.GOLD);
  drawPixelText(ctx, '평범한 용사의 16비트 RPG', VIEW_W / 2, 21, PALETTE.GOLD, 'center', 12);
  drawPixelText(ctx, 'ACT 1 : 시작 마을 (장비 규칙 이상 감지)', VIEW_W / 2, 41, PALETTE.CYAN, 'center', 9);

  // Animated sprite showcase using confirmed 1:1 sprite sheets
  const walkCols = [1, 2, 3, 4];
  const heroCol = walkCols[Math.floor(state.elapsed * 5) % 4];
  const bob = Math.floor(state.elapsed * 5) % 2;
  const cx = VIEW_W / 2;
  const stageY = 72;
  drawPixelBox(ctx, cx - 64, stageY, 128, 44, PALETTE.DARK_SLATE, PALETTE.VOID, PALETTE.SLATE);
  assets.drawNpc(ctx, 'elder', cx - 54, stageY + 8, 32, 32);
  assets.drawHero(ctx, 'down', heroCol, cx - 16, stageY + 8, 32, 32);
  assets.drawSprite(ctx, 'pig', `pig_right_${bob}`, cx - 9, stageY + 1 + bob, 18, 14);
  assets.drawSprite(ctx, 'iron_sword', 'iron_sword', cx + 26, stageY + 14 - bob, 20, 20);

  // Start button (pixel style, blinks border)
  const btn = UI_LAYOUT.titleStartBtn;
  const pulse = Math.floor(state.elapsed * 3.5) % 2 === 0;
  drawPixelBox(
    ctx,
    btn.x,
    btn.y,
    btn.w,
    btn.h,
    pulse ? PALETTE.BLUE : PALETTE.NAVY,
    PALETTE.VOID,
    pulse ? PALETTE.GOLD : PALETTE.SILVER
  );
  drawPixelText(ctx, '▶ 게임 시작 (Z / TAP)', VIEW_W / 2, btn.y + 6, PALETTE.WHITE, 'center', 9);

  // Footer controls hint
  drawPixelText(ctx, '이동: 방향키/WASD   행동: Z/Space   가방: I/Tab', VIEW_W / 2, 160, PALETTE.VOID, 'center', 9, false);
  drawPixelText(ctx, '이동: 방향키/WASD   행동: Z/Space   가방: I/Tab', VIEW_W / 2, 159, PALETTE.WHITE, 'center', 9, false);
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

  // Left: Inventory items (6 rows to hold all Act 1 items without overflow)
  for (let i = 0; i < UI_LAYOUT.invRects.length; i++) {
    const r = UI_LAYOUT.invRects[i];
    const itemId = state.inventory[i];
    const isFocused = ui.focusArea === 'inventory' && ui.invIndex === i;
    const isSelected = itemId && ui.selectedItemId === itemId;
    const beingDragged = !!(ui.drag && ui.drag.moved && ui.drag.from === 'bag' && ui.drag.itemId === itemId);

    drawPixelBox(
      ctx,
      r.x,
      r.y,
      r.w,
      r.h,
      isSelected ? PALETTE.PURPLE : PALETTE.DARK_SLATE,
      PALETTE.VOID,
      isSelected ? PALETTE.GOLD : isFocused ? PALETTE.CYAN : PALETTE.SLATE
    );

    if (itemId && !beingDragged) {
      const item = ITEMS[itemId];
      const fb = item.spriteKey === 'pig' ? 'pig_right_0' : item.spriteKey;
      assets.drawSprite(ctx, item.spriteKey, fb, r.x + 4, r.y + 1, 12, 12);
      drawPixelText(ctx, item.name, r.x + 20, r.y + 3, isSelected ? PALETTE.GOLD : PALETTE.WHITE, 'left', 8);
      if (isSelected) {
        drawPixelText(ctx, '▶', r.x + r.w - 11, r.y + 3, PALETTE.GOLD, 'left', 8);
      }
    } else if (i === 0 && state.inventory.length === 0) {
      drawPixelText(ctx, '(비어있음)', r.x + r.w / 2, r.y + 3, PALETTE.SLATE, 'center', 8);
    }
  }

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
  drawPixelBox(ctx, 18, 147, 226, 22, PALETTE.VOID, PALETTE.VOID, PALETTE.SLATE);
  let msg = ui.statusTimer > 0 && ui.statusMsg ? ui.statusMsg : '';
  if (!msg) {
    if (ui.selectedItemId) {
      msg = `[${ITEMS[ui.selectedItemId].name}] 장착할 슬롯을 선택하세요!`;
    } else if (state.inventory.length > 0) {
      msg = '아이템을 슬롯으로 끌어다 놓자! (탭도 가능)';
    } else {
      msg = '슬롯을 다시 누르면 해제 (I / B 닫기)';
    }
  }
  const lines = wrapPixelText(ctx, msg, 214, 8);
  for (let i = 0; i < Math.min(2, lines.length); i++) {
    drawPixelText(ctx, lines[i], 23, 150 + i * 9, PALETTE.LIME, 'left', 8, false);
  }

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

  // Replay button
  const btn = UI_LAYOUT.endingReplayBtn;
  const blink = Math.floor(state.elapsed * 3.5) % 2 === 0;
  drawPixelBox(
    ctx,
    btn.x,
    btn.y,
    btn.w,
    btn.h,
    blink ? PALETTE.TEAL : PALETTE.NAVY,
    PALETTE.VOID,
    PALETTE.LIME
  );
  drawPixelText(ctx, '↻ 다시하기 (Z / TAP)', VIEW_W / 2, btn.y + 6, PALETTE.WHITE, 'center', 9);
}
