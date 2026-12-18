// Strict Sweetie 16 color palette — no other colors are allowed anywhere in the game.
export const PALETTE = Object.freeze({
  VOID: '#1a1c2c',       // 0  - Black / deep void / outlines / letterbox
  PURPLE: '#5d275d',     // 1  - Deep purple / roof shadow / mystical accent
  CRIMSON: '#b13e53',    // 2  - Crimson / roof / pig snout / danger
  ORANGE: '#ef7d57',     // 3  - Orange / wood / pig body / sparks
  GOLD: '#ffcd75',       // 4  - Gold / highlight / cursor / spark / warm light
  LIME: '#a7f070',       // 5  - Light green / grass highlight / cut foliage / terminal
  GREEN: '#38b764',      // 6  - Green / grass / bushes
  TEAL: '#257179',       // 7  - Dark teal / deep foliage / tree shadow / moss
  NAVY: '#29366f',       // 8  - Dark blue / UI panel / hero shadow
  BLUE: '#3b5dc9',       // 9  - Blue / hero tunic / UI accent
  SKY: '#41a6f6',        // 10 - Sky blue / portal / blade sheen
  CYAN: '#73eff7',       // 11 - Cyan / portal core / magic / glint
  WHITE: '#f4f4f4',      // 12 - White / primary text / bright highlight
  SILVER: '#94b0c2',     // 13 - Light grey / stone / iron / secondary text
  SLATE: '#566c86',      // 14 - Slate grey / stone mid / gate body
  DARK_SLATE: '#333c57', // 15 - Dark slate / stone shadow / UI frame dark
});

export const SWEETIE16_LIST = Object.freeze(Object.values(PALETTE));

// Character-to-color lookup for 16x16 pixel matrix sprites
export const PIXEL_KEY = Object.freeze({
  '.': null,
  '0': PALETTE.VOID,
  '1': PALETTE.PURPLE,
  '2': PALETTE.CRIMSON,
  '3': PALETTE.ORANGE,
  '4': PALETTE.GOLD,
  '5': PALETTE.LIME,
  '6': PALETTE.GREEN,
  '7': PALETTE.TEAL,
  '8': PALETTE.NAVY,
  '9': PALETTE.BLUE,
  'a': PALETTE.SKY,
  'b': PALETTE.CYAN,
  'c': PALETTE.WHITE,
  'd': PALETTE.SILVER,
  'e': PALETTE.SLATE,
  'f': PALETTE.DARK_SLATE,
});
