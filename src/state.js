import { createNpcs } from './npcs.js';
import { AREAS } from './areas.js';

// Item definitions — any item can be equipped into ANY slot (head / weapon / boots)
export const ITEMS = Object.freeze({
  iron_sword: {
    id: 'iron_sword',
    normal: true,
    name: '평범한 검',
    spriteKey: 'iron_sword',
    shortDesc: '어디서나 파는 평범한 검. 정말 평범하다.',
    slotHint: {
      head: '머리에 꽂았다. 왠지 뾰족하다.',
      weapon: '정통 RPG처럼 휘둘러 풀을 벤다. 그게 다다.',
      boots: '발밑에 묶었다! 걸을 때마다 바닥을 가른다.',
    },
  },
  village_pig: {
    id: 'village_pig',
    name: '마을 돼지',
    spriteKey: 'pig',
    shortDesc: '살아있는 마을 돼지. 묵직하다.',
    slotHint: {
      head: '머리 위에 올라탔다. 왠지 든든하다.',
      weapon: '공격 시 회전하며 날아간다! 돌문에 효과적.',
      boots: '발밑에서 끅끅거리며 구른다.',
    },
  },
  iron_pot: {
    id: 'iron_pot',
    name: '무쇠 냄비',
    spriteKey: 'iron_pot',
    shortDesc: '촌장 댁 무쇠 냄비. 엄청 시끄럽다.',
    slotHint: {
      head: '뒤집어 썼다. 투구 같다. 안 보인다.',
      weapon: '휘두르면 깡! 하고 온 동네가 울린다.',
      boots: '두 발을 넣었다. 걸을 때마다 땡그랑.',
    },
  },
  dentures: {
    id: 'dentures',
    name: '촌장님 틀니',
    spriteKey: 'dentures',
    shortDesc: '촌장님의 빛나는 틀니. 딱딱거린다.',
    slotHint: {
      head: '머리 위에 얹었다. 가끔 턱이 딱딱거린다.',
      weapon: '공격 시 앞을 앙! 깨문다! 의외로 위력적.',
      boots: '발밑에서 딱딱거리며 바닥을 씹고 다닌다.',
    },
  },
  beehive: {
    id: 'beehive',
    name: '벌집',
    spriteKey: 'beehive',
    shortDesc: '윙윙거리는 야생 벌집. 위험하다.',
    slotHint: {
      head: '머리에 썼다... 윙윙! 벌한테 쏘인다! (자해 주의)',
      weapon: '휘두르면 성난 벌 떼가 튀어나온다!',
      boots: '발밑에서 꿀이 찍찍, 벌들이 윙윙!',
    },
  },
  normal_hat: {
    id: 'normal_hat',
    name: '평범한 모자',
    spriteKey: 'normal_hat',
    normal: true,
    shortDesc: '갈색 챙 모자. 특별한 점이 하나도 없다.',
    slotHint: {
      head: '머리에 썼다. 평범하다. 그냥 모자다.',
      weapon: '모자를 손에 쥐었다. 휘두르면 바람 정도는 분다.',
      boots: '발에 끼웠다. 모자도 신발도 아닌 무언가가 됐다.',
    },
  },
  normal_shoes: {
    id: 'normal_shoes',
    name: '평범한 신발',
    spriteKey: 'normal_shoes',
    normal: true,
    shortDesc: '가죽 장화 한 켤레. 어디서나 볼 법한 물건.',
    slotHint: {
      head: '머리에 얹었다. 냄새가 조금 난다.',
      weapon: '신발 한 짝을 쥐었다. 때리면 철썩 소리 정도는 난다.',
      boots: '신었다. 발에 딱 맞는다. 그게 전부다.',
    },
  },
  haybale: {
    id: 'haybale',
    name: '건초 더미',
    spriteKey: 'haybale',
    shortDesc: '폭신하고 두꺼운 건초 더미. 쿠션감 최고.',
    slotHint: {
      head: '머리에 얹었다. 푹신해서 돌이 떨어져도 안 아플 듯.',
      weapon: '휘두르면 지푸라기가 사방으로 날린다.',
      boots: '발에 묶었다! 푹신해서 가시밭도 거뜬하다.',
    },
  },
});

// The plain set: does exactly what a normal item does, which in this game
// is nothing. Rocks, spikes and slimes go straight through it, whatever slot.
export function isNormalItem(itemId) {
  return !!(itemId && ITEMS[itemId] && ITEMS[itemId].normal);
}

export const EQUIP_SLOTS = Object.freeze([
  { id: 'head', label: '머리' },
  { id: 'weapon', label: '무기' },
  { id: 'boots', label: '신발' },
]);

// Initial mutable state for props that change during a run.
function createPropState() {
  const initial = {
    pedestal: () => ({ hasSword: true }),
    chest: () => ({ opened: false }),
    stove: () => ({ hasPot: true }),
    beehive: () => ({ present: true }),
    haybale: () => ({ present: true }),
  };
  const props = {};
  for (const area of Object.values(AREAS)) {
    for (const prop of area.props) {
      if (initial[prop.type]) props[prop.id] = initial[prop.type]();
    }
  }
  return props;
}

// The normal hat starts on the bench by the smithy; the normal shoes are in
// the thicket chest (handed out by game.openChest).
function createGroundItems() {
  return [
    { uid: 1, itemId: 'normal_hat', areaId: 'village', x: 13 * 16 + 10, y: 11 * 16 + 11, seeded: true },
  ];
}

