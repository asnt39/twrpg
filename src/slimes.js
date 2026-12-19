// Field slimes for the castle corridor fight.
//
// Real-time, on the map: the three slimes hop toward the player, wind up,
// lunge, and take hits from whatever is in the weapon slot. Numbers are
// fixed by design: hero 10 HP, slime 2 HP, one damage per hit either way.

import { TILE_SIZE, collidesWorld } from './map.js';

export const SLIME_MAX_HP = 2;
export const SLIME_DAMAGE = 1;

const HOP_PERIOD = 0.72;       // idle → squash → jump → land
const HOP_SPEED = 40;          // px/sec while airborne in a chase hop
const HOP_HEIGHT = 7;
const ATTACK_RANGE = 30;       // starts winding up inside this distance
const WINDUP_TIME = 0.42;
const LUNGE_TIME = 0.2;
const LUNGE_SPEED = 125;
const RECOVER_TIME = 0.5;
const HURT_TIME = 0.32;
const DEAD_HOLD = 0.35;        // melted frame before it starts to dissolve
export const DEAD_FADE = 0.55;
export const DEAD_HOLD_TIME = DEAD_HOLD;
export const DEAD_TOTAL = DEAD_HOLD + DEAD_FADE;
const PANIC_SPEED = 46;
const SEPARATION = 24;

// Ground-contact body, feet at (x, y).
export const SLIME_BODY = Object.freeze({ x: -9, y: -8, w: 18, h: 8 });
// What weapons hit: the visible jelly, a bit taller than the feet box.
export const SLIME_HURTBOX = Object.freeze({ x: -11, y: -17, w: 22, h: 18 });

export function createSlimes(zone) {
  return zone.spawns.map((sp, i) => ({
    id: `slime_${i}`,
    homeX: sp.x,
    homeY: sp.y,
    x: sp.x,
    y: sp.y,
    z: 0,
    hp: SLIME_MAX_HP,
    state: 'idle',  // idle | chase | windup | lunge | recover | hurt | stun | panic | dead
    t: 0,
    hop: i * 0.24,  // phase offset so they don't bob in lockstep
    dir: 'down',
    frame: 'idle',
    kbx: 0,
    kby: 0,
    lx: 0,
    ly: 0,
    hitLanded: false,
    attackCd: 0.9 + i * 0.45,
    stunT: 0,
    panicT: 0,
    deadT: 0,
    shake: 0,
    flash: 0,
  }));
}

export function slimeAlive(sl) {
  return sl.state !== 'dead';
}

