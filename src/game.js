import { PALETTE } from './palette.js';
import { ITEMS, EQUIP_SLOTS, createInitialState, isNormalItem, getExportableGameState } from './state.js';
import { audio } from './audio.js';
import { getArea } from './areas.js';
import {
  TILE_SIZE,
  createAreaMap,
  getTile,
  setTile,
  collidesWorld,
  npcBody,
  rectOverlaps,
} from './map.js';
import {
  getNpcDef,
  getNpcLines,
  getGuardWakeLines,
  countRuleBreaks,
  stepWander,
  stopWander,
} from './npcs.js';
import { VIEW_W, VIEW_H } from './view.js';
import { renderWorld } from './render.js';
import {
  createSlimes,
  updateSlime,
  slimeAlive,
  knockSlime,
  setSlimeState,
  slimeHurtRect,
  SLIME_DAMAGE,
  DEAD_TOTAL,
} from './slimes.js';

const PLAYER_SPEED = 70; // px/sec
const ATTACK_COOLDOWN = 0.5; // sec
const PIG_PROJECTILE_SPEED = 165;
const PIG_WANDER_SPEED = 22;

// Feet-level hitbox inside the 16x16 player sprite.
const PLAYER_BOX = Object.freeze({ x: 3, y: 7, w: 10, h: 8 });
const CORNER_SLIDE_PX = 6;
const FACING_CONE_COS = 0.35; // ~70° either side of the facing direction

const FADE_TIME = 0.22;

export const INTRO_LINES = Object.freeze([
  '마왕 오로팜이 곧 이 마을을 침공하려 한다.',
  '놈이 움직이기 전에 먼저 가서 쓰러뜨리고 와라.',
]);
const INTRO_CHAR_TIME = 0.05;

// Falling rocks: a shadow grows for ROCK_FALL_TIME, then the rock lands.
// Tuned so a bare head can't make it through: every volley lands one rock
// where the player is heading, one on them and two at random, ~4.5 volleys/s.
// Anything worn on the head blocks them, so with a helmet it's a walk.
const ROCK_FALL_TIME = 0.5;
const ROCK_INTERVAL = 0.22;
const ROCK_RANDOM_PER_VOLLEY = 2;
const ROCK_GRACE = 0.25; // quiet moment after stepping into the hall
const ROCK_HIT_HALF_W = 10;
const ROCK_HIT_HALF_H = 9;
// Mercy frames after being sent back to a checkpoint. Kept short so they
// can't be used to sprint across the rock hall or the spike floor.
const RESPAWN_INVULN = 0.3;

// Ground items: how far apart dropped items sit, and how far from the
// player's front the search for a free spot may wander.
const GROUND_ITEM_SPACING = 16;
const GROUND_ITEM_SEARCH = 40;
const GROUND_ITEM_REACH = 20;
const DROP_FORBIDDEN_TILES = new Set(['spikes', 'portal']);

// What the plain set says when it fails. Head = rocks, boots = spikes,
// weapon = slimes. Keyed by item id.
const NORMAL_ROCK_DEATH = Object.freeze({
  normal_hat: '평범한 모자라 돌을 못 버티고 찌그러졌다.',
  normal_shoes: '머리에 얹은 평범한 신발은 그냥 신발이었다. 돌이 그대로 내리꽂혔다.',
  iron_sword: '평범한 검은 머리 위에서도 평범했다. 돌이 그대로 내리꽂혔다.',
});
const NORMAL_SPIKE_DEATH = Object.freeze({
  normal_shoes: '평범한 신발 밑창이 바로 뚫렸다.',
  normal_hat: '발에 끼운 평범한 모자가 가시에 바로 뚫렸다.',
  iron_sword: '발밑의 평범한 검은 가시 앞에서 그냥 쇳조각이었다.',
});
const NORMAL_SLIME_LOG = Object.freeze({
  sword: '평범한 검으로는 전혀 안 먹힌다.',
  normal_hat: '평범한 모자로는 전혀 안 먹힌다.',
  normal_shoes: '평범한 신발로는 전혀 안 먹힌다.',
});

// Slime corridor
const ENCOUNTER_TIME = 0.75;   // world freezes while the encounter flash plays
const SLIME_HIT_INVULN = 0.9;  // after a slime hit lands on the player
const PIG_STUN_CHANCE = 0.5;   // pig shot: chance the slime freezes ("꿀꿀")
const PIG_BOOTS_BATTLE_SPEED = 1.4;

// How far each kind of racket carries (px). The guard sleeps through
// sword swings; only properly obnoxious noise reaches him.
const NOISE_RADIUS = Object.freeze({
  pot_weapon: 120,
  beehive_weapon: 92,
  dentures_weapon: 68,
  pig_projectile: 64,
  haybale_weapon: 58,
  pot_boots: 56,
  sword_boots: 48,
  dentures_boots: 46,
  beehive_boots: 44,
  pig_boots: 40,
});

const PIG_HIT_REACTIONS = Object.freeze({
  elder: '어이쿠!',
  blacksmith: '화로 조심해!',
  village_guard: '경비 방해다!',
  farmer: '우살아?!',
  kid: '우와아!',
  guard: '아야!',
  demon_king: '...무례하군.',
});

// Returns -1 / +1 for the nearest perpendicular offset that would clear the
// obstacle, or 0 when the wall is wider than CORNER_SLIDE_PX on both sides.
function findCornerSlide(isBlockedAtOffset) {
  for (let o = 1; o <= CORNER_SLIDE_PX; o++) {
    if (!isBlockedAtOffset(o)) return 1;
    if (!isBlockedAtOffset(-o)) return -1;
  }
  return 0;
}

function playerFeet(p) {
  return { x: p.x + PLAYER_BOX.x, y: p.y + PLAYER_BOX.y, w: PLAYER_BOX.w, h: PLAYER_BOX.h };
}

const SAVE_KEY = 'twrpg.save.v1';
const AUTOSAVE_INTERVAL = 3.0;

export class Game {
  constructor() {
    this.reset();
    this.state.hasSave = this.peekSave();
  }

  reset() {
    this.state = createInitialState();
    this.maps = {}; // tile maps are cached per area so cut bushes stay cut
    this.fade = null;
    this.doorArmed = true;
    this.lastMoveAxis = 'y';
    this.hintsShown = new Set();
    this._saveTimer = 0;
    this.setArea(this.state.areaId);
    this.updateCamera(1);
  }

  peekSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      return !!(d && d.version === 1 && d.areaId && d.player && d.equipment);
    } catch (_) {
      return false;
    }
  }

  saveGame() {
    const s = this.state;
    if (!s || s.scene !== 'playing') return false;
    try {
      const maps = {};
      for (const [id, m] of Object.entries(this.maps)) {
        if (m && m.tiles) maps[id] = m.tiles;
      }
      const data = {
        version: 1,
        savedAt: Date.now(),
        areaId: s.areaId,
        player: { x: s.player.x, y: s.player.y, facing: s.player.facing, hp: s.player.hp },
        equipment: { ...s.equipment },
        inventory: [...s.inventory],
        groundItems: s.groundItems.map((it) => ({ ...it })),
        props: s.props,
        fieldPig: s.fieldPig,
        gate: { ...s.gate },
        flags: { ...s.flags },
        npcs: s.npcs.map((n) => ({
          id: n.id, area: n.area, x: n.x, y: n.y, facing: n.facing,
          asleep: !!n.asleep, hidden: !!n.hidden, moved: !!n.moved,
        })),
        hintsShown: [...this.hintsShown],
        maps,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      s.hasSave = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
    this.state.hasSave = false;
  }

  restoreSave() {
    let d;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      d = JSON.parse(raw);
      if (!d || d.version !== 1 || !d.areaId || !d.player || !d.equipment) {
        this.clearSave();
        return false;
      }
      getArea(d.areaId); // validate area id exists
    } catch (_) {
      this.clearSave();
      return false;
    }
    this.reset();
    const s = this.state;
    // Restore cached area maps (keeps cut bushes, scratched paths, unlocked seals).
    if (d.maps && typeof d.maps === 'object') {
      for (const [id, tiles] of Object.entries(d.maps)) {
        try {
          const area = getArea(id);
          const m = createAreaMap(area);
          if (Array.isArray(tiles) && tiles.length === m.rows && tiles.every((row) => Array.isArray(row) && row.length === m.cols)) {
            m.tiles = tiles;
            this.maps[id] = m;
          }
        } catch (_) {}
      }
    }
    this.setArea(d.areaId);
    s.player.x = d.player.x;
    s.player.y = d.player.y;
    s.player.facing = d.player.facing || 'down';
    s.player.hp = typeof d.player.hp === 'number' ? Math.max(1, Math.min(s.player.maxHp, d.player.hp)) : s.player.maxHp;
    if (d.equipment) Object.assign(s.equipment, d.equipment);
    if (Array.isArray(d.inventory)) s.inventory = [...d.inventory];
    if (Array.isArray(d.groundItems)) s.groundItems = d.groundItems.map((it) => ({ ...it }));
    if (d.props && typeof d.props === 'object') {
      for (const [k, v] of Object.entries(d.props)) {
        if (s.props[k] && v && typeof v === 'object') Object.assign(s.props[k], v);
      }
    }
    if (d.fieldPig && typeof d.fieldPig === 'object') Object.assign(s.fieldPig, d.fieldPig);
    if (d.gate && typeof d.gate === 'object') Object.assign(s.gate, d.gate);
    if (d.flags && typeof d.flags === 'object') Object.assign(s.flags, d.flags);
    if (Array.isArray(d.npcs)) {
      for (const saved of d.npcs) {
        const npc = s.npcs.find((n) => n.id === saved.id);
        if (!npc) continue;
        if (saved.area) npc.area = saved.area;
        if (typeof saved.x === 'number') npc.x = saved.x;
        if (typeof saved.y === 'number') npc.y = saved.y;
        if (saved.facing) npc.facing = saved.facing;
        npc.asleep = !!saved.asleep;
        npc.hidden = !!saved.hidden;
        npc.moved = !!saved.moved;
      }
    }
    if (Array.isArray(d.hintsShown)) this.hintsShown = new Set(d.hintsShown);
    s.hasSave = true;
    s.scene = 'playing';
    this.doorArmed = false;
    this.updateCamera(1);
    return true;
  }

  restart() {
    this.clearSave();
    this.reset();
    this.state.scene = 'playing';
    this.saveGame();
    this.showToast('1막 다시 시작!', PALETTE.CYAN, 2.0);
  }

  // Title → resume saved run if present, else two-line intro on black → village.
  startPlay() {
    const s = this.state;
    if (s.scene !== 'title' || this.fade) return;
    audio.unlock(); // creates or resumes the AudioContext inside the gesture
    audio.playUiOpen();
    if (this.peekSave() && this.restoreSave()) {
      this.showToast('저장된 위치에서 이어합니다.', PALETTE.LIME, 2.2);
      return;
    }
    s.scene = 'intro';
    s.intro = { index: 0, chars: 0, timer: 0 };
  }

  advanceIntro() {
    const s = this.state;
    const it = s.intro;
    if (s.scene !== 'intro' || !it || this.fade) return;
    const line = INTRO_LINES[it.index];
    if (it.chars < line.length) {
      it.chars = line.length; // first tap finishes the line
      return;
    }
    audio.playUiMove();
    if (it.index < INTRO_LINES.length - 1) {
      it.index++;
      it.chars = 0;
      it.timer = 0;
      return;
    }
    this.startFade(() => {
      s.scene = 'playing';
      s.intro = null;
      this.showToast('촌장에게 말을 걸거나 마을을 둘러보자!', PALETTE.GOLD, 2.8);
    }, 0.45);
  }

  updateIntro(dt) {
    const it = this.state.intro;
    if (!it) return;
    const line = INTRO_LINES[it.index];
    if (it.chars >= line.length) return;
    it.timer += dt;
    while (it.timer >= INTRO_CHAR_TIME && it.chars < line.length) {
      it.timer -= INTRO_CHAR_TIME;
      it.chars++;
      if (line[it.chars - 1] !== ' ' && it.chars % 2 === 1) audio.playBlip(300);
    }
  }

  // ---------------------------------------------------------------- areas

  setArea(id) {
    this.state.areaId = id;
    this.area = getArea(id);
    if (!this.maps[id]) this.maps[id] = createAreaMap(this.area);
    this.map = this.maps[id];
  }

  areaNpcs() {
    const id = this.state.areaId;
    return this.state.npcs.filter((n) => n.area === id && !n.hidden);
  }

  startFade(onMidpoint, duration = FADE_TIME) {
    this.fade = { phase: 'out', t: 0, duration, onMidpoint };
  }

  updateFade(dt) {
    const f = this.fade;
    f.t += dt;
    const k = Math.min(1, f.t / f.duration);
    if (f.phase === 'out') {
      this.state.fadeLevel = k;
      if (k >= 1) {
        f.phase = 'in';
        f.t = 0;
        if (f.onMidpoint) f.onMidpoint();
      }
    } else {
      this.state.fadeLevel = 1 - k;
      if (k >= 1) {
        this.fade = null;
        this.state.fadeLevel = 0;
      }
    }
  }

  enterArea(id, spawn, showBanner) {
    this.startFade(() => this.arriveInArea(id, spawn, showBanner));
  }

  arriveInArea(id, spawn, showBanner) {
    const s = this.state;
    const p = s.player;
    const firstVisit = !this.maps[id];
    this.setArea(id);

    p.x = spawn.x;
    p.y = spawn.y;
    if (spawn.facing) p.facing = spawn.facing;
    p.moving = false;
    p.animTimer = 0;
    p.attackTimer = 0;

    s.projectiles.length = 0;
    s.rocks.length = 0;
    s.particles.length = 0;
    s.floatingTexts.length = 0;
    s.rockSpawnTimer = ROCK_GRACE;
    s.nearbyInteractable = null;
    // An unfinished slime fight starts over from the top next time.
    if (!s.flags.slimeBattleDone) {
      s.slimes = [];
      s.encounter = null;
    }

    // The player arrives standing on (or right by) the way back; it only
    // works again once they have stepped off it.
    this.doorArmed = false;
    if (showBanner) s.areaBanner = { text: this.area.name, timer: 2.4 };
    if (firstVisit && id === 'castle') {
      this.showToast('천장 어딘가에서 우르릉 소리가 난다...', PALETTE.SILVER, 3.0);
    }
    this.updateCamera(1);
    if (s.scene === 'playing') this.saveGame();
  }

  getDoors() {
    const doors = [];
    for (const b of this.area.buildings) {
      if (b.door) doors.push(b.door);
    }
    return doors.concat(this.area.doors);
  }

  // Doors fire when the player walks into them, not when they merely stand
  // on the trigger, so stepping out of a house never bounces straight back.
  checkDoors() {
    if (this.fade) return;
    const p = this.state.player;
    const feet = playerFeet(p);
    let onTrigger = false;
    for (const door of this.getDoors()) {
      const t = door.trigger;
      if (!rectOverlaps(feet.x, feet.y, feet.w, feet.h, t.x, t.y, t.w, t.h)) continue;
      onTrigger = true;
      if (this.doorArmed && p.moving && p.facing === door.dir) {
        audio.playDoor();
        this.enterArea(door.to, door.spawn || getArea(door.to).entry, true);
        return;
      }
    }
    if (!onTrigger) this.doorArmed = true;
  }

  // ------------------------------------------------------------- feedback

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

  // A toast that only ever shows once per run.
  hintOnce(key, text, color = PALETTE.GOLD, duration = 2.6) {
    if (this.hintsShown.has(key)) return;
    this.hintsShown.add(key);
    this.showToast(text, color, duration);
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

  spawnBeeParticles(x, y, count = 10, dirX = 0, dirY = 0) {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.4;
      const baseAng = dirX !== 0 || dirY !== 0 ? Math.atan2(dirY, dirX) + spread : Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 48;
      this.state.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd,
        gravity: 0,
        bee: true,
        color: PALETTE.GOLD,
        size: 2,
        life: 0.55 + Math.random() * 0.4,
        maxLife: 0.95,
      });
    }
  }

  // ------------------------------------------------------------- dialogue

  // `choices` ([{ label, onSelect }]) appear once the last page has finished
  // typing; the dialogue stays open until one is picked.
  openDialogue(speaker, pages, pitch = 390, onClose = null, choices = null) {
    this.state.dialogue = {
      speaker,
      pages,
      pageIndex: 0,
      charCount: 0,
      charTimer: 0,
      pitch,
      onClose,
      choices,
      choiceIndex: 0,
    };
  }

  dialogueAwaitsChoice() {
    const dlg = this.state.dialogue;
    if (!dlg || !dlg.choices) return false;
    return dlg.pageIndex === dlg.pages.length - 1 && dlg.charCount >= dlg.pages[dlg.pageIndex].length;
  }

  selectDialogueChoice(index) {
    const dlg = this.state.dialogue;
    if (!dlg || !dlg.choices || !dlg.choices[index]) return;
    this.state.dialogue = null;
    audio.playUiOpen();
    dlg.choices[index].onSelect();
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
      if (dlg.choices) return; // waits for a choice instead of closing
      this.state.dialogue = null;
      audio.playUiMove();
      if (dlg.onClose) dlg.onClose();
    }
  }

  toggleInventory() {
    if (this.state.scene !== 'playing' || this.state.dialogue) return;
    this.state.inventoryOpen = !this.state.inventoryOpen;
    this.state.ui.selectedItemId = null;
    this.state.ui.drag = null;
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

    // Drop button: throws the chosen item on the ground in front of the hero
    if (layout.dropBtn && rectOverlaps(lx, ly, 1, 1, layout.dropBtn.x, layout.dropBtn.y, layout.dropBtn.w, layout.dropBtn.h)) {
      this.dropFocusedItem();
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

  // Pointer-driven inventory: press-and-drag an item onto an equipment slot,
  // drag a worn item to another slot (swap) or back onto the bag (unequip).
  // A press that never moves falls back to the tap-to-select flow.
  handleInventoryPointer(ev, layout) {
    const s = this.state;
    const ui = s.ui;
    const inRect = (r) => ev.x >= r.x && ev.x <= r.x + r.w && ev.y >= r.y && ev.y <= r.y + r.h;

    if (ev.type === 'down') {
      ui.drag = null;
      for (let i = 0; i < layout.invRects.length; i++) {
        if (inRect(layout.invRects[i]) && s.inventory[i]) {
          ui.drag = { itemId: s.inventory[i], from: 'bag', fromSlot: null, startX: ev.x, startY: ev.y, x: ev.x, y: ev.y, moved: false, id: ev.id };
          return;
        }
      }
      for (let i = 0; i < layout.slotRects.length; i++) {
        const slotId = EQUIP_SLOTS[i].id;
        if (inRect(layout.slotRects[i]) && s.equipment[slotId]) {
          ui.drag = { itemId: s.equipment[slotId], from: 'slot', fromSlot: slotId, startX: ev.x, startY: ev.y, x: ev.x, y: ev.y, moved: false, id: ev.id };
          return;
        }
      }
      // Anything else (close button, empty slot...) behaves like a plain tap.
      this.handleInventoryTap(ev.x, ev.y, layout);
      return;
    }

    const drag = ui.drag;
    if (!drag || drag.id !== ev.id) return;

    if (ev.type === 'move') {
      drag.x = ev.x;
      drag.y = ev.y;
      if (!drag.moved && Math.hypot(ev.x - drag.startX, ev.y - drag.startY) > 4) {
        drag.moved = true;
        ui.selectedItemId = null;
        audio.playUiMove();
      }
      return;
    }

    ui.drag = null;
    if (ev.type === 'cancel') return;

    if (!drag.moved) {
      this.handleInventoryTap(drag.startX, drag.startY, layout);
      return;
    }

    if (layout.dropBtn && inRect(layout.dropBtn)) {
      this.dropItem(drag.itemId, drag.from === 'slot' ? drag.fromSlot : null);
      return;
    }

    const slotIdx = layout.slotRects.findIndex(inRect);
    if (slotIdx !== -1) {
      const slotId = EQUIP_SLOTS[slotIdx].id;
      if (drag.from === 'bag') {
        this.equipItemToSlot(drag.itemId, slotId);
        ui.invIndex = Math.min(ui.invIndex, Math.max(0, s.inventory.length - 1));
      } else if (drag.fromSlot !== slotId) {
        this.swapEquipment(drag.fromSlot, slotId);
      }
      return;
    }
    const first = layout.invRects[0];
    const last = layout.invRects[layout.invRects.length - 1];
    const overBag = ev.x >= first.x && ev.x <= first.x + first.w && ev.y >= first.y && ev.y <= last.y + last.h;
    if (overBag && drag.from === 'slot') this.unequipSlot(drag.fromSlot);
  }

  swapEquipment(fromSlot, toSlot) {
    const s = this.state;
    const a = s.equipment[fromSlot];
    const b = s.equipment[toSlot];
    s.equipment[fromSlot] = b;
    s.equipment[toSlot] = a;
    if (toSlot === 'boots' && a === 'iron_sword') s.flags.swordBootsUsed = true;
    if (fromSlot === 'boots' && b === 'iron_sword') s.flags.swordBootsUsed = true;
    if (toSlot === 'head' && a === 'village_pig') s.flags.pigHatWorn = true;
    if (fromSlot === 'head' && b === 'village_pig') s.flags.pigHatWorn = true;
    const labelOf = (id) => EQUIP_SLOTS.find((sl) => sl.id === id).label;
    s.ui.statusMsg = `[${ITEMS[a].name}] → [${labelOf(toSlot)}]로 옮겼다.`;
    s.ui.statusTimer = 2.4;
    audio.playEquip();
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

    if (input.justPressed.drop) {
      this.dropFocusedItem();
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

    if (this.fade) this.updateFade(dt);

    // Title screen: any button starts
    if (s.scene === 'title') {
      const jp = input.justPressed;
      if (jp.action || jp.inventory || jp.cancel) this.startPlay();
      return;
    }

    // Waiting silently for the preloaded 3D scene before firing the slash break.
    if (s.scene === 'act3_prep') return;

    // Opening lines on black
    if (s.scene === 'intro') {
      this.updateIntro(dt);
      const jp = input.justPressed;
      if (jp.action || jp.inventory || jp.cancel) this.advanceIntro();
      return;
    }

    // Glitch transition: the portal drops the player into the castle
    if (s.scene === 'glitch') {
      s.glitchTimer += dt;
      if (s.glitchTimer >= s.glitchDuration) {
        this.arriveInCastle();
      }
      return;
    }

    // Act 2 -> Act 3 slash & ERR_GENRE_MISMATCH transition
    if (s.scene === 'act3_glitch') {
      s.act3GlitchTimer += dt;
      if (s.act3GlitchTimer >= s.act3GlitchDuration) {
        this.revealAct3();
      }
      return;
    }

    // Ending retro terminal screen
    if (s.scene === 'act3') return; // the 3D boss overlay owns input and the screen
    if (s.scene === 'ending') {
      if (this.fade) return;
      if (input.justPressed.action) {
        audio.playUiOpen();
        this.launchAct3();
      } else if (input.justPressed.cancel) {
        audio.playUiOpen();
        this.restart();
      }
      return;
    }

    // Screen shake decay
    if (s.shakeTime > 0) {
      s.shakeTime = Math.max(0, s.shakeTime - dt);
      if (s.shakeTime === 0) s.shakeIntensity = 0;
    }

    if (s.toast) {
      s.toast.timer -= dt;
      if (s.toast.timer <= 0) s.toast = null;
    }
    if (s.areaBanner) {
      s.areaBanner.timer -= dt;
      if (s.areaBanner.timer <= 0) s.areaBanner = null;
    }
    if (s.ui.statusTimer > 0) {
      s.ui.statusTimer = Math.max(0, s.ui.statusTimer - dt);
    }
    if (s.gate.flashTimer > 0) {
      s.gate.flashTimer = Math.max(0, s.gate.flashTimer - dt);
    }

    // Periodic autosave while playing (also flushed on pagehide/visibilitychange).
    if (s.scene === 'playing') {
      this._saveTimer = (this._saveTimer || 0) + dt;
      if (this._saveTimer >= AUTOSAVE_INTERVAL) {
        this._saveTimer = 0;
        this.saveGame();
      }
    }

    // The world holds still while the screen fades between areas.
    if (this.fade) {
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      return;
    }

    // Hit-stop freezes world simulation for a few frames for crisp impact feel
    if (s.hitStopFrames > 0) {
      s.hitStopFrames--;
      return;
    }

    // Encounter flash: everything holds still for a beat, then the slimes go.
    if (s.encounter) {
      s.encounter.t += dt;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (s.encounter.t >= ENCOUNTER_TIME) this.beginSlimeFight();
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
      if (this.dialogueAwaitsChoice()) {
        const n = dlg.choices.length;
        if (input.justPressed.up) {
          dlg.choiceIndex = (dlg.choiceIndex - 1 + n) % n;
          audio.playUiMove();
        } else if (input.justPressed.down) {
          dlg.choiceIndex = (dlg.choiceIndex + 1) % n;
          audio.playUiMove();
        } else if (input.justPressed.action) {
          this.selectDialogueChoice(dlg.choiceIndex);
        }
        return;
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

    if (input.justPressed.inventory) {
      this.toggleInventory();
      return;
    }

    if (s.player.invulnTimer > 0) {
      s.player.invulnTimer = Math.max(0, s.player.invulnTimer - dt);
    }
    if (s.player.hurtTimer > 0) {
      s.player.hurtTimer = Math.max(0, s.player.hurtTimer - dt);
    }

    // World simulation
    this.updatePlayer(dt, input);
    this.updateBeeHeadSelfDamage(dt);
    this.updateFieldPig(dt);
    this.updateNpcs(dt);
    this.updateSlimeBattle(dt);
    if (this.fade || s.encounter) return;
    this.updateProjectiles(dt);
    this.updateRocks(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.checkSpikes();
    this.updateNearbyInteractable();
    this.checkDoors();
    this.checkPortalEntry();
    this.updateCamera(dt);

    // Interact or Attack on Z / Space / A
    if (input.justPressed.action && !this.fade && !s.dialogue) {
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

    // Strict 4-way movement (no diagonals): if both axes are held, prefer the most recently pressed axis.
    if (dx !== 0 && dy !== 0) {
      const horizNew = input.justPressed.left || input.justPressed.right;
      const vertNew = input.justPressed.up || input.justPressed.down;
      if (horizNew && !vertNew) {
        this.lastMoveAxis = 'x';
      } else if (vertNew && !horizNew) {
        this.lastMoveAxis = 'y';
      }
      if (this.lastMoveAxis === 'x') dy = 0;
      else dx = 0;
    } else if (dx !== 0) {
      this.lastMoveAxis = 'x';
    } else if (dy !== 0) {
      this.lastMoveAxis = 'y';
    }

    if (dx !== 0 || dy !== 0) {
      if (dx !== 0) {
        p.facing = dx < 0 ? 'left' : 'right';
      } else {
        p.facing = dy < 0 ? 'up' : 'down';
      }
      p.moving = true;
    } else {
      p.moving = false;
    }

    const boots = s.equipment.boots;
    const hasSwordBoots = boots === 'iron_sword';
    let moveSpeed = PLAYER_SPEED;
    if (hasSwordBoots) moveSpeed *= 1.06;
    if (boots === 'iron_pot') moveSpeed *= 0.9; // two pots are not running shoes
    if (boots === 'village_pig' && this.slimeFightActive()) moveSpeed *= PIG_BOOTS_BATTLE_SPEED;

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

    if (!p.moving) {
      p.animTimer = 0;
      p.stepTimer = 0.18;
      return;
    }

    p.animTimer += dt * 7.5;
    p.stepTimer += dt;
    if (p.stepTimer >= 0.24) {
      p.stepTimer = 0;
      this.footstep(boots);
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
  }

  updateBeeHeadSelfDamage(dt) {
    const s = this.state;
    const p = s.player;
    if (s.equipment.head !== 'beehive') {
      p.beeStingTimer = 0.9;
      return;
    }
    p.beeStingTimer += dt;
    if (p.beeStingTimer >= 1.7) {
      p.beeStingTimer = 0;
      s.flags.beeStings++;
      p.invulnTimer = Math.max(p.invulnTimer, 0.45);
      audio.playBeeSting();
      this.triggerShake(2.2, 0.14);
      this.spawnBeeParticles(p.x + 8, p.y - 12, 8);
      this.spawnFloatingText(p.x + 8, p.y - 24, '아야! 벌침!', PALETTE.CRIMSON);
      this.hintOnce('beehive_head_sting', '벌집을 머리에 썼다가 벌한테 쏘였다! (자해 데미지)', PALETTE.CRIMSON, 2.8);
    }
  }

  footstep(boots) {
    const p = this.state.player;
    const fx = p.x + 8;
    const fy = p.y + 14;
    if (boots === 'iron_sword') {
      audio.playSwordBootScrape();
      this.makeNoise(fx, fy, NOISE_RADIUS.sword_boots, 'sword_boots');
    } else if (boots === 'village_pig') {
      audio.playPigBounce();
      this.makeNoise(fx, fy, NOISE_RADIUS.pig_boots, 'pig_boots');
    } else if (boots === 'iron_pot') {
      audio.playPotStep();
      this.makeNoise(fx, fy, NOISE_RADIUS.pot_boots, 'pot_boots');
    } else if (boots === 'dentures') {
      audio.playBite();
      this.makeNoise(fx, fy, NOISE_RADIUS.dentures_boots, 'dentures_boots');
    } else if (boots === 'beehive') {
      audio.playBeeBuzz();
      this.spawnBeeParticles(fx, fy, 3);
      this.makeNoise(fx, fy, NOISE_RADIUS.beehive_boots, 'beehive_boots');
    } else if (boots === 'haybale') {
      audio.playHayCushion();
    } else {
      audio.playStep();
    }

    const sparky = boots === 'iron_sword';
    const straw = boots === 'haybale';
    this.spawnParticles(
      fx,
      fy,
      sparky ? 4 : straw ? 3 : 2,
      sparky
        ? [PALETTE.GOLD, PALETTE.ORANGE, PALETTE.WHITE]
        : straw
          ? [PALETTE.GOLD, PALETTE.ORANGE]
          : [PALETTE.WHITE, PALETTE.SILVER],
      10,
      sparky ? 46 : 22,
      0.26,
      sparky ? 2 : 1
    );
  }

  applySwordBootsToGround() {
    const p = this.state.player;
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
    const pasture = this.area.pasture;
    if (!pig.present || !pasture) return;

    stepWander(pig, dt, {
      speed: PIG_WANDER_SPEED,
      bounds: pasture,
      isBlocked: (x, y) => collidesWorld(this.map, s, x + 2, y + 5, 12, 9),
    });
    if (pig.vx !== 0) pig.facing = pig.vx < 0 ? 'left' : 'right';
  }

  updateNpcs(dt) {
    const s = this.state;
    const feet = playerFeet(s.player);

    for (const npc of this.areaNpcs()) {
      const def = getNpcDef(npc.id);
      if (!def.wander) continue;
      stepWander(npc, dt, {
        speed: def.speed,
        bounds: def.wander,
        isBlocked: (x, y) => {
          const b = npcBody({ x, y });
          return collidesWorld(this.map, s, b.x, b.y, b.w, b.h, { ignoreNpcId: npc.id }) ||
            rectOverlaps(b.x, b.y, b.w, b.h, feet.x, feet.y, feet.w, feet.h);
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

    for (const npc of this.areaNpcs()) {
      consider('npc', npc, npc.x + 8, npc.y + 8, 24, npc.y - 16, '...');
    }

    for (const prop of this.area.props) {
      const st = s.props[prop.id];
      const cx = prop.tileX * TILE_SIZE + 8;
      const cy = prop.tileY * TILE_SIZE + 8;
      switch (prop.type) {
        case 'well':
          consider('prop', prop, (prop.tileX + 1) * TILE_SIZE, (prop.tileY + 1) * TILE_SIZE, 26, prop.tileY * TILE_SIZE - 4, '...');
          break;
        case 'pedestal':
          if (st.hasSword) consider('prop', prop, cx, cy, 24, cy - 14, '!');
          break;
        case 'chest':
          if (!st.opened) consider('prop', prop, cx, cy, 22, cy - 10, '!');
          break;
        case 'stove':
          consider('prop', prop, cx, cy, 22, cy - 14, st.hasPot ? '!' : '...');
          break;
        case 'beehive':
          if (st?.present) consider('prop', prop, cx, cy, 24, cy - 12, '!');
          break;
        case 'haybale':
          if (st?.present) consider('prop', prop, cx, cy, 24, cy - 10, '!');
          break;
        case 'bucket':
        case 'anvil':
        case 'rock':
        case 'examine':
          consider('prop', prop, cx, cy, 22, cy - 10, '...');
          break;
        default:
          break;
      }
    }

    for (const gi of s.groundItems) {
      if (gi.areaId !== this.area.id) continue;
      consider('ground', gi, gi.x, gi.y - 4, GROUND_ITEM_REACH, gi.y - 20, '!');
    }

    if (this.area.pasture && s.fieldPig.present) {
      const pig = s.fieldPig;
      consider('pig', null, pig.x + 8, pig.y + 8, 24, pig.y - 4, '!');
    }

    const gate = this.area.gate;
    if (gate && !s.gate.destroyed) {
      const gx = (gate.tileX + 1) * TILE_SIZE;
      const gy = gate.tileY * TILE_SIZE + 4;
      consider('gate', null, gx, gy, 28, gy - 14, '!');
    }

    s.nearbyInteractable = best;
  }

  handleActionPress() {
    const s = this.state;
    const near = s.nearbyInteractable;

    // Talking and picking things up win over swinging a weapon.
    switch (near && near.kind) {
      case 'npc': this.talkToNpc(near.ref); return;
      case 'prop': this.useProp(near.ref); return;
      case 'ground': this.useGroundItem(near.ref); return;
      case 'pig':
        this.openPickupChoice('우살이', '귀여운 돼지다. 듣던 대로 엄청 무거워 보인다. 어떻게 할까?', 300,
          '쓰다듬는다', ['우살이가 꿀꿀거리며 손에 코를 비벼댄다.', '따뜻하고 묵직하다. 진짜 묵직하다.'],
          () => this.pickupPig(), () => audio.playPigPickup());
        return;
      default: break;
    }

    switch (s.equipment.weapon) {
      case 'village_pig': this.firePigProjectile(); return;
      case 'iron_sword': this.performSwordSlash(); return;
      case 'iron_pot': this.bangPot(); return;
      case 'dentures': this.performDentureBite(); return;
      case 'beehive': this.swingBeehive(); return;
      case 'haybale': this.swingHaybale(); return;
      case 'normal_hat':
      case 'normal_shoes': this.swingPlainItem(s.equipment.weapon); return;
      default: break;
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

  // The one line shown when something is picked up. Effects and sounds stay;
  // no floating popups, system dialogue or hints on top of it.
  announcePickup(itemId) {
    const name = ITEMS[itemId].name;
    const last = name.charCodeAt(name.length - 1);
    const hasBatchim = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
    this.showToast(`${name}${hasBatchim ? '을' : '를'} 획득했다!`, PALETTE.GOLD, 2.4);
  }

  // Anything you can take asks first: examine it, or take it.
  openPickupChoice(speaker, text, pitch, lookLabel, lookLines, onTake, onLook = null) {
    this.openDialogue(speaker, [text], pitch, null, [
      {
        label: lookLabel,
        onSelect: () => {
          if (onLook) onLook();
          this.openDialogue(speaker, lookLines, pitch);
        },
      },
      { label: '가져간다', onSelect: onTake },
    ]);
  }

  useProp(prop) {
    switch (prop.type) {
      case 'well': this.lookIntoWell(); break;
      case 'pedestal':
        this.openPickupChoice('평범한 검', '제단에 평범한 검이 꽂혀 있다. 어디서나 파는 그 검이다. 어떻게 할까?', 520,
          '살펴본다', ['검날에 비친 얼굴이 평범하다. 용사다운 구석이 하나도 없다.'],
          () => this.pickupSword(prop));
        break;
      case 'chest': this.openChest(prop); break;
      case 'stove':
        if (!this.state.props[prop.id].hasPot) { this.takePot(prop); break; }
        this.openPickupChoice('무쇠 냄비', '부뚜막 위에 무쇠 냄비가 올려져 있다. 보기만 해도 묵직하다. 어떻게 할까?', 520,
          '두드려 본다', ['땡— 하고 맑은 소리가 집 안을 울린다. 꽤 잘 울리는 냄비다.'],
          () => this.takePot(prop), () => audio.playPotClang());
        break;
      case 'beehive':
        this.openPickupChoice('벌집', '나무에 벌집이 매달려 있다. 안에서 윙윙 소리가 난다. 어떻게 할까?', 520,
          '귀 기울인다', ['윙— 소리가 규칙적이다. 건드리면 가만있지 않을 것 같다.'],
          () => this.takeBeehive(prop), () => audio.playBeeBuzz());
        break;
      case 'haybale':
        this.openPickupChoice('건초 더미', '푹신해 보이는 건초 더미다. 어떻게 할까?', 420,
          '눌러 본다', ['푹신하다. 잠깐 누워 있고 싶어진다.'],
          () => this.takeHaybale(prop));
        break;
      case 'bucket':
        this.openDialogue('우물 양동이', ['시원한 우물물이 찰랑거린다. 우살이가 가끔 훔쳐 마신다.'], 420);
        break;
      case 'anvil':
        this.openDialogue('대장간 모루', ['수백 번 두드린 흔적이 남은 묵직한 모루다.'], 280);
        break;
      case 'rock':
        this.openDialogue('바위', ['단단한 마을 바위다. 마왕성 천장에서 떨어지는 돌이랑 닮았다.'], 260);
        break;
      case 'examine': this.openDialogue(prop.speaker, prop.pages, 500); break;
      default: break;
    }
  }

  talkToNpc(npc) {
    const s = this.state;
    const def = getNpcDef(npc.id);
    if (npc.id === 'elder') s.flags.talkedToElder = true;
    // A wandering villager stays put for a moment after being talked to.
    stopWander(npc, 2.5);

    let onClose = null;
    if (npc.id === 'elder' && !s.flags.denturesTaken) {
      onClose = () => this.obtainDentures(npc);
    } else if (npc.id === 'demon_king') {
      s.flags.ruleBreaks = countRuleBreaks(s.equipment);
      // Preload the 3D arena while the player reads the 4th-wall lines so there is
      // zero loading screen after the screen slash.
      this.preloadAct3();
      onClose = () => this.startAct3Break('ending');
    }
    this.openDialogue(def.name, getNpcLines(npc.id, s), def.pitch, onClose);
  }

  lookIntoWell() {
    const head = this.state.equipment.head;
    let reflection = '평범한 용사의 얼굴이 비친다. 생각보다 평범하다.';
    if (head === 'village_pig') {
      reflection = '머리에 돼지를 얹은 용사가 비친다. 돼지가 먼저 눈을 피했다.';
    } else if (head === 'iron_sword') {
      reflection = '정수리에 평범한 검이 꽂힌 용사가 비친다. 의외로 멀쩡해 보인다.';
    } else if (head === 'normal_hat') {
      reflection = '평범한 모자를 쓴 평범한 용사가 비친다. 우물도 할 말이 없어 보인다.';
    } else if (head === 'normal_shoes') {
      reflection = '머리에 신발을 얹은 용사가 비친다. 신발 끈이 귀 옆에서 달랑거린다.';
    } else if (head === 'iron_pot') {
      reflection = '냄비를 뒤집어쓴 무언가가 비친다. 앞이 안 보여서 하마터면 빠질 뻔했다.';
    } else if (head === 'dentures') {
      reflection = '머리 위에서 틀니가 딱딱거리며 웃고 있다. 기묘하다.';
    } else if (head === 'beehive') {
      reflection = '머리에 벌집을 쓴 용사가 비친다. 벌들이 수면에 비친 얼굴도 쏘려 한다!';
    } else if (head === 'haybale') {
      reflection = '머리에 건초 더미를 얹은 모습이 꽤 푹신해 보인다.';
    }
    this.openDialogue('우물', ['깊은 우물이다. 수면을 들여다봤다.', reflection], 300);
  }

  openChest(prop) {
    const s = this.state;
    const st = s.props[prop.id];
    if (st.opened) return;
    st.opened = true;
    s.flags.chestOpened = true;

    const cx = prop.tileX * TILE_SIZE + 8;
    const cy = prop.tileY * TILE_SIZE + 6;
    audio.playItemGet();
    this.spawnParticles(cx, cy, 12, [PALETTE.GOLD, PALETTE.WHITE, PALETTE.ORANGE], 20, 60, 0.4, 2);
    this.spawnFloatingText(cx, cy - 8, '상자를 열었다!', PALETTE.GOLD);
    this.openDialogue('낡은 상자', [
      '상자 안에 꼬깃꼬깃한 쪽지 한 장과 가죽 신발 한 켤레가 들어 있다.',
      '[촌장의 메모] 돌문 봉인은 아주 묵직하고 단단한 것을 세 번 던져 맞히면 풀린다.',
      '추신. 우살이 체중 재보니 백이십 근. 다이어트 시킬 것.',
    ], 460, () => {
      s.inventory.push('normal_shoes');
      audio.playItemGet();
      this.announcePickup('normal_shoes');
    });
  }

  pickupSword(prop) {
    const s = this.state;
    const st = s.props[prop.id];
    if (!st.hasSword) return;
    st.hasSword = false;
    s.flags.swordPickedUp = true;
    s.inventory.push('iron_sword');

    audio.playItemGet();
    const sx = prop.tileX * TILE_SIZE + 8;
    const sy = prop.tileY * TILE_SIZE + 6;
    this.spawnParticles(sx, sy, 14, [PALETTE.GOLD, PALETTE.WHITE, PALETTE.CYAN], 20, 65, 0.45, 2);
    this.announcePickup('iron_sword');
  }

  takePot(prop) {
    const s = this.state;
    const st = s.props[prop.id];
    if (!st.hasPot) {
      this.openDialogue('부뚜막', ['냄비가 있던 자리에 동그란 그을음만 남았다.'], 300);
      return;
    }
    st.hasPot = false;
    s.flags.potTaken = true;
    s.inventory.push('iron_pot');

    const cx = prop.tileX * TILE_SIZE + 8;
    const cy = prop.tileY * TILE_SIZE + 2;
    audio.playPotClang();
    audio.playItemGet();
    this.spawnParticles(cx, cy, 10, [PALETTE.SILVER, PALETTE.WHITE, PALETTE.GOLD], 18, 55, 0.4, 2);
    this.announcePickup('iron_pot');
  }

  obtainDentures(elder) {
    const s = this.state;
    if (s.flags.denturesTaken) return;
    s.flags.denturesTaken = true;
    s.inventory.push('dentures');

    const ex = (elder ? elder.x : s.player.x) + 8;
    const ey = (elder ? elder.y : s.player.y) - 6;
    audio.playBite();
    audio.playItemGet();
    this.triggerHitStop(2);
    this.triggerShake(1.6, 0.1);
    this.spawnParticles(ex, ey, 12, [PALETTE.WHITE, PALETTE.CRIMSON, PALETTE.GOLD], 20, 60, 0.4, 2);
    this.announcePickup('dentures');
  }

  takeBeehive(prop) {
    const s = this.state;
    const st = s.props[prop.id];
    if (!st || !st.present) return;
    st.present = false;
    s.flags.beehiveTaken = true;
    s.inventory.push('beehive');

    const bx = prop.tileX * TILE_SIZE + 8;
    const by = prop.tileY * TILE_SIZE + 6;
    audio.playBeeBuzz();
    audio.playItemGet();
    this.triggerHitStop(2);
    this.triggerShake(1.5, 0.08);
    this.spawnBeeParticles(bx, by, 10);
    this.announcePickup('beehive');
  }

  takeHaybale(prop) {
    const s = this.state;
    const st = s.props[prop.id];
    if (!st || !st.present) return;
    st.present = false;
    s.flags.haybaleTaken = true;
    s.inventory.push('haybale');

    const hx = prop.tileX * TILE_SIZE + 8;
    const hy = prop.tileY * TILE_SIZE + 6;
    audio.playHayCushion();
    audio.playItemGet();
    this.triggerHitStop(2);
    this.spawnParticles(hx, hy, 12, [PALETTE.GOLD, PALETTE.ORANGE, PALETTE.WHITE], 20, 58, 0.4, 2);
    this.announcePickup('haybale');
  }

  // Twisted Rule 2: the living Village Pig can be taken like any item (after the choice prompt).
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
    this.announcePickup('village_pig');
  }

  // Shared melee hit check against collectible props (beehive/haybale) and NPCs (elder dentures, reactions)
  hitEntitiesInBox(hitX, hitY, hitW, hitH, source) {
    const s = this.state;
    for (const sl of s.slimes) {
      if (!slimeAlive(sl)) continue;
      const r = slimeHurtRect(sl);
      if (rectOverlaps(hitX, hitY, hitW, hitH, r.x, r.y, r.w, r.h)) this.hitSlime(sl, source);
    }
    for (const prop of this.area.props) {
      const st = s.props[prop.id];
      if (!st || !st.present) continue;
      const px = prop.tileX * TILE_SIZE;
      const py = prop.tileY * TILE_SIZE;
      if (!rectOverlaps(hitX, hitY, hitW, hitH, px, py, TILE_SIZE, TILE_SIZE)) continue;
      if (prop.type === 'beehive') this.takeBeehive(prop);
      else if (prop.type === 'haybale') this.takeHaybale(prop);
    }

    for (const npc of this.areaNpcs()) {
      const b = npcBody(npc);
      if (!rectOverlaps(hitX, hitY, hitW, hitH, b.x - 2, b.y - 6, b.w + 4, b.h + 8)) continue;
      if (npc.id === 'elder' && !s.flags.denturesTaken) {
        this.obtainDentures(npc);
      } else if (npc.asleep) {
        this.wakeGuard(npc, `${source}_weapon`);
      } else {
        const react = source === 'dentures'
          ? '으악! 깨물렸다!'
          : source === 'beehive'
            ? '으악! 벌!'
            : (PIG_HIT_REACTIONS[npc.id] || '아야!');
        this.spawnFloatingText(npc.x + 8, npc.y - 18, react, PALETTE.WHITE);
        stopWander(npc, 1.5);
      }
    }
  }

  performSwordSlash() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.18;
    p.attackCooldown = ATTACK_COOLDOWN;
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

    this.hitEntitiesInBox(hitX, hitY, hitW, hitH, 'sword');

    // Check Stone Gate — normal iron sword bounces off uselessly!
    const gate = this.area.gate;
    if (gate && !s.gate.destroyed) {
      const gx = gate.tileX * TILE_SIZE;
      const gy = gate.tileY * TILE_SIZE;
      if (rectOverlaps(hitX, hitY, hitW, hitH, gx - 2, gy - 2, 36, 36)) {
        s.flags.swordGateBounce = true;
        audio.playGateClang();
        this.triggerHitStop(3);
        this.triggerShake(2.2, 0.12);
        this.spawnParticles(hitX + 9, hitY + 9, 10, [PALETTE.WHITE, PALETTE.GOLD, PALETTE.CYAN], 35, 85, 0.3, 2);
        this.spawnFloatingText(gx + 16, gy - 8, '팅! 소용없다!', PALETTE.SILVER);
        this.showToast('평범한 검이 튕겨 나갔다! 돌문이 너무 단단하다.', PALETTE.SILVER, 2.2);
      }
    }
  }

  // Dentures as weapon: chomps forward with bite hitbox!
  performDentureBite() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.18;
    p.attackCooldown = ATTACK_COOLDOWN;
    p.attackDir = p.facing;
    audio.playBite();
    this.triggerShake(1.4, 0.08);

    const dir = this.getFacingVector(p.facing);
    const cx = p.x + 8 + dir.x * 14;
    const cy = p.y + 8 + dir.y * 14;
    const hitX = cx - 10;
    const hitY = cy - 10;
    const hitW = 20;
    const hitH = 20;

    this.spawnParticles(cx, cy, 8, [PALETTE.WHITE, PALETTE.CRIMSON, PALETTE.GOLD], 18, 55, 0.28, 2);
    this.spawnFloatingText(cx, cy - 14, '앙!', PALETTE.WHITE);
    this.makeNoise(cx, cy, NOISE_RADIUS.dentures_weapon, 'dentures_weapon');

    // Chomp through bushes in bite range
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

    this.hitEntitiesInBox(hitX, hitY, hitW, hitH, 'dentures');

    const gate = this.area.gate;
    if (gate && !s.gate.destroyed) {
      const gx = gate.tileX * TILE_SIZE;
      const gy = gate.tileY * TILE_SIZE;
      if (rectOverlaps(hitX, hitY, hitW, hitH, gx - 2, gy - 2, 36, 36)) {
        audio.playGateClang();
        this.spawnFloatingText(gx + 16, gy - 8, '앙! 이가 시리다!', PALETTE.WHITE);
        this.showToast('틀니로 돌문을 깨물었다! 치과 가야 할 것 같다.', PALETTE.SILVER, 2.2);
      }
    }
  }

  // Beehive as weapon: unleashes angry bee swarm particles forward!
  swingBeehive() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.18;
    p.attackCooldown = ATTACK_COOLDOWN;
    p.attackDir = p.facing;
    audio.playBeeBuzz();
    this.triggerShake(1.4, 0.09);

    const dir = this.getFacingVector(p.facing);
    const hx = p.x + 8 + dir.x * 14;
    const hy = p.y + 8 + dir.y * 14;
    this.spawnBeeParticles(hx, hy, 14, dir.x, dir.y);
    this.spawnFloatingText(hx, hy - 14, '윙윙!', PALETTE.GOLD);
    this.makeNoise(hx, hy, NOISE_RADIUS.beehive_weapon, 'beehive_weapon');
    this.hitEntitiesInBox(hx - 12, hy - 12, 24, 24, 'beehive');

    const gate = this.area.gate;
    if (gate && !s.gate.destroyed) {
      const gx = gate.tileX * TILE_SIZE;
      const gy = gate.tileY * TILE_SIZE;
      if (rectOverlaps(hx - 10, hy - 10, 20, 20, gx - 2, gy - 2, 36, 36)) {
        this.showToast('돌문엔 벌침이 안 통한다! 윙윙...', PALETTE.GOLD, 2.0);
      }
    }
  }

  // Haybale as weapon: fluffy straw burst!
  swingHaybale() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.16;
    p.attackCooldown = ATTACK_COOLDOWN;
    p.attackDir = p.facing;
    audio.playHayCushion();

    const dir = this.getFacingVector(p.facing);
    const hx = p.x + 8 + dir.x * 13;
    const hy = p.y + 8 + dir.y * 13;
    this.spawnParticles(hx, hy, 10, [PALETTE.GOLD, PALETTE.ORANGE, PALETTE.WHITE], 20, 62, 0.35, 2);
    this.spawnFloatingText(hx, hy - 14, '푹신!', PALETTE.GOLD);
    this.makeNoise(hx, hy, NOISE_RADIUS.haybale_weapon, 'haybale_weapon');
    this.hitEntitiesInBox(hx - 10, hy - 10, 20, 20, 'haybale');
  }

  // The plain hat or shoes as a weapon: a limp swat. Hits like anything
  // else (NPCs flinch), damages nothing.
  swingPlainItem(itemId) {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.16;
    p.attackCooldown = ATTACK_COOLDOWN;
    p.attackDir = p.facing;
    audio.playSwordSwing();

    const dir = this.getFacingVector(p.facing);
    const hx = p.x + 8 + dir.x * 12;
    const hy = p.y + 8 + dir.y * 12;
    this.spawnParticles(hx, hy, 4, [PALETTE.SILVER, PALETTE.WHITE], 15, 40, 0.2, 1);
    this.spawnFloatingText(hx, hy - 12, '휙', PALETTE.SILVER);
    this.hitEntitiesInBox(hx - 9, hy - 9, 18, 18, itemId);

    const gate = this.area.gate;
    if (gate && !s.gate.destroyed) {
      const gx = gate.tileX * TILE_SIZE;
      const gy = gate.tileY * TILE_SIZE;
      if (rectOverlaps(hx - 8, hy - 8, 16, 16, gx - 2, gy - 2, 36, 36)) {
        this.showToast(`${ITEMS[itemId].name}로 돌문을 쳤다. 아무 일도 없었다.`, PALETTE.SILVER, 2.2);
      }
    }
  }

  // ------------------------------------------------------- ground items

  useGroundItem(gi) {
    if (gi.seeded && gi.itemId === 'normal_hat') {
      this.openPickupChoice('평범한 모자', '대장간 벤치 옆에 갈색 모자가 떨어져 있다. 아무리 봐도 평범하다. 어떻게 할까?', 440,
        '살펴본다', ['안쪽에 "평범"이라고 수가 놓여 있다. 정직한 모자다.'],
        () => this.pickupGroundItem(gi));
      return;
    }
    this.pickupGroundItem(gi);
  }

  pickupGroundItem(gi) {
    const s = this.state;
    const idx = s.groundItems.indexOf(gi);
    if (idx === -1) return;
    s.groundItems.splice(idx, 1);
    s.inventory.push(gi.itemId);
    if (gi.itemId === 'village_pig') audio.playPigPickup();
    else audio.playItemGet();
    this.spawnParticles(gi.x, gi.y - 6, 10, [PALETTE.GOLD, PALETTE.WHITE, PALETTE.CYAN], 18, 50, 0.35, 2);
    this.announcePickup(gi.itemId);
  }

  // Finds where a dropped item lands: right in front of the player if that's
  // free, otherwise the nearest open ground around that spot that doesn't
  // touch another dropped item and can be reached without crossing a wall.
  findDropSpot() {
    const s = this.state;
    const p = s.player;
    const dir = this.getFacingVector(p.facing);
    const ox = p.x + 8;
    const oy = p.y + 12;
    const fx = ox + dir.x * 16;
    const fy = oy + dir.y * 14;
    const others = s.groundItems.filter((g) => g.areaId === this.area.id);

    const blockedAt = (x, y) => collidesWorld(this.map, s, x - 5, y - 6, 10, 7, { ignoreEntities: true });
    const free = (x, y) => {
      if (blockedAt(x, y)) return false;
      const tile = getTile(this.map, Math.floor(x / TILE_SIZE), Math.floor((y - 2) / TILE_SIZE));
      if (DROP_FORBIDDEN_TILES.has(tile)) return false;
      for (const door of this.getDoors()) {
        const t = door.trigger;
        if (rectOverlaps(x - 6, y - 8, 12, 10, t.x, t.y, t.w, t.h)) return false;
      }
      if (others.some((g) => Math.hypot(g.x - x, g.y - y) < GROUND_ITEM_SPACING)) return false;
      // Line of sight from the player's feet: no dropping through a wall.
      const steps = Math.ceil(Math.hypot(x - ox, y - oy) / 3);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        if (collidesWorld(this.map, s, ox + (x - ox) * t - 1, oy + (y - oy) * t - 1, 2, 2, { ignoreEntities: true })) return false;
      }
      return true;
    };

    const candidates = [];
    const step = 4;
    for (let dy = -GROUND_ITEM_SEARCH; dy <= GROUND_ITEM_SEARCH; dy += step) {
      for (let dx = -GROUND_ITEM_SEARCH; dx <= GROUND_ITEM_SEARCH; dx += step) {
        const d = Math.hypot(dx, dy);
        if (d > GROUND_ITEM_SEARCH) continue;
        // Prefer spots on the player's front side when two are equally close,
        // and never right under their feet.
        const cx = fx + dx;
        const cy = fy + dy;
        const back = (cx - ox) * dir.x + (cy - oy) * dir.y < 0 ? 6 : 0;
        const under = Math.hypot(cx - ox, cy - oy) < 10 ? 20 : 0;
        candidates.push({ x: cx, y: cy, score: d + back + under });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    for (const c of candidates) {
      if (free(c.x, c.y)) return { x: Math.round(c.x), y: Math.round(c.y) };
    }
    return { x: Math.round(ox), y: Math.round(oy) };
  }

  // Throws an item out of the bag (or off a slot) onto the ground in front.
  dropItem(itemId, fromSlot = null) {
    const s = this.state;
    if (!itemId) return false;
    if (fromSlot) {
      if (s.equipment[fromSlot] !== itemId) return false;
      s.equipment[fromSlot] = null;
    } else {
      const idx = s.inventory.indexOf(itemId);
      if (idx === -1) return false;
      s.inventory.splice(idx, 1);
    }
    const spot = this.findDropSpot();
    s.nextGroundUid = (s.nextGroundUid || 100) + 1;
    s.groundItems.push({
      uid: s.nextGroundUid,
      itemId,
      areaId: this.area.id,
      x: spot.x,
      y: spot.y,
      dropAt: s.elapsed,
      fromX: s.player.x + 8,
      fromY: s.player.y + 4,
      seeded: false,
    });

    const ui = s.ui;
    ui.selectedItemId = null;
    ui.drag = null;
    ui.invIndex = Math.min(ui.invIndex, Math.max(0, s.inventory.length - 1));
    if (s.inventory.length === 0) ui.focusArea = 'slots';
    const name = ITEMS[itemId].name;
    const last = name.charCodeAt(name.length - 1);
    const batchim = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
    ui.statusMsg = `${name}${batchim ? "을" : "를"} 버렸다.`;
    ui.statusTimer = 2.4;
    if (itemId === 'village_pig') audio.playPigBounce();
    else audio.playUnequip();
    return true;
  }

  // The item the drop button acts on: the one picked up, else whatever the
  // cursor is on (a bag row or a worn slot).
  dropTarget() {
    const s = this.state;
    const ui = s.ui;
    if (ui.selectedItemId && s.inventory.includes(ui.selectedItemId)) return { itemId: ui.selectedItemId, slot: null };
    if (ui.focusArea === 'slots') {
      const slotId = EQUIP_SLOTS[ui.slotIndex].id;
      if (s.equipment[slotId]) return { itemId: s.equipment[slotId], slot: slotId };
      return null;
    }
    const itemId = s.inventory[ui.invIndex];
    return itemId ? { itemId, slot: null } : null;
  }

  dropFocusedItem() {
    const target = this.dropTarget();
    if (!target) {
      this.state.ui.statusMsg = '버릴 아이템을 먼저 고르세요.';
      this.state.ui.statusTimer = 2.0;
      audio.playUiMove();
      return false;
    }
    return this.dropItem(target.itemId, target.slot);
  }

  // The pot as a weapon: a dull 1-damage bonk, and loud enough to stun
  // every slime close by.
  bangPot() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.16;
    p.attackCooldown = ATTACK_COOLDOWN;
    p.attackDir = p.facing;
    s.flags.potBanged = true;
    audio.playPotClang();
    this.triggerShake(1.6, 0.1);

    const dir = this.getFacingVector(p.facing);
    const hx = p.x + 8 + dir.x * 12;
    const hy = p.y + 8 + dir.y * 12;
    this.spawnParticles(hx, hy, 6, [PALETTE.WHITE, PALETTE.SILVER, PALETTE.GOLD], 20, 60, 0.25, 1);
    this.spawnFloatingText(hx, hy - 12, '깡!', PALETTE.SILVER);
    this.makeNoise(p.x + 8, p.y + 8, NOISE_RADIUS.pot_weapon, 'pot_weapon');
    this.hitEntitiesInBox(hx - 9, hy - 9, 18, 18, 'pot');
    this.stunSlimesNear(p.x + 8, p.y + 10, 44, 1.1, '띵...');

    const gate = this.area.gate;
    if (gate && !s.gate.destroyed) {
      const gx = gate.tileX * TILE_SIZE;
      const gy = gate.tileY * TILE_SIZE;
      if (rectOverlaps(hx - 8, hy - 8, 16, 16, gx - 2, gy - 2, 36, 36)) {
        this.showToast('돌문은 꿈쩍도 안 한다. 귀만 멍멍하다.', PALETTE.SILVER, 2.2);
      }
    }
  }

  // Option A: Firing spinning Village Pig projectile (stays in weapon slot, crisp cooldown)
  firePigProjectile() {
    const s = this.state;
    const p = s.player;
    if (p.attackCooldown > 0) return;

    p.attackTimer = 0.14;
    p.attackCooldown = ATTACK_COOLDOWN;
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
    this.spawnFloatingText(p.x + 8, p.y - 16, '끅!', PALETTE.ORANGE);
  }

  bounceProjectile(proj, x, y, label) {
    audio.playPigBounce();
    this.triggerHitStop(2);
    this.triggerShake(1.8, 0.1);
    this.spawnParticles(x + 8, y + 8, 8, [PALETTE.WHITE, PALETTE.GOLD, PALETTE.ORANGE], 22, 62, 0.3, 2);
    if (label) this.spawnFloatingText(x + 8, y - 6, label, PALETTE.GOLD);
    proj.bounced = true;
    proj.bounceLife = 0.28;
    proj.vx = -proj.vx * 0.45 + (Math.random() - 0.5) * 40;
    proj.vy = -70;
    this.makeNoise(x + 8, y + 8, NOISE_RADIUS.pig_projectile, 'pig_projectile');
  }

  updateProjectiles(dt) {
    const s = this.state;
    const npcs = this.areaNpcs();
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

      // Hit collectible props (beehive / haybale) in path!
      let hitCollectible = false;
      for (const prop of this.area.props) {
        const st = s.props[prop.id];
        if (!st || !st.present) continue;
        if (prop.type !== 'beehive' && prop.type !== 'haybale') continue;
        const px = prop.tileX * TILE_SIZE;
        const py = prop.tileY * TILE_SIZE;
        if (rectOverlaps(nextX + 2, nextY + 2, 12, 12, px, py, TILE_SIZE, TILE_SIZE)) {
          if (prop.type === 'beehive') this.takeBeehive(prop);
          else if (prop.type === 'haybale') this.takeHaybale(prop);
          this.bounceProjectile(proj, nextX, nextY, '탱!');
          hitCollectible = true;
          break;
        }
      }
      if (hitCollectible) continue;

      // Check Stone Gate impact!
      const gate = this.area.gate;
      if (gate && !s.gate.destroyed) {
        const gx = gate.tileX * TILE_SIZE;
        const gy = gate.tileY * TILE_SIZE;
        if (rectOverlaps(nextX + 2, nextY + 2, 12, 12, gx, gy, 32, 32)) {
          this.hitStoneGate(proj);
          continue;
        }
      }

      // Slimes take a pig to the face.
      const hitSlime = s.slimes.find((sl) => {
        if (!slimeAlive(sl)) return false;
        const r = slimeHurtRect(sl);
        return rectOverlaps(nextX + 3, nextY + 3, 10, 10, r.x, r.y, r.w, r.h);
      });
      if (hitSlime) {
        this.bounceProjectile(proj, nextX, nextY, '꿀꿀!');
        this.hitSlime(hitSlime, 'pig');
        continue;
      }

      // Villagers (and worse) get bonked by flying pigs.
      const hitNpc = npcs.find((n) => {
        const b = npcBody(n);
        return rectOverlaps(nextX + 3, nextY + 3, 10, 10, b.x, b.y - 4, b.w, b.h + 4);
      });
      if (hitNpc) {
        const wasAsleep = hitNpc.asleep;
        this.bounceProjectile(proj, nextX, nextY, '탱!');
        if (hitNpc.id === 'elder' && !s.flags.denturesTaken) {
          this.obtainDentures(hitNpc);
        } else if (!wasAsleep) {
          this.spawnFloatingText(hitNpc.x + 8, hitNpc.y - 18, PIG_HIT_REACTIONS[hitNpc.id] || '아야!', PALETTE.WHITE);
          stopWander(hitNpc, 1.5);
        }
        continue;
      }

      // Check walls / trees / house / fences
      if (collidesWorld(this.map, s, nextX + 3, nextY + 3, 10, 10, { ignoreBushes: true, ignoreWater: true, ignoreEntities: true })) {
        this.bounceProjectile(proj, nextX, nextY, '탱!');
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

    const gx = this.area.gate.tileX * TILE_SIZE + 16;
    const gy = this.area.gate.tileY * TILE_SIZE + 12;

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
    const portal = this.area.portal;
    if (!portal || !s.gate.destroyed || this.fade) return;
    const p = s.player;
    const portalX = portal.tileX * TILE_SIZE + 2;
    const portalY = portal.tileY * TILE_SIZE + 2;
    if (!rectOverlaps(p.x + 3, p.y + 6, 10, 9, portalX, portalY, 28, 12)) return;
    if (portal.to) {
      // Return trip: a plain fade, the glitch is reserved for breaking into the castle.
      audio.playPortalEnter();
      this.triggerShake(2, 0.15);
      this.enterArea(portal.to, portal.spawn, true);
      return;
    }
    {
      audio.playPortalEnter();
      s.scene = 'glitch';
      s.glitchTimer = 0;
      this.triggerShake(4, 0.3);
    }
  }

  // ------------------------------------------------------- slime corridor

  slimeFightActive() {
    const s = this.state;
    return !s.flags.slimeBattleDone && s.slimes.some(slimeAlive);
  }

  updateSlimeBattle(dt) {
    const s = this.state;
    const zone = this.area.battleZone;
    if (!zone || s.flags.slimeBattleDone) return;
    const p = s.player;
    const fx = p.x + 8;
    const fy = p.y + 14;

    if (s.slimes.length === 0) {
      const t = zone.trigger;
      if (fx >= t.x && fx < t.x + t.w && fy >= t.y && fy < t.y + t.h) this.startSlimeEncounter(zone);
      return;
    }

    for (const sl of s.slimes) {
      if (updateSlime(this, sl, dt, zone.arena, s.slimes)) this.slimeHitsPlayer(sl);
      if (this.fade) return; // knocked out
    }

    if (s.slimes.every((sl) => !slimeAlive(sl) && sl.deadT >= DEAD_TOTAL)) {
      this.endSlimeBattle('won');
    }
  }

  startSlimeEncounter(zone) {
    const s = this.state;
    s.slimes = createSlimes(zone);
    s.encounter = { t: 0 };
    s.toast = null;
    s.player.moving = false;
    s.player.animTimer = 0;
    audio.playEncounter();
    this.triggerShake(2, 0.2);
  }

  beginSlimeFight() {
    const s = this.state;
    s.encounter = null;
    for (const sl of s.slimes) {
      setSlimeState(sl, 'chase');
      this.spawnFloatingText(sl.x, sl.y - 26, '!', PALETTE.CRIMSON);
    }
    this.showToast('슬라임 3마리! 북쪽 창살은 전부 잡아야 열린다.', PALETTE.GOLD, 3.0);
    const eq = s.equipment;
    if (!eq.weapon) {
      this.hintOnce('slime_no_weapon', '[무기] 슬롯이 비었다! 가방에서 뭐라도 쥐어보자.', PALETTE.CRIMSON, 3.0);
    } else if (eq.boots === 'village_pig') {
      this.hintOnce('slime_pig_boots', '우살이 신발이 들썩인다. 이 발이면 몸통박치기쯤은 피할 수 있다!', PALETTE.LIME, 3.0);
    }
  }

  onSlimeWindup() {
    audio.playSlimeWindup();
  }

  onSlimeLunge() {
    audio.playSlimeLunge();
  }

  hitSlime(sl, source) {
    const s = this.state;
    const p = s.player;
    const px = p.x + 8;
    const py = p.y + 12;
    const top = sl.y - 24 - sl.z;

    // The plain set bounces off: no damage, the slime barely notices.
    if (NORMAL_SLIME_LOG[source]) {
      sl.shake = 0.12;
      audio.playGateClang();
      this.triggerShake(0.8, 0.05);
      this.spawnParticles(sl.x, sl.y - 10, 5, [PALETTE.WHITE, PALETTE.SILVER], 20, 50, 0.2, 1);
      this.spawnFloatingText(sl.x, top, '팅! 0', PALETTE.SILVER);
      knockSlime(sl, px, py, 30);
      this.showToast(NORMAL_SLIME_LOG[source], PALETTE.SILVER, 2.0);
      return;
    }

    sl.hp -= 1;
    sl.flash = 0.16;
    sl.shake = 0.26;
    audio.playSlimeHit();
    this.triggerHitStop(2);
    this.triggerShake(1.4, 0.08);
    this.spawnParticles(sl.x, sl.y - 8, 8, [PALETTE.LIME, PALETTE.GREEN, PALETTE.WHITE], 20, 60, 0.3, 2);
    // Hay hits and shoves hard; everything else knocks back a little.
    knockSlime(sl, px, py, source === 'haybale' ? 160 : 95);

    if (sl.hp <= 0) {
      this.killSlime(sl);
      return;
    }

    setSlimeState(sl, 'hurt');
    if (source === 'dentures') {
      // Panic: it was bitten by a set of teeth with nobody attached.
      setSlimeState(sl, 'panic');
      sl.panicT = 1.4;
      const lines = ['히익! 이빨!', '물었어?!', '틀니 무서워!'];
      this.spawnFloatingText(sl.x, top, lines[s.flags.slimesDefeated % lines.length], PALETTE.WHITE);
      this.hintOnce('slime_dentures', '틀니에 물린 슬라임이 겁에 질려 도망친다!', PALETTE.LIME, 2.4);
    } else if (source === 'beehive') {
      this.spawnBeeParticles(sl.x, sl.y - 12, 10);
      this.spawnFloatingText(sl.x, top, '윙윙!', PALETTE.GOLD);
    } else if (source === 'haybale') {
      this.spawnFloatingText(sl.x, top, '-1 밀려남', PALETTE.GOLD);
    } else if (source === 'pig') {
      if (Math.random() < PIG_STUN_CHANCE) {
        setSlimeState(sl, 'stun');
        sl.stunT = 1.6;
        this.spawnFloatingText(sl.x, top, '꿀꿀?!', PALETTE.ORANGE);
        this.hintOnce('slime_pig_stun', '꿀꿀! 날아온 돼지에 슬라임이 얼어붙었다.', PALETTE.LIME, 2.4);
      } else {
        this.spawnFloatingText(sl.x, top, '-1', PALETTE.WHITE);
      }
    } else {
      this.spawnFloatingText(sl.x, top, '-1', PALETTE.WHITE);
    }
  }

  killSlime(sl) {
    const s = this.state;
    setSlimeState(sl, 'dead');
    sl.deadT = 0;
    sl.z = 0;
    s.flags.slimesDefeated++;
    audio.playSlimeDie();
    this.spawnParticles(sl.x, sl.y - 6, 12, [PALETTE.LIME, PALETTE.GREEN, PALETTE.TEAL], 15, 50, 0.45, 2);
    this.spawnFloatingText(sl.x, sl.y - 24, '스르륵...', PALETTE.LIME);
  }

  stunSlimesNear(x, y, radius, time, label) {
    let n = 0;
    for (const sl of this.state.slimes) {
      if (!slimeAlive(sl)) continue;
      if (Math.hypot(sl.x - x, sl.y - y) > radius) continue;
      setSlimeState(sl, 'stun');
      sl.stunT = time;
      this.spawnFloatingText(sl.x, sl.y - 24, label, PALETTE.SILVER);
      n++;
    }
    if (n > 0) this.hintOnce('slime_pot_weapon', '냄비 소리에 슬라임이 멍해졌다!', PALETTE.SILVER, 2.4);
    return n;
  }

  slimeHitsPlayer(sl) {
    const s = this.state;
    const p = s.player;
    if (p.invulnTimer > 0 || this.fade) return;
    const head = s.equipment.head;
    const boots = s.equipment.boots;
    const hx = p.x + 8;
    const hy = p.y - 10;

    // Pot helmet + standing your ground = guard. Nothing gets through.
    if (head === 'iron_pot' && !p.moving) {
      p.invulnTimer = 0.4;
      audio.playPotClang();
      this.triggerShake(1.4, 0.08);
      this.spawnParticles(hx, hy, 6, [PALETTE.WHITE, PALETTE.SILVER, PALETTE.GOLD], 20, 60, 0.25, 1);
      this.spawnFloatingText(hx, hy - 6, '깡! 0', PALETTE.SILVER);
      knockSlime(sl, hx, p.y + 12, 110);
      this.hintOnce('slime_pot_guard', '냄비 투구 방어! 가만히 서 있으면 몸통박치기가 안 통한다.', PALETTE.LIME, 2.8);
      return;
    }

    let dmg = SLIME_DAMAGE;
    if (boots === 'haybale') {
      dmg = SLIME_DAMAGE / 2;
      this.hintOnce('slime_hay_boots', '건초 신발이 충격을 흡수했다! 데미지 절반.', PALETTE.LIME, 2.4);
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = SLIME_HIT_INVULN;
    p.hurtTimer = 0.4;
    audio.playHurt();
    this.triggerHitStop(2);
    this.triggerShake(2.4, 0.14);
    this.spawnFloatingText(hx, hy - 6, `-${dmg}`, PALETTE.CRIMSON);
    this.pushPlayerFrom(sl.x, sl.y, 10);
    knockSlime(sl, hx, p.y + 12, 60);

    if (p.hp <= 0) this.slimeKnockout();
  }

  pushPlayerFrom(fromX, fromY, dist) {
    const s = this.state;
    const p = s.player;
    const dx = p.x + 8 - fromX;
    const dy = p.y + 14 - fromY;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const b = PLAYER_BOX;
    for (let i = 0; i < dist; i++) {
      const nx = p.x + ux;
      const ny = p.y + uy;
      if (collidesWorld(this.map, s, nx + b.x, ny + b.y, b.w, b.h)) break;
      p.x = nx;
      p.y = ny;
    }
  }

  slimeKnockout() {
    const s = this.state;
    const p = s.player;
    s.flags.slimeKnockouts++;
    p.invulnTimer = 2;
    audio.playKnockout();
    this.triggerShake(3, 0.25);
    this.spawnFloatingText(p.x + 8, p.y - 20, '털썩...', PALETTE.CRIMSON);
    this.showToast(
      s.flags.slimeKnockouts === 1
        ? '슬라임한테 당했다... 입구에서 정신을 차렸다.'
        : '냄비 투구는 가만히 서 있으면 방어. 건초 신발은 데미지 절반.',
      PALETTE.CRIMSON,
      3.2
    );
    const entry = this.area.entry;
    this.startFade(() => {
      p.hp = p.maxHp;
      this.arriveInArea('castle', entry, false);
    }, 0.45);
  }

  endSlimeBattle(result) {
    const s = this.state;
    s.flags.slimeBattleDone = true;
    s.flags.slimeBattleResult = result;
    audio.playVictory();
    audio.playGateClang();
    this.triggerShake(1.6, 0.12);
    const seal = this.area.battleZone.seal;
    for (let tx = seal.fromX; tx <= seal.toX; tx++) {
      this.spawnParticles(tx * TILE_SIZE + 8, seal.row * TILE_SIZE + 8, 4, [PALETTE.SILVER, PALETTE.WHITE, PALETTE.SLATE], 15, 45, 0.35, 1);
    }
    this.showToast('슬라임을 전부 해치웠다! 창살이 올라갔다!', PALETTE.LIME, 2.8);
    s.slimes = [];
  }

  // ------------------------------------------------------------- act 2

  arriveInCastle() {
    const s = this.state;
    s.scene = 'playing';
    s.flags.act = 2;
    this.arriveInArea('castle', getArea('castle').entry, true);
    // Glitch cuts to black, then the castle fades in.
    this.fade = { phase: 'in', t: 0, duration: 0.5, onMidpoint: null };
    s.fadeLevel = 1;
  }

  // Shortcut start from the build's end screen (src/vn/ cut-off): a fresh run, no save, dropped
  // straight into the village or the castle. The castle start carries the whole Act 1 haul in the
  // bag (nothing equipped) so the Act 2 rooms can still be solved.
  warpStart(where) {
    this.clearSave();
    this.reset();
    const s = this.state;
    if (where === 'castle') {
      s.inventory = ['iron_sword', 'village_pig', 'iron_pot', 'dentures', 'beehive', 'normal_hat', 'normal_shoes', 'haybale'];
      s.groundItems = s.groundItems.filter((g) => g.itemId !== 'normal_hat');
      this.arriveInCastle();
      this.showToast('마왕성에서 시작! 가방(I / B)에서 장비를 골라 입자.', PALETTE.GOLD, 3.0);
      return true;
    }
    if (where === 'village') {
      s.scene = 'playing';
      this.updateCamera(1);
      this.showToast('마을에서 새로 시작! 촌장에게 말을 걸어보자.', PALETTE.GOLD, 2.8);
      return true;
    }
    return false;
  }

  // Preloads src/boss3d/ hidden behind the 2D canvas so the slash cuts straight
  // into the live 3D arena with zero loading screen.
  preloadAct3() {
    if (this._act3Promise) return this._act3Promise;
    const s = this.state;
    this._act3Api = null;
    this._act3Promise = import('./boss3d/index.js')
      .then((m) => m.startBoss3D({ entry: 'game', deferReveal: true, gameState: getExportableGameState(s) }))
      .then((api) => {
        this._act3Api = api;
        return api;
      })
      .catch((e) => {
        this._act3Promise = null;
        this._act3Api = null;
        document.getElementById('boss3d')?.remove();
        throw e;
      });
    return this._act3Promise;
  }

  _beginSlashGlitch() {
    const s = this.state;
    s.act3Preparing = false;
    s.scene = 'act3_glitch';
    s.act3GlitchTimer = 0;
    s.act3GlitchDuration = 1.45;
    audio.playPortalEnter();
    this.triggerShake(5, 0.45);
  }

  // Wait silently (keeping the 2D scene visible) until the 3D arena is compiled,
  // then fire the screen slash straight into the live 3D cutscene.
  startAct3Break(fallbackScene = 'ending') {
    const s = this.state;
    if (fallbackScene !== 'title') {
      s.flags.act2Cleared = true;
      this.saveGame();
    }
    this._act3Fallback = fallbackScene;
    if (this._act3Api) {
      this._beginSlashGlitch();
      return;
    }
    s.act3Preparing = true;
    if (fallbackScene !== 'title') s.scene = 'act3_prep';
    this.preloadAct3()
      .then(() => {
        if (s.scene === 'act3_prep' || (s.scene === 'title' && s.act3Preparing)) {
          this._beginSlashGlitch();
        }
      })
      .catch((e) => {
        console.error('[act3] could not preload', e);
        s.act3Preparing = false;
        s.scene = fallbackScene;
        this.showToast('3D를 열 수 없어. 다시하기로 돌아가', PALETTE.CYAN, 2.5);
      });
  }

  revealAct3() {
    const s = this.state;
    const api = this._act3Api;
    if (!api || typeof api.reveal !== 'function') {
      this.launchAct3();
      return;
    }
    s.scene = 'act3';
    api.reveal(getExportableGameState(s));
  }

  // TEMPORARY shortcut: standing in the throne room (castle rows 1-8), a HUD button / C key
  // jumps straight into the road-crossing scene (src/crossy/). Remove with the button in
  // ui.js renderHud and the tap/key hooks in main.js.
  inThroneRoom() {
    const s = this.state;
    return s.scene === 'playing' && s.areaId === 'castle' && s.player.y < 9 * 16 && !s.dialogue && !s.inventoryOpen && !this.fade;
  }

  launchCrossyShortcut() {
    const s = this.state;
    if (!this.inThroneRoom()) return;
    s.scene = 'act3';
    audio.playPortalEnter();
    import('./crossy/index.js')
      .then((m) => m.startCrossy({ entry: 'game', gameState: getExportableGameState(s) }))
      .catch((e) => {
        console.error('[crossy] could not start from the throne room', e);
        document.getElementById('crossy')?.remove();
        const cv = document.getElementById('game');
        if (cv) cv.style.display = '';
        document.body.style.background = '';
        s.scene = 'playing';
        this.showToast('길건너 모드를 열 수 없어', PALETTE.CYAN, 2.5);
      });
  }

  // Act 3 is a separate WebGL overlay (src/boss3d/). It hides #game, so the 2D scene parks on
  // 'act3' (update and render stop) and comes back if WebGL/CDN is unavailable.
  launchAct3() {
    const s = this.state;
    const prevScene = s.scene;
    if (prevScene !== 'ending' && prevScene !== 'act3_glitch' && prevScene !== 'title') return;
    const fallbackScene = prevScene === 'title' ? 'title' : this._act3Fallback || 'ending';
    if (prevScene === 'ending') {
      this.startAct3Break('ending');
      return;
    }
    s.scene = 'act3';
    import('./boss3d/index.js')
      .then((m) => m.startBoss3D({ entry: 'game', autoIntro: true, gameState: getExportableGameState(s) }))
      .catch((e) => {
        console.error('[act3] could not start, back to the terminal', e);
        document.getElementById('boss3d')?.remove();
        const cv = document.getElementById('game');
        if (cv) cv.style.display = '';
        document.body.style.background = '';
        s.scene = fallbackScene;
        this.showToast('3D를 열 수 없어. 다시하기로 돌아가', PALETTE.CYAN, 2.5);
      });
  }

  finishAct2() {
    const s = this.state;
    s.flags.act2Cleared = true;
    audio.playPortalEnter();
    this.startFade(() => {
      s.scene = 'ending';
    }, 0.6);
  }

  // Anything loud near the sleeping guard wakes him up.
  makeNoise(x, y, radius, cause) {
    const guard = this.areaNpcs().find((n) => n.asleep);
    if (!guard) return;
    const d = Math.hypot(guard.x + 8 - x, guard.y + 8 - y);
    if (d <= radius) this.wakeGuard(guard, cause);
  }

  wakeGuard(guard, cause) {
    const s = this.state;
    const def = getNpcDef(guard.id);
    guard.asleep = false;
    s.flags.guardWokenBy = cause;
    s.player.moving = false;
    audio.playGuardWake();
    this.triggerShake(2, 0.15);
    this.spawnFloatingText(guard.x + 8, guard.y - 6, '!?', PALETTE.CRIMSON);
    this.openDialogue(def.name, getGuardWakeLines(cause), def.pitch, () => this.guardRunsOff(guard));
  }

  guardRunsOff(guard) {
    const def = getNpcDef(guard.id);
    const smoke = [PALETTE.WHITE, PALETTE.SILVER, PALETTE.SLATE];
    this.spawnParticles(guard.x + 8, guard.y + 10, 14, smoke, 15, 55, 0.5, 2);
    guard.x = def.retreat.tileX * TILE_SIZE;
    guard.y = def.retreat.tileY * TILE_SIZE + 4;
    audio.playPoof();
    this.showToast('경비병이 알현실 쪽으로 달아났다. 길이 열렸다!', PALETTE.LIME, 2.6);
  }

  updateRocks(dt) {
    const s = this.state;
    const zone = this.area.rockZone;

    for (let i = s.rocks.length - 1; i >= 0; i--) {
      const r = s.rocks[i];
      r.t += dt;
      if (r.t >= r.duration) {
        s.rocks.splice(i, 1);
        this.landRock(r);
        if (this.fade) return; // bonked: the respawn fade has started
      }
    }

    if (!zone) return;
    const p = s.player;
    const fx = p.x + 8;
    const fy = p.y + 11;
    const inside = fx >= zone.x && fx < zone.x + zone.w && fy >= zone.y && fy < zone.y + zone.h;
    if (!inside) {
      s.rockSpawnTimer = ROCK_GRACE;
      return;
    }

    s.rockSpawnTimer -= dt;
    if (s.rockSpawnTimer > 0) return;
    s.rockSpawnTimer = ROCK_INTERVAL;

    // Aim where the player will be if they keep walking, plus one on top of
    // them for standing still, plus random cover so there's no safe lane.
    const lead = p.moving ? this.getFacingVector(p.facing) : { x: 0, y: 0 };
    const reach = PLAYER_SPEED * ROCK_FALL_TIME;
    this.dropRock(fx + lead.x * reach, fy + lead.y * reach, zone);
    this.dropRock(fx + (Math.random() - 0.5) * 28, fy + (Math.random() - 0.5) * 20, zone, true);
    for (let i = 0; i < ROCK_RANDOM_PER_VOLLEY; i++) {
      this.dropRock(zone.x + 8 + Math.random() * (zone.w - 16), zone.y + 8 + Math.random() * (zone.h - 16), zone, true);
    }
  }

  dropRock(x, y, zone, quiet = false) {
    const jx = (Math.random() - 0.5) * 10;
    const jy = (Math.random() - 0.5) * 8;
    this.state.rocks.push({
      x: Math.max(zone.x + 6, Math.min(zone.x + zone.w - 6, x + jx)),
      y: Math.max(zone.y + 6, Math.min(zone.y + zone.h - 4, y + jy)),
      t: 0,
      duration: ROCK_FALL_TIME,
    });
    // One whistle per volley; four at once is just noise.
    if (!quiet) audio.playRockFall();
  }

  landRock(r) {
    const p = this.state.player;
    const dx = p.x + 8 - r.x;
    const dy = p.y + 11 - r.y;
    if (Math.abs(dx) < ROCK_HIT_HALF_W && Math.abs(dy) < ROCK_HIT_HALF_H && p.invulnTimer <= 0) {
      this.rockHitsPlayer(r);
      return;
    }
    audio.playRockImpact();
    this.triggerShake(1.0, 0.06);
    this.spawnParticles(r.x, r.y, 8, [PALETTE.SLATE, PALETTE.SILVER, PALETTE.DARK_SLATE], 20, 60, 0.35, 2);
  }

  rockHitsPlayer(r) {
    const s = this.state;
    const p = s.player;
    const head = s.equipment.head;
    const boots = s.equipment.boots;
    const hx = p.x + 8;
    const hy = p.y - 12;

    // Only the head slot counts here: anything worn up there stops the rock,
    // unless it's from the plain set, which is as good as a bare head.
    if (head && !isNormalItem(head)) {
      s.flags.rockBlockedBy = head;
      p.invulnTimer = 0.35;
      this.triggerHitStop(1);
      this.triggerShake(1.6, 0.08);
      this.spawnParticles(hx, hy, 10, [PALETTE.SLATE, PALETTE.SILVER, PALETTE.WHITE], 25, 75, 0.35, 2);
      if (head === 'iron_pot') {
        audio.playPotClang();
        this.spawnFloatingText(hx, hy - 8, '깡!', PALETTE.SILVER);
        this.hintOnce('rock_pot', '냄비 투구가 낙석을 튕겨냈다! 귀가 좀 울린다.', PALETTE.LIME);
      } else if (head === 'village_pig') {
        audio.playPigBounce();
        this.spawnFloatingText(hx, hy - 8, '꿀!', PALETTE.ORANGE);
        this.hintOnce('rock_pig', '우살이가 머리로 돌을 받아냈다! ...괜찮겠지?', PALETTE.LIME);
      } else if (head === 'dentures') {
        audio.playBite();
        this.spawnFloatingText(hx, hy - 8, '아작!', PALETTE.WHITE);
        this.hintOnce('rock_dentures', '머리 위 틀니가 낙석을 아작아작 씹어먹었다!', PALETTE.LIME);
      } else if (head === 'beehive') {
        audio.playBeeBuzz();
        this.spawnBeeParticles(hx, hy, 10);
        this.spawnFloatingText(hx, hy - 8, '윙윙!', PALETTE.GOLD);
        this.hintOnce('rock_beehive', '벌집이 낙석을 막았지만 벌들이 더 화났다!', PALETTE.GOLD);
      } else if (head === 'haybale') {
        audio.playHayCushion();
        this.spawnFloatingText(hx, hy - 8, '푹신!', PALETTE.GOLD);
        this.hintOnce('rock_haybale', '건초 모자가 낙석을 푹신하게 받아냈다!', PALETTE.LIME);
      }
      return;
    }

    // Bare-headed (or plain-headed): knocked out, back to the checkpoint below the hall.
    s.flags.rockBonks++;
    p.invulnTimer = RESPAWN_INVULN;
    audio.playBonk();
    this.triggerHitStop(4);
    this.triggerShake(3.2, 0.2);
    this.spawnParticles(hx, hy, 12, [PALETTE.SLATE, PALETTE.SILVER, PALETTE.GOLD], 25, 80, 0.4, 2);
    this.spawnFloatingText(hx, hy - 8, head ? '찌그럭!' : '쿵!', PALETTE.CRIMSON);
    this.showToast(
      head
        ? NORMAL_ROCK_DEATH[head]
        : s.flags.rockBonks === 1
          ? '쾅! 맨머리로는 절대 못 지나가겠다.'
          : '[머리] 슬롯에 뭐라도 써보자. 진짜 뭐든.',
      PALETTE.CRIMSON,
      2.8
    );
    this.enterArea(this.area.id, this.area.rockZone.respawn, false);
  }

  checkSpikes() {
    const s = this.state;
    const respawn = this.area.spikeRespawn;
    if (!respawn || this.fade) return;
    const p = s.player;
    const tx = Math.floor((p.x + 8) / TILE_SIZE);
    const ty = Math.floor((p.y + 12) / TILE_SIZE);
    if (getTile(this.map, tx, ty) !== 'spikes') return;

    const boots = s.equipment.boots;
    if (boots && !isNormalItem(boots)) {
      s.flags.spikesCrossedWith = boots;
      const msg = {
        village_pig: '우살이가 가시를 밟고 꿀꿀... 괜찮아 보인다. 아마도.',
        iron_pot: '냄비 바닥은 가시 따위 안 뚫린다! 땡그랑!',
        dentures: '틀니가 가시를 아작아작 씹으며 지나간다!',
        beehive: '벌집 밑창이 가시를 막아줬다! 벌들이 화났다!',
        haybale: '건초 더미 신발이 가시 데미지를 완벽히 무효화했다! 푹신!',
      }[boots] || '신발 덕분에 가시를 무사히 건넜다!';
      this.hintOnce(`spikes_${boots}`, msg, PALETTE.LIME);
      return;
    }

    if (p.invulnTimer > 0) return;
    s.flags.spikeBonks++;
    p.invulnTimer = RESPAWN_INVULN;
    audio.playBonk();
    this.triggerHitStop(3);
    this.triggerShake(2.6, 0.16);
    this.spawnFloatingText(p.x + 8, p.y - 16, boots ? '푹!' : '따끔!', PALETTE.CRIMSON);
    this.showToast(
      boots
        ? NORMAL_SPIKE_DEATH[boots]
        : s.flags.spikeBonks === 1
          ? '아야야! 맨발로는 못 건너겠다.'
          : '[신발] 슬롯에 뭐라도 신어보자. 진짜 뭐든.',
      PALETTE.CRIMSON,
      2.8
    );
    this.enterArea(this.area.id, respawn, false);
  }

  // ------------------------------------------------------------- misc

  updateParticles(dt) {
    const list = this.state.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const pt = list[i];
      if (pt.bee) {
        pt.vx += (Math.random() - 0.5) * 180 * dt;
        pt.vy += (Math.random() - 0.5) * 180 * dt;
      }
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

  // Follows the player, clamped to the map. Rooms smaller than the screen
  // are centered instead.
  updateCamera(dt) {
    const s = this.state;
    const worldW = this.map.cols * TILE_SIZE;
    const worldH = this.map.rows * TILE_SIZE;
    const follow = (center, world, view) => {
      if (world <= view) return Math.round((world - view) / 2);
      return Math.max(0, Math.min(world - view, center - view / 2));
    };
    const targetX = follow(s.player.x + 8, worldW, VIEW_W);
    const targetY = follow(s.player.y + 8, worldH, VIEW_H);
    const lerp = dt >= 1 ? 1 : Math.min(1, dt * 10);
    s.camera.x += (targetX - s.camera.x) * lerp;
    s.camera.y += (targetY - s.camera.y) * lerp;
  }

  renderWorld(ctx, drawPixelText) {
    renderWorld(this, ctx, drawPixelText);
  }
}
