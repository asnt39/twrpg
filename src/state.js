import { createNpcs } from './npcs.js';

// Item definitions — any item can be equipped into ANY slot (head / weapon / boots)
export const ITEMS = Object.freeze({
  iron_sword: {
    id: 'iron_sword',
    name: '철검',
    spriteKey: 'iron_sword',
    shortDesc: '평범한 용사의 철검.',
    slotHint: {
      head: '머리에 꽂았다. 왠지 뾰족하다.',
      weapon: '정통 RPG처럼 휘둘러 풀을 벤다.',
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
});

export const EQUIP_SLOTS = Object.freeze([
  { id: 'head', label: '머리' },
  { id: 'weapon', label: '무기' },
  { id: 'boots', label: '신발' },
]);

export function createInitialState() {
  return {
    scene: 'title', // 'title' | 'playing' | 'glitch' | 'ending'
    tick: 0,
    elapsed: 0,
    hitStopFrames: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    glitchTimer: 0,
    glitchDuration: 1.05,

    player: {
      x: 9 * 16,       // pixel top-left of 16x16 body
      y: 6 * 16 + 4,
      vx: 0,
      vy: 0,
      facing: 'down',  // 'up' | 'down' | 'left' | 'right'
      moving: false,
      animTimer: 0,
      stepTimer: 0,
      scrapeTimer: 0,
      attackTimer: 0,
      attackCooldown: 0,
      attackDir: 'down',
      swordArcAngle: 0,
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

    // World entities
    npcs: createNpcs(),

    swordPedestal: {
      tileX: 12,
      tileY: 6,
      hasSword: true,
    },

    chest: {
      tileX: 3,
      tileY: 16,
      opened: false,
    },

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
      tileX: 15, // 2x2 tiles: 15..16 × 19..20
      tileY: 19,
      hp: 3,
      maxHp: 3,
      destroyed: false,
      flashTimer: 0,
    },

    portal: {
      tileX: 15, // 32x16, spans 15..16 on row 21
      tileY: 21,
    },

    projectiles: [], // spinning pig projectiles
    particles: [],   // dust, sparks, leaves, stone rubble
    floatingTexts: [], // pixel popups ("팅!", "1/3", "꿀!")

    // UI overlays during 'playing'
    dialogue: null, // { speaker, pages: string[], pageIndex, charCount, charTimer }
    inventoryOpen: false,
    ui: {
      focusArea: 'inventory', // 'inventory' | 'slots'
      invIndex: 0,
      slotIndex: 0,
      selectedItemId: null, // item picked up from inventory waiting for slot tap/confirm
      statusMsg: '',
      statusTimer: 0,
    },
    toast: null, // { text, timer, color }

    nearbyInteractable: null, // { type, x, y, bubble: '...' | '!' }

    // Persistent flags carried into Act 2 JSON terminal
    flags: {
      act: 1,
      talkedToElder: false,
      swordPickedUp: false,
      pigCaptured: false,
      swordBootsUsed: false,
      pigHatWorn: false,
      pigWeaponFired: false,
      swordGateBounce: false,
      gateHits: 0,
      gateDestroyed: false,
      bushesCut: 0,
      chestOpened: false,
    },
  };
}

export function getExportableGameState(state) {
  return {
    act: 2,
    carryOver: true,
    equipment: {
      head: state.equipment.head,
      weapon: state.equipment.weapon,
      boots: state.equipment.boots,
    },
    inventory: [...state.inventory],
    flags: {
      talkedToElder: state.flags.talkedToElder,
      swordPickedUp: state.flags.swordPickedUp,
      pigCaptured: state.flags.pigCaptured,
      swordBootsUsed: state.flags.swordBootsUsed,
      pigHatWorn: state.flags.pigHatWorn,
      pigWeaponFired: state.flags.pigWeaponFired,
      gateDestroyed: state.flags.gateDestroyed,
      bushesCut: state.flags.bushesCut,
      chestOpened: state.flags.chestOpened,
    },
  };
}
