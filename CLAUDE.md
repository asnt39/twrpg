# CLAUDE.md — twrpg (16-bit Pixel RPG Prototype)

## Project Overview
Pure HTML5 Canvas + Vanilla JavaScript (ES Modules) 16-bit Pixel RPG.
Zero bundler, zero build step — runs directly via static hosting (GitHub Pages).

## Hard Rules (DO NOT BREAK)
1. **No HTML/CSS UI:** Never use `<button>`, `<div>` modals, `border-radius`, CSS gradients, or system gothic fonts for game UI. Everything (title, HUD, dialogue, inventory, GBA touch pad, ending terminal) is rendered inside `<canvas id="game">`.
2. **Resolution & Scaling:** Logical world resolution is fixed at `320x180`, scaled to the largest 16:9 fit for the device (fractional scale allowed, never stretched) + `#1a1c2c` letterbox. Keep `ctx.imageSmoothingEnabled = false` and CSS `image-rendering: pixelated`. Taps on the letterbox bars still advance title / intro / dialogue.
3. **Sweetie 16 Base Palette, Sheet Tones Allowed:** Code-drawn UI and fallback art use only the colors in `src/palette.js` (`#1a1c2c`, `#5d275d`, `#b13e53`, `#ef7d57`, `#ffcd75`, `#a7f070`, `#38b764`, `#257179`, `#29366f`, `#3b5dc9`, `#41a6f6`, `#73eff7`, `#f4f4f4`, `#94b0c2`, `#566c86`, `#333c57`). World art drawn in code next to the PNG sheets (shadows, path edges, decor, scenery) may use the sheets' muted tones, but only through named constants and only when `assets.hasSheet('tiles')`; otherwise fall back to Sweetie 16. No alpha/`rgba` and no gradients; use dithering.
4. **PNG Override Fallback:** `src/assets.js` loads PNGs from `assets/` if present and falls back to 16x16 pixel matrices without errors. Keep `ASSET_MANIFEST` and fallback matrices in sync when adding new sprites.
5. **PC & Mobile:** Support keyboard/mouse + multitouch pixel GBA D-Pad & A/B buttons (`src/input.js`). Keep `touch-action: none` and `user-select: none`. Touch devices play in landscape only: held upright they get a canvas-drawn rotate prompt and the game pauses (`input.needsRotate`). In landscape the pad overlays the bottom of the game view; it is hidden on the title and intro.
6. **Act 3 exception (`src/boss3d/`):** rules 1–3 cover Acts 1–2 only. The Act 3 boss fight is a deliberate genre break: a full-screen Three.js WebGL overlay (own HUD canvas, alpha, serif fonts, tone mapping) that hides `#game` while it runs. It must never import from or modify the 2D modules; it talks to the rest of the game only through `startBoss3D(opts)` and the `twrpg:genre-mismatch` event.

7. **Act 3.5 exception (`src/crossy/`, `src/vn/`):** the road-crossing minigame and the visual-novel entry after the boss fight are also genre breaks with their own full-screen overlays (Three.js voxel scene / canvas VN, own fonts, alpha). Same isolation as rule 6: no imports from the 2D modules or `src/boss3d/`; data comes in through `startCrossy(opts)` / `startVN(opts)` and leaves through `twrpg:vn-ready`. Each scene disposes itself before handing off.

## Architecture
- `index.html` — Canvas host + pixel font CDN (`Galmuri9`, `DungGeunMo` fallback) + Three.js importmap (jsdelivr `three@0.187.0`); `?boss3d=1` loads `src/boss3d/index.js` instead of `src/main.js` (`?crossy=1` / `?vn=1` load those scenes directly; `?start=village|castle` starts the 2D game fresh at that point)
- `src/main.js` — Integer-scaled render loop, glitch snapshot, touch/viewport routing, fade overlay
- `src/game.js` — Core update: area switching (doors, fade), twisted equipment rules (plain set = useless in Act 2), projectiles, ground items (drop / pick up), Act 2 hazards (slime fight wiring, falling rocks, spikes, noise → sleeping guard), demon king → ending
- `src/slimes.js` — Field slime AI (hop/chase, wind-up, lunge, hurt, panic, stun, dead), arena-bounded movement
- `src/render.js` — World rendering for the current area (tiles, static dither shadows, path/cliff edges, y-sorted trees/props/actors, rocks, effects)
- `src/decor.js` — Purely visual ground decoration (tufts, weeds, flowers, pebbles); deterministic hash placement, nothing collides, scratched grass drops its decor
- `src/areas.js` — Area data: village `32x24`, two house interiors `12x8`, castle `20x49`; props, doors, hazard zones (slime `battleZone`, `rockZone`, spikes)
- `src/map.js` — Layout chars → tiles, per-area tile map, collision helpers (`collidesWorld`, `npcBody`)
- `src/npcs.js` — NPC roster (per area), state-reactive dialogue, guard wake lines, demon king outfit verdict, shared wander movement
- `src/ui.js` — Canvas-drawn Title (2x Galmuri11, pig-hat hero, slot strip), opening intro, rotate prompt, HUD, area banner, Dialogue, Inventory, dither fade, Glitch transition, ending JSON terminal
- `src/input.js` — Keyboard, mouse, and Canvas GBA multitouch pad (press edges are latched so sub-frame taps are not lost)
- `src/assets.js` — PNG override loader (incl. the plain gear sheet) + Sweetie 16 pixel matrices + procedural tiles (interior/castle)
- `src/audio.js` — WebAudio 8-bit chiptune SFX synthesizer
- `src/state.js` — `ITEMS` (+ `isNormalItem`), `EQUIP_SLOTS`, `createInitialState()` (incl. `groundItems`), `getExportableGameState()`
- `src/view.js` — Logical resolution constants (`VIEW_W`, `VIEW_H`)
- `src/palette.js` — Sweetie 16 constants
- `src/crossy/` — Act 3.5 voxel road crossing after the boss (see HANDOFF.md "Act 3.5"): `index.js` (boot, phases, story director, hand-off), `world.js`, `river.js`, `traffic.js`, `hero.js`, `models.js` + `voxel.js`, `fx.js`, `audio.js`, `hud.js`, `input.js`, `story.js`, `textures.js`
- `src/vn/` — Visual-novel cut-off after the road scene (`startVN`: dimmed roadside, standing illustration, one line, `다음 업데이트를 기다려 주세요` + back to title); `assets.js` holds the art paths (`assets/vn/oropham_placeholder.png`, overwrite to swap)
- `src/boss3d/` — Act 3 real-time 3D boss fight (see HANDOFF.md "Act 3"):
  `index.js` (boot, loop, time control, game wiring, `startBoss3D`), `player.js` / `boss.js` (state machines, attack data),
  `clips.js` + `anim.js` + `rig.js` (procedural skeleton, compile-time arm IK, leg IK, keyframe clips),
  `characters.js` (fallback hero/demon king meshes), `lab.js` (viewer-only look switches, `view=1`), `portal.js` (victory portal), `merge.js` (draw-call baking), `models.js` (GLB override loader), `environment.js`, `textures.js` + `noise.js`
  (procedural PBR), `fx.js`, `cloth.js`, `camera.js`, `post.js`, `hud.js`, `input3d.js`, `audio3d.js`
