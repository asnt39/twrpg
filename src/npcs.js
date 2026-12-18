import { TILE_SIZE } from './map.js';

// NPC roster. `wander` is a pixel rect for the NPC's top-left corner;
// NPCs without it stand still and idle-bob. `asleep` NPCs block their tile
// until something loud happens nearby (see Game.makeNoise).
export const NPC_DEFS = Object.freeze([
  {
    id: 'elder',
    name: '촌장',
    sprite: 'elder',
    area: 'village',
    tileX: 6,
    tileY: 6,
    pitch: 340,
  },
  {
    id: 'farmer',
    name: '목장 주인',
    sprite: 'farmer',
    area: 'village',
    tileX: 20,
    tileY: 9,
    pitch: 250,
  },
  {
    id: 'kid',
    name: '꼬마 민수',
    sprite: 'kid',
    area: 'village',
    tileX: 13,
    tileY: 12,
    pitch: 640,
    speed: 26,
    wander: {
      minX: 12 * TILE_SIZE,
      maxX: 19 * TILE_SIZE,
      minY: 7 * TILE_SIZE,
      maxY: 12 * TILE_SIZE,
    },
  },
  {
    id: 'guard',
    name: '해골 경비병',
    sprite: 'guard',
    area: 'castle',
    tileX: 10,
    tileY: 13,
    pitch: 190,
    asleep: true,
    // Where it runs off to once woken: beside the throne.
    retreat: { tileX: 12, tileY: 4 },
  },
  {
    id: 'demon_king',
    name: '마왕',
    sprite: 'demon_king',
    area: 'castle',
    // Sits right against the throne so nobody squeezes in behind him.
    tileX: 9.5,
    tileY: 2.5,
    pitch: 130,
    // Reaches below the sprite so the player stops a step short of him
    // instead of standing on his feet and hiding him.
    body: { x: 1, y: 4, w: 14, h: 21 },
  },
]);

const DEF_BY_ID = Object.freeze(Object.fromEntries(NPC_DEFS.map((d) => [d.id, d])));

export function getNpcDef(id) {
  return DEF_BY_ID[id];
}

export function createNpcs() {
  return NPC_DEFS.map((def) => ({
    id: def.id,
    area: def.area,
    hidden: false,
    asleep: !!def.asleep,
    body: def.body || null,
    x: def.tileX * TILE_SIZE,
    y: def.tileY * TILE_SIZE + 4,
    vx: 0,
    vy: 0,
    moveTimer: 0,
    pauseTimer: 1 + Math.random(),
    animTimer: 0,
    idlePhase: Math.random(), // keeps villagers from bobbing in lockstep
  }));
}

// Shared random-walk used by the kid and the field pig: walk a short leg,
// pause, pick a new cardinal direction. `isBlocked(x, y)` vetoes a step.
export function stepWander(actor, dt, { speed, bounds, isBlocked }) {
  if (actor.pauseTimer > 0) {
    actor.pauseTimer -= dt;
    if (actor.pauseTimer <= 0) {
      const dir = Math.floor(Math.random() * 4);
      actor.vx = dir === 0 ? speed : dir === 1 ? -speed : 0;
      actor.vy = dir === 2 ? speed * 0.8 : dir === 3 ? -speed * 0.8 : 0;
      actor.moveTimer = 0.65 + Math.random() * 0.9;
    }
    return;
  }

  actor.moveTimer -= dt;
  actor.animTimer += dt * 7;

  const nextX = actor.x + actor.vx * dt;
  const nextY = actor.y + actor.vy * dt;
  const outOfBounds =
    nextX < bounds.minX || nextX > bounds.maxX || nextY < bounds.minY || nextY > bounds.maxY;

  if (outOfBounds || isBlocked(nextX, nextY)) {
    stopWander(actor, 0.5 + Math.random() * 0.6);
    return;
  }

  actor.x = nextX;
  actor.y = nextY;
  if (actor.moveTimer <= 0) {
    stopWander(actor, 0.7 + Math.random() * 1.0);
  }
}

export function stopWander(actor, pause) {
  actor.vx = 0;
  actor.vy = 0;
  actor.pauseTimer = Math.max(actor.pauseTimer, pause);
}

// --- Dialogue -------------------------------------------------------------
// Each function reads the current state and returns dialogue pages.
// Branches are ordered from most to least specific.

function slotOf(eq, itemId) {
  return ['head', 'weapon', 'boots'].find((slot) => eq[slot] === itemId) || null;
}

