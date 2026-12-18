# CLAUDE.md — twrpg (16-bit Pixel RPG Prototype)

## Project Overview
Pure HTML5 Canvas + Vanilla JavaScript (ES Modules) 16-bit Pixel RPG.
Zero bundler, zero build step — runs directly via static hosting (GitHub Pages).

## Hard Rules (DO NOT BREAK)
1. **No HTML/CSS UI:** Never use `<button>`, `<div>` modals, `border-radius`, CSS gradients, or system gothic fonts for game UI. Everything (title, HUD, dialogue, inventory, GBA touch pad, ending terminal) is rendered inside `<canvas id="game">`.
2. **Resolution & Scaling:** Logical world resolution is fixed at `320x180` with integer scaling + `#1a1c2c` letterbox. Keep `ctx.imageSmoothingEnabled = false` and CSS `image-rendering: pixelated`.
3. **Sweetie 16 Palette Only:** Only use colors defined in `src/palette.js` (`#1a1c2c`, `#5d275d`, `#b13e53`, `#ef7d57`, `#ffcd75`, `#a7f070`, `#38b764`, `#257179`, `#29366f`, `#3b5dc9`, `#41a6f6`, `#73eff7`, `#f4f4f4`, `#94b0c2`, `#566c86`, `#333c57`).
4. **PNG Override Fallback:** `src/assets.js` loads PNGs from `assets/` if present and falls back to 16x16 pixel matrices without errors. Keep `ASSET_MANIFEST` and fallback matrices in sync when adding new sprites.
5. **PC & Mobile:** Support keyboard/mouse + multitouch pixel GBA D-Pad & A/B buttons (`src/input.js`). Keep `touch-action: none` and `user-select: none`.

## Architecture
- `index.html` — Canvas host + pixel font CDN (`Galmuri9`, `DungGeunMo` fallback)
- `src/main.js` — Integer-scaled render loop, glitch snapshot, touch/viewport routing
- `src/game.js` — Core game state update, twisted equipment rules, projectiles, particles, world rendering
- `src/map.js` — `32x24` tile starter village layout, props (houses, well, signs, pasture) and collision helpers
- `src/npcs.js` — Villager roster, state-reactive dialogue, shared wander movement (kid + field pig)
- `src/ui.js` — Canvas-drawn Title, HUD, Dialogue, Inventory, Glitch transition, Act 2 JSON Terminal
- `src/input.js` — Keyboard, mouse, and Canvas GBA multitouch pad (press edges are latched so sub-frame taps are not lost)
- `src/assets.js` — PNG override loader + Sweetie 16 pixel matrices
- `src/audio.js` — WebAudio 8-bit chiptune SFX synthesizer
- `src/state.js` — `ITEMS`, `EQUIP_SLOTS`, `createInitialState()`, `getExportableGameState()`
- `src/palette.js` — Sweetie 16 constants
