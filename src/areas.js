import { TILE_SIZE } from './map.js';

// Every playable map is an area: a tile layout plus the props, doors and
// hazards placed on it. Mutable per-run data (chest opened, pot taken...)
// lives in state.props, keyed by prop id.
//
// Tile legend (shared by all layouts):
//   village   T tree · . grass · f flower · P path · W water · B bush
//             H/V fence · C cliff · D portal floor · S signpost · G gate floor
//   interior  X void · N wood wall · I window · _ wood floor · M doormat (exit)
//             K bookshelf · O stove · U barrel · R/r bed · Y table · h hay
//   castle    Z stone wall · c stone floor · q carpet · ^ spikes
//             L torch · A throne · J sign stand

const HOUSE_W = 64;
const HOUSE_H = 48;

function house(tileX, tileY, doorTo) {
  const x = tileX * TILE_SIZE;
  const y = tileY * TILE_SIZE;
  // Covers the roof too: houses back onto the tree line, and a gap there
  // would let the player vanish completely behind the roof.
  const col = { x: x + 4, y: y + 4, w: 56, h: 40 };
  return {
    x,
    y,
    w: HOUSE_W,
    h: HOUSE_H,
    col,
    door: {
      to: doorTo,
      // Strip just under the painted door; walking up into it enters.
      trigger: { x: x + 15, y: col.y + col.h, w: 12, h: 3 },
      dir: 'up',
    },
    // Where the player stands when coming back out.
    front: { x: x + 13, y: col.y + col.h - 3, facing: 'down' },
  };
}

const ELDER_HOUSE = house(3, 2, 'elder_house');
const FARMER_HOUSE = house(23, 3, 'farmer_house');

function tileSpawn(tileX, tileY, facing) {
  // Feet land inside the tile row, clear of the row below (exit mats).
  return { x: tileX * TILE_SIZE, y: tileY * TILE_SIZE, facing };
}

function exitMat(tileX, tileY, to, spawn) {
  return {
    to,
    trigger: { x: tileX * TILE_SIZE, y: tileY * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE },
    dir: 'down',
    spawn,
  };
}

