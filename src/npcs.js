import { TILE_SIZE } from './map.js';

// NPC roster (all 7 sprites from twrpg_npcs_sheet_192x96.png).
// `wander` is a pixel rect for the NPC's top-left corner; NPCs without it stand still.
// `asleep` NPCs block their tile until something loud happens nearby (see Game.makeNoise).
export const NPC_DEFS = Object.freeze([
  {
    id: 'elder',
    name: '촌장',
    sprite: 'elder', // sheet: chief
    area: 'village',
    tileX: 6,
    tileY: 6,
    pitch: 340,
  },
  {
    id: 'blacksmith',
    name: '대장장이',
    sprite: 'blacksmith', // sheet: blacksmith
    area: 'village',
    tileX: 9,
    tileY: 9,
    pitch: 220,
  },
  {
    id: 'village_guard',
    name: '마을 경비병',
    sprite: 'village_guard', // sheet: guard
    area: 'village',
    tileX: 13,
    tileY: 17,
    pitch: 280,
  },
  {
    id: 'farmer',
    name: '목장 아주머니',
    sprite: 'farmer', // sheet: villager
    area: 'village',
    tileX: 20,
    tileY: 9,
    pitch: 310,
  },
  {
    id: 'kid',
    name: '꼬마 민수',
    sprite: 'kid', // sheet: boy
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
    sprite: 'guard', // sheet: skeleton_guard
    area: 'castle',
    tileX: 10,
    tileY: 30,
    pitch: 190,
    asleep: true,
    // Where it runs off to once woken: beside the throne.
    retreat: { tileX: 12, tileY: 4 },
  },
  {
    id: 'demon_king',
    name: '마왕',
    sprite: 'demon_king', // sheet: demonlord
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

// --- Speech slur when elder's dentures are missing -----------------------
// Decomposes Korean Hangul syllables and softens sibilants/dentals (ㅅ/ㅆ/ㅈ/ㅉ/ㅊ/ㅌ)
// so every elder line sounds toothless and mumbled.
const SLUR_CHO = {
  9: 18,  // ㅅ -> ㅎ
  10: 18, // ㅆ -> ㅎ
  12: 3,  // ㅈ -> ㄷ
  13: 3,  // ㅉ -> ㄷ
  14: 18, // ㅊ -> ㅎ
  16: 18, // ㅌ -> ㅎ
};
const SLUR_JONG = {
  7: 0,   // ㄷ -> 탈락
  19: 0,  // ㅅ -> 탈락
  20: 0,  // ㅆ -> 탈락
  22: 0,  // ㅈ -> 탈락
  23: 0,  // ㅊ -> 탈락
  25: 0,  // ㅌ -> 탈락
};

export function slurForMissingDentures(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = code - 0xac00;
      let cho = Math.floor(idx / 588);
      const jung = Math.floor((idx % 588) / 28);
      let jong = idx % 28;
      if (cho in SLUR_CHO) cho = SLUR_CHO[cho];
      if (jong in SLUR_JONG) jong = SLUR_JONG[jong];
      out += String.fromCharCode(0xac00 + cho * 588 + jung * 28 + jong);
    } else {
      out += text[i];
    }
  }
  return out;
}

// --- Dialogue -------------------------------------------------------------
// Each function reads the current state and returns dialogue pages.
// Branches are ordered from most to least specific.

function slotOf(eq, itemId) {
  return ['head', 'weapon', 'boots'].find((slot) => eq[slot] === itemId) || null;
}

function rawElderLines(s) {
  const eq = s.equipment;
  const potSlot = slotOf(eq, 'iron_pot');
  const dentureSlot = slotOf(eq, 'dentures');

  if (dentureSlot === 'weapon') {
    return [
      '으어어... 그거 내 틀니 아닌가!! 그걸 무기로 들고 깨물고 다니는 겐가?!',
      '발음이 다 뭉개지지 않나... 제발 조심히 써주게... 읍!',
    ];
  }
  if (dentureSlot === 'head') {
    return [
      '내 틀니가 자네 머리 위에서 딱딱거리고 있구먼!!',
      '어허... 이가 시려서 말을 못 하겠네... 읍!',
    ];
  }
  if (dentureSlot === 'boots') {
    return [
      '내 틀니를 신발에 묶었단 말인가?! 바닥을 씹고 다니다니!!',
      '으읍... 당장 닦아서 돌려주게...',
    ];
  }
  if (slotOf(eq, 'beehive') === 'head') {
    return ['어이쿠! 머리에 벌집을 뒤집어쓰면 큰일 나네!! 얼른 벗게!'];
  }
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
      '잠깐... 발에는 평범한 검을 묶고, 머리에는 마을 돼지를 얹었는가?!',
      '대체 어떤 전설의 용사가 그런 차림으로 마왕성에 간다는 말인가!',
    ];
  }
  if (eq.boots === 'iron_sword') {
    return [
      '자네... 지금 평범한 검을 신발에 묶고 마을 바닥을 갈아엎고 있는 겐가?!',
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
      '오른쪽 받침대의 [평범한 검]을 들고, 광장 우물을 지나 남쪽 돌문으로 가게.',
      '(조작: I 또는 B 버튼으로 인벤토리를 열어 장비를 장착할 수 있다네.)',
    ];
  }
  if (s.flags.swordGateBounce) {
    return [
      '뭐라? 평범한 검이 남쪽 돌문에 튕겨 나갔다고?',
      '허허... 동쪽 목장 순돌이가 유난히 단단하긴 하더군. 헛소리니 잊게나.',
    ];
  }
  return [
    '훌륭하군! [평범한 검]을 손에 넣었구먼. ...이름 그대로 평범하네만.',
    '인벤토리(I / B)에서 장비를 장착하고 남쪽 돌문을 넘어 마왕성으로 향하라!',
  ];
}