function elderLines(s) {
  const eq = s.equipment;
  const potSlot = slotOf(eq, 'iron_pot');

  if (s.gate.destroyed) {
    return [
      '세상에... 정말 남쪽 돌문을 박살 냈군!',
      '돌문 너머 포탈이 바로 2막으로 통하는 길이라네. 그 장비 그대로 갈 셈인가...?',
    ];
  }
  if (potSlot === 'head') {
    return ['그건 우리 집 냄비 아닌가! 그걸 머리에...', '...뭐, 마왕성 천장이 무너진다는 소문이 있긴 하지. 쓰고 가게.'];
  }
  if (potSlot === 'boots') {
    return ['내 냄비에! 발을! 발을 넣었어!!', '...다 쓰면 꼭 씻어서 돌려주게. 꼭.'];
  }
  if (potSlot === 'weapon') {
    return ['냄비를 휘두르면 국자는 어디다 쓰나...', '그 소리면 마왕성 경비병도 벌떡 일어나겠구먼.'];
  }
  if (eq.boots === 'iron_sword' && eq.head === 'village_pig') {
    return [
      '잠깐... 발에는 철검을 묶고, 머리에는 마을 돼지를 얹었는가?!',
      '대체 어떤 전설의 용사가 그런 차림으로 마왕성에 간다는 말인가!',
    ];
  }
  if (eq.boots === 'iron_sword') {
    return [
      '자네... 지금 철검을 신발에 묶고 마을 바닥을 갈아엎고 있는 겐가?!',
      '그건 무기로 쓰는 거라네! 뭐... 풀은 기가 막히게 잘 베이는군.',
    ];
  }
  if (eq.head === 'village_pig') {
    return [
      '어이쿠, 자네 머리 위에 올라탄 건 우리 마을 돼지 아닌가?!',
      '이상하게 잘 어울리긴 하네만... 돼지는 무기로 쓰면 더 위험할지도 모르네.',
    ];
  }
  if (eq.weapon === 'village_pig') {
    return [
      '그, 그 살아있는 돼지를 무기로 들고 있는 겐가?!',
      '제발 마을 안에서는 쏘지 말게! 남쪽 돌문 쪽이라면... 뭐, 알아서 하게나.',
    ];
  }
  if (!s.flags.swordPickedUp) {
    return [
      '용사여, 마침내 깨어났군! 이 평화로운 마을에도 어둠이 드리우고 있다네.',
      '오른쪽 받침대의 [철검]을 들고, 광장 우물을 지나 남쪽 돌문으로 가게.',
      '(조작: I 또는 B 버튼으로 인벤토리를 열어 장비를 장착할 수 있다네.)',
    ];
  }
  if (s.flags.swordGateBounce) {
    return [
      '뭐라? 철검이 남쪽 돌문에 튕겨 나갔다고?',
      '허허... 동쪽 목장 순돌이가 유난히 단단하긴 하더군. 헛소리니 잊게나.',
    ];
  }
  return [
    '훌륭하군! 전설의 [철검]을 손에 넣었구먼.',
    '인벤토리(I / B)에서 장비를 장착하고 남쪽 돌문을 넘어 마왕성으로 향하라!',
  ];
}

function farmerLines(s) {
  const eq = s.equipment;
  const pigSlot = slotOf(eq, 'village_pig');

  if (s.gate.destroyed && s.flags.pigWeaponFired) {
    return [
      '돌문이 박살 났다고? ...순돌이 짓이지? 표정 보니 맞구먼.',
      '역시 내 돼지야. 백이십 근은 괜히 나가는 게 아니라고.',
    ];
  }
  if (pigSlot === 'head') {
    return [
      '순돌이가... 자네 머리 위에?',
      '그 녀석 원래 높은 데를 좋아하긴 했지. 떨어뜨리지만 말게.',
    ];
  }
  if (pigSlot === 'weapon') {
    return [
      '자네 지금 순돌이를 던지고 다니는 건가?!',
      '...던지면 알아서 돌아온다고? 허, 그건 나도 몰랐네.',
    ];
  }
  if (pigSlot === 'boots') {
    return ['순돌이를 밟고 다니지 말게! ...근데 순돌이가 왜 좋아하지?'];
  }
  if (slotOf(eq, 'iron_pot')) {
    return ['그 냄비, 순돌이 밥그릇이랑 똑같이 생겼구먼.', '...설마 촌장님 거 아니지?'];
  }
  if (s.flags.pigCaptured) {
    return [
      '혹시 우리 순돌이 못 봤나? 방금까지 목장에 있었는데.',
      '...자네 가방에서 왜 꿀꿀 소리가 나지?',
    ];
  }
  if (s.flags.swordGateBounce) {
    return [
      '철검으로 돌문을 쳤다고? 그게 될 리가 있나.',
      '그 돌문은 무거운 걸로 세게 맞아야 금이 가. 순돌이 정도면 모를까.',
    ];
  }
  return [
    '우리 순돌이 좀 보게. 백이십 근에 돌대가리라 어디 부딪혀도 끄떡없다네.',
    '마을에서 제일 단단한 게 남쪽 돌문이랑 순돌이 이마일 걸세.',
  ];
}

