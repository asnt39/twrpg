import { PALETTE, PIXEL_KEY } from './palette.js';

// Confirmed 1:1 pixel-art sprite sheet sets and metadata paths.
export const SPRITE_SHEETS = Object.freeze({
  hero: {
    src: './assets/hero/twrpg_hero_eyes_fixed_160x128.png',
    cellW: 32,
    cellH: 32,
    cols: 5,
    rows: 4,
  },
  npcs: {
    src: './assets/npcs/twrpg_npcs_sheet_192x96.png',
    meta: './assets/npcs/meta.json',
    cellW: 48,
    cellH: 48,
    cols: 4,
    rows: 2,
  },
  objects: {
    src: './assets/objects/twrpg_act1_objects_sheet_360x40.png',
    meta: './assets/objects/meta.json',
    cellW: 40,
    cellH: 40,
    cols: 9,
    rows: 1,
  },
  tiles: {
    src: './assets/tiles/twrpg_act1_tiles_sheet_360x40.png',
    meta: './assets/tiles/meta.json',
    cellW: 40,
    cellH: 40,
    cols: 9,
    rows: 1,
  },
  // The plain gear set (normal hat, normal shoes): 2x1 of 40x40, same scale
  // and outline as the Act 1 objects sheet.
  gear: {
    src: './assets/objects/twrpg_normal_gear_80x40.png',
    meta: null,
    cellW: 40,
    cellH: 40,
    cols: 2,
    rows: 1,
  },
  // Act 2 battle enemy: 5x4 of 32x32. Rows down/left/right/up,
  // cols idle/squash/jump/attack/hurt; (row 3, col 4) is the melted "dead" cut.
  slime: {
    src: './assets/enemies/twrpg_slime_sheet_160x128.png',
    meta: './assets/enemies/meta.json',
    cellW: 32,
    cellH: 32,
    cols: 5,
    rows: 4,
  },
});

// Kept for backward compatibility / inspection
export const ASSET_MANIFEST = Object.freeze({
  hero: SPRITE_SHEETS.hero.src,
  npcs: SPRITE_SHEETS.npcs.src,
  objects: SPRITE_SHEETS.objects.src,
  tiles: SPRITE_SHEETS.tiles.src,
  slime: SPRITE_SHEETS.slime.src,
  gear: SPRITE_SHEETS.gear.src,
});

// Tight crops inside the 80x40 gear sheet. Fallback matrices: normal_hat, normal_shoes.
export const GEAR_CROPS = Object.freeze({
  normal_hat: [3, 15, 34, 22],
  normal_shoes: [43, 11, 33, 26],
});

// Sheet coords of the camera-facing (row 0) slime cells, plus the dead cut.
export const SLIME_CELLS = Object.freeze({
  idle: [0, 0],
  squash: [32, 0],
  jump: [64, 0],
  attack: [96, 0],
  hurt: [128, 0],
  dead: [128, 96],
});
// Sheet rows by facing. Row 3 (up) has no hurt cell: its col 4 is the
// melted "dead" cut, so a hurt slime facing up borrows the front row.
export const SLIME_ROWS = Object.freeze({ down: 0, left: 1, right: 2, up: 3 });

// Hero 5x4 walk sheet: row 0=down, 1=left, 2=right, 3=up; col 0=idle, 1..4=walk loop
export const HERO_ROW_MAP = Object.freeze({
  down: 0,
  left: 1,
  right: 2,
  up: 3,
});
export const HERO_WALK_LOOP = Object.freeze([1, 2, 3, 4]);

// Default NPC grid rects (48x48 cells, bottom-center grounded at y=47). Overridden by npcs/meta.json when loaded.
const DEFAULT_NPC_RECTS = {
  chief: [0, 0, 48, 48],
  blacksmith: [48, 0, 48, 48],
  guard: [96, 0, 48, 48],
  villager: [144, 0, 48, 48],
  boy: [0, 48, 48, 48],
  skeleton_guard: [48, 48, 48, 48],
  demonlord: [96, 48, 48, 48],
};

// Pixel-level fixes applied after deterministic 48->32 nearest-neighbor downsample
// so 1px sclera whites and villager mouth dropped at 2/3 ratio stay crisp across browsers.
const NPC_32_PIXEL_FIXES = Object.freeze({
  guard: [
    [15, 9, '#14121c'], [16, 9, '#14121c'], [19, 9, '#14121c'], [20, 9, '#14121c'],
    [15, 10, '#f9e6d6'], [16, 10, '#443738'], [19, 10, '#443738'], [20, 10, '#f9e6d6'],
  ],
  villager: [
    [13, 10, '#f1e8d7'], [14, 10, '#39272b'], [17, 10, '#39272b'], [18, 10, '#f1e8d7'],
    [15, 12, '#d07e64'], [16, 12, '#d07e64'],
  ],
});

// Map logical game NPC sprite keys to sheet IDs
export const NPC_KEY_TO_SHEET_ID = Object.freeze({
  elder: 'chief',
  chief: 'chief',
  blacksmith: 'blacksmith',
  village_guard: 'guard',
  farmer: 'villager',
  villager: 'villager',
  kid: 'boy',
  boy: 'boy',
  guard: 'skeleton_guard',
  skeleton_guard: 'skeleton_guard',
  demon_king: 'demonlord',
  demonlord: 'demonlord',
});

// Tight crop rects inside the 360x40 objects sheet (9x1, 40x40 cells)
const DEFAULT_OBJECT_CROPS = {
  pig: [3, 6, 33, 27],
  sword: [45, 5, 29, 30],
  cauldron: [84, 5, 31, 30],
  signpost: [125, 4, 30, 31],
  bucket: [167, 3, 26, 34],
  anvil: [204, 6, 32, 27],
  dentures: [244, 5, 32, 30],
  beehive: [284, 4, 31, 32],
  haybale: [323, 6, 34, 28],
};

export const OBJECT_KEY_TO_SHEET_ID = Object.freeze({
  pig: 'pig',
  village_pig: 'pig',
  iron_sword: 'sword',
  sword: 'sword',
  iron_pot: 'cauldron',
  cauldron: 'cauldron',
  signpost: 'signpost',
  bucket: 'bucket',
  anvil: 'anvil',
  dentures: 'dentures',
  beehive: 'beehive',
  haybale: 'haybale',
});

// Tight crop rects inside the 360x40 tiles/props sheet (9x1, 40x40 cells).
// Ground tiles have 3px transparent padding around a 34x34 seamless patch.
const DEFAULT_TILE_CROPS = {
  grass_plain: [3, 3, 34, 34],
  grass_flowers: [43, 3, 34, 34],
  dirt_path: [83, 3, 34, 34],
  tree: [126, 7, 28, 33],
  rock: [167, 18, 26, 22],
  fence: [203, 23, 34, 17],
  house: [243, 7, 34, 33],
  well: [288, 7, 24, 33],
  stone_gate: [323, 6, 34, 34],
};

export const TILESHEET_INDEX = Object.freeze({
  grass_plain: 0,
  grass_flowers: 1,
  dirt_path: 2,
  tree: 3,
  rock: 4,
  fence: 5,
  house: 6,
  well: 7,
  stone_gate: 8,
});