function elderLines(s) {
  const lines = rawElderLines(s);
  if (s.flags.denturesTaken) {
    return lines.map((line) => slurForMissingDentures(line));
  }
  // On first interaction while elder still has dentures, sneezing pops them out!
  return [
    ...lines,
    '아, 에취!! ...어이쿠, 내 [틀니]가 톡 빠져버렸네! 용사여 그거 좀 주워주게... 읍!',
  ];
}

function blacksmithLines(s) {
  const eq = s.equipment;
  if (eq.boots === 'iron_sword') {
    return ['내가 벼린 평범한 검을 신발에 묶었어?!', '...불꽃 튀는 거 보니 열처리는 기가 막히게 됐구먼.'];
  }
  if (slotOf(eq, 'dentures')) {
    return ['촌장님 틀니를 장비로 쓰는 놈은 또 처음 보네.', '강도가 꽤 단단하긴 하지. 씹는 힘이 장사야.'];
  }
  if (slotOf(eq, 'beehive')) {
    return ['으악! 대장간 앞에서 벌집을 흔들지 마! 화로보다 무섭다고!'];
  }
  if (slotOf(eq, 'iron_pot')) {
    return ['그 무쇠 솥 내가 만든 거다! 두드리면 마을 끝까지 울리지.'];
  }
  if (slotOf(eq, 'haybale')) {
    return ['건초 더미는 화로 근처에 두지 마라. ...신발에 신으면 쿠션감은 죽이겠군.'];
  }
  return [
    '대장간에 온 걸 환영한다. 평범한 검은 받침대에 올려뒀지. 이름 그대로다.',
    '마을 북쪽 나무 아래에 야생 [벌집]이 매달려 있던데, 건드리지 마라. 진짜 아프다.',
  ];
}

function villageGuardLines(s) {
  const eq = s.equipment;
  if (s.gate.destroyed) {
    return [
      '세상에, 내가 지키던 고대 돌문이 가루가 됐잖아!!',
      '이 아래 포탈은 마왕성으로 이어집니다. ...그 차림으로 정말 가실 겁니까?',
    ];
  }
  if (eq.head === 'beehive') {
    return ['용사님! 머리에 벌집 쓰셨습니다! 당장 벗으세요!'];
  }
  if (eq.boots === 'haybale') {
    return ['건초 더미를 신발에? 마왕성 가시밭엔 꽤 쓸만할지도요!'];
  }
  if (eq.weapon === 'village_pig') {
    return ['잠깐, 살아있는 돼지를 무기로?! 돌문 쪽을 향해 쏘려는 건 아니죠...?'];
  }
  return [
    '이 남쪽 돌문 너머는 마왕성입니다. 평범한 검으론 기스도 안 나죠.',
    '목장 쪽 건초 더미나 마을 물건들도 마왕성에선 의외로 쓸모가 있답니다.',
  ];
}