function dirTo(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

function hopFrame(phase) {
  if (phase < 0.3) return 'idle';
  if (phase < 0.42) return 'squash';
  if (phase < 0.86) return 'jump';
  return 'squash';
}

function hopHeight(phase) {
  if (phase < 0.42 || phase >= 0.86) return 0;
  const k = (phase - 0.42) / 0.44;
  return Math.sin(k * Math.PI) * HOP_HEIGHT;
}

function airborne(phase) {
  return phase >= 0.42 && phase < 0.86;
}

// Moves a slime by (dx, dy), axis by axis, against walls and the arena edge.
function moveSlime(game, sl, dx, dy, arena) {
  const s = game.state;
  const b = SLIME_BODY;
  const blocked = (x, y) =>
    x + b.x < arena.x ||
    x + b.x + b.w > arena.x + arena.w ||
    y < arena.y ||
    y > arena.y + arena.h ||
    collidesWorld(game.map, s, x + b.x, y + b.y, b.w, b.h, { ignoreEntities: true });
  let hit = false;
  if (dx !== 0) {
    if (!blocked(sl.x + dx, sl.y)) sl.x += dx;
    else hit = true;
  }
  if (dy !== 0) {
    if (!blocked(sl.x, sl.y + dy)) sl.y += dy;
    else hit = true;
  }
  return hit;
}

export function knockSlime(sl, fromX, fromY, power) {
  const dx = sl.x - fromX;
  const dy = sl.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  sl.kbx = (dx / d) * power;
  sl.kby = (dy / d) * power;
}

export function setSlimeState(sl, state, t = 0) {
  sl.state = state;
  sl.t = t;
}

// Returns true if the slime's lunge connected with the player this frame.
export function updateSlime(game, sl, dt, arena, others) {
  const p = game.state.player;
  const px = p.x + 8;
  const py = p.y + 14;
  const dx = px - sl.x;
  const dy = py - sl.y;
  const dist = Math.hypot(dx, dy) || 1;
  let lungeHit = false;

  sl.t += dt;
  if (sl.flash > 0) sl.flash = Math.max(0, sl.flash - dt);
  if (sl.shake > 0) sl.shake = Math.max(0, sl.shake - dt);
  if (sl.attackCd > 0) sl.attackCd = Math.max(0, sl.attackCd - dt);

  // Knockback slides regardless of state, and bleeds off quickly.
  if (sl.kbx !== 0 || sl.kby !== 0) {
    moveSlime(game, sl, sl.kbx * dt, sl.kby * dt, arena);
    const decay = Math.pow(0.0005, dt);
    sl.kbx *= decay;
    sl.kby *= decay;
    if (Math.abs(sl.kbx) < 2 && Math.abs(sl.kby) < 2) {
      sl.kbx = 0;
      sl.kby = 0;
    }
  }

  switch (sl.state) {
    case 'dead':
      sl.deadT += dt;
      sl.z = 0;
      sl.frame = 'dead';
      return false;

    case 'hurt':
      sl.frame = 'hurt';
      sl.z = 0;
      if (sl.t >= HURT_TIME) setSlimeState(sl, 'chase');
      return false;

    case 'stun':
      // Frozen in place, wobbling on the spot.
      sl.stunT -= dt;
      sl.frame = Math.floor(sl.t * 4) % 2 === 0 ? 'idle' : 'squash';
      sl.z = 0;
      if (sl.stunT <= 0) setSlimeState(sl, 'chase');
      return false;

    case 'windup':
      sl.frame = 'attack';
      sl.z = 0;
      sl.dir = dirTo(dx, dy);
      sl.shake = 0.05;
      if (sl.t >= WINDUP_TIME) {
        sl.lx = (dx / dist) * LUNGE_SPEED;
        sl.ly = (dy / dist) * LUNGE_SPEED;
        sl.hitLanded = false;
        setSlimeState(sl, 'lunge');
        game.onSlimeLunge(sl);
      }
      return false;

    case 'lunge': {
      sl.frame = 'attack';
      const k = sl.t / LUNGE_TIME;
      sl.z = Math.sin(Math.min(1, k) * Math.PI) * 5;
      moveSlime(game, sl, sl.lx * dt, sl.ly * dt, arena);
      if (!sl.hitLanded && touchesPlayer(sl, p)) {
        sl.hitLanded = true;
        lungeHit = true;
      }
      if (sl.t >= LUNGE_TIME) {
        sl.z = 0;
        sl.attackCd = 1.0 + Math.random() * 0.7;
        setSlimeState(sl, 'recover');
      }
      return lungeHit;
    }

    case 'recover':
      sl.frame = sl.t < 0.15 ? 'squash' : 'idle';
      sl.z = 0;
      if (sl.t >= RECOVER_TIME) setSlimeState(sl, 'chase');
      return false;

    case 'panic': {
      // Bitten by dentures: runs away, hopping frantically, no attacks.
      sl.panicT -= dt;
      sl.hop = (sl.hop + dt / (HOP_PERIOD * 0.6)) % 1;
      sl.frame = hopFrame(sl.hop);
      sl.z = hopHeight(sl.hop);
      sl.dir = dirTo(-dx, -dy);
      moveSlime(game, sl, (-dx / dist) * PANIC_SPEED * dt, (-dy / dist) * PANIC_SPEED * dt, arena);
      if (sl.panicT <= 0) setSlimeState(sl, 'chase');
      return false;
    }

    default: {
      // idle / chase: hop toward the player, wind up when close enough.
      sl.hop = (sl.hop + dt / HOP_PERIOD) % 1;
      sl.frame = hopFrame(sl.hop);
      sl.z = hopHeight(sl.hop);
      sl.dir = dirTo(dx, dy);
      if (sl.state === 'idle') return false;

      if (dist < ATTACK_RANGE && sl.attackCd <= 0 && !airborne(sl.hop) && p.invulnTimer <= 0) {
        setSlimeState(sl, 'windup');
        game.onSlimeWindup(sl);
        return false;
      }
      if (airborne(sl.hop) && dist > 14) {
        moveSlime(game, sl, (dx / dist) * HOP_SPEED * dt, (dy / dist) * HOP_SPEED * dt, arena);
      }
      separate(game, sl, others, arena, dt);
      return false;
    }
  }
}

function separate(game, sl, others, arena, dt) {
  for (const o of others) {
    if (o === sl || o.state === 'dead') continue;
    const dx = sl.x - o.x;
    const dy = sl.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < SEPARATION) {
      const push = (SEPARATION - d) * 4 * dt;
      moveSlime(game, sl, (dx / d) * push, (dy / d) * push, arena);
    }
  }
}

function touchesPlayer(sl, p) {
  const b = SLIME_BODY;
  const ax = sl.x + b.x;
  const ay = sl.y + b.y - 4;
  const bx = p.x + 3;
  const by = p.y + 5;
  return ax < bx + 10 && ax + b.w > bx && ay < by + 10 && ay + b.h + 4 > by;
}

export function slimeHurtRect(sl) {
  const h = SLIME_HURTBOX;
  return { x: sl.x + h.x, y: sl.y + h.y - sl.z, w: h.w, h: h.h };
}

export function slimeSpawn(tileX, tileY) {
  return { x: tileX * TILE_SIZE + 8, y: tileY * TILE_SIZE + 13 };
}