function kidLines(s) {
  const eq = s.equipment;

  if (eq.boots === 'iron_sword') {
    return ['우와, 칼 스케이트다! 용사님 그거 나도 한 번만 신어보면 안 돼?'];
  }
  if (eq.head === 'iron_sword') {
    return ['용사님 머리에 칼 꽂혔어!! ...안 아파?', '촌장님한테 이르러 가야지.'];
  }
  if (eq.head === 'village_pig') {
    return ['돼지 모자다! 꿀꿀! 나도 갖고 싶다!'];
  }
  if (eq.head === 'iron_pot') {
    return ['냄비 투구다! 두드려 봐도 돼? 깡! 깡!'];
  }
  if (eq.boots === 'iron_pot') {
    return ['땡그랑 땡그랑! 용사님 걸을 때마다 종소리 나!'];
  }
  if (s.props.chest.opened) {
    return ['상자 열었어? 진짜로? 거기 뭐 있었어? 비상금?', '...종이 쪼가리? 에이, 시시해.'];
  }
  if (!s.flags.swordPickedUp) {
    return [
      '촌장님 집 옆에 반짝이는 칼 봤어? 아무도 못 뽑는대.',
      '근데 그냥 들면 되는 거 아냐? 아무도 안 해봤대.',
    ];
  }
  return [
    '연못 아래 덤불 속에 상자 있는 거 알아?',
    '덤불이 너무 빽빽해서 못 들어가. 칼로 싹 베어버리면 모를까.',
  ];
}

function guardLines(s) {
  const guard = s.npcs.find((n) => n.id === 'guard');
  if (guard.asleep) {
    return ['드르렁... 쿨... 오 분만... 더...', '(곤히 잠들어 문을 막고 있다. 웬만한 소리로는 안 깰 것 같다.)'];
  }
  return ['마왕님, 저놈이에요! 저 이상한 차림!', '...저는 아무것도 못 봤습니다. 계속 자고 있었습니다.'];
}

const GUARD_WAKE_LINES = Object.freeze({
  pot_weapon: ['으악! 누가 냄비를 두드려?! 아침밥 시간이야?!'],
  pot_boots: ['땡그랑 땡그랑... 냄비 신고 다니는 놈이 누구야!'],
  sword_boots: ['끼이이익— 바닥 긁는 소리! 칠판 긁는 것보다 싫어!'],
  pig_boots: ['꿀꿀?! 성 안에 돼지가?! 꿈이 아니었어?!'],
  pig_projectile: ['탱! 뭐야, 돼지가 날아다녀?!'],
});

export function getGuardWakeLines(cause) {
  return [...(GUARD_WAKE_LINES[cause] || ['뭐, 뭐야?!']), '...이 차림은 마왕님께 보고해야 해! 비켜!'];
}

// The demon king critiques every slot, then rates how much the outfit
// breaks the rules. The textbook loadout (sword in hand) bores him.
const KING_SLOT_LINES = Object.freeze({
  head: {
    null: '투구도 없이 왔나. 천장 돌은 어떻게 피했지?',
    iron_sword: '정수리에 칼을 꽂고 오다니. 그 각도... 나쁘지 않군.',
    village_pig: '머리 위의 돼지가 나를 노려보고 있다. 꽤 위압적이야.',
    iron_pot: '냄비 투구라. 우리 성 주방장이 탐낼 물건이로군.',
  },
  weapon: {
    null: '맨손인가. 자신감인가, 무모함인가.',
    iron_sword: '철검을 손에 들었다... 교과서적이군. 하품 나온다.',
    village_pig: '돼지를 무기로? 마을 돌문을 박살 낸 게 그 녀석이었나!',
    iron_pot: '냄비로 날 때리겠다는 건가? ...주방 출입 금지다.',
  },
  boots: {
    null: '맨발이라. 가시밭을 건널 땐 뭘 신었다 벗은 게로군.',
    iron_sword: '발밑의 칼날 소리, 성 끝까지 들렸다. 바닥 수리비는 청구하겠다.',
    village_pig: '돼지를 신고 오다니. 그 돼지 표정을 좀 봐라.',
    iron_pot: '냄비를 신었군. 땡그랑 소리, 위층까지 다 들렸다.',
  },
});

export function countRuleBreaks(eq) {
  return ['head', 'weapon', 'boots'].filter((slot) => eq[slot] && !(slot === 'weapon' && eq[slot] === 'iron_sword')).length;
}

function demonKingLines(s) {
  const eq = s.equipment;
  const pages = ['드디어 왔구나, 용사여. 어디 그 차림 좀 보자.'];
  for (const slot of ['head', 'weapon', 'boots']) {
    pages.push(KING_SLOT_LINES[slot][eq[slot] ?? 'null']);
  }
  const breaks = countRuleBreaks(eq);
  if (breaks === 0) {
    pages.push('...평범하다. 너무 평범해서 오히려 규칙 위반이다. 3막에서 다시 오너라.');
  } else if (breaks < 3) {
    pages.push('흥미롭군. 반쯤은 규칙을 무시했어. 3막에서 제대로 상대해 주마!');
  } else {
    pages.push('완벽하다! 이렇게 장비 규칙을 무시하는 용사는 처음이다.', '3막에서... 아니, 차라리 나와 손을 잡지 않겠나?');
  }
  return pages;
}

const LINES_BY_ID = Object.freeze({
  elder: elderLines,
  farmer: farmerLines,
  kid: kidLines,
  guard: guardLines,
  demon_king: demonKingLines,
});

export function getNpcLines(id, state) {
  return LINES_BY_ID[id](state);
}