function farmerLines(s) {
  const eq = s.equipment;
  const pigSlot = slotOf(eq, 'village_pig');

  if (slotOf(eq, 'haybale') === 'boots') {
    return [
      '어머, 순돌이 이불을 발에 묶었네! 총각, 그거 순돌이가 덮고 자는 거야.',
      '...그래도 폭신하긴 하지? 가시밭 정도는 거뜬하겠다.',
    ];
  }
  if (s.gate.destroyed && s.flags.pigWeaponFired) {
    return [
      '돌문이 박살 났다며? ...순돌이 짓이지? 얼굴에 다 쓰여 있어.',
      '아이고, 우리 순돌이 장하다! 백이십 근이 괜히 나가는 게 아니라니까.',
    ];
  }
  if (pigSlot === 'head') {
    return [
      '어머머, 순돌이가 총각 머리 위에 올라가 있네?',
      '얘가 원래 높은 데를 좋아해. 떨어뜨리지만 마, 응?',
    ];
  }
  if (pigSlot === 'weapon') {
    return [
      '총각! 지금 우리 순돌이를 던지고 다니는 거야?!',
      '...던지면 제 발로 돌아온다고? 별일이네. 우리 순돌이가 그렇게 착해?',
    ];
  }
  if (pigSlot === 'boots') {
    return ['순돌이를 밟고 다니면 어떡해! ...근데 쟤는 왜 좋아하니?'];
  }
  if (slotOf(eq, 'iron_pot')) {
    return ['그 냄비, 순돌이 밥그릇이랑 똑같이 생겼네.', '...설마 촌장님 댁 냄비 아니지?'];
  }
  if (s.flags.pigCaptured) {
    return [
      '혹시 우리 순돌이 못 봤니? 방금까지 저기 있었는데.',
      '...총각 가방에서 왜 꿀꿀 소리가 나?',
    ];
  }
  if (s.flags.swordGateBounce) {
    return [
      '평범한 검으로 돌문을 쳤다고? 아이고, 그게 될 리가 있니.',
      '그 돌문은 묵직한 걸로 세게 맞아야 금이 가. 우리 순돌이 정도면 모를까.',
    ];
  }
  return [
    '우리 순돌이 좀 봐. 백이십 근에 머리가 돌덩이라 어디 부딪혀도 끄떡없어.',
    '목장 구석 [건초 더미]도 엄청 푹신하니까, 필요하면 가져가렴.',
  ];
}

function kidLines(s) {
  const eq = s.equipment;

  if (eq.head === 'beehive') {
    return ['으아아! 용사님 머리에서 벌 나와!! 나한테 오지 마!!'];
  }
  if (eq.weapon === 'dentures') {
    return ['우와! 촌장님 틀니가 막 깨물어! 앙! 앙!'];
  }
  if (eq.boots === 'haybale') {
    return ['건초 신발 엄청 폭신해 보인다! 점프하면 안 아프겠다!'];
  }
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
  if (eq.head === 'normal_shoes') {
    return ['용사님 머리에 신발 있어! 발 냄새 안 나?'];
  }
  if (eq.head === 'normal_hat' && eq.boots === 'normal_shoes') {
    return ['모자 쓰고 신발 신었네. ...용사님, 그게 제일 이상해 보여.'];
  }
  if (s.props.chest.opened) {
    return ['상자 열었어? 진짜로? 거기 뭐 있었어? 비상금?', '...종이 쪼가리랑 헌 신발? 에이, 시시해.'];
  }
  if (!s.flags.swordPickedUp) {
    return [
      '촌장님 집 옆에 반짝이는 칼 봤어? 아무도 못 뽑는대.',
      '근데 그냥 들면 되는 거 아냐? 아무도 안 해봤대.',
    ];
  }
  return [
    '연못 아래 덤불 속에 상자 있는 거 알아?',
    '덤불이 너무 빽빽해서 못 들어가. 칼이나 틀니로 싹 없애버리면 모를까.',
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
  dentures_weapon: ['으악!! 내 뼈를 누가 깨물었어!! 틀니?!'],
  dentures_boots: ['딱딱딱... 무슨 해골보다 시끄러운 이빨 소리가 들려?!'],
  beehive_weapon: ['으아악! 벌 떼다!! 뼈 사이로 벌이 들어와!!'],
  beehive_boots: ['윙윙윙... 성 안에 벌이 왜 돌아다녀?!'],
  haybale_weapon: ['에취!! 건초 먼지 때문에 잠을 못 자겠네!!'],
});