// Tiles drawn as `${key}_${frame}`; value is frames per second.
export const ANIMATED_TILES = Object.freeze({
  water: 2,
  torch: 6,
});

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function matrixToCanvas(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const { canvas, ctx } = createCanvas(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = PIXEL_KEY[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

function flipCanvasH(src) {
  const { canvas, ctx } = createCanvas(src.width, src.height);
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return canvas;
}

// Circular horizontal shift: keeps a tile seamless, used for water ripples.
function shiftRows(rows, n) {
  return rows.map((r) => r.slice(-n) + r.slice(0, -n));
}

// Idle-bob frame: the whole sprite drops by one pixel.
function bobRows(rows) {
  return ['.'.repeat(rows[0].length), ...rows.slice(0, -1)];
}

// Walk frame for front-facing 16x16 NPCs whose legs are '0ff0' blocks on
// row 13 with '000' soles on row 14: the leg starting at column `col`
// reaches one row lower, so alternating columns reads as a step.
function stepFoot(rows, col) {
  const out = rows.slice();
  const put = (y, x, str) => {
    out[y] = out[y].slice(0, x) + str + out[y].slice(x + str.length);
  };
  put(14, col, '0ff0');
  put(15, col, '000.');
  return out;
}

function rotateCanvas90(src, steps) {
  const { canvas, ctx } = createCanvas(src.width, src.height);
  ctx.translate(src.width / 2, src.height / 2);
  ctx.rotate((Math.PI / 2) * steps);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return canvas;
}

// --- 16x16 PIXEL MATRICES (Sweetie 16 ONLY) ---
// Legend:
// 0:#1a1c2c 1:#5d275d 2:#b13e53 3:#ef7d57 4:#ffcd75 5:#a7f070 6:#38b764 7:#257179
// 8:#29366f 9:#3b5dc9 a:#41a6f6 b:#73eff7 c:#f4f4f4 d:#94b0c2 e:#566c86 f:#333c57

const MATRICES = {
  // Fallback battle slime (front view) and its melted puddle.
  slime_0: [
    '................',
    '................',
    '................',
    '................',
    '......0000......',
    '....00555500....',
    '...0556655550...',
    '..055655556550..',
    '..056560056550..',
    '.05666600666650.',
    '.05666666666650.',
    '.06666622666660.',
    '.06666666666660.',
    '..066666666660..',
    '...0000000000...',
    '................',
  ],
  slime_dead_0: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '..5.........5...',
    '................',
    '.......0000.....',
    '..00005566000...',
    '.0566666666650..',
    '05666066066666.0',
    '.000000000000000',
    '................',
  ],
  player_down_0: [
    '....00000000....',
    '...0000000000...',
    '..002222222200..',
    '..000444444000..',
    '..044044440440..',
    '..044044440440..',
    '...0443443440...',
    '...0099999900...',
    '..0999a99a9990..',
    '..049994499940..',
    '..040999999040..',
    '...0088888800...',
    '...0088008800...',
    '...00ff00ff00...',
    '...0000..0000...',
    '................',
  ],
  player_down_1: [
    '................',
    '....00000000....',
    '...0000000000...',
    '..002222222200..',
    '..000444444000..',
    '..044044440440..',
    '..044044440440..',
    '...0443443440...',
    '..000999999000..',
    '..0499a99a9940..',
    '...0099449900...',
    '...0088888800...',
    '..00880..08800..',
    '..00ff0..0ff00..',
    '..0000....0000..',
    '................',
  ],
  player_up_0: [
    '....00000000....',
    '...0000000000...',
    '..002222222200..',
    '..000000000000..',
    '..000000000000..',
    '..000000000000..',
    '...0000000000...',
    '...0099999900...',
    '..099999999990..',
    '..049989989940..',
    '..040999999040..',
    '...0088888800...',
    '...0088008800...',
    '...00ff00ff00...',
    '...0000..0000...',
    '................',
  ],
  player_up_1: [
    '................',
    '....00000000....',
    '...0000000000...',
    '..002222222200..',
    '..000000000000..',
    '..000000000000..',
    '..000000000000..',
    '...0000000000...',
    '..000999999000..',
    '..049989989940..',
    '...0099999900...',
    '...0088888800...',
    '..00880..08800..',
    '..00ff0..0ff00..',
    '..0000....0000..',
    '................',
  ],
  player_right_0: [
    '....00000000....',
    '...0000000000...',
    '...0222222220...',
    '...0000444440...',
    '...0004440440...',
    '...0004440440...',
    '....00444430....',
    '....09999990....',
    '...0999a99990...',
    '...0999499440...',
    '....09999900....',
    '....0888880.....',
    '....0880880.....',
    '....0ff0ff0.....',
    '....0000000.....',
    '................',
  ],
  player_right_1: [
    '................',
    '....00000000....',
    '...0000000000...',
    '...0222222220...',
    '...0000444440...',
    '...0004440440...',
    '...0004440440...',
    '....00444430....',
    '...0099999900...',
    '...099a999940...',
    '....09949900....',
    '....0888880.....',
    '...0880.0880....',
    '...0ff0.0ff0....',
    '...000...000....',
    '................',
  ],

  elder_0: [
    '.....000000.....',
    '....0cccccc0....',
    '...0cdccccdc0...',
    '...0444444440...',
    '...0404444040...',
    '...0cccccccc0...',
    '..00cccccccc00..',
    '.03011cccc1100..',
    '.040111cc11100..',
    '.0301141141100..',
    '.0301111111100..',
    '.0301111111100..',
    '.0301111111100..',
    '.03000ffff0000..',
    '.000..0000......',
    '................',
  ],
  elder_1: [
    '................',
    '.....000000.....',
    '....0cccccc0....',
    '...0cdccccdc0...',
    '...0444444440...',
    '...0404444040...',
    '...0cccccccc0...',
    '.030cccccccc00..',
    '.04011cccc1100..',
    '.0301141141100..',
    '.0301111111100..',
    '.0301111111100..',
    '.0301111111100..',
    '.03000ffff0000..',
    '.000..0000......',
    '................',
  ],

  // Plain gear set (fallbacks for the gear sheet).
  normal_hat: [
    '................',
    '................',
    '................',
    '................',
    '.....000000.....',
    '....03433330....',
    '....03333330....',
    '...0333233330...',
    '...0333333330...',
    '..002222242200..',
    '.03322222422330.',
    '0333333333333330',
    '0233333333333320',
    '.02222222222220.',
    '..000000000000..',
    '................',
  ],
  normal_shoes: [
    '................',
    '................',
    '...00000........',
    '...02222000000..',
    '...033330222220.',
    '...033330333330.',
    '...033330333330.',
    '...033330333330.',
    '..0333330333330.',
    '.03433330333330.',
    '0333333303333330',
    '0333333300333330',
    '0222222200222220',
    '.0000000..000000',
    '................',
    '................',
  ],

  iron_sword: [
    '............000.',
    '...........0cc0.',
    '..........0cbd0.',
    '.........0cbde0.',
    '........0cbde0..',
    '.......0cbde0...',
    '......0cbde0....',
    '.....0cbde0.....',
    '..000cbde0......',
    '..044cde0.......',
    '...04440........',
    '...034440.......',
    '..0330040.......',
    '.0430..00.......',
    '.000............',
    '................',
  ],

  pig_right_0: [
    '................',
    '................',
    '.........00..00.',
    '........03200320',
    '...0000003333330',
    '..03344333333330',
    '.023444333330330',
    '0203333333333220',
    '.003333333332020',
    '..03333333333220',
    '..0233333333330.',
    '...00222222200..',
    '...0020..0020...',
    '...0000..0000...',
    '................',
    '................',
  ],
  pig_right_1: [
    '................',
    '................',
    '................',
    '.........00..00.',
    '........03200320',
    '...0000003333330',
    '.003344333333330',
    '0203444333330330',
    '.003333333333220',
    '..03333333332020',
    '..02333333333220',
    '...00222222200..',
    '..0020....0200..',
    '..0000....0000..',
    '................',
    '................',
  ],

  pedestal: [
    '................',
    '................',
    '................',
    '..000000000000..',
    '.044dddddddd440.',
    '.0decccccccced0.',
    '..00eeeeeeee00..',
    '...0deeeeeed0...',
    '...0deffffed0...',
    '...0deffffed0...',
    '...0deeeeeed0...',
    '..00deeeeeed00..',
    '.0deeeeeeeeeed0.',
    '.0ffffffffffff0.',
    '.00000000000000.',
    '................',
  ],

  // --- 16x16 MAP TILES ---
  grass_0: [
    '6666666666666666',
    '6666666666666666',
    '6665666666666666',
    '6666666666667666',
    '6666666666666666',
    '6666666666666666',
    '6666666665666666',
    '6666666666666666',
    '6666666666666666',
    '6676666666666666',
    '6666666666666666',
    '6666666666666566',
    '6666666666666666',
    '6666656666666666',
    '6666666666766666',
    '6666666666666666',
  ],
  grass_1: [
    '6666666666666666',
    '6666666665666666',
    '6666666666666666',
    '6666666666666666',
    '6656666666666666',
    '6666666666676666',
    '6666666666666666',
    '6666666666666666',
    '6666676666666666',
    '6666666666665666',
    '6666666666666666',
    '6666666666666666',
    '6676666666666666',
    '6666666656666666',
    '6666666666666666',
    '6666666666666666',
  ],
  flower_0: [
    '6666666666666666',
    '6666666666666666',
    '6664666666666666',
    '664c466666666666',
    '6664666666666666',
    '66676666666b6666',
    '6666666666bcb666',
    '66666666666b6666',
    '6666666666676666',
    '6666666666666666',
    '6666626666666666',
    '6666242666666666',
    '6666626666666666',
    '6666676666665666',
    '6666666666666666',
    '6666666666666666',
  ],
  path: [
    'fdddddeefdddddde',
    'dccccddedcccccde',
    'dddddddffdddddde',
    'dddddddefdddddde',
    'eeeeeeeffeeeeeef',
    'ffffffffffffffff',
    'efddddddffddddde',
    'edcccccdefccccde',
    'edddddddffddddde',
    'edddddddffddddde',
    'efeeeeeeffeeeeef',
    'ffffffffffffffff',
    'fdddddddeefdddde',
    'dccccccddedcccde',
    'ddddddddffddddde',
    'eeeeeeeeffeeeeef',
  ],
  path_scratched: [
    'fdddddeefdddddde',
    'dccccddedcccccde',
    'dd0dd0dffdddddde',
    'ddd0dd0efdddddde',
    'eeee0ee0feeeeeef',
    'fffff0ff0fffffff',
    'efdddd0f0dddddde',
    'edccccc0ef0cccde',
    'eddddddd0f0dddde',
    'edddddddd0f0ddde',
    'efeeeeeeff0e0eef',
    'fffffffffff0f0ff',
    'fdddddddeefdddde',
    'dccccccddedcccde',
    'ddddddddffddddde',
    'eeeeeeeeffeeeeef',
  ],
  grass_scratched: [
    '6666666666666666',
    '6666666666666666',
    '6670666666666666',
    '6667066706666666',
    '6666706670666666',
    '6666670667066666',
    '6666667066706666',
    '6666666706670666',
    '6666666670667066',
    '6666666667066666',
    '6666666666706666',
    '6666566666666666',
    '6666666666666666',
    '6666666666665666',
    '6666666666666666',
    '6666666666666666',
  ],
  bush: [
    '6666000000006666',
    '6600555665550066',
    '6055556666555506',
    '6055665555665506',
    '0566555665556650',
    '0566666666666650',
    '0666556666556660',
    '0667666666667660',
    '0677766776677760',
    '0777777777777770',
    '0770777777770770',
    '6077777777777706',
    '6007777777777006',
    '6600000000000066',
    '6667777777777666',
    '6666666666666666',
  ],
  bush_cut: [
    '6666666666666666',
    '6666666666666666',
    '6666666666666666',
    '6665666666666666',
    '6666666666656666',
    '6666666666666666',
    '6666666666666666',
    '6666000000006666',
    '6660565656560666',
    '6607767777677066',
    '6607777777777066',
    '6660000000000666',
    '6666677777766666',
    '6656666666666666',
    '6666666666656666',
    '6666666666666666',
  ],
  fence_h: [
    '6666666666666666',
    '6600006666000066',
    '6604306666043066',
    '0003300000033000',
    '4443344444433444',
    '3333333333333333',
    '2222222222222222',
    '0003200000032000',
    '6603206666032066',
    '0003200000032000',
    '4443244444432444',
    '3333233333332333',
    '2222222222222222',
    '0002200000022000',
    '6600006666000066',
    '6677776666777766',
  ],
  fence_v: [
    '6666600000666666',
    '6666604330666666',
    '6666603320666666',
    '6666603320666666',
    '6666604330666666',
    '6666603320666666',
    '6666603320666666',
    '6666602220666666',
    '6666604330666666',
    '6666603320666666',
    '6666603320666666',
    '6666604330666666',
    '6666603320666666',
    '6666602220666666',
    '6666600000666666',
    '6666677777666666',
  ],
  tree: [
    '7777000000007777',
    '7700555665550077',
    '7055556666555507',
    '0556655555566550',
    '0566665555666650',
    '0666666666666660',
    '0667666666667660',
    '0777766776677770',
    '0777777777777770',
    '7077777777777707',
    '7700077777700077',
    '7777003322007777',
    '7777703322077777',
    '7777703221077777',
    '7777000000007777',
    '7777777777777777',
  ],
  cliff_wall: [
    '0000000000000000',
    'ffffffffffffffff',
    'feeeeffeeeeffeee',
    'eddddeeddddeeddd',
    'effffefffffeffff',
    'ffffffffffffffff',
    'feffeeeeffeeeeff',
    'edfeddddeedddded',
    'effeffffefffffef',
    'ffffffffffffffff',
    'feeeeffeeeeffeee',
    'efffffefffffefff',
    'ffffffffffffffff',
    '00f0000f0000f000',
    '0000000000000000',
    '0000000000000000',
  ],
  dark_floor: [
    '0000000000000000',
    '0ffffffffffffff0',
    '0f000000000000f0',
    '0f088888888880f0',
    '0f08ffffffff80f0',
    '0f08f000000f80f0',
    '0f08f008800f80f0',
    '0f08f089980f80f0',
    '0f08f089980f80f0',
    '0f08f008800f80f0',
    '0f08f000000f80f0',
    '0f08ffffffff80f0',
    '0f088888888880f0',
    '0f000000000000f0',
    '0ffffffffffffff0',
    '0000000000000000',
  ],
  signpost: [
    '6666666666666666',
    '6600000000000066',
    '6604444444444066',
    '6603300000033066',
    '6603333333333066',
    '6603300000333066',
    '6602222222222066',
    '6600000000000066',
    '6666660320666666',
    '6666660320666666',
    '6666660320666666',
    '6666660320666666',
    '6666660210666666',
    '6666660000666666',
    '6666677777766666',
    '6666666666666666',
  ],
  water_0: [
    '9999999999999999',
    '999aaa9999999999',
    '99a999a999999999',
    '9999999999999999',
    '9999999999aaa999',
    '999999999a999a99',
    '9999999999999999',
    '99999b9999999999',
    '9999999999999999',
    '9aaa99999999b999',
    'a999a99999999999',
    '99999999999aaa99',
    '9999999999a999a9',
    '9999999999999999',
    '999999b999999999',
    '9999999999999999',
  ],

  chest_closed: [
    '................',
    '................',
    '...0000000000...',
    '..033333333330..',
    '..032222222230..',
    '..032222222230..',
    '..000000000000..',
    '..0dd004400dd0..',
    '..033004400330..',
    '..032222222230..',
    '..032222222230..',
    '..0dd222222dd0..',
    '..033333333330..',
    '..000000000000..',
    '...7777777777...',
    '................',
  ],
  chest_open: [
    '...0000000000...',
    '..032222222230..',
    '..033333333330..',
    '..000000000000..',
    '..0ffffffffff0..',
    '..0ffccccffff0..',
    '..0ffcddcffff0..',
    '..000000000000..',
    '..0dd000000dd0..',
    '..033222222330..',
    '..032222222230..',
    '..0dd222222dd0..',
    '..033333333330..',
    '..000000000000..',
    '...7777777777...',
    '................',
  ],

  farmer_0: [
    '.....000000.....',
    '....03333330....',
    '...0322222230...',
    '.00333333333300.',
    '..000444444000..',
    '...0404444040...',
    '...0443443440...',
    '....00444400....',
    '...0222222220...',
    '..022122221220..',
    '..042222222240..',
    '..040988889040..',
    '...0888888880...',
    '...00ff00ff00...',
    '...0000..0000...',
    '................',
  ],

  kid_0: [
    '................',
    '................',
    '................',
    '.....000000.....',
    '....03333330....',
    '...0333333330...',
    '...0344444430...',
    '...0404444040...',
    '...0444224440...',
    '....00444400....',
    '...0aaccccaa0...',
    '..04aaaaaaaa40..',
    '...0aaccccaa0...',
    '....0ff00ff0....',
    '....000..000....',
    '................',
  ],
};

Object.assign(MATRICES, {
  iron_pot: [
    '................',
    '................',
    '................',
    '................',
    '..000000000000..',
    '.0dcccccccccdd0.',
    '0f0eeeeeeeeee0f0',
    '00feeeeeeeeeef00',
    '..0eedeeeeeeef0.',
    '..0edeeeeeeeef0.',
    '..0efeeeeeeeff0.',
    '..0ffffffffff0..',
    '...0000000000...',
    '................',
    '................',
    '................',
  ],

  rock: [
    '................',
    '................',
    '.....000000.....',
    '...00deeeee00...',
    '..0ddeeeeeeef0..',
    '.0deeeeeeeeeff0.',
    '.0eeeeeefeeeff0.',
    '.0eeeefeeeeeff0.',
    '.0eeeeeeeeefff0.',
    '..0feeeeeefff0..',
    '...00ffffff00...',
    '.....000000.....',
    '................',
    '................',
    '................',
    '................',
  ],

  guard_0: [
    '.....000000.....',
    '....0eeeeee0....',
    '...0eddddddde0..',
    '...0cccccccc0...',
    '...0c00cc00c0...',
    '...0c22cc22c0...',
    '...0cccccccc0...',
    '....0c0c0c0c0...',
    '.....000000.....',
    '...0eeeeeeee0...',
    '..0deeceeceed0..',
    '..0c0eeeeee0c0..',
    '...00eeeeee00...',
    '....0c0..0c0....',
    '....000..000....',
    '................',
  ],

  // Pot held in one hand: an 8x8 so it never needs fractional scaling.
  iron_pot_held: [
    '........',
    '.000000.',
    '0dccccd0',
    '0eeeeee0',
    '0edeeef0',
    '0eeeeff0',
    '.0ffff0.',
    '..0000..',
  ],
  // Matches the 3D king: gunmetal plate, crescent horns, ember visor and seams, gold belt, red cape.
  demon_king_0: [
    '.0f0........0f0.',
    '.0e0........0e0.',
    '..0e00000000e0..',
    '...0eeeeeeee0...',
    '...0ffffffff0...',
    '...0f3ffff3f0...',
    '...0fff33fff0...',
    '....0ffffff0....',
    '..0002ffff2000..',
    '.02ffff33ffff20.',
    '.02ffffffffff20.',
    '.02ff333333ff20.',
    '.022f444444f220.',
    '..022ffffff220..',
    '...0000000000...',
    '................',
  ],
});

// Sleeping guard: same skeleton with the eye sockets shut.
MATRICES.guard_sleep_0 = MATRICES.guard_0.map((row, i) => {
  if (i === 4) return '...0cccccccc0...';
  if (i === 5) return '...0c00cc00c0...';
  return row;
});

MATRICES.water_1 = shiftRows(MATRICES.water_0, 3);
MATRICES.guard_1 = bobRows(MATRICES.guard_0);
MATRICES.guard_sleep_1 = bobRows(MATRICES.guard_sleep_0);
MATRICES.demon_king_1 = bobRows(MATRICES.demon_king_0);
MATRICES.castle_sign = MATRICES.signpost.map((row) => row.replace(/6/g, 'f').replace(/7/g, '0'));
MATRICES.farmer_1 = bobRows(MATRICES.farmer_0);
MATRICES.kid_1 = bobRows(MATRICES.kid_0);
MATRICES.kid_walk_0 = stepFoot(MATRICES.kid_0, 4);
MATRICES.kid_walk_1 = stepFoot(MATRICES.kid_0, 8);
MATRICES.blacksmith_0 = MATRICES.farmer_0;
MATRICES.blacksmith_1 = MATRICES.farmer_1;
MATRICES.village_guard_0 = MATRICES.guard_0;
MATRICES.village_guard_1 = MATRICES.guard_1;
MATRICES.dentures = [
  '................',
  '....00000000....',
  '..002222222200..',
  '.02233333333220.',
  '.00cccccccccc00.',
  '..0c0cc0cc0cc0..',
  '..000000000000..',
  '................',
  '..000000000000..',
  '..0c0cc0cc0cc0..',
  '.00cccccccccc00.',
  '.02233333333220.',
  '..002222222200..',
  '....00000000....',
  '................',
  '................',
];
MATRICES.beehive = [
  '.....000000.....',
  '....04444440....',
  '...0333333330...',
  '..044444444440..',
  '..033333333330..',
  '.04444444444440.',
  '.03333000333330.',
  '.04444000444440.',
  '.03333000333330.',
  '..044444444440..',
  '..033333333330..',
  '...0444444440...',
  '....03333330....',
  '.....000000.....',
  '................',
  '................',
];
MATRICES.haybale = [
  '................',
  '................',
  '....00000000....',
  '..004443444400..',
  '.04434444344340.',
  '.03444344443440.',
  '.04333333333340.',
  '.04444344434440.',
  '.03443444344340.',
  '.04434434443440.',
  '.04333333333340.',
  '..034434443430..',
  '...0000000000...',
  '................',
  '................',
  '................',
];
MATRICES.bucket = [
  '....00000000....',
  '...030....030...',
  '..030000000030..',
  '..00aaaaaaaa00..',
  '..030bbbbbb030..',
  '..033000000330..',
  '..0eeeeeeeeee0..',
  '..033333333330..',
  '...0333333330...',
  '...0eeeeeeee0...',
  '...0333333330...',
  '....03333330....',
  '....00000000....',
  '................',
  '................',
  '................',
];
MATRICES.anvil = [
  '................',
  '................',
  '................',
  '..000000000000..',
  '.0dddddddddddd0.',
  '0eeeeeeeeeeeeee0',
  '.0000eeeeee0000.',
  '....0ffffff0....',
  '....0eeeeee0....',
  '...0ffffffff0...',
  '..0eeeeeeeeee0..',
  '..000000000000..',
  '................',
  '................',
  '................',
  '................',
];

// Procedural pixel-art builders for larger composite fallback sprites (house, gate, portal)
function buildHouseCanvas() {
  const { canvas, ctx } = createCanvas(64, 48);
  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Chimney
  px(48, 2, 8, 12, PALETTE.VOID);
  px(49, 3, 6, 10, PALETTE.SLATE);
  px(49, 3, 6, 2, PALETTE.SILVER);

  // Pitched roof (crimson + purple shingle shadows)
  for (let row = 0; row < 20; row++) {
    const inset = Math.max(0, 10 - Math.floor(row * 0.6));
    px(inset, 4 + row, 64 - inset * 2, 1, PALETTE.VOID);
    if (row > 0 && row < 19) {
      const innerX = inset + 1;
      const innerW = 64 - inset * 2 - 2;
      const bandColor = row % 4 === 0 ? PALETTE.PURPLE : row % 4 === 1 ? PALETTE.ORANGE : PALETTE.CRIMSON;
      px(innerX, 4 + row, innerW, 1, bandColor);
      // Shingle ticks
      for (let sx = innerX + ((row % 2) * 3); sx < innerX + innerW - 1; sx += 6) {
        px(sx, 4 + row, 1, 1, PALETTE.PURPLE);
      }
    }
  }
  // Roof eaves shadow
  px(2, 24, 60, 2, PALETTE.VOID);

  // House body (plaster walls + timber beams)
  px(4, 26, 56, 20, PALETTE.VOID);
  px(5, 26, 54, 18, PALETTE.WHITE);
  px(5, 26, 54, 3, PALETTE.SILVER); // shadow under eaves
  px(5, 41, 54, 3, PALETTE.SLATE);  // stone foundation

  // Timber columns
  px(5, 26, 3, 18, PALETTE.ORANGE);
  px(56, 26, 3, 18, PALETTE.ORANGE);
  px(5, 26, 1, 18, PALETTE.CRIMSON);
  px(58, 26, 1, 18, PALETTE.CRIMSON);

  // Wooden door (center-left)
  px(15, 31, 12, 14, PALETTE.VOID);
  px(16, 32, 10, 13, PALETTE.ORANGE);
  px(17, 33, 8, 12, PALETTE.CRIMSON);
  px(19, 33, 1, 12, PALETTE.PURPLE);
  px(22, 33, 1, 12, PALETTE.PURPLE);
  px(24, 38, 2, 2, PALETTE.GOLD); // doorknob

  // Warm glowing window (right)
  px(35, 31, 14, 10, PALETTE.VOID);
  px(36, 32, 12, 8, PALETTE.GOLD);
  px(37, 33, 4, 3, PALETTE.WHITE);
  px(41, 32, 2, 8, PALETTE.VOID);
  px(36, 35, 12, 2, PALETTE.VOID);
  // Window sill
  px(34, 41, 16, 2, PALETTE.ORANGE);
  px(34, 42, 16, 1, PALETTE.VOID);

  // Ground shadow
  px(4, 46, 56, 2, PALETTE.TEAL);

  return canvas;
}

// 32x32 stone well with a small shingle roof and a bucket on a rope.
function buildWellCanvas() {
  const { canvas, ctx } = createCanvas(32, 32);
  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Ground shadow
  px(3, 29, 26, 3, PALETTE.TEAL);

  // Roof
  for (let row = 0; row < 6; row++) {
    const inset = 5 - row;
    px(inset, row, 32 - inset * 2, 1, PALETTE.VOID);
    if (row > 0) px(inset + 1, row, 30 - inset * 2, 1, row % 2 ? PALETTE.CRIMSON : PALETTE.PURPLE);
  }
  px(0, 6, 32, 1, PALETTE.VOID);

  // Posts
  for (const x of [4, 25]) {
    px(x, 7, 3, 10, PALETTE.VOID);
    px(x + 1, 7, 1, 10, PALETTE.ORANGE);
  }

  // Rope and bucket
  px(15, 7, 1, 5, PALETTE.GOLD);
  px(13, 11, 6, 4, PALETTE.VOID);
  px(14, 12, 4, 2, PALETTE.ORANGE);

  // Stone ring: rim, dark water opening, brick body
  px(2, 15, 28, 15, PALETTE.VOID);
  px(3, 16, 26, 3, PALETTE.SILVER);
  px(6, 16, 20, 2, PALETTE.NAVY);
  px(9, 16, 4, 1, PALETTE.SKY);
  px(3, 19, 26, 10, PALETTE.SLATE);
  for (let row = 0; row < 3; row++) {
    const y = 20 + row * 3;
    px(3, y + 2, 26, 1, PALETTE.DARK_SLATE);
    for (let x = 3 + (row % 2) * 3; x < 29; x += 6) {
      px(x, y, 1, 2, PALETTE.DARK_SLATE);
    }
  }
  px(3, 19, 26, 1, PALETTE.SILVER);

  return canvas;
}

// --- Procedural interior / castle tiles -----------------------------------

function tileCanvas(paint) {
  const { canvas, ctx } = createCanvas(16, 16);
  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  paint(px);
  return canvas;
}

// Long planks with quiet grain. Gold is kept for specks only, so the floor
// sits behind the furniture instead of competing with it.
function paintWoodFloor(px) {
  px(0, 0, 16, 16, PALETTE.ORANGE);
  for (let row = 0; row < 2; row++) {
    const y = row * 8;
    px(0, y + 7, 16, 1, PALETTE.CRIMSON); // gap between plank rows
    const seam = row ? 12 : 3;
    px(seam, y, 1, 7, PALETTE.CRIMSON); // butt joint
    px(row ? 2 : 7, y + 3, 4, 1, PALETTE.CRIMSON); // grain
    px(row ? 8 : 14, y + 2, 1, 1, PALETTE.GOLD);
  }
}

function paintCastleFloor(px) {
  px(0, 0, 16, 16, PALETTE.VOID);
  for (const [x, y] of [[0, 0], [8, 0], [4, 8], [12, 8], [-4, 8]]) {
    px(x + 1, y + 1, 7, 7, PALETTE.DARK_SLATE);
    px(x + 1, y + 1, 7, 1, PALETTE.SLATE);
  }
}

const TILE_PAINTERS = {
  void: (px) => px(0, 0, 16, 16, PALETTE.VOID),

  floor_wood: paintWoodFloor,

  wall_wood: (px) => {
    px(0, 0, 16, 16, PALETTE.CRIMSON);
    for (let x = 0; x < 16; x += 4) px(x, 0, 1, 13, PALETTE.PURPLE);
    px(0, 0, 16, 2, PALETTE.PURPLE);
    px(0, 12, 16, 1, PALETTE.VOID);
    px(0, 13, 16, 3, PALETTE.ORANGE);
    px(0, 15, 16, 1, PALETTE.CRIMSON);
  },

  window: (px) => {
    TILE_PAINTERS.wall_wood(px);
    px(3, 2, 10, 9, PALETTE.VOID);
    px(4, 3, 8, 7, PALETTE.SKY);
    px(4, 3, 8, 2, PALETTE.CYAN);
    px(7, 3, 2, 7, PALETTE.ORANGE); // frame cross
    px(4, 6, 8, 1, PALETTE.ORANGE);
    px(5, 4, 1, 1, PALETTE.WHITE);
    px(3, 11, 10, 1, PALETTE.ORANGE); // sill
  },

  doormat: (px) => {
    paintWoodFloor(px);
    px(1, 2, 14, 12, PALETTE.VOID);
    px(2, 3, 12, 10, PALETTE.TEAL);
    for (let y = 5; y < 12; y += 3) px(3, y, 10, 1, PALETTE.GREEN);
  },

  bookshelf: (px) => {
    px(0, 0, 16, 16, PALETTE.VOID);
    px(1, 0, 14, 16, PALETTE.CRIMSON);
    const books = [PALETTE.BLUE, PALETTE.GOLD, PALETTE.GREEN, PALETTE.SKY, PALETTE.PURPLE, PALETTE.ORANGE];
    for (let shelf = 0; shelf < 3; shelf++) {
      const y = 1 + shelf * 5;
      for (let i = 0; i < 6; i++) {
        const h = 3 + ((i + shelf) % 2);
        px(2 + i * 2, y + 4 - h, 2, h, books[(i * 2 + shelf) % books.length]);
      }
      px(1, y + 4, 14, 1, PALETTE.ORANGE);
    }
  },

  stove: (px) => {
    paintWoodFloor(px);
    px(1, 3, 14, 13, PALETTE.VOID);
    px(2, 4, 12, 11, PALETTE.DARK_SLATE);
    px(2, 4, 12, 1, PALETTE.SLATE);
    px(4, 9, 8, 5, PALETTE.VOID);
    px(5, 11, 6, 3, PALETTE.ORANGE);
    px(6, 12, 4, 2, PALETTE.GOLD);
  },

  barrel: (px) => {
    paintWoodFloor(px);
    px(3, 1, 10, 14, PALETTE.VOID);
    px(4, 2, 8, 12, PALETTE.ORANGE);
    px(4, 2, 2, 12, PALETTE.GOLD);
    px(10, 2, 2, 12, PALETTE.CRIMSON);
    px(3, 4, 10, 1, PALETTE.SLATE);
    px(3, 11, 10, 1, PALETTE.SLATE);
  },

  bed_head: (px) => {
    paintWoodFloor(px);
    px(1, 0, 14, 16, PALETTE.VOID);
    px(2, 1, 12, 15, PALETTE.ORANGE);
    px(3, 3, 10, 5, PALETTE.WHITE);
    px(3, 7, 10, 1, PALETTE.SILVER);
    px(2, 10, 12, 6, PALETTE.BLUE);
    px(2, 10, 12, 1, PALETTE.SKY);
  },

  bed_foot: (px) => {
    paintWoodFloor(px);
    px(1, 0, 14, 15, PALETTE.VOID);
    px(2, 0, 12, 13, PALETTE.BLUE);
    px(4, 3, 8, 1, PALETTE.SKY);
    px(4, 8, 8, 1, PALETTE.SKY);
    px(2, 13, 12, 2, PALETTE.ORANGE);
  },

  table: (px) => {
    paintWoodFloor(px);
    px(1, 3, 14, 8, PALETTE.VOID);
    px(2, 4, 12, 6, PALETTE.GOLD);
    px(2, 9, 12, 1, PALETTE.ORANGE);
    px(3, 11, 2, 4, PALETTE.VOID);
    px(11, 11, 2, 4, PALETTE.VOID);
  },

  hay: (px) => {
    paintWoodFloor(px);
    px(0, 1, 16, 14, PALETTE.GOLD);
    for (let i = 0; i < 9; i++) px((i * 7) % 15, 2 + ((i * 5) % 12), 2, 1, PALETTE.ORANGE);
  },

  castle_floor: paintCastleFloor,

  castle_wall: (px) => {
    px(0, 0, 16, 16, PALETTE.VOID);
    for (let row = 0; row < 3; row++) {
      const offset = row % 2 ? 4 : 0;
      for (let x = -8 + offset; x < 16; x += 8) {
        px(x + 1, row * 5 + 1, 7, 4, PALETTE.SLATE);
        px(x + 1, row * 5 + 1, 7, 1, PALETTE.SILVER);
      }
    }
    px(0, 15, 16, 1, PALETTE.DARK_SLATE);
  },

  carpet: (px) => {
    px(0, 0, 16, 16, PALETTE.CRIMSON);
    for (let y = 2; y < 16; y += 6) {
      px(7, y, 2, 2, PALETTE.GOLD);
      px(6, y + 1, 4, 1, PALETTE.PURPLE);
    }
  },

  spikes: (px) => {
    paintCastleFloor(px);
    for (const [x, y] of [[1, 2], [9, 2], [5, 9], [13, 9]]) {
      px(x, y + 5, 5, 1, PALETTE.VOID);
      px(x + 1, y + 2, 3, 3, PALETTE.SILVER);
      px(x + 2, y, 1, 2, PALETTE.WHITE);
      px(x + 3, y + 2, 1, 3, PALETTE.SLATE);
    }
  },

  throne_base: paintCastleFloor, // under the throne prop; separate key so it can't shadow the 32x32 sprite
};

function buildTorchTile(frame) {
  return tileCanvas((px) => {
    TILE_PAINTERS.castle_wall(px);
    px(6, 9, 4, 5, PALETTE.VOID);
    px(7, 9, 2, 4, PALETTE.ORANGE);
    const lean = frame ? 1 : 0;
    px(5 + lean, 3, 6, 6, PALETTE.VOID);
    px(6 + lean, 4, 4, 5, PALETTE.ORANGE);
    px(7 + lean, frame ? 3 : 4, 2, 4, PALETTE.GOLD);
    px(7 + lean, 6, 1, 2, PALETTE.WHITE);
  });
}

// 32x32 throne drawn over two solid floor tiles, its back rising onto the wall row.
function buildThroneCanvas() {
  const { canvas, ctx } = createCanvas(32, 32);
  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Crest spikes
  for (const x of [5, 13, 21]) {
    px(x, 0, 6, 4, PALETTE.VOID);
    px(x + 2, 0, 2, 3, PALETTE.GOLD);
  }
  // Back
  px(3, 3, 26, 20, PALETTE.VOID);
  px(4, 4, 24, 18, PALETTE.PURPLE);
  px(4, 4, 24, 1, PALETTE.GOLD);
  px(4, 4, 1, 18, PALETTE.GOLD);
  px(27, 4, 1, 18, PALETTE.GOLD);
  px(13, 8, 6, 6, PALETTE.CRIMSON);
  px(15, 10, 2, 2, PALETTE.GOLD);
  // Seat and arms
  px(1, 18, 30, 9, PALETTE.VOID);
  px(2, 19, 28, 7, PALETTE.CRIMSON);
  px(2, 19, 28, 1, PALETTE.ORANGE);
  px(2, 19, 4, 7, PALETTE.PURPLE);
  px(26, 19, 4, 7, PALETTE.PURPLE);
  // Legs
  px(3, 27, 4, 4, PALETTE.VOID);
  px(25, 27, 4, 4, PALETTE.VOID);
  px(4, 27, 2, 3, PALETTE.GOLD);
  px(26, 27, 2, 3, PALETTE.GOLD);
  return canvas;
}

function buildGateCanvas(damageStage) {
  // 32x32 massive ancient stone gate; damageStage: 0 intact, 1 cracked, 2 heavy cracks, 3 shattered rubble
  const { canvas, ctx } = createCanvas(32, 32);
  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  if (damageStage >= 3) {
    // Passable shattered rubble along edges + stone dust on floor
    px(0, 0, 32, 32, PALETTE.DARK_SLATE);
    px(2, 2, 28, 28, PALETTE.SLATE);
    px(4, 4, 24, 24, PALETTE.SILVER);
    // Scattered rubble chunks on left & right margins
    const chunks = [
      [1, 3, 5, 5], [2, 21, 6, 5], [25, 4, 6, 6], [24, 20, 6, 6],
      [6, 12, 3, 3], [22, 14, 4, 3], [12, 26, 4, 3],
    ];
    for (const [cx, cy, cw, ch] of chunks) {
      px(cx, cy, cw, ch, PALETTE.VOID);
      px(cx + 1, cy + 1, cw - 2, ch - 2, PALETTE.SLATE);
      px(cx + 1, cy + 1, cw - 3, 1, PALETTE.WHITE);
    }
    return canvas;
  }

  // Solid stone monolith
  px(0, 0, 32, 32, PALETTE.VOID);
  px(1, 1, 30, 30, PALETTE.DARK_SLATE);
  px(2, 2, 28, 27, PALETTE.SLATE);
  // Top highlight bevel
  px(2, 2, 28, 2, PALETTE.SILVER);
  px(2, 2, 2, 27, PALETTE.SILVER);
  // Stone pillar dividers
  px(15, 2, 2, 27, PALETTE.VOID);
  px(2, 15, 28, 2, PALETTE.DARK_SLATE);

  // Carved ominous rune / demon seal in center
  px(10, 7, 12, 12, PALETTE.VOID);
  px(11, 8, 10, 10, PALETTE.DARK_SLATE);
  px(13, 10, 2, 2, damageStage === 0 ? PALETTE.CRIMSON : PALETTE.ORANGE);
  px(17, 10, 2, 2, damageStage === 0 ? PALETTE.CRIMSON : PALETTE.ORANGE);
  px(14, 14, 4, 2, PALETTE.GOLD);
  px(12, 16, 8, 1, PALETTE.SILVER);

  // Iron rivets
  for (const rx of [4, 26]) {
    for (const ry of [5, 23]) {
      px(rx, ry, 2, 2, PALETTE.VOID);
      px(rx, ry, 1, 1, PALETTE.WHITE);
    }
  }

  // Cracks for damage stages 1 & 2
  if (damageStage >= 1) {
    const crack1 = [[16, 4], [15, 5], [14, 6], [14, 7], [13, 8], [12, 9], [18, 18], [19, 19], [20, 20], [21, 22]];
    for (const [x, y] of crack1) {
      px(x, y, 2, 2, PALETTE.VOID);
    }
  }
  if (damageStage >= 2) {
    const crack2 = [
      [5, 8], [6, 9], [7, 10], [8, 11], [9, 12], [10, 13], [11, 15], [12, 16], [13, 18],
      [26, 6], [25, 8], [24, 9], [23, 11], [22, 13], [20, 15], [19, 17], [17, 20], [16, 22], [15, 25],
    ];
    for (const [x, y] of crack2) {
      px(x, y, 2, 2, PALETTE.VOID);
      px(x + 1, y, 1, 1, PALETTE.GOLD); // glowing unstable fracture!
    }
  }

  return canvas;
}

function buildPortalCanvas(frame) {
  // 32x16 swirling pixel vortex
  const { canvas, ctx } = createCanvas(32, 16);
  const cx = 16;
  const cy = 8;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x - cx + 0.5) / 14;
      const dy = (y - cy + 0.5) / 6.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1.05) continue;
      const angle = Math.atan2(dy, dx) + frame * (Math.PI / 2) + dist * 3.2;
      const swirl = Math.sin(angle * 3);
      let color = PALETTE.NAVY;
      if (dist > 0.92) color = PALETTE.VOID;
      else if (dist < 0.25) color = frame % 2 === 0 ? PALETTE.WHITE : PALETTE.CYAN;
      else if (dist < 0.5) color = swirl > 0 ? PALETTE.CYAN : PALETTE.LIME;
      else if (dist < 0.78) color = swirl > 0 ? PALETTE.SKY : PALETTE.BLUE;
      else color = swirl > 0 ? PALETTE.PURPLE : PALETTE.NAVY;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

class AssetStore {
  constructor() {
    this.fallbacks = {};
    this.overrides = {};
    this.sheets = {
      hero: null,
      npcs: null,
      objects: null,
      tiles: null,
      slime: null,
      gear: null,
    };
    this.meta = {
      npcs: null,
      objects: null,
      tiles: null,
    };
    this.npcRects = { ...DEFAULT_NPC_RECTS };
    this.npcFixed32 = {};
    this.objectCrops = { ...DEFAULT_OBJECT_CROPS };
    this.tileCrops = { ...DEFAULT_TILE_CROPS };
    this.loadedCount = 0;
    this.ready = false;
    this.initFallbacks();
  }

  _buildNpcFixedCache() {
    this.npcFixed32 = {};
    const sheet = this.sheets.npcs;
    if (!sheet) return;
    const tw = 32;
    const th = 32;

    for (const [sheetId, fixes] of Object.entries(NPC_32_PIXEL_FIXES)) {
      const rect = this.npcRects[sheetId];
      if (!rect) continue;
      const [sx0, sy0, sw, sh] = rect;

      const src = createCanvas(sw, sh);
      src.ctx.drawImage(sheet, sx0, sy0, sw, sh, 0, 0, sw, sh);
      let srcData;
      try {
        srcData = src.ctx.getImageData(0, 0, sw, sh).data;
      } catch (_) {
        continue;
      }

      const dst = createCanvas(tw, th);
      const out = dst.ctx.createImageData(tw, th);
      for (let y = 0; y < th; y++) {
        const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / th));
        for (let x = 0; x < tw; x++) {
          const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / tw));
          const si = (sy * sw + sx) * 4;
          const di = (y * tw + x) * 4;
          out.data[di] = srcData[si];
          out.data[di + 1] = srcData[si + 1];
          out.data[di + 2] = srcData[si + 2];
          out.data[di + 3] = srcData[si + 3];
        }
      }
      dst.ctx.putImageData(out, 0, 0);
      for (const [fx, fy, hex] of fixes) {
        dst.ctx.fillStyle = hex;
        dst.ctx.fillRect(fx, fy, 1, 1);
      }
      this.npcFixed32[sheetId] = dst.canvas;
    }
  }

  initFallbacks() {
    for (const [key, rows] of Object.entries(MATRICES)) {
      this.fallbacks[key] = matrixToCanvas(rows);
    }
    // Generate left-facing variants by flipping right-facing matrices
    this.fallbacks.player_left_0 = flipCanvasH(this.fallbacks.player_right_0);
    this.fallbacks.player_left_1 = flipCanvasH(this.fallbacks.player_right_1);
    this.fallbacks.pig_left_0 = flipCanvasH(this.fallbacks.pig_right_0);
    this.fallbacks.pig_left_1 = flipCanvasH(this.fallbacks.pig_right_1);

    // 4 spinning pig frames for projectile
    this.fallbacks.pig_spin_0 = this.fallbacks.pig_right_0;
    this.fallbacks.pig_spin_1 = rotateCanvas90(this.fallbacks.pig_right_0, 1);
    this.fallbacks.pig_spin_2 = rotateCanvas90(this.fallbacks.pig_right_0, 2);
    this.fallbacks.pig_spin_3 = rotateCanvas90(this.fallbacks.pig_right_0, 3);

    // Large composite structures
    this.fallbacks.house = buildHouseCanvas();
    this.fallbacks.well = buildWellCanvas();
    this.fallbacks.throne = buildThroneCanvas();
    for (const [key, paint] of Object.entries(TILE_PAINTERS)) {
      this.fallbacks[key] = tileCanvas(paint);
    }
    this.fallbacks.torch_0 = buildTorchTile(0);
    this.fallbacks.torch_1 = buildTorchTile(1);
    this.fallbacks.gate_0 = buildGateCanvas(0);
    this.fallbacks.gate_1 = buildGateCanvas(1);
    this.fallbacks.gate_2 = buildGateCanvas(2);
    this.fallbacks.gate_3 = buildGateCanvas(3);
    this.fallbacks.portal_0 = buildPortalCanvas(0);
    this.fallbacks.portal_1 = buildPortalCanvas(1);
    this.fallbacks.portal_2 = buildPortalCanvas(2);
    this.fallbacks.portal_3 = buildPortalCanvas(3);
  }

  _loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async _loadJson(src) {
    if (!src) return null;
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  // Load the 4 confirmed sprite sheets and their meta.json descriptors.
  async loadExternalOverrides() {
    const sheetEntries = Object.entries(SPRITE_SHEETS);
    await Promise.all(
      sheetEntries.map(async ([key, cfg]) => {
        const [img, meta] = await Promise.all([
          this._loadImage(cfg.src),
          this._loadJson(cfg.meta),
        ]);
        if (img) {
          this.sheets[key] = img;
          this.overrides[key] = img;
          this.loadedCount++;
        }
        if (meta) {
          this.meta[key] = meta;
          if (key === 'npcs' && Array.isArray(meta.sprites)) {
            for (const sp of meta.sprites) {
              if (sp.id && Array.isArray(sp.sheet_rect)) {
                this.npcRects[sp.id] = sp.sheet_rect;
              }
            }
          }
        }
      })
    );
    this._buildNpcFixedCache();
    this.ready = true;
  }

  hasSheet(name) {
    return !!this.sheets[name];
  }

  // Front-view battle slime. `frame`: idle | squash | jump | attack | hurt | dead.
  // Every cell's feet sit on row 30 of its 32x32 box, so (x, y) is the cell's
  // top-left and `size` a multiple of 32 keeps the pixels square.
  drawSlime(ctx, frame, x, y, size = 32, dir = 'down') {
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const sheet = this.sheets.slime;
    if (sheet) {
      let [sx, sy] = SLIME_CELLS[frame] || SLIME_CELLS.idle;
      if (frame !== 'dead') {
        const row = SLIME_ROWS[dir] ?? 0;
        if (!(frame === 'hurt' && row === 3)) sy = row * 32;
      }
      ctx.drawImage(sheet, sx, sy, 32, 32, dx, dy, size, size);
      return;
    }
    const fb = this.fallbacks[frame === 'dead' ? 'slime_dead_0' : 'slime_0'];
    if (!fb) return;
    // 16x16 matrix is drawn at half the cell, feet on the same baseline.
    const half = size / 2;
    const squash = frame === 'squash' ? 1 : 0;
    ctx.drawImage(fb, dx + half / 2 - squash * 2, dy + half - 2 + squash * 2, half + squash * 4, half - squash * 2);
  }

  // Draw Hero from 160x128 5x4 walk sheet (32x32 cells).
  // Rows: 0=down, 1=left, 2=right, 3=up. Cols: 0=idle, 1..4=walk loop.
  drawHero(ctx, facing, col, x, y, w = 32, h = 32) {
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const sheet = this.sheets.hero;
    if (sheet) {
      const row = HERO_ROW_MAP[facing] ?? 0;
      const sx = (col % 5) * 32;
      const sy = row * 32;
      ctx.drawImage(sheet, sx, sy, 32, 32, dx, dy, Math.round(w), Math.round(h));
      return;
    }
    const fbFrame = col === 0 ? 0 : (col % 2);
    const fb = this.fallbacks[`player_${facing}_${fbFrame}`] || this.fallbacks.player_down_0;
    if (fb) ctx.drawImage(fb, dx + Math.round((w - 16) / 2), dy + Math.round(h - 16), 16, 16);
  }

  // Draw NPC from 192x96 4x2 sheet (48x48 cells, bottom-center grounded at y=47).
  drawNpc(ctx, spriteKey, x, y, w = 32, h = 32, flipX = false, fallbackKey = null) {
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const dw = Math.round(w);
    const dh = Math.round(h);
    const sheet = this.sheets.npcs;
    const sheetId = NPC_KEY_TO_SHEET_ID[spriteKey] || spriteKey;
    const cached = dw === 32 && dh === 32 ? this.npcFixed32[sheetId] : null;
    const rect = this.npcRects[sheetId];

    if (cached) {
      if (flipX) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(cached, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(cached, dx, dy, dw, dh);
      }
      return;
    }

    if (sheet && rect) {
      const [sx, sy, sw, sh] = rect;
      if (flipX) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(sheet, sx, sy, sw, sh, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh);
      }
      return;
    }

    const fb = this.fallbacks[fallbackKey || `${spriteKey}_0`] || this.fallbacks.elder_0;
    if (fb) ctx.drawImage(fb, dx + Math.round((dw - 16) / 2), dy + Math.round(dh - 16), 16, 16);
  }

  // Draw Act 1 object from 360x40 9x1 sheet (40x40 cells, tight-cropped for crisp icons/world).
  drawObject(ctx, objKey, x, y, w = 16, h = 16, options = {}) {
    ctx.imageSmoothingEnabled = false;
    const { flipX = false, rotateSteps = 0 } = options;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const dw = Math.round(w);
    const dh = Math.round(h);
    const sheet = this.sheets.objects;
    const sheetId = OBJECT_KEY_TO_SHEET_ID[objKey] || objKey;
    const crop = this.objectCrops[sheetId];

    if (sheet && crop) {
      const [sx, sy, sw, sh] = crop;
      if (flipX || rotateSteps) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(dx + dw / 2, dy + dh / 2);
        if (rotateSteps) ctx.rotate((Math.PI / 2) * (rotateSteps % 4));
        if (flipX) ctx.scale(-1, 1);
        ctx.drawImage(sheet, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh);
      }
      return true;
    }
    return false;
  }

  // Draw a prop/structure from the 360x40 tiles sheet (house, well, stone_gate, rock, tree, fence).
  drawTileProp(ctx, tileId, x, y, w, h) {
    ctx.imageSmoothingEnabled = false;
    const sheet = this.sheets.tiles;
    const crop = this.tileCrops[tileId];
    if (!sheet || !crop) return false;
    const [sx, sy, sw, sh] = crop;
    ctx.drawImage(sheet, sx, sy, sw, sh, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    return true;
  }

  // Draw Stone Gate using stone_gate sprite + pixel cracks for damage stages 1 & 2, or rubble for 3.
  drawStoneGate(ctx, x, y, w, h, damageStage = 0) {
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const dw = Math.round(w);
    const dh = Math.round(h);

    if (damageStage >= 3) {
      // Shattered rubble on dirt path
      const fb = this.fallbacks.gate_3;
      if (fb) ctx.drawImage(fb, dx + Math.round((dw - 32) / 2), dy + Math.round(dh - 32), 32, 32);
      return;
    }

    if (this.drawTileProp(ctx, 'stone_gate', dx, dy, dw, dh)) {
      if (damageStage >= 1) {
        ctx.fillStyle = '#14121c';
        const c1 = [[16, 4], [15, 6], [14, 8], [13, 10], [18, 17], [19, 19], [20, 21]];
        for (const [cx, cy] of c1) ctx.fillRect(dx + cx, dy + cy, 2, 2);
      }
      if (damageStage >= 2) {
        const c2 = [
          [7, 9], [8, 11], [9, 13], [10, 15], [11, 17],
          [26, 8], [25, 10], [24, 12], [23, 14], [22, 16],
        ];
        for (const [cx, cy] of c2) {
          ctx.fillStyle = '#14121c';
          ctx.fillRect(dx + cx, dy + cy, 2, 2);
          ctx.fillStyle = PALETTE.GOLD;
          ctx.fillRect(dx + cx + 1, dy + cy, 1, 1);
        }
      }
      return;
    }

    const fb = this.fallbacks[`gate_${damageStage}`];
    if (fb) ctx.drawImage(fb, dx, dy, dw, dh);
  }

  // General sprite draw helper: routes automatically to confirmed sheets before falling back.
  drawSprite(ctx, baseKey, fallbackKey, x, y, w = 16, h = 16, flipX = false, rotateSteps = 0) {
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const dw = Math.round(w);
    const dh = Math.round(h);

    // 1. Objects sheet (pig, sword, cauldron, signpost, bucket, anvil, dentures, beehive, haybale)
    if (baseKey in OBJECT_KEY_TO_SHEET_ID && this.sheets.objects) {
      if (this.drawObject(ctx, baseKey, dx, dy, dw, dh, { flipX, rotateSteps })) return;
    }

    // 1b. Plain gear sheet (normal hat, normal shoes)
    if (baseKey in GEAR_CROPS && this.sheets.gear) {
      const [sx, sy, sw, sh] = GEAR_CROPS[baseKey];
      if (flipX) {
        ctx.save();
        ctx.translate(dx + dw, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(this.sheets.gear, sx, sy, sw, sh, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(this.sheets.gear, sx, sy, sw, sh, dx, dy, dw, dh);
      }
      return;
    }

    // 2. Tiles/structures sheet (house, well, rock, stone_gate, tree, fence)
    const tilePropMap = {
      house: 'house',
      well: 'well',
      rock: 'rock',
      stone_gate: 'stone_gate',
      tree: 'tree',
      fence: 'fence',
    };
    if (baseKey in tilePropMap && this.sheets.tiles) {
      if (this.drawTileProp(ctx, tilePropMap[baseKey], dx, dy, dw, dh)) return;
    }

    // 3. NPCs sheet
    if (baseKey in NPC_KEY_TO_SHEET_ID && this.sheets.npcs) {
      this.drawNpc(ctx, baseKey, dx, dy, dw, dh, flipX, fallbackKey);
      return;
    }

    // 4. Hero sheet
    if (baseKey === 'player' && this.sheets.hero) {
      this.drawHero(ctx, 'down', 0, dx, dy, dw, dh);
      return;
    }

    // 5. Fallback matrix canvas
    const fb = this.fallbacks[fallbackKey];
    if (!fb) return;
    if (flipX || rotateSteps) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(dx + dw / 2, dy + dh / 2);
      if (rotateSteps) ctx.rotate((Math.PI / 2) * (rotateSteps % 4));
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(fb, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.drawImage(fb, dx, dy, dw, dh);
    }
  }

  hasFallback(key) {
    return key in this.fallbacks;
  }

  // Draw a 16x16 map tile using the confirmed Act 1 tiles/objects sheets when available.
  drawTile(ctx, tileKey, x, y) {
    ctx.imageSmoothingEnabled = false;
    const dx = Math.round(x);
    const dy = Math.round(y);
    const tilesSheet = this.sheets.tiles;

    if (tilesSheet) {
      const drawGround = (id) => {
        const [sx, sy, sw, sh] = this.tileCrops[id];
        ctx.drawImage(tilesSheet, sx, sy, sw, sh, dx, dy, 16, 16);
      };

      if (tileKey === 'grass_0' || tileKey === 'grass_1') {
        drawGround('grass_plain');
        return;
      }
      if (tileKey === 'flower_0') {
        drawGround('grass_flowers');
        return;
      }
      if (tileKey === 'path') {
        drawGround('dirt_path');
        return;
      }
      if (tileKey === 'grass_scratched' || tileKey === 'path_scratched') {
        drawGround(tileKey === 'path_scratched' ? 'dirt_path' : 'grass_plain');
        // Sword-boots scrape gouges on top of the new ground tile
        ctx.fillStyle = '#14121c';
        ctx.fillRect(dx + 3, dy + 4, 10, 1);
        ctx.fillRect(dx + 2, dy + 8, 12, 1);
        ctx.fillRect(dx + 4, dy + 12, 8, 1);
        ctx.fillStyle = PALETTE.SILVER;
        ctx.fillRect(dx + 4, dy + 3, 8, 1);
        ctx.fillRect(dx + 3, dy + 7, 10, 1);
        return;
      }
      if (tileKey === 'bush_cut') {
        drawGround('grass_plain');
        // Cut bush stubble over grass_plain
        ctx.fillStyle = '#14121c';
        ctx.fillRect(dx + 4, dy + 11, 8, 2);
        ctx.fillStyle = '#4e7a44';
        ctx.fillRect(dx + 3, dy + 10, 3, 2);
        ctx.fillRect(dx + 9, dy + 9, 4, 2);
        ctx.fillStyle = PALETTE.LIME;
        ctx.fillRect(dx + 5, dy + 8, 2, 1);
        ctx.fillRect(dx + 11, dy + 11, 2, 1);
        return;
      }
      if (tileKey === 'bush') {
        drawGround('grass_plain');
        // Compact pixel bush matching the #14121c outline & grass_plain palette
        ctx.fillStyle = '#14121c';
        ctx.fillRect(dx + 2, dy + 4, 12, 10);
        ctx.fillRect(dx + 1, dy + 6, 14, 7);
        ctx.fillStyle = '#335d3a';
        ctx.fillRect(dx + 2, dy + 7, 12, 6);
        ctx.fillStyle = '#4d8748';
        ctx.fillRect(dx + 3, dy + 5, 10, 6);
        ctx.fillStyle = '#74b259';
        ctx.fillRect(dx + 4, dy + 5, 4, 3);
        ctx.fillRect(dx + 9, dy + 6, 3, 2);
        return;
      }
      if (tileKey === 'tree') {
        drawGround('grass_plain');
        this.drawTileProp(ctx, 'tree', dx - 2, dy - 6, 20, 22);
        return;
      }
      if (tileKey === 'fence_h') {
        drawGround('grass_plain');
        this.drawTileProp(ctx, 'fence', dx, dy + 5, 16, 11);
        return;
      }
      if (tileKey === 'fence_v') {
        drawGround('grass_plain');
        // Vertical wooden fence post matching the fence sprite's warm wood palette
        ctx.fillStyle = '#14121c';
        ctx.fillRect(dx + 5, dy, 6, 16);
        ctx.fillStyle = '#6c4228';
        ctx.fillRect(dx + 6, dy, 4, 16);
        ctx.fillStyle = '#9b623b';
        ctx.fillRect(dx + 7, dy, 2, 16);
        ctx.fillStyle = '#14121c';
        ctx.fillRect(dx + 5, dy + 4, 6, 1);
        ctx.fillRect(dx + 5, dy + 11, 6, 1);
        return;
      }
      if (tileKey === 'signpost') {
        drawGround('grass_plain');
        if (this.sheets.objects) {
          this.drawObject(ctx, 'signpost', dx - 1, dy - 3, 18, 19);
        } else {
          const fb = this.fallbacks.signpost;
          if (fb) ctx.drawImage(fb, dx, dy, 16, 16);
        }
        return;
      }
    }

    const fb = this.fallbacks[tileKey];
    if (fb) ctx.drawImage(fb, dx, dy, 16, 16);
  }
}

export const assets = new AssetStore();