export const AREAS = Object.freeze({
  village: {
    id: 'village',
    name: 'ACT 1 · 시작 마을',
    layout: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 1
      'TTT........TTTTTTTT...TTTTTTTTTT', // 2  elder house 3..6, farmer house 23..26 (one row lower, so the two aren't mirrors)
      'TT.......BB..TTTT..f..........TT', // 3
      'TT............................TT', // 4
      'TT..PPPPPPPPPPPPPPPPPPP.......TT', // 5
      'TT.............PP.....PPP..f..TT', // 6  elder 6,6 · spawn 9,6 · pedestal 12,6
      'TT.fTT.........PP...f.........TT', // 7
      'TT..T.....f..PPPPPP..HHHHHHHH.TT', // 8
      'TT..WWW......PPPPPP..V......V.TT', // 9  well 15..16 × 9..10, farmer 20,9
      'TTWWWWWPPPPPPPPPPPP..V......V.TT', // 10
      'TTWWWWW......PPPPPPPP.......V.TT', // 11 pasture opening at col 21
      'TT.WWWW........PP...S.......V.TT', // 12
      'TT..WW.f....f..PP....V......V.TT', // 13
      'TT..BB.....B...PP.f..V......V.TT', // 14
      'TT.BBBB.S...B.SPP..B.HHHHHHHH.TT', // 15
      'TTB.BB.........PP...B.....B...TT', // 16 chest 3,16 inside the thicket
      'TTBBBB..BBf....PP...TT..BB....TT', // 17
      'TTT..f.........PP....T..f...TTTT', // 18
      'CCCCCCCCCCCCCCCGGCCCCCCCCCCCCCCC', // 19 stone gate 15..16 × 19..20
      'CCCCCCCCCCCCCCCGGCCCCCCCCCCCCCCC', // 20
      'CCCCCCCCCCCCCCDDDDCCCCCCCCCCCCCC', // 21 portal 15..16
      'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', // 22
      'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', // 23
    ],
    buildings: [ELDER_HOUSE, FARMER_HOUSE],
    props: [
      { id: 'well', type: 'well', tileX: 15, tileY: 9 },
      { id: 'pedestal', type: 'pedestal', tileX: 12, tileY: 6 },
      { id: 'chest', type: 'chest', tileX: 3, tileY: 16 },
      { id: 'beehive', type: 'beehive', tileX: 14, tileY: 4 },
      { id: 'haybale', type: 'haybale', tileX: 22, tileY: 13 },
      { id: 'bucket', type: 'bucket', tileX: 17, tileY: 10 },
      { id: 'anvil', type: 'anvil', tileX: 10, tileY: 9 },
      { id: 'rock_west', type: 'rock', tileX: 6, tileY: 13 },
      { id: 'rock_east', type: 'rock', tileX: 27, tileY: 6 },
      // Scenery: solid, not interactive.
      { id: 'keg_elder', type: 'keg', tileX: 2, tileY: 6 },
      { id: 'crates_elder', type: 'crates', tileX: 7, tileY: 4 },
      { id: 'lamp_elder', type: 'lamp', tileX: 2, tileY: 5 },
      { id: 'crates_smith', type: 'crates', tileX: 8, tileY: 8 },
      { id: 'bench_smith', type: 'bench', tileX: 11, tileY: 11 },
      { id: 'woodpile_farm', type: 'woodpile', tileX: 27, tileY: 4 },
      { id: 'lamp_farm', type: 'lamp', tileX: 22, tileY: 7 },
      { id: 'veg_farm', type: 'veg_patch', tileX: 25, tileY: 7 },
      { id: 'lamp_gate', type: 'lamp', tileX: 17, tileY: 16 },
      {
        id: 'sign_gate', type: 'examine', speaker: '표지판', tileX: 14, tileY: 15,
        pages: ['[남쪽 돌문 → 마왕성]', '※ 경고: 돌문이 매우 단단함. 평범한 검 주의.'],
      },
      {
        id: 'sign_pasture', type: 'examine', speaker: '표지판', tileX: 20, tileY: 12,
        pages: ['[순돌이 목장]', '돼지를 함부로 주워 가지 마시오. 진짜로. — 목장 주인'],
      },
      {
        id: 'sign_thicket', type: 'examine', speaker: '표지판', tileX: 8, tileY: 15,
        pages: ['[출입 금지]', '덤불 너머에서 뭔가 반짝인다. 베고 들어갈 수만 있다면...'],
      },
    ],
    doors: [],
    // Pig stays inside the fenced pasture (pixel rect for its 16x16 top-left).
    pasture: { minX: 22 * TILE_SIZE, maxX: 26 * TILE_SIZE, minY: 9 * TILE_SIZE, maxY: 13 * TILE_SIZE + 8 },
    gate: { tileX: 15, tileY: 19 },
    portal: { tileX: 15, tileY: 21 },
  },

  elder_house: {
    id: 'elder_house',
    name: '촌장의 집',
    layout: [
      'XXXXXXXXXXXX', // 0
      'XNNKKNNINNIX', // 1
      'X_______OU_X', // 2  stove 8,2 holds the pot
      'X_R________X', // 3
      'X_r___Y____X', // 4
      'X__________X', // 5
      'X__________X', // 6
      'XXXXXMXXXXXX', // 7
    ],
    entry: tileSpawn(5, 6, 'up'),
    buildings: [],
    props: [
      { id: 'stove', type: 'stove', tileX: 8, tileY: 2 },
      {
        id: 'elder_books', type: 'examine', speaker: '책장', tileX: 3, tileY: 1,
        pages: [
          '[마왕 관찰일지 37권] 마왕은 의외로 옷차림에 엄청 까다롭다.',
          '"용사가 교과서대로 입고 오면 하품부터 한다" ...라고 적혀 있다.',
        ],
      },
      {
        id: 'elder_books2', type: 'examine', speaker: '책장', tileX: 4, tileY: 1,
        pages: ['[마왕성 시설 안내] 1층 낙석 구간, 경비 초소, 가시밭.', '귀퉁이에 낙서: "다 장비로 어떻게든 됨"'],
      },
      {
        id: 'elder_bed', type: 'examine', speaker: '침대', tileX: 2, tileY: 3,
        pages: ['촌장의 침대다. 베개 밑에 비상금은 없다.', '...상자에 넣어뒀으니까, 라고 베개에 적혀 있다.'],
      },
      {
        id: 'elder_barrel', type: 'examine', speaker: '항아리', tileX: 9, tileY: 2,
        pages: ['된장 항아리다. 냄새가 엄청나다.'],
      },
    ],
    doors: [exitMat(5, 7, 'village', ELDER_HOUSE.front)],
  },

  farmer_house: {
    id: 'farmer_house',
    name: '목장 주인의 집',
    layout: [
      'XXXXXXXXXXXX', // 0
      'XNNNNINKNINX', // 1
      'X_UU_______X', // 2
      'X_U______R_X', // 3
      'X____Y___r_X', // 4
      'X______hh__X', // 5
      'X______hh__X', // 6
      'XXXXXXMXXXXX', // 7
    ],
    entry: tileSpawn(6, 6, 'up'),
    buildings: [],
    props: [
      {
        id: 'farm_journal', type: 'examine', speaker: '책장', tileX: 7, tileY: 1,
        pages: [
          '[순돌이 성장일기] 3일차: 울타리에 박치기. 울타리가 부서졌다.',
          '41일차: 마을 돌문에 박치기 시도. 내가 말렸다. 돌문이 걱정돼서.',
        ],
      },
      {
        id: 'farm_barrel', type: 'examine', speaker: '사료통', tileX: 2, tileY: 2,
        pages: ['순돌이 사료가 가득하다. 백이십 근의 비결.'],
      },
      {
        id: 'farm_table', type: 'examine', speaker: '식탁', tileX: 5, tileY: 4,
        pages: [
          '편지가 놓여 있다. "마왕성 천장에서 돌이 떨어진다는 소문이..."',
          '"거기 가는 녀석은 머리에 뭐라도 꼭 쓰고 가야 할 텐데."',
        ],
      },
    ],
    doors: [exitMat(6, 7, 'village', FARMER_HOUSE.front)],
  },

  castle: {
    id: 'castle',
    name: 'ACT 2 · 마왕성 1층',
    darkFloor: true, // shadows switch to void so they still read
    layout: [
      'XXXXXXXXXXXXXXXXXXXX', // 0
      'XXXXXZZLZZZZLZZXXXXX', // 1
      'XXXXXccccAAccccXXXXX', // 2  throne 9..10
      'XXXXXccccqqccccXXXXX', // 3  demon king 9,3
      'XXXXXccccqqccccXXXXX', // 4
      'XXXXXccccqqccccXXXXX', // 5
      'XXXXXccccqqccccXXXXX', // 6
      'XXXXXccccqqccccXXXXX', // 7
      'XXXXXZZZZqqZZZZXXXXX', // 8
      'XXXXXXZccqqccZXXXXXX', // 9
      'XXXXXXLccqqccLXXXXXX', // 10  long hall to the throne room
      'XXXXXXZccqqccZXXXXXX', // 11
      'XXXXXXZccqqccZXXXXXX', // 12  pillars 7/12 × 12,17
      'XXXXXXLccqqccLXXXXXX', // 13  torches
      'XXXXXXZccqqccZXXXXXX', // 14
      'XXXXXXZccqqccZXXXXXX', // 15
      'XXXXXXLccqqccLXXXXXX', // 16  torches
      'XXXXXXZccqqccZXXXXXX', // 17
      'XXXXXXZccqqccZXXXXXX', // 18
      'XXXXXXLccqqccLXXXXXX', // 19  torches
      'XXXXXXZccqqccZXXXXXX', // 20
      'XXXXXXccccccccXXXXXX', // 21
      'XXXXXX^^^^^^^^XXXXXX', // 22  spike floor 22..28 (7 rows)
      'XXXXXX^^^^^^^^XXXXXX', // 23
      'XXXXXX^^^^^^^^XXXXXX', // 24
      'XXXXXX^^^^^^^^XXXXXX', // 25
      'XXXXXX^^^^^^^^XXXXXX', // 26
      'XXXXXX^^^^^^^^XXXXXX', // 27
      'XXXXXX^^^^^^^^XXXXXX', // 28
      'XXXXXXccccccccXXXXXX', // 29  spike checkpoint
      'XXXXXXZZZZcZZZXXXXXX', // 30  one-tile doorway, guard sleeps in it
      'XXXXXXZZZZcZZZXXXXXX', // 31
      'XXXXXXcJccccccXXXXXX', // 32  falling rock hall 32..38
      'XXXXXXccccccccXXXXXX', // 33
      'XXXXXXccccccccXXXXXX', // 34
      'XXXXXXccccccccXXXXXX', // 35
      'XXXXXXccccccccXXXXXX', // 36
      'XXXXXXccccccccXXXXXX', // 37
      'XXXXXXccccccccXXXXXX', // 38
      'XXXXXcJccccccJcXXXXX', // 39  signs
      'XXXXXXccccccccXXXXXX', // 40  slime room 40..42: three slimes wait here
      'XXXXXLccccccccLXXXXX', // 41  torches
      'XXXXXXccccccccXXXXXX', // 42
      'XXXXXccccccccccXXXXX', // 43
      'XXXXXccccccccccXXXXX', // 44
      'XXXXXccccccccccXXXXX', // 45  arrival
      'XXXXXccccDDccccXXXXX', // 46  return portal 9..10 → village
      'XXXXXccccccccccXXXXX', // 47
      'XXXXXXXXXXXXXXXXXXXX', // 48
    ],
    entry: tileSpawn(9, 45, 'up'),
    // The way home: drops the player back on the village side of the broken gate.
    portal: { tileX: 9, tileY: 46, to: 'village', spawn: tileSpawn(15, 18, 'up') },
    buildings: [],
    props: [
      { id: 'throne', type: 'throne', tileX: 9, tileY: 2 },
      { id: 'pillar_w1', type: 'pillar', tileX: 7, tileY: 12 },
      { id: 'pillar_e1', type: 'pillar', tileX: 12, tileY: 12 },
      { id: 'pillar_w2', type: 'pillar', tileX: 7, tileY: 17 },
      { id: 'pillar_e2', type: 'pillar', tileX: 12, tileY: 17 },
      {
        id: 'sign_rocks', type: 'examine', speaker: '안내판', tileX: 6, tileY: 39,
        pages: ['[낙석 주의] 이 앞 천장 공사 중. 머리 보호구 착용 필수.', '맨머리 통행 시 생명을 보장하지 않음. — 마왕성 시설관리팀'],
      },
      {
        id: 'sign_spikes', type: 'examine', speaker: '안내판', tileX: 13, tileY: 39,
        pages: ['[층별 안내] 슬라임 복도 → 낙석 구간 → 경비 초소 → 가시밭 → 긴 복도 → 알현실', '가시밭은 꽤 길다. 신발 없이 건너지 마시오. 진짜 아픔.'],
      },
      {
        id: 'sign_guard', type: 'examine', speaker: '안내판', tileX: 7, tileY: 32,
        pages: ['[경비 초소] 현재 취침 중. 조용히 하시오.', '(시끄럽게 하면 깰지도 모른다.)'],
      },
    ],
    doors: [],
    // Slime fight on the map. Walking into the room wakes them once, and
    // iron bars keep the north exit shut until all three are gone.
    battleZone: {
      trigger: { x: 6 * TILE_SIZE, y: 40 * TILE_SIZE, w: 8 * TILE_SIZE, h: 3 * TILE_SIZE - 4 },
      // Slimes never leave this box (feet coordinates).
      arena: { x: 6 * TILE_SIZE, y: 40 * TILE_SIZE + 8, w: 8 * TILE_SIZE, h: 3 * TILE_SIZE + 20 },
      seal: { row: 39, fromX: 7, toX: 12 }, // bars between the two signs
      spawns: [
        { x: 7 * TILE_SIZE + 12, y: 40 * TILE_SIZE + 14 },
        { x: 10 * TILE_SIZE, y: 40 * TILE_SIZE + 10 },
        { x: 12 * TILE_SIZE + 4, y: 40 * TILE_SIZE + 14 },
      ],
    },
    rockZone: {
      x: 6 * TILE_SIZE,
      y: 32 * TILE_SIZE,
      w: 8 * TILE_SIZE,
      h: 7 * TILE_SIZE,
      respawn: tileSpawn(9, 40, 'up'),
    },
    spikeRespawn: tileSpawn(10, 29, 'up'),
  },
});

export function getArea(id) {
  return AREAS[id];
}
