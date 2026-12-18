import { PALETTE } from './palette.js';
import { ITEMS, EQUIP_SLOTS, createInitialState } from './state.js';
import { assets } from './assets.js';
import { audio } from './audio.js';
import {
  TILE_SIZE,
  BUILDINGS,
  WELL,
  PASTURE,
  SIGNS,
  createVillageMap,
  getTile,
  setTile,
  collidesWorld,
  npcBody,
  rectOverlaps,
} from './map.js';
import { getNpcDef, getNpcLines, stepWander, stopWander } from './npcs.js';

export const VIEW_W = 320;
export const VIEW_H = 180;

const PLAYER_SPEED = 70; // px/sec
const PIG_PROJECTILE_SPEED = 165;
const PIG_WANDER_SPEED = 22;

// Feet-level hitbox inside the 16x16 player sprite.
const PLAYER_BOX = Object.freeze({ x: 3, y: 7, w: 10, h: 8 });
const CORNER_SLIDE_PX = 6;
const FACING_CONE_COS = 0.35; // ~70° either side of the facing direction

// Returns -1 / +1 for the nearest perpendicular offset that would clear the
// obstacle, or 0 when the wall is wider than CORNER_SLIDE_PX on both sides.
function findCornerSlide(isBlockedAtOffset) {
  for (let o = 1; o <= CORNER_SLIDE_PX; o++) {
    if (!isBlockedAtOffset(o)) return 1;
    if (!isBlockedAtOffset(-o)) return -1;
  }
  return 0;
}