export function createInitialState() {
  return {
    scene: 'title', // 'title' | 'intro' | 'playing' | 'glitch' | 'ending'
    intro: null,    // { index, chars, timer } during the opening lines
    areaId: 'village',
    tick: 0,
    elapsed: 0,
    hitStopFrames: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    glitchTimer: 0,
    glitchDuration: 1.05,
    fadeLevel: 0, // 0 clear → 1 black, drawn as a dither over the world
    areaBanner: null, // { text, timer }

    player: {
      x: 9 * 16,       // pixel top-left of 16x16 body
      y: 6 * 16 + 4,
      facing: 'down',  // 'up' | 'down' | 'left' | 'right'
      moving: false,
      animTimer: 0,
      stepTimer: 0,
      scrapeTimer: 0,
      attackTimer: 0,
      attackCooldown: 0,
      attackDir: 'down',
      invulnTimer: 0,
      beeStingTimer: 0,
      hp: 10,          // only slimes take it away; rocks and spikes send you back instead
      maxHp: 10,
      hurtTimer: 0,    // red blink after a slime hit
    },

    camera: {
      x: 0,
      y: 0,
    },

    equipment: {
      head: null,   // item id or null
      weapon: null, // item id or null
      boots: null,  // item id or null
    },

    inventory: [], // array of unequipped item ids

    // Items lying on the ground: dropped from the bag, or left out in Act 1.
    // { uid, itemId, areaId, x, y, seeded, dropAt?, fromX?, fromY? }; (x, y) is the ground point.
    groundItems: createGroundItems(),

    npcs: createNpcs(),
    props: createPropState(),

    fieldPig: {
      present: true,
      x: 24 * 16,
      y: 11 * 16,
      vx: 0,
      vy: 0,
      facing: 'left',
      moveTimer: 0.8,
      pauseTimer: 0.4,
      animTimer: 0,
    },

    gate: {
      hp: 3,
      maxHp: 3,
      destroyed: false,
      flashTimer: 0,
    },

    projectiles: [], // spinning pig projectiles
    rocks: [],       // falling rocks in the castle: { x, y, t, duration }
    rockSpawnTimer: 0,
    slimes: [],      // castle corridor slimes, see slimes.js
    encounter: null, // { t } while the encounter flash plays
    particles: [],   // dust, sparks, leaves, stone rubble, bees
    floatingTexts: [], // pixel popups ("팅!", "1/3", "꿀!")

    // UI overlays during 'playing'
    dialogue: null, // { speaker, pages: string[], pageIndex, charCount, charTimer }
    inventoryOpen: false,
    ui: {
      focusArea: 'inventory', // 'inventory' | 'slots'
      invIndex: 0,
      slotIndex: 0,
      drag: null, // active drag-and-drop gesture inside the inventory
      selectedItemId: null, // item picked up from inventory waiting for slot tap/confirm
      statusMsg: '',
      statusTimer: 0,
    },
    toast: null, // { text, timer, color }

    nearbyInteractable: null, // { kind, ref, x, y, bubble: '...' | '!' }

    // Persistent flags carried into the ending terminal
    flags: {
      act: 1,
      talkedToElder: false,
      swordPickedUp: false,
      pigCaptured: false,
      potTaken: false,
      denturesTaken: false,
      beehiveTaken: false,
      haybaleTaken: false,
      beeStings: 0,
      swordBootsUsed: false,
      pigHatWorn: false,
      pigWeaponFired: false,
      swordGateBounce: false,
      gateHits: 0,
      gateDestroyed: false,
      bushesCut: 0,
      chestOpened: false,
      rockBonks: 0,
      rockBlockedBy: null,     // item id worn on the head when a rock was stopped
      guardWokenBy: null,      // noise source that woke the castle guard
      spikesCrossedWith: null, // item id worn on the feet over the spikes
      spikeBonks: 0,
      potBanged: false,
      ruleBreaks: null,        // slots the demon king counted as rule-breaking
      act2Cleared: false,
      // Slime corridor. Runtime only: not part of the exported save shape.
      slimeBattleDone: false,
      slimeBattleResult: null, // 'won' once all three are down
      slimesDefeated: 0,
      slimeKnockouts: 0,
    },
  };
}

export function getExportableGameState(state) {
  const f = state.flags;
  return {
    act: f.act,
    carryOver: true,
    equipment: {
      head: state.equipment.head,
      weapon: state.equipment.weapon,
      boots: state.equipment.boots,
    },
    inventory: [...state.inventory],
    flags: {
      talkedToElder: f.talkedToElder,
      swordPickedUp: f.swordPickedUp,
      pigCaptured: f.pigCaptured,
      potTaken: f.potTaken,
      swordBootsUsed: f.swordBootsUsed,
      pigHatWorn: f.pigHatWorn,
      pigWeaponFired: f.pigWeaponFired,
      gateDestroyed: f.gateDestroyed,
      bushesCut: f.bushesCut,
      chestOpened: f.chestOpened,
      rockBlockedBy: f.rockBlockedBy,
      guardWokenBy: f.guardWokenBy,
      spikesCrossedWith: f.spikesCrossedWith,
      rockBonks: f.rockBonks,
      spikeBonks: f.spikeBonks,
      ruleBreaks: f.ruleBreaks,
      act2Cleared: f.act2Cleared,
    },
  };
}