export function getGuardWakeLines(cause) {
  return [...(GUARD_WAKE_LINES[cause] || ['뭐, 뭐야?!']), '...이 차림은 마왕님께 보고해야 해! 비켜!'];
}

// The demon king critiques every slot, then rates how much the outfit
// breaks the rules. The textbook loadout (hat, sword, shoes where they
// belong) bores him.
const KING_SLOT_LINES = Object.freeze({
  head: {
    null: '투구도 없이 왔나. 천장 돌은 어떻게 피했지?',
    iron_sword: '정수리에 칼을 꽂고 오다니. 그 각도... 나쁘지 않군.',
    village_pig: '머리 위의 돼지가 나를 노려보고 있다. 꽤 위압적이야.',
    iron_pot: '냄비 투구라. 우리 성 주방장이 탐낼 물건이로군.',
    dentures: '머리 위에 틀니가 딱딱거리고 있다... 진심인가?',
    beehive: '머리에 벌집을 쓰고 여기까지 걸어왔다고?! 광기로군!',
    haybale: '건초 모자라. 낙석은 막았겠지만 꼴이 말이 아니군.',
    normal_hat: '평범한 모자. 어떻게 살아서 왔지? ...아, 갈아 썼군.',
    normal_shoes: '머리에 신발이라. 냄새가 왕좌까지 올라온다.',
  },
  weapon: {
    null: '맨손인가. 자신감인가, 무모함인가.',
    iron_sword: '평범한 검을 손에 들었다... 교과서적이군. 하품 나온다.',
    village_pig: '돼지를 무기로? 마을 돌문을 박살 낸 게 그 녀석이었나!',
    iron_pot: '냄비로 날 때리겠다는 건가? ...주방 출입 금지다.',
    dentures: '촌장의 틀니로 나를 깨물 셈인가?! 내 갑옷에 이빨 자국 내지 마라!',
    beehive: '벌집을 무기로 들고 왔군! 잠깐, 이쪽으로 흔들지 마라!',
    haybale: '건초 더미를 무기로... 알레르기 공격인가? 비겁하군.',
    normal_hat: '모자를 무기로 쥐었군. 그걸로 뭘 하려고? 부채질?',
    normal_shoes: '신발 한 짝을 쥐고 왔다. ...그걸로 맞으면 좀 기분 나쁘겠군.',
  },
  boots: {
    null: '맨발이라. 가시밭을 건널 땐 뭘 신었다 벗은 게로군.',
    iron_sword: '발밑의 칼날 소리, 성 끝까지 들렸다. 바닥 수리비는 청구하겠다.',
    village_pig: '돼지를 신고 오다니. 그 돼지 표정을 좀 봐라.',
    iron_pot: '냄비를 신었군. 땡그랑 소리, 위층까지 다 들렸다.',
    dentures: '틀니를 신고 가시밭을 씹어먹으며 건넜다고? 끔찍하군.',
    beehive: '벌집을 밟고 다니다니, 벌들도 질렸을 거다.',
    haybale: '건초 더미를 신발에 묶어 가시밭을 푹신하게 건넜군! 제법이야.',
    normal_hat: '발에 모자를 끼웠군. 모자 입장에선 최악의 하루겠어.',
    normal_shoes: '평범한 신발. 가시밭은 딴 걸로 건넜겠지. 들고 와서 갈아 신었나?',
  },
});

// Each slot's "textbook" item. Wearing it where it belongs breaks no rule.
const TEXTBOOK_ITEM = Object.freeze({ head: 'normal_hat', weapon: 'iron_sword', boots: 'normal_shoes' });

export function countRuleBreaks(eq) {
  return ['head', 'weapon', 'boots'].filter((slot) => eq[slot] && eq[slot] !== TEXTBOOK_ITEM[slot]).length;
}

function demonKingLines(s) {
  const eq = s.equipment;
  const pages = ['드디어 왔구나, 용사여. 어디 그 차림 좀 보자.'];
  for (const slot of ['head', 'weapon', 'boots']) {
    pages.push(KING_SLOT_LINES[slot][eq[slot] ?? 'null'] || '기묘한 장비로군.');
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
  blacksmith: blacksmithLines,
  village_guard: villageGuardLines,
  farmer: farmerLines,
  kid: kidLines,
  guard: guardLines,
  demon_king: demonKingLines,
});

export function getNpcLines(id, state) {
  return LINES_BY_ID[id](state);
}