export class Game {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = createInitialState();
    this.map = createVillageMap();
    this.updateCamera(1);
  }

  startPlay() {
    if (this.state.scene === 'title') {
      audio.unlock();
      audio.playUiOpen();
      this.state.scene = 'playing';
      this.showToast('촌장에게 말을 걸거나 마을을 둘러보자!', PALETTE.GOLD, 2.8);
    }
  }

  triggerHitStop(frames = 3) {
    this.state.hitStopFrames = Math.max(this.state.hitStopFrames, frames);
  }

  triggerShake(intensity = 2.5, duration = 0.14) {
    this.state.shakeIntensity = Math.max(this.state.shakeIntensity, intensity);
    this.state.shakeTime = Math.max(this.state.shakeTime, duration);
  }

  showToast(text, color = PALETTE.GOLD, duration = 2.1) {
    this.state.toast = { text, color, timer: duration };
  }

  spawnFloatingText(x, y, text, color = PALETTE.WHITE) {
    this.state.floatingTexts.push({
      x,
      y,
      vy: -24,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  spawnParticles(x, y, count, colors, speedMin = 15, speedMax = 55, life = 0.35, size = 2) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 8,
        gravity: 95,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() < 0.4 ? Math.max(1, size - 1) : size,
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life,
      });
    }
  }

  openDialogue(speaker, pages, pitch = 390) {
    this.state.dialogue = {
      speaker,
      pages,
      pageIndex: 0,
      charCount: 0,
      charTimer: 0,
      pitch,
    };
  }

  advanceDialogue() {
    const dlg = this.state.dialogue;
    if (!dlg) return;
    const current = dlg.pages[dlg.pageIndex];
    if (dlg.charCount < current.length) {
      dlg.charCount = current.length;
      return;
    }
    if (dlg.pageIndex + 1 < dlg.pages.length) {
      dlg.pageIndex++;
      dlg.charCount = 0;
      dlg.charTimer = 0;
      audio.playBlip(dlg.pitch);
    } else {
      this.state.dialogue = null;
      audio.playUiMove();
    }
  }

  toggleInventory() {
    if (this.state.scene !== 'playing' || this.state.dialogue) return;
    this.state.inventoryOpen = !this.state.inventoryOpen;
    this.state.ui.selectedItemId = null;
    this.state.ui.statusMsg = '';
    if (this.state.inventoryOpen) {
      this.state.ui.focusArea = this.state.inventory.length > 0 ? 'inventory' : 'slots';
      this.state.ui.invIndex = Math.min(this.state.ui.invIndex, Math.max(0, this.state.inventory.length - 1));
      audio.playUiOpen();
    } else {
      audio.playUiMove();
    }
  }

  // Equip or unequip item into ANY slot (no item-type restrictions!)
  equipItemToSlot(itemId, slotId) {
    const s = this.state;
    const invIdx = s.inventory.indexOf(itemId);
    if (invIdx === -1) return false;

    const prev = s.equipment[slotId];
    s.inventory.splice(invIdx, 1);
    if (prev) {
      s.inventory.push(prev);
    }
    s.equipment[slotId] = itemId;
    s.ui.selectedItemId = null;

    // Track twisted rule flags
    if (slotId === 'boots' && itemId === 'iron_sword') {
      s.flags.swordBootsUsed = true;
    }
    if (slotId === 'head' && itemId === 'village_pig') {
      s.flags.pigHatWorn = true;
    }

    const item = ITEMS[itemId];
    const slotMeta = EQUIP_SLOTS.find((sl) => sl.id === slotId);
    s.ui.statusMsg = `[${item.name}] → [${slotMeta.label}] 장착! ${item.slotHint[slotId]}`;
    s.ui.statusTimer = 3.2;

    audio.playEquip();
    this.triggerShake(1.2, 0.08);
    this.spawnParticles(s.player.x + 8, s.player.y + 8, 8, [PALETTE.GOLD, PALETTE.WHITE, PALETTE.CYAN], 20, 50, 0.3, 2);
    return true;
  }

  unequipSlot(slotId) {
    const s = this.state;
    const prev = s.equipment[slotId];
    if (!prev) return false;
    s.equipment[slotId] = null;
    s.inventory.push(prev);
    s.ui.selectedItemId = null;

    const item = ITEMS[prev];
    const slotMeta = EQUIP_SLOTS.find((sl) => sl.id === slotId);
    s.ui.statusMsg = `[${slotMeta.label}]에서 [${item.name}] 해제.`;
    s.ui.statusTimer = 2.2;
    audio.playUnequip();
    return true;
  }

  // Handle tap/click inside inventory screen (coordinates in 320x180 logical space)
  handleInventoryTap(lx, ly, layout) {
    const s = this.state;
    if (!s.inventoryOpen) return false;

    // Close button
    if (layout.closeBtn && rectOverlaps(lx, ly, 1, 1, layout.closeBtn.x, layout.closeBtn.y, layout.closeBtn.w, layout.closeBtn.h)) {
      this.toggleInventory();
      return true;
    }

    // Tap on inventory item row
    for (let i = 0; i < layout.invRects.length; i++) {
      const r = layout.invRects[i];
      if (rectOverlaps(lx, ly, 1, 1, r.x, r.y, r.w, r.h)) {
        const itemId = s.inventory[i];
        if (!itemId) return true;
        s.ui.focusArea = 'inventory';
        s.ui.invIndex = i;
        if (s.ui.selectedItemId === itemId) {
          s.ui.selectedItemId = null;
          s.ui.statusMsg = '장착할 슬롯을 고르세요.';
        } else {
          s.ui.selectedItemId = itemId;
          s.ui.statusMsg = `[${ITEMS[itemId].name}] 선택! 원하는 슬롯(머리/무기/신발)을 탭하세요.`;
        }
        s.ui.statusTimer = 3.0;
        audio.playUiMove();
        return true;
      }
    }

    // Tap on equipment slot
    for (let i = 0; i < layout.slotRects.length; i++) {
      const r = layout.slotRects[i];
      if (rectOverlaps(lx, ly, 1, 1, r.x, r.y, r.w, r.h)) {
        const slotId = EQUIP_SLOTS[i].id;
        s.ui.focusArea = 'slots';
        s.ui.slotIndex = i;
        if (s.ui.selectedItemId) {
          this.equipItemToSlot(s.ui.selectedItemId, slotId);
        } else if (s.equipment[slotId]) {
          this.unequipSlot(slotId);
        } else if (s.inventory.length > 0) {
          s.ui.statusMsg = '먼저 왼쪽 가방에서 아이템을 선택하세요.';
          s.ui.statusTimer = 2.0;
          audio.playUiMove();
        }
        return true;
      }
    }

    return false;
  }

  handleInventoryKeyboard(input) {
    const s = this.state;
    const ui = s.ui;

    if (input.justPressed.inventory || input.justPressed.cancel) {
      if (ui.selectedItemId && input.justPressed.cancel) {
        ui.selectedItemId = null;
        audio.playUiMove();
      } else {
        this.toggleInventory();
      }
      return;
    }

    if (input.justPressed.left) {
      ui.focusArea = 'inventory';
      audio.playUiMove();
    } else if (input.justPressed.right) {
      ui.focusArea = 'slots';
      audio.playUiMove();
    } else if (input.justPressed.up) {
      if (ui.focusArea === 'inventory') {
        const len = Math.max(1, s.inventory.length);
        ui.invIndex = (ui.invIndex - 1 + len) % len;
      } else {
        ui.slotIndex = (ui.slotIndex - 1 + EQUIP_SLOTS.length) % EQUIP_SLOTS.length;
      }
      audio.playUiMove();
    } else if (input.justPressed.down) {
      if (ui.focusArea === 'inventory') {
        const len = Math.max(1, s.inventory.length);
        ui.invIndex = (ui.invIndex + 1) % len;
      } else {
        ui.slotIndex = (ui.slotIndex + 1) % EQUIP_SLOTS.length;
      }
      audio.playUiMove();
    }

    if (input.justPressed.action) {
      if (ui.focusArea === 'inventory') {
        const itemId = s.inventory[ui.invIndex];
        if (itemId) {
          ui.selectedItemId = itemId;
          ui.focusArea = 'slots';
          ui.statusMsg = `[${ITEMS[itemId].name}] 어디에 장착할까? (머리/무기/신발)`;
          ui.statusTimer = 3.0;
          audio.playUiMove();
        }
      } else {
        const slotId = EQUIP_SLOTS[ui.slotIndex].id;
        if (ui.selectedItemId) {
          this.equipItemToSlot(ui.selectedItemId, slotId);
          ui.invIndex = Math.min(ui.invIndex, Math.max(0, s.inventory.length - 1));
          if (s.inventory.length > 0) ui.focusArea = 'inventory';
        } else if (s.equipment[slotId]) {
          this.unequipSlot(slotId);
        } else {
          ui.statusMsg = '빈 슬롯입니다. 가방에서 아이템을 고르세요.';
          ui.statusTimer = 2.0;
          audio.playUiMove();
        }
      }
    }
  }

  update(dt, input) {
    const s = this.state;
    s.tick++;
    s.elapsed += dt;

    // Title screen
    if (s.scene === 'title') {
      if (input.justPressed.action || input.justPressed.inventory) {
        this.startPlay();
      }
      return;
    }

    // Glitch transition into Act 2 ending
    if (s.scene === 'glitch') {
      s.glitchTimer += dt;
      if (s.glitchTimer >= s.glitchDuration) {
        s.scene = 'ending';
      }
      return;
    }

    // Ending retro terminal screen
    if (s.scene === 'ending') {
      if (input.justPressed.action) {
        audio.playUiOpen();
        this.reset();
        this.state.scene = 'playing';
        this.showToast('1막 다시 시작!', PALETTE.CYAN, 2.0);
      }
      return;
    }

    // Screen shake decay
    if (s.shakeTime > 0) {
      s.shakeTime = Math.max(0, s.shakeTime - dt);
      if (s.shakeTime === 0) s.shakeIntensity = 0;
    }

    // Toast timer
    if (s.toast) {
      s.toast.timer -= dt;
      if (s.toast.timer <= 0) s.toast = null;
    }

    // UI status timer
    if (s.ui.statusTimer > 0) {
      s.ui.statusTimer = Math.max(0, s.ui.statusTimer - dt);
    }

    // Gate flash decay
    if (s.gate.flashTimer > 0) {
      s.gate.flashTimer = Math.max(0, s.gate.flashTimer - dt);
    }

    // Hit-stop freezes world simulation for 3 frames for crisp impact feel
    if (s.hitStopFrames > 0) {
      s.hitStopFrames--;
      return;
    }

    // Dialogue overlay
    if (s.dialogue) {
      const dlg = s.dialogue;
      const text = dlg.pages[dlg.pageIndex];
      if (dlg.charCount < text.length) {
        dlg.charTimer += dt;
        while (dlg.charTimer >= 0.032 && dlg.charCount < text.length) {
          dlg.charTimer -= 0.032;
          dlg.charCount++;
          const ch = text[dlg.charCount - 1];
          if (ch !== ' ' && dlg.charCount % 2 === 1) {
            audio.playBlip(dlg.pitch);
          }
        }
      }
      if (input.justPressed.action || input.justPressed.cancel) {
        this.advanceDialogue();
      }
      return;
    }

    // Inventory overlay
    if (s.inventoryOpen) {
      this.handleInventoryKeyboard(input);
      return;
    }

    // Open inventory
    if (input.justPressed.inventory) {
      this.toggleInventory();
      return;
    }

    // World simulation
    this.updatePlayer(dt, input);
    this.updateFieldPig(dt);
    this.updateNpcs(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateNearbyInteractable();
    this.checkPortalEntry();
    this.updateCamera(dt);

    // Interact or Attack on Z / Space / A
    if (input.justPressed.action) {
      this.handleActionPress();
    }
  }

  updatePlayer(dt, input) {
    const s = this.state;
    const p = s.player;

    if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);

    let dx = 0;
    let dy = 0;
    if (input.held.left) dx -= 1;
    if (input.held.right) dx += 1;
    if (input.held.up) dy -= 1;
    if (input.held.down) dy += 1;

    // Update facing direction
    if (dx !== 0 || dy !== 0) {
      if (Math.abs(dx) > Math.abs(dy)) {
        p.facing = dx < 0 ? 'left' : 'right';
      } else {
        p.facing = dy < 0 ? 'up' : 'down';
      }
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      p.moving = true;
    } else {
      p.moving = false;
    }

    const hasSwordBoots = s.equipment.boots === 'iron_sword';
    const hasPigBoots = s.equipment.boots === 'village_pig';
    const moveSpeed = hasSwordBoots ? PLAYER_SPEED * 1.06 : PLAYER_SPEED;

    const box = PLAYER_BOX;
    const opts = { ignoreBushes: hasSwordBoots };
    const blocked = (x, y) => collidesWorld(this.map, s, x + box.x, y + box.y, box.w, box.h, opts);
    const step = moveSpeed * dt;

    // Axis-separated movement. When walking straight into a corner that is
    // only a few pixels off, slide sideways around it instead of stopping.
    if (dx !== 0) {
      const nextX = p.x + dx * step;
      if (!blocked(nextX, p.y)) {
        p.x = nextX;
      } else if (dy === 0) {
        const side = findCornerSlide((o) => blocked(nextX, p.y + o));
        if (side !== 0 && !blocked(p.x, p.y + side * step)) p.y += side * step;
      }
    }
    if (dy !== 0) {
      const nextY = p.y + dy * step;
      if (!blocked(p.x, nextY)) {
        p.y = nextY;
      } else if (dx === 0) {
        const side = findCornerSlide((o) => blocked(p.x + o, nextY));
        if (side !== 0 && !blocked(p.x + side * step, p.y)) p.x += side * step;
      }
    }

    if (p.moving) {
      p.animTimer += dt * 7.5;
      p.stepTimer += dt;
      if (p.stepTimer >= 0.24) {
        p.stepTimer = 0;
        if (hasSwordBoots) {
          audio.playSwordBootScrape();
        } else if (hasPigBoots) {
          audio.playPigBounce();
        } else {
          audio.playStep();
        }
        // Footstep pixel dust particles
        this.spawnParticles(
          p.x + 8,
          p.y + 14,
          hasSwordBoots ? 4 : 2,
          hasSwordBoots ? [PALETTE.GOLD, PALETTE.ORANGE, PALETTE.WHITE] : [PALETTE.WHITE, PALETTE.SILVER],
          10,
          hasSwordBoots ? 46 : 22,
          0.26,
          hasSwordBoots ? 2 : 1
        );
      }

      // Twisted Rule 1: Iron Sword in Boots -> sparks, floor scratching & slicing bushes walked over!
      if (hasSwordBoots) {
        p.scrapeTimer += dt;
        if (p.scrapeTimer >= 0.08) {
          p.scrapeTimer = 0;
          this.spawnParticles(
            p.x + 8 + (Math.random() - 0.5) * 6,
            p.y + 14,
            2,
            [PALETTE.GOLD, PALETTE.CYAN, PALETTE.WHITE],
            18,
            52,
            0.22,
            1
          );
          this.applySwordBootsToGround();
        }
      }
    } else {
      p.animTimer = 0;
      p.stepTimer = 0.18;
    }
  }

  applySwordBootsToGround() {
    const s = this.state;
    const p = s.player;
    const footCx = p.x + 8;
    const footCy = p.y + 13;

    // Check center tile and slight 4px radius so walking over/brushing bushes slices cleanly
    const probeOffsets = [
      [0, 0], [-5, 0], [5, 0], [0, -4], [0, 3],
    ];

    for (const [ox, oy] of probeOffsets) {
      const tx = Math.floor((footCx + ox) / TILE_SIZE);
      const ty = Math.floor((footCy + oy) / TILE_SIZE);
      const tile = getTile(this.map, tx, ty);

      if (tile === 'bush') {
        this.cutBushTile(tx, ty);
      } else if (ox === 0 && oy === 0) {
        if (tile === 'path') {
          setTile(this.map, tx, ty, 'path_scratched');
        } else if (tile === 'grass_0' || tile === 'grass_1' || tile === 'flower_0') {
          setTile(this.map, tx, ty, 'grass_scratched');
        }
      }
    }
  }

  cutBushTile(tx, ty) {
    setTile(this.map, tx, ty, 'bush_cut');
    this.state.flags.bushesCut++;
    audio.playBushCut();
    const wx = tx * TILE_SIZE + 8;
    const wy = ty * TILE_SIZE + 8;
    this.spawnParticles(wx, wy, 9, [PALETTE.LIME, PALETTE.GREEN, PALETTE.TEAL], 22, 65, 0.4, 2);
  }

  updateFieldPig(dt) {
    const s = this.state;
    const pig = s.fieldPig;
    if (!pig.present) return;

    stepWander(pig, dt, {
      speed: PIG_WANDER_SPEED,
      bounds: PASTURE,
      isBlocked: (x, y) => collidesWorld(this.map, s, x + 2, y + 5, 12, 9),
    });
    if (pig.vx !== 0) pig.facing = pig.vx < 0 ? 'left' : 'right';
  }

  updateNpcs(dt) {
    const s = this.state;
    const p = s.player;
    const box = PLAYER_BOX;

    for (const npc of s.npcs) {
      const def = getNpcDef(npc.id);
      if (!def.wander) continue;
      stepWander(npc, dt, {
        speed: def.speed,
        bounds: def.wander,
        isBlocked: (x, y) => {
          const b = npcBody({ x, y });
          return collidesWorld(this.map, s, b.x, b.y, b.w, b.h, { ignoreNpcId: npc.id }) ||
            rectOverlaps(b.x, b.y, b.w, b.h, p.x + box.x, p.y + box.y, box.w, box.h);
        },
      });
    }
  }

  getFacingVector(facing) {
    switch (facing) {
      case 'up': return { x: 0, y: -1 };
      case 'down': return { x: 0, y: 1 };
      case 'left': return { x: -1, y: 0 };
      case 'right': return { x: 1, y: 0 };
      default: return { x: 0, y: 1 };
    }
  }

  // Picks the closest thing in reach that the player is roughly facing, and
  // stores where its prompt bubble goes. The facing cone keeps a signpost
  // beside the player from stealing the action button mid-fight.
  updateNearbyInteractable() {
    const s = this.state;
    const px = s.player.x + 8;
    const py = s.player.y + 10;
    const facing = this.getFacingVector(s.player.facing);
    let best = null;

    const consider = (kind, ref, cx, cy, range, bubbleY, bubble) => {
      const dx = cx - px;
      const dy = cy - py;
      const dist = Math.hypot(dx, dy);
      if (dist > range || (best && dist >= best.dist)) return;
      if (dist > 8 && (dx * facing.x + dy * facing.y) / dist < FACING_CONE_COS) return;
      best = { kind, ref, dist, x: cx, y: bubbleY, bubble };
    };

    for (const npc of s.npcs) {
      consider('npc', npc, npc.x + 8, npc.y + 8, 24, npc.y - 2, '...');
    }

    if (s.swordPedestal.hasSword) {
      const cx = s.swordPedestal.tileX * TILE_SIZE + 8;
      const cy = s.swordPedestal.tileY * TILE_SIZE + 8;
      consider('pedestal', null, cx, cy, 24, cy - 10, '!');
    }

    if (s.fieldPig.present) {
      const pig = s.fieldPig;
      consider('pig', null, pig.x + 8, pig.y + 8, 24, pig.y - 2, '!');
    }

    for (const sign of SIGNS) {
      const cx = sign.tileX * TILE_SIZE + 8;
      const cy = sign.tileY * TILE_SIZE + 8;
      consider('sign', sign, cx, cy, 22, cy - 10, '...');
    }

    const wellCx = (WELL.tileX + 1) * TILE_SIZE;
    const wellCy = (WELL.tileY + 1) * TILE_SIZE;
    consider('well', null, wellCx, wellCy, 26, WELL.tileY * TILE_SIZE + 8, '...');

    if (!s.chest.opened) {
      const cx = s.chest.tileX * TILE_SIZE + 8;
      const cy = s.chest.tileY * TILE_SIZE + 8;
      consider('chest', null, cx, cy, 22, cy - 10, '!');
    }

    if (!s.gate.destroyed) {
      const gx = (s.gate.tileX + 1) * TILE_SIZE;
      const gy = s.gate.tileY * TILE_SIZE + 4;
      consider('gate', null, gx, gy, 28, gy - 12, '!');
    }

    s.nearbyInteractable = best;
  }

  handleActionPress() {
    const s = this.state;
    const near = s.nearbyInteractable;

    // Talking and picking things up win over swinging a weapon.
    switch (near && near.kind) {
      case 'npc': this.talkToNpc(near.ref); return;
      case 'pedestal': this.pickupSword(); return;
      case 'pig': this.pickupPig(); return;
      case 'sign': this.openDialogue('표지판', near.ref.pages, 500); return;
      case 'well': this.lookIntoWell(); return;
      case 'chest': this.openChest(); return;
      default: break;
    }

    if (s.equipment.weapon === 'village_pig') {
      this.firePigProjectile();
      return;
    }
    if (s.equipment.weapon === 'iron_sword') {
      this.performSwordSlash();
      return;
    }

    if (near && near.kind === 'gate') {
      this.openDialogue('돌문', ['단단한 고대 돌문이 길을 막고 있다.', '무언가 엄청나게 묵직한 걸 던져야 부서질 것 같다...'], 260);
      return;
    }

    audio.playUiMove();
    if (s.inventory.length > 0) {
      this.showToast('I / B 버튼으로 인벤토리를 열어 장비를 끼워보자!', PALETTE.CYAN, 2.0);
    }
  }

  talkToNpc(npc) {
    const s = this.state;
    const def = getNpcDef(npc.id);
    if (npc.id === 'elder') s.flags.talkedToElder = true;
    // A wandering villager stays put for a moment after being talked to.
    stopWander(npc, 2.5);
    this.openDialogue(def.name, getNpcLines(npc.id, s), def.pitch);
  }

  lookIntoWell() {
    const head = this.state.equipment.head;
    let reflection = '평범한 용사의 얼굴이 비친다. 생각보다 평범하다.';
    if (head === 'village_pig') {
      reflection = '머리에 돼지를 얹은 용사가 비친다. 돼지가 먼저 눈을 피했다.';
    } else if (head === 'iron_sword') {
      reflection = '정수리에 철검이 꽂힌 용사가 비친다. 의외로 멀쩡해 보인다.';
    }
    this.openDialogue('우물', ['깊은 우물이다. 수면을 들여다봤다.', reflection], 300);
  }

  openChest() {
    const s = this.state;
    if (s.chest.opened) return;
    s.chest.opened = true;
    s.flags.chestOpened = true;

    const cx = s.chest.tileX * TILE_SIZE + 8;
    const cy = s.chest.tileY * TILE_SIZE + 6;
    audio.playItemGet();
    this.spawnParticles(cx, cy, 12, [PALETTE.GOLD, PALETTE.WHITE, PALETTE.ORANGE], 20, 60, 0.4, 2);
    this.spawnFloatingText(cx, cy - 8, '상자를 열었다!', PALETTE.GOLD);
    this.openDialogue('낡은 상자', [
      '상자 안에 꼬깃꼬깃한 쪽지 한 장이 들어 있다.',
      '[촌장의 메모] 돌문 봉인은 아주 묵직하고 단단한 것을 세 번 던져 맞히면 풀린다.',
      '추신. 순돌이 체중 재보니 백이십 근. 다이어트 시킬 것.',
    ], 460);
  }

  pickupSword() {
    const s = this.state;
    if (!s.swordPedestal.hasSword) return;
    s.swordPedestal.hasSword = false;
    s.flags.swordPickedUp = true;
    s.inventory.push('iron_sword');

    audio.playItemGet();
    const sx = s.swordPedestal.tileX * TILE_SIZE + 8;
    const sy = s.swordPedestal.tileY * TILE_SIZE + 6;
    this.spawnParticles(sx, sy, 14, [PALETTE.GOLD, PALETTE.WHITE, PALETTE.CYAN], 20, 65, 0.45, 2);
    this.spawnFloatingText(sx, sy - 6, '철검 획득!', PALETTE.GOLD);
    this.openDialogue('시스템', [
      '[철검]을 획득했다!',
      '인벤토리(I / Tab / B 버튼)에서 [머리 / 무기 / 신발] 중 원하는 슬롯에 장착해 보자.',
    ], 520);
  }

  // Twisted Rule 2: Interacting with living Village Pig immediately itemizes it (no dialogue!)
  pickupPig() {
    const s = this.state;
    if (!s.fieldPig.present) return;
    const px = s.fieldPig.x + 8;
    const py = s.fieldPig.y + 8;
    s.fieldPig.present = false;
    s.flags.pigCaptured = true;
    s.inventory.push('village_pig');

    audio.playPigPickup();
    this.triggerHitStop(2);
    this.triggerShake(1.5, 0.08);
    this.spawnParticles(px, py, 12, [PALETTE.ORANGE, PALETTE.GOLD, PALETTE.WHITE], 20, 58, 0.4, 2);
    this.spawnFloatingText(px, py - 8, '마을 돼지 주웠다!', PALETTE.ORANGE);
    this.showToast('[마을 돼지]가 인벤토리에 들어왔다! (I / B)', PALETTE.ORANGE, 2.6);
  }

  performSwordSlash() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.18;
    p.attackCooldown = 0.24;
    p.attackDir = p.facing;
    audio.playSwordSwing();

    const dir = this.getFacingVector(p.facing);
    const hitX = p.x + 8 + dir.x * 14 - 9;
    const hitY = p.y + 8 + dir.y * 14 - 9;
    const hitW = 18;
    const hitH = 18;

    // Cut any bushes in slash hitbox
    const minTx = Math.floor(hitX / TILE_SIZE);
    const maxTx = Math.floor((hitX + hitW) / TILE_SIZE);
    const minTy = Math.floor(hitY / TILE_SIZE);
    const maxTy = Math.floor((hitY + hitH) / TILE_SIZE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (getTile(this.map, tx, ty) === 'bush') {
          this.cutBushTile(tx, ty);
        }
      }
    }

    // Check Stone Gate — normal iron sword bounces off uselessly!
    if (!s.gate.destroyed) {
      const gx = s.gate.tileX * TILE_SIZE;
      const gy = s.gate.tileY * TILE_SIZE;
      if (rectOverlaps(hitX, hitY, hitW, hitH, gx - 2, gy - 2, 36, 36)) {
        s.flags.swordGateBounce = true;
        audio.playGateClang();
        this.triggerHitStop(3);
        this.triggerShake(2.2, 0.12);
        this.spawnParticles(hitX + 9, hitY + 9, 10, [PALETTE.WHITE, PALETTE.GOLD, PALETTE.CYAN], 35, 85, 0.3, 2);
        this.spawnFloatingText(gx + 16, gy - 4, '팅! 소용없다!', PALETTE.SILVER);
        this.showToast('철검이 튕겨 나갔다! 돌문이 너무 단단하다.', PALETTE.SILVER, 2.2);
      }
    }
  }

  // Option A: Firing spinning Village Pig projectile (stays in weapon slot, crisp cooldown)
  firePigProjectile() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.14;
    p.attackCooldown = 0.34;
    p.attackDir = p.facing;
    s.flags.pigWeaponFired = true;

    const dir = this.getFacingVector(p.facing);
    audio.playPigLaunch();
    this.triggerShake(1.2, 0.07);

    s.projectiles.push({
      x: p.x + dir.x * 10,
      y: p.y + dir.y * 10,
      vx: dir.x * PIG_PROJECTILE_SPEED,
      vy: dir.y * PIG_PROJECTILE_SPEED,
      spinTimer: 0,
      bounced: false,
      bounceLife: 0,
      life: 1.4,
    });
    this.spawnFloatingText(p.x + 8, p.y - 4, '끅!', PALETTE.ORANGE);
  }

  updateProjectiles(dt) {
    const s = this.state;
    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      const proj = s.projectiles[i];
      proj.spinTimer += dt * 18;
      proj.life -= dt;

      if (proj.bounced) {
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        proj.vy += 220 * dt; // cartoon tumble gravity
        proj.bounceLife -= dt;
        if (proj.bounceLife <= 0) {
          this.spawnParticles(proj.x + 8, proj.y + 8, 7, [PALETTE.WHITE, PALETTE.ORANGE, PALETTE.GOLD], 15, 45, 0.25, 2);
          s.projectiles.splice(i, 1);
        }
        continue;
      }

      const nextX = proj.x + proj.vx * dt;
      const nextY = proj.y + proj.vy * dt;

      // Trailing puff
      if (Math.random() < 0.45) {
        this.spawnParticles(proj.x + 8, proj.y + 8, 1, [PALETTE.WHITE, PALETTE.GOLD], 5, 16, 0.18, 1);
      }

      // Smash bushes in path
      const cx = Math.floor((nextX + 8) / TILE_SIZE);
      const cy = Math.floor((nextY + 8) / TILE_SIZE);
      if (getTile(this.map, cx, cy) === 'bush') {
        this.cutBushTile(cx, cy);
      }

      // Check Stone Gate impact!
      if (!s.gate.destroyed) {
        const gx = s.gate.tileX * TILE_SIZE;
        const gy = s.gate.tileY * TILE_SIZE;
        if (rectOverlaps(nextX + 2, nextY + 2, 12, 12, gx, gy, 32, 32)) {
          this.hitStoneGate(proj);
          continue;
        }
      }

      // Check walls / trees / house / fences
      if (collidesWorld(this.map, s, nextX + 3, nextY + 3, 10, 10, { ignoreBushes: true, ignoreWater: true, ignoreEntities: true })) {
        audio.playPigBounce();
        this.triggerHitStop(2);
        this.triggerShake(1.8, 0.1);
        this.spawnParticles(nextX + 8, nextY + 8, 8, [PALETTE.WHITE, PALETTE.GOLD, PALETTE.ORANGE], 22, 62, 0.3, 2);
        this.spawnFloatingText(nextX + 8, nextY - 2, '탱!', PALETTE.GOLD);
        proj.bounced = true;
        proj.bounceLife = 0.28;
        proj.vx = -proj.vx * 0.45 + (Math.random() - 0.5) * 40;
        proj.vy = -70;
        continue;
      }

      proj.x = nextX;
      proj.y = nextY;

      if (proj.life <= 0) {
        s.projectiles.splice(i, 1);
      }
    }
  }

  hitStoneGate(proj) {
    const s = this.state;
    const g = s.gate;
    g.hp = Math.max(0, g.hp - 1);
    g.flashTimer = 0.14;
    s.flags.gateHits = g.maxHp - g.hp;

    const gx = g.tileX * TILE_SIZE + 16;
    const gy = g.tileY * TILE_SIZE + 12;

    // Bounce pig projectile back dramatically
    proj.bounced = true;
    proj.bounceLife = 0.34;
    proj.vx = -proj.vx * 0.4 + (Math.random() - 0.5) * 55;
    proj.vy = -85;

    this.triggerHitStop(3);

    if (g.hp > 0) {
      audio.playGateHit(s.flags.gateHits);
      this.triggerShake(3.2, 0.18);
      this.spawnParticles(gx, gy, 16, [PALETTE.SLATE, PALETTE.SILVER, PALETTE.DARK_SLATE, PALETTE.GOLD], 30, 95, 0.45, 2);
      const msg = g.hp === 2 ? '1/3 금이 갔다!' : '2/3 곧 부서진다!';
      this.spawnFloatingText(gx, gy - 12, msg, PALETTE.GOLD);
      this.showToast(`돌문에 금이 갔다! (${s.flags.gateHits}/3)`, PALETTE.GOLD, 1.8);
    } else {
      g.destroyed = true;
      s.flags.gateDestroyed = true;
      audio.playGateBreak();
      this.triggerShake(5.0, 0.34);
      this.spawnParticles(gx, gy + 4, 34, [PALETTE.SLATE, PALETTE.SILVER, PALETTE.DARK_SLATE, PALETTE.GOLD, PALETTE.WHITE], 35, 130, 0.65, 3);
      this.spawnFloatingText(gx, gy - 14, '돌문 파괴!!', PALETTE.LIME);
      this.showToast('돌문이 부서졌다! 남쪽 포탈로 들어가자!', PALETTE.LIME, 3.0);
    }
  }

  checkPortalEntry() {
    const s = this.state;
    if (!s.gate.destroyed) return;
    const p = s.player;
    const portalX = s.portal.tileX * TILE_SIZE + 2;
    const portalY = s.portal.tileY * TILE_SIZE + 2;
    if (rectOverlaps(p.x + 3, p.y + 6, 10, 9, portalX, portalY, 28, 12)) {
      audio.playPortalEnter();
      s.scene = 'glitch';
      s.glitchTimer = 0;
      this.triggerShake(4, 0.3);
    }
  }

  updateParticles(dt) {
    const list = this.state.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const pt = list[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.life -= dt;
      if (pt.life <= 0) list.splice(i, 1);
    }
  }

  updateFloatingTexts(dt) {
    const list = this.state.floatingTexts;
    for (let i = list.length - 1; i >= 0; i--) {
      const ft = list[i];
      ft.y += ft.vy * dt;
      ft.vy *= 0.92;
      ft.life -= dt;
      if (ft.life <= 0) list.splice(i, 1);
    }
  }

  updateCamera(dt) {
    const s = this.state;
    const targetX = s.player.x + 8 - VIEW_W / 2;
    const targetY = s.player.y + 8 - VIEW_H / 2;
    const worldW = this.map.cols * TILE_SIZE;
    const worldH = this.map.rows * TILE_SIZE;
    const clampedX = Math.max(0, Math.min(worldW - VIEW_W, targetX));
    const clampedY = Math.max(0, Math.min(worldH - VIEW_H, targetY));
    const lerp = dt >= 1 ? 1 : Math.min(1, dt * 10);
    s.camera.x += (clampedX - s.camera.x) * lerp;
    s.camera.y += (clampedY - s.camera.y) * lerp;
  }

  // Render the 320x180 game world onto the logical offscreen canvas
  renderWorld(ctx, drawPixelText) {
    const s = this.state;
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

    // 1. Tiles
    const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const endCol = Math.min(this.map.cols - 1, Math.ceil((camX + VIEW_W) / TILE_SIZE) + 1);
    const startRow = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
    const endRow = Math.min(this.map.rows - 1, Math.ceil((camY + VIEW_H) / TILE_SIZE) + 1);

    const waterKey = `water_${Math.floor(s.elapsed * 2) % 2}`;
    for (let ty = startRow; ty <= endRow; ty++) {
      for (let tx = startCol; tx <= endCol; tx++) {
        const tileKey = this.map.tiles[ty][tx];
        assets.drawTile(ctx, tileKey === 'water' ? waterKey : tileKey, tx * TILE_SIZE, ty * TILE_SIZE);
      }
    }

    // 2. Portal (behind stone gate)
    const portalFrame = Math.floor(s.elapsed * 6) % 4;
    assets.drawSprite(
      ctx,
      'portal',
      `portal_${portalFrame}`,
      s.portal.tileX * TILE_SIZE,
      s.portal.tileY * TILE_SIZE,
      32,
      16
    );
    // Floating portal glow motes
    const moteY = s.portal.tileY * TILE_SIZE + 2 + Math.round(Math.sin(s.elapsed * 5) * 2);
    ctx.fillStyle = PALETTE.CYAN;
    ctx.fillRect(s.portal.tileX * TILE_SIZE + 6, moteY, 1, 1);
    ctx.fillRect(s.portal.tileX * TILE_SIZE + 24, moteY + 2, 1, 1);

    // 3. Stone Gate (4 stages: 0 intact, 1 cracked, 2 heavy cracks, 3 rubble)
    const gateStage = s.gate.destroyed ? 3 : Math.min(2, s.gate.maxHp - s.gate.hp);
    const gateX = s.gate.tileX * TILE_SIZE;
    const gateY = s.gate.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'gate', `gate_${gateStage}`, gateX, gateY, 32, 32);
    if (s.gate.flashTimer > 0 && !s.gate.destroyed) {
      // Pure Sweetie 16 hit flash outline/highlight
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(gateX + 2, gateY + 2, 28, 2);
      ctx.fillRect(gateX + 2, gateY + 27, 28, 2);
      ctx.fillRect(gateX + 2, gateY + 2, 2, 27);
      ctx.fillRect(gateX + 28, gateY + 2, 2, 27);
    }

    // 4. Props and actors, painter-sorted by the y of their ground contact
    // so the player can walk behind roofs, the well and villagers.
    const layers = [];
    for (const b of BUILDINGS) {
      layers.push({ baseY: b.col.y + b.col.h, draw: () => assets.drawSprite(ctx, 'house', 'house', b.x, b.y, b.w, b.h) });
    }
    const wellX = WELL.tileX * TILE_SIZE;
    const wellY = WELL.tileY * TILE_SIZE;
    layers.push({ baseY: wellY + 32, draw: () => assets.drawSprite(ctx, 'well', 'well', wellX, wellY, 32, 32) });
    layers.push({ baseY: (s.swordPedestal.tileY + 1) * TILE_SIZE, draw: () => this.drawPedestal(ctx) });
    layers.push({ baseY: (s.chest.tileY + 1) * TILE_SIZE, draw: () => this.drawChest(ctx) });
    for (const npc of s.npcs) {
      layers.push({ baseY: npc.y + 16, draw: () => this.drawNpc(ctx, npc) });
    }
    if (s.fieldPig.present) {
      layers.push({ baseY: s.fieldPig.y + 16, draw: () => this.drawFieldPig(ctx) });
    }
    layers.push({ baseY: s.player.y + 16, draw: () => this.drawPlayer(ctx) });
    layers.sort((a, b) => a.baseY - b.baseY);
    for (const layer of layers) layer.draw();

    // 5. Spinning pig projectiles
    for (const proj of s.projectiles) {
      const frame = Math.floor(proj.spinTimer) % 4;
      // Ground shadow
      ctx.fillStyle = PALETTE.VOID;
      ctx.fillRect(Math.round(proj.x + 4), Math.round(proj.y + 14), 8, 2);
      assets.drawSprite(ctx, 'pig', `pig_spin_${frame}`, proj.x, proj.y, 16, 16);
    }

    // 6. Particles
    for (const pt of s.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }

    // 7. Prompt bubble over whatever is in reach
    if (s.nearbyInteractable && !s.dialogue && !s.inventoryOpen) {
      this.drawInteractBubble(ctx, s.nearbyInteractable);
    }

    // 8. Floating popups
    for (const ft of s.floatingTexts) {
      drawPixelText(ctx, ft.text, Math.round(ft.x), Math.round(ft.y), ft.color, 'center', 9);
    }

    ctx.restore();
  }

  drawPedestal(ctx) {
    const s = this.state;
    const x = s.swordPedestal.tileX * TILE_SIZE;
    const y = s.swordPedestal.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'pedestal', 'pedestal', x, y, 16, 16);
    if (!s.swordPedestal.hasSword) return;

    const bob = Math.round(Math.sin(s.elapsed * 4.5) * 1.5);
    if (Math.floor(s.elapsed * 6) % 2 === 0) {
      ctx.fillStyle = PALETTE.GOLD;
      ctx.fillRect(x + 2, y - 6 + bob, 1, 1);
      ctx.fillRect(x + 13, y - 2 + bob, 1, 1);
    }
    assets.drawSprite(ctx, 'iron_sword', 'iron_sword', x, y - 8 + bob, 16, 16);
  }

  drawChest(ctx) {
    const s = this.state;
    const x = s.chest.tileX * TILE_SIZE;
    const y = s.chest.tileY * TILE_SIZE;
    assets.drawSprite(ctx, 'chest', s.chest.opened ? 'chest_open' : 'chest_closed', x, y, 16, 16);
    // Occasional glint so the chest is spottable through the thicket.
    if (!s.chest.opened && Math.floor(s.elapsed * 1.5) % 3 === 0) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(x + 11, y + 3, 1, 3);
      ctx.fillRect(x + 10, y + 4, 3, 1);
    }
  }

  drawNpc(ctx, npc) {
    const def = getNpcDef(npc.id);
    const moving = npc.vx !== 0 || npc.vy !== 0;
    const frame = moving
      ? Math.floor(npc.animTimer) % 2
      : Math.floor(this.state.elapsed * 2 + npc.idlePhase) % 2;
    const x = Math.round(npc.x);
    const y = Math.round(npc.y);
    ctx.fillStyle = PALETTE.DARK_SLATE;
    ctx.fillRect(x + 3, y + 14, 10, 2);
    assets.drawSprite(ctx, def.sprite, `${def.sprite}_${frame}`, x, y, 16, 16);
  }

  drawFieldPig(ctx) {
    const pig = this.state.fieldPig;
    const frame = (pig.vx !== 0 || pig.vy !== 0) ? Math.floor(pig.animTimer) % 2 : 0;
    const x = Math.round(pig.x);
    const y = Math.round(pig.y);
    ctx.fillStyle = PALETTE.TEAL;
    ctx.fillRect(x + 3, y + 13, 10, 2);
    assets.drawSprite(ctx, 'pig', `pig_${pig.facing}_${frame}`, x, y, 16, 16, pig.facing === 'left');
  }

  drawPlayer(ctx) {
    const s = this.state;
    const p = s.player;
    const eq = s.equipment;
    const walkFrame = p.moving ? Math.floor(p.animTimer) % 2 : 0;
    const bob = p.moving ? walkFrame : 0;
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    // Ground shadow
    ctx.fillStyle = PALETTE.DARK_SLATE;
    ctx.fillRect(x + 3, y + 14, 10, 2);

    // Bonus twisted visual: Village Pig in Boots -> hero riding squished pig under feet!
    const yOffset = eq.boots === 'village_pig' ? -4 : 0;
    if (eq.boots === 'village_pig') {
      assets.drawSprite(ctx, 'pig', `pig_${p.facing === 'left' ? 'left' : 'right'}_${walkFrame}`, x, y + 5, 16, 12, p.facing === 'left');
    }

    // Core hero sprite
    const spriteKey = `player_${p.facing}_${walkFrame}`;
    assets.drawSprite(ctx, 'player', spriteKey, x, y + yOffset, 16, 16, p.facing === 'left');

    // Twisted Rule 1: Iron Sword in Boots -> twin gleaming swords strapped under hero's feet!
    if (eq.boots === 'iron_sword') {
      const glint = Math.floor(s.elapsed * 12) % 2 === 0;
      const sy = y + 13;
      // Left & right blades extending past boots like ice-skate blades
      ctx.fillStyle = PALETTE.VOID;
      ctx.fillRect(x - 1, sy, 18, 4);
      ctx.fillStyle = glint ? PALETTE.WHITE : PALETTE.SILVER;
      ctx.fillRect(x, sy + 1, 7, 2);
      ctx.fillRect(x + 9, sy + 1, 7, 2);
      ctx.fillStyle = PALETTE.CYAN;
      ctx.fillRect(x, sy + 1, 3, 1);
      ctx.fillRect(x + 13, sy + 1, 3, 1);
      // Tiny gold crossguards at ankles
      ctx.fillStyle = PALETTE.GOLD;
      ctx.fillRect(x + 5, sy, 2, 3);
      ctx.fillRect(x + 9, sy, 2, 3);
    }

    // Twisted Rule 1: Village Pig in Head -> adorable pig perched on hero's head!
    if (eq.head === 'village_pig') {
      const pigFace = p.facing === 'left' ? 'left' : 'right';
      const headBob = Math.round(Math.sin(s.elapsed * 6) * 0.6) + bob;
      assets.drawSprite(
        ctx,
        'pig',
        `pig_${pigFace}_0`,
        x + 1,
        y - 10 + yOffset + headBob,
        14,
        13,
        pigFace === 'left'
      );
    }

    // Bonus twisted visual: Iron Sword in Head -> sword sticking straight out of hero's head!
    if (eq.head === 'iron_sword') {
      assets.drawSprite(ctx, 'iron_sword', 'iron_sword', x + 2, y - 12 + yOffset + bob, 12, 12);
    }

    // Weapon visual when equipped:
    if (eq.weapon === 'iron_sword' && p.attackTimer > 0) {
      this.drawSwordSlashArc(ctx, x, y + yOffset, p.attackDir, p.attackTimer / 0.18);
    } else if (eq.weapon === 'iron_sword') {
      // Subtle sword hilt at hip
      const hx = p.facing === 'left' ? x - 2 : x + 11;
      assets.drawSprite(ctx, 'iron_sword', 'iron_sword', hx, y + 3 + yOffset, 9, 9);
    } else if (eq.weapon === 'village_pig') {
      // Holding a mini pig ready to throw!
      const px = p.facing === 'left' ? x - 6 : x + 10;
      const py = y + 4 + yOffset + bob;
      assets.drawSprite(ctx, 'pig', `pig_${p.facing === 'left' ? 'left' : 'right'}_0`, px, py, 10, 10, p.facing === 'left');
    }
  }

  drawSwordSlashArc(ctx, x, y, dir, progress) {
    // Crisp 16-bit pixel crescent arc in Sweetie 16 colors
    const v = this.getFacingVector(dir);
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

    // Render sword sprite extending out
    if (progress > 0.25) {
      assets.drawSprite(ctx, 'iron_sword', 'iron_sword', cx - 6, cy - 6, 12, 12);
    }
  }

  drawInteractBubble(ctx, target) {
    const bob = Math.round(Math.sin(this.state.elapsed * 7) * 1.5);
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
}
