// Art used by the visual-novel scenes. To swap an illustration, overwrite the file at `src`
// (same name) — nothing else needs to change. `crop` trims the source image (fractions of its
// width/height) if it has margins or a watermark to hide; `scale` is the drawn height as a
// fraction of the screen height; `focusY` is where the face sits (0 top … 1 bottom) and is used
// to keep it clear of the dialogue box on short screens.

export const VN_ASSETS = {
  oropham: {
    src: new URL('../../assets/vn/oropham_placeholder.png', import.meta.url).href,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    scale: 1.02,
    focusY: 0.3,
  },
};

// The 2D game's save slot (mirrors SAVE_KEY in src/game.js). "Back to title" clears it so the
// run starts over from a fresh state and inventory.
export const SAVE_KEYS = ['twrpg.save.v1'];

const cache = new Map();

// Resolves to the loaded <img>, or null if the file is missing / fails (callers fall back).
export function loadVNImage(key) {
  const def = VN_ASSETS[key];
  if (!def) return Promise.resolve(null);
  if (!cache.has(key)) {
    cache.set(key, new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = def.src;
    }));
  }
  return cache.get(key);
}

export function preloadVNAssets() {
  return Promise.all(Object.keys(VN_ASSETS).map(loadVNImage));
}
