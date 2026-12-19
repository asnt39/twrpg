# HANDOFF.md

## Current State (Act 1 village + houses → Act 2 castle, playable end to end)
- **Title → intro:** title is "장비 칸이 이상한 RPG" (also the tab title) on plain void with sparse scan scratches,
  the pig-hat hero and a 머/무/신 slot strip. Any key or tap (resumes the AudioContext) opens a two-line typed
  intro on black (`INTRO_LINES` in game.js, scene `'intro'`); the last tap fades into the village.
- **Mobile:** landscape only. Upright phones see a rotate prompt and the game pauses; the pad overlays the
  bottom of the game view and stays hidden on the title and intro.
- Every map is an **area** in `src/areas.js` (layout + props + doors + hazard zones). `Game.setArea()` caches one
  tile map per area, so cut bushes and scratched paths stay that way when you come back.
- **Act 1 — village** (`32x24`): elder house + farmer house (now enterable), plaza with well, pond, pig pasture,
  bush thicket with chest, stone gate + portal. Camera follows the player and clamps to the map.
- **Interiors** (`12x8` each, camera centered since they are smaller than the screen):
  - 촌장의 집: bookshelves (demon king lore + castle floor guide), bed, jar, and the **stove with the iron pot**.
  - 목장 주인의 집: pig diary, feed barrel, table letter hinting that the castle needs head protection.
  - Doors fire only when walking *into* them (up into the house door, down onto the exit mat), and re-arm after
    the player steps off, so you never bounce straight back. Transitions use a 4x4 ordered-dither fade.
- **New item — 무쇠 냄비 (`iron_pot`)**, any slot like the others:
  - head: helmet (blocks falling rocks, "깡!")
  - weapon: no damage, just a huge clang that carries ~120px
  - boots: clanky steps, 10% slower, protects from spikes
- **Plain set ("평범한 장비 = 함정")**: `iron_sword` is now shown as **평범한 검** (id unchanged), plus
  **평범한 모자** (`normal_hat`, on the ground next to the smithy bench) and **평범한 신발** (`normal_shoes`, in the
  thicket chest with the note). `ITEMS[id].normal` / `isNormalItem()` mark them. In ANY slot they do nothing in Act 2:
  on the head they don't stop rocks, on the feet they don't stop spikes (both = knockout with a per-item line), and
  as a weapon they deal 0 to slimes ("평범한 X로는 전혀 안 먹힌다."). Sprites: `assets/objects/twrpg_normal_gear_80x40.png`
  (`GEAR_CROPS`) with 16x16 fallbacks. The demon king counts hat/sword/shoes in their own slot as "textbook".
- **Ground items + drop:** `state.groundItems` (`{uid, itemId, areaId, x, y, seeded, dropAt, fromX, fromY}`).
  Inventory has a **버리기** button (also Q / Delete / Backspace, or drag an item onto it): drops the chosen bag item or
  worn slot in front of the hero, else the nearest free spot (no walls, spikes, portal, door triggers; 16px apart; line of
  sight from the hero). Walk up and press action to pick it back up. The bag now has 8 rows (every item fits).
- **Act 2 — 마왕성 1층** (`20x49`), reached through the portal glitch. Equipment, inventory and flags carry over
  because it is the same state object. Order from the arrival room (return portal → village) upward:
  0. Slime room (`src/slimes.js`, sheet `assets/enemies/`): real-time field fight, triggered once by walking in
     (white strobe + name card, world frozen 0.75s). Hero 10 HP (HUD bar, castle only), slime 2 HP, 1 damage
     each way. Slimes hop toward you, tremble (wind-up), lunge. Hit = white flash + jitter; death = melted frame
     then ordered-dither dissolve. Iron bars seal the north exit until all three are dead (`isSealTile`).
     Weapon rules: plain set (sword, hat, shoes) 0, bounces off; dentures 1 + slime panics and flees; beehive 1 + bees;
     pig shot 1 + 50% "꿀꿀" freeze; pot 1 + stuns everything within 44px; haybale 1 + big shove. Head pot + standing still = guard
     (0 dmg, "깡"). Haybale boots halve damage (0.5). Pig boots +40% speed during the fight.
     HP 0 → fade back to the arrival room, HP refilled, slimes reset. Leaving mid-fight also resets.
     `flags.slimeBattleDone` stops it retriggering (runtime only, not in `getExportableGameState`).
  1. Falling-rock hall (7 rows): every 0.22s a volley of 4 rocks (one led, one near you, two random), 0.5s fall.
     Bare-headed is effectively impassable (bot runs: 0/20); anything on the head blocks them except the plain set. Bare/plain-headed →
     bonk, fade back to the slime room, hint toast.
  2. Sleeping skeleton guard blocking a one-tile doorway. Sword pokes don't wake him; **noise** does
     (`Game.makeNoise`): pot bang, pot/sword/pig boots footsteps, or a thrown pig bouncing nearby. He reacts to
     what woke him, then runs off next to the throne.
  3. Spike floor, 7 rows (was 2): any boots item except the plain set gets you across (per-item line); bare/plain feet → bonk back to the
     edge. Respawn invulnerability is 0.3s now, so it can't be used to coast across.
  3b. Long torch-lit hall (12 rows, 4 pillars) up to the throne room.
  4. Demon king critiques each slot, counts rule breaks (`countRuleBreaks`), then the ending terminal shows the
     carried-over state (`act2Cleared`, `ruleBreaks`, `rockBlockedBy`, `guardWokenBy`, `spikesCrossedWith`, ...).
- Flying pigs now bounce off NPCs too (each villager has a reaction line).

## Graphics pass
- Pond shoreline: water tiles touching land get a grass bank and animated foam on that side (`drawShore` in
  `render.js`, computed per frame from neighbours, so it also works with a PNG tilesheet override).
- Interiors: calmer long-plank floor, `I` window tiles, dithered sunlight on the floor below each window
  (pure palette pixels, no alpha).
- Kid has real walk frames (`kid_walk_0/1`, one foot steps a row lower); any NPC with `<sprite>_walk_N`
  fallbacks uses them while moving.
- Rounded 3-row shadows; areas with `darkFloor` (castle) use void shadows so they still read.
- The 2D throne-room demon king (sheet cell `demonlord` + fallback `demon_king_0`) follows the 3D king: black plate,
  thick crescent horns, orange visor slit and chest ember, gold belt, crimson cape, violet rim pixels.

## Feel / engine notes
- Facing-cone interaction (~70°), ≤6px corner sliding, ground-line depth sorting, latched input edges.
- NPCs can carry a custom `body` rect (the demon king keeps the player a step away so he stays visible).
- `ANIMATED_TILES` in `assets.js` drives water and torch frames.

## Village pass (alive-and-cozy)
- Static dither shadows (houses, trees, bushes, signs, props) in `GROUND_SHADOW`; trees y-sort with random sizes.
- Dirt paths get ragged grass banks + rounded corners; cliff wall is toned down (`drawCliff`).
- `src/decor.js`: flowers/weeds/pebbles on grass. Decorative only; sword-boots scratching removes them.
- Layout: farmer house moved to (23,3), tree clusters, bush thicket de-gridded (chest still fully enclosed).
- Scenery props (keg, crates, lamp, woodpile, veg_patch, bench): solid, not interactive, footprints in `map.js`.
- Colors: new art uses the sheet's muted tones when `assets.hasSheet('tiles')`, Sweetie 16 otherwise.
  The committed sheets themselves are not Sweetie 16, so CLAUDE.md rule 3 was updated to allow sheet tones via named constants.

## Inventory drag & choice prompts
- Inventory: press-and-drag a bag item onto a slot to equip; drag a worn item to another slot (swap) or onto the bag (unequip).
  A press that doesn't move still works as tap-to-select. Pointer press/move/release come from `input.consumePointerEvents()`
  and are handled by `Game.handleInventoryPointer` (inventory taps are no longer taken from `consumeViewportTaps`).
- Dialogue choices: `openDialogue(speaker, pages, pitch, onClose, choices)`; choices show after the last page, Up/Down + action, or tap.
- Every pick-up-by-interact (pig, sword, pot, beehive, haybale) goes through `openPickupChoice` (examine / take). Hitting the
  beehive/haybale with a weapon still collects instantly. Dentures still come from the elder's dialogue.

## Act 3 — 3D boss fight (`src/boss3d/`, genre break)
- **Entry:** `index.html?boss3d=1` skips Acts 1–2 and boots `startBoss3D({ entry: 'url' })`. From the 2D game later:
  `import('./src/boss3d/index.js').then((m) => m.startBoss3D({ gameState, onGenreMismatch }))` — it hides `#game`
  and draws into its own full-screen WebGL canvas + HUD canvas. Wired into the Act 2 ending: the terminal's `▶ ACT 3 시작` (Z / tap) calls `game.launchAct3()` (scene `'act3'` parks the 2D loop; WebGL/CDN failure returns to the terminal). 다시하기 is ESC / its button.
- **Flow:** loading → title (any key / tap unlocks audio) → ~6 s intro (three cut shots, eyes ignite, name card,
  skippable) → fight (a 0.5 s fade from black; with `skip=1` / retry the controls stay locked (`mode 'fadein'`, player `cine`) until the fade ends) → `사망` + retry (skips the intro), or on victory: 0.14 s hitstop, armour stays whole, at 1.35 s the king
  teleports out (dark smoke + red embers + ring, `teleportOut()`), `승리` banner 2.0–5.2 s (hook fires at 3 s), the synth pad
  fades to ambience, at 3.4 s a portal opens at the arena entrance (`portal.js`, camera reveal, edge glow + chevron in
  the HUD while it is off-screen). Walking into it (`mode 'warp'`) zooms in, whites out and hands off to
  `src/crossy/` (`launchNext()` → `teardown()` → `startCrossy`). No retry after a win.
- **Hook:** on victory `opts.onGenreMismatch(result)` is called and `window` gets
  `CustomEvent('twrpg:genre-mismatch', { detail: result })`; `result = { error: 'ERR_GENRE_MISMATCH', outcome,
  clearTime, deaths, parries, ripostes, hitsTaken, expectedGenre: 'soulslike', nextGenre: 'visual_novel', gameState }`.
- **Player** (`PLAYER_CFG`, 200 HP): light combo x3 (R→L, rising L→R, spin), charged overhead heavy (2 s cooldown from its start so it can't be spammed; a heavy press on a
  posture-broken king still goes into the deathblow), roll (~3.4 m, i-frames 0.03–0.4 s, 20 stamina,
  1 s cooldown shared with the backstep; a press during it stays buffered) → roll thrust, backstep, parry (0.2 s
  window, 0.09 s if mashed; hold = guard; a clean deflect locks the next one out for 2 s of game time, during which
  the button only guards), riposte on a posture-broken king. HUD: three diamonds under stamina — 막기/구르기/강타 (touch: arc on the button).
  Once the king's HP hits 0 the player takes no more damage (`Player.receive` returns 'none'), so a wave or rune
  still in flight can't kill you after the win. Plain lock-on draws no marker on his body; only the red deathblow
  diamond shows on a broken king.
  Parry = sparks + 0.09 s hitstop + 0.25 s at 0.25x + FOV punch + clang + posture damage.
- **Demon king** (`BOSS_CFG`, 2500 HP, posture 100; dark violet rim aura = fresnel emissive patched into his materials
  via `BOSS_AURA` in `characters.js`, strength driven from `index.js`, fades on death): delayed 3-hit combo (all parryable), red-glint charge thrust,
  leap slam + shockwave ring (roll through it), two dark crescents (flat, vertical), sword-planted rune field,
  일섬 (`blink`, clip `BlinkSlash`: vanishes in violet dust, reappears on the player's flank and cuts, parryable) and
  바닥 화염 (`flame`, clip `DragSweep`, phase 2 only via `minPhase`: blade scrapes, sweep, then an expanding fire fan
  along the floor; unparryable, roll through it — `source: 'fire'` counts as AoE in `Player.receive`).
  Wind-ups are stretched by a random hold so the timing can't be learned by rhythm. Phase 2 at 50%: roar,
  red lighting, burning blade, faster chaining.
- **Hero look:** the fallback hero (`buildHero`) wears the 2D outfit — white tee, sky-blue shorts, bare arms/legs, barefoot,
  spiky black hair, no mantle cloth. Joints, sword and sockets are unchanged.
- **Models:** `assets/models/hero.glb` / `assets/models/demonlord.glb` replace the built-in rigs if present
  (clip names and sockets in `assets/models/README.md`). Hit volumes are authored in `player.js`/`boss.js`
  timings, so a GLB with the same clip names plays the same fight.
- **Quality:** touch devices start at `q=low` (1024 shadow map, 1.5 px ratio cap, no MSAA); desktop `q=high`.
  Pixel ratio adapts every 1.5 s (drops when frames > 20 ms). Rigid parts are baked per bone and the arena per
  material (`merge.js`): ~170 draw calls instead of ~420 (`merge=0` skips the character baking for comparison).
  Shadow type is `PCFShadowMap` (`PCFSoftShadowMap` is deprecated since r182 and PCF is soft now).
- **Debug params:** `q=low|high`, `pr=<cap>`, `dyn=0` (no adaptive resolution), `skip=1` (straight to the fight),
  `pose=boss:Combo@1.17;hero:Parry@0.1&cam=x,y,z,tx,ty,tz` (frozen pose shots).
  `view=1`: model viewer (`viewer.js`): orbit/zoom/pan, 6 view presets, boss clip picker, hero-for-scale, cape and
  phase-2 light toggles, a flat "bright" light for inspecting the armour. No fight logic runs; panel drawn by `hud.js _viewer`.
  **Viewer lab (`lab.js`, `LAB` = `view=1`, `&lab=0` compares with the shipped look):** new looks are tried here before the fight
  gets them. Heavier cape (`Cloth` `weight`/`ripple`/`rippleAmp`/`iterations`, deeper pleats, narrower, less torn cloth; on `q=high`
  a denser grid, an extra solver pass and a dark wine lining drawn from the same sheet, pushed toward the body in the vertex shader);
  glow order eyes (HDR slit + additive halo sprite on the head joint) > horn veins / seams > core, all swelling into each strike via
  `attackPulse(ATTACKS[clip], t)` and more in phase 2 (the viewer's `2페이즈 조명` toggle drives it); slightly lighter, less mirror-like
  plate and brighter bronze trim; `fx.bladeAura` (embers + heat halo along the blade, crimson/violet and `bladeFire` in phase 2);
  one-shot clips crossfade back to Idle before replaying. The fight (`LAB` false) is unchanged. `window.__BOSS3D__` exposes
  `advance(sec)` (fixed-step sim, used by the Playwright checks), `setPaused`, `retry`, `skipToFight`, `killBoss`.

## Act 3.5 — road crossing (`src/crossy/`) → visual novel entry (`src/vn/`)
- **Chain:** boss victory → portal → `startCrossy({ entry, gameState, act3, audioCtx })` → voxel road crossing (quarter-view
  orthographic Three.js, rows 2–38 with a river at rows 15–19, shoulder 39, forward runs to the top-right of the screen) → shoulder cutscene (완드래곤 is hit by a
  truck, `[완드래곤 사망]`) → second `ERR_GENRE_MISMATCH` flash (`expected: road_crossing received: dating_sim`) and the scene
  turns into a dating sim in place (pink wash, vignette, 호감도 0 %, VN-style boxes; no more free movement) → narration + a hero monologue ("저게 아까 그 오로팜 맞아?", the voxel girl vs. the 3D king) →
  item choice (`평범한 치료 물약` is added to the carried copy of `gameState.inventory`; it fails with `[효과 없음. 유통기한 지남]` /
  "...맹물이다. 다른 걸 내와라." and the list reopens; every other item works with its own line, see `story.js REACT`) →
  he stands up and says the item's line → 0.5 s fade to dark → `startVN({ …, background, portrait })`.
- **Cut-off (`src/vn/`, end of the current build):** dimmed roadside, 오로팜's standing illustration centred
  (`assets/vn/oropham_placeholder.png`, path + crop/scale in `src/vn/assets.js`; overwrite the PNG to swap the art, the
  voxel portrait is the fallback if the file is missing) → "...일어났다. 나머지는 다음 차례에 처리하지." → click / tap / Enter →
  fade to dark, `다음 업데이트를 기다려 주세요` + a `바로 가기` row (`마을` / `마왕성` / `보스전` / `길건너기`, keys 1–4; `JUMPS` in `vn/index.js`) + a `타이틀로 돌아가기` button (the VN first shows a nameless inner-monologue line about the illustration looking AI-made, then 오로팜's line) → `twrpg:return-title` (cancelable); by default
  it clears the 2D save (`SAVE_KEYS`) and reloads to the title, or to the shortcut's query (`detail.target`): `?start=village` (fresh
  village), `?start=castle` (castle entrance, all 8 Act 1 items in the bag, nothing worn; `Game.warpStart` in `game.js`, read and
  stripped from the URL in `main.js`), `?boss3d=1`, `?crossy=1`. A full page load, so every scene starts clean. `twrpg:vn-ready` still fires when the line ends
  (`detail.cutoff = true`). The VN's 3-turn main scene, the chemical-girl route and 중현 are not wired in.
- **Temporary shortcut:** in the castle throne room (rows 1–8) the 2D HUD shows `▶ 길건너 친구들 C` (tap/click or C) →
  `Game.launchCrossyShortcut()` parks the 2D scene and starts `src/crossy/` with `getExportableGameState()`. Marked
  TEMPORARY in `game.js`, `ui.js` (`throneCrossyBtn`) and `main.js`.
- **Isolation:** neither folder imports from the 2D modules or from `src/boss3d/`; data moves only through the `opts`
  objects (deep copies). Each scene disposes its renderer / geometry / listeners before the next one starts, and the
  WebAudio context is handed along (`handoff()`) so mobile needs no new gesture.
- **Files:** crossy `index.js` (boot, phases `enter/play/cutscene/items/treat/wake/tovn`, director, capture),
  `world.js` (`buildRows()` = the row list, lanes, scenery), `river.js` (flowing water rows + drifting lily pads, instanced; `padAt(row, x)`;
  landing on open water drowns, a pad carries the hero sideways, being swept past `COLS + 0.6` drowns), `traffic.js` (trucks, diving roadsters with ground shadow + chevron warning strip),
  `hero.js` (0.14 s hop, squash/stretch, 3-deep input buffer), `models.js` / `voxel.js` (merged voxel meshes, low-poly cars),
  `fx.js`, `audio.js`, `hud.js` (canvas HUD, D-pad, dialogue, item window, ERR flash), `input.js` (keys, tap = forward, swipe,
  D-pad), `story.js` (item list + reactions). vn `index.js` (stand-up + cut-off), `assets.js` (art paths, save key).
- **Controls:** arrows / WASD hop, Space / Enter confirm, Esc back, M mute; touch: tap = forward, swipe = direction,
  D-pad bottom-right. A hit is instant death, respawn after 0.45 s at the last green checkpoint row.
  Phones held upright get the same CSS force-landscape as `#game` / `#boss3d` (`#crossy`, `#vn` in index.html); sizes
  and pointer coordinates are swapped / mapped back in `crossy/index.js`, `crossy/input.js _pt` and `vn/index.js`.
- **Debug:** `index.html?crossy=1` (start at the road), `?vn=1` (cut-off scene alone, dark background).
  `window.__CROSSY__`: `phase`, `setPaused`, `advance(sec)` (sim + one draw), `step(sec)` (sim, no draw — use this for
  bots under SwiftShader), `press(type, dir)`, `tapAt`, `warpTo(c, r)`, `teardown`, `SHOULDER_ROW`. `window.__VN__`: `state`, `advance`,
  `layout.btn`, `hasIllustration`, `leave`, `dispose`.
  `window.__BOSS3D__` also exposes `player` and `portal`.

## Verified
- Playwright (1280x720), scripted with real key input where it matters: house doors in/out (no re-entry
  bounce), pot pickup + empty stove, gate x3 → glitch → castle, bare-headed rock bonk + respawn, pot helmet
  through the hall, sword-boots waking the guard, sword boots over spikes, demon king verdict → ending terminal.
- Separate checks: pig throw / pot bang wake the guard, bare-feet spike bonk, pig-boots crossing,
  phone portrait inside a house. Dialogue branches for every NPC across 17 equipment/flag variants.
- No page errors; only the expected 404s for optional PNG overrides.

## Next Planned Tasks
1. **Visual novel body:** the build stops at the `src/vn/` cut-off. The 3-turn dialogue, 호감도 changes, the chemical-girl
   route, 중현 and the return to the 2D ending start from `twrpg:vn-ready`. Remove the throne-room shortcut when done.
2. **Save/Load:** nothing persists across reloads yet (`getExportableGameState()` is the natural payload).
3. **Graphics polish (left):** pond inner corners are still square, guard has one sleep pose, castle torches
   cast no light, farmer/elder have no walk frames (they don't move yet).
4. **Audio:** there is no music, only SFX.

## Handoff — next agent (e.g. Antigravity) picks up here
State on `main` after the Act 3 balance pass (2× HP, heavy cooldown, death immunity, rim aura, victory banner):
- **How to look:** `index.html?boss3d=1` (fight), `&skip=1` (no intro), `&view=1` (model viewer). From the 2D game:
  reach the Act 2 ending terminal → `▶ ACT 3 시작`. `window.__BOSS3D__` has `advance(sec)`, `setPaused`, `killBoss`,
  `game` (player/boss/resolveBossHit) and `ui` for scripted checks.
- **Rules that still hold:** don't edit Act 1–2 rendering, the `ERR_SLOT_RULES` effect or `getExportableGameState()`;
  `src/boss3d/` imports nothing from the 2D modules (see CLAUDE.md rule 6).
- **Checks used:** `node --check src/boss3d/*.js`; Playwright with SwiftShader (three served from a local copy) for a
  scripted fight: parry, combo, heavy, cooldown, riposte, each boss attack, phase 2, death/retry, victory.
- **SFX samples:** `audio3d.js` can play a recorded file for `swing` / `parry` / `slam` instead of the synth
  (`setSample`, `_sample`; a failed load falls back to the synth). 25 CC0 candidates (trimmed mono WAV) live in
  `assets/audio/boss/candidates/<event>/`, listed in `candidates/index.json`, sources in `assets/audio/boss/CREDITS.md`.
  The viewer (`&view=1`) has a right-hand panel: ◀ ▶ steps through candidates and plays them; the pick is saved in
  localStorage (`twrpg.boss3d.sfx.<event>`) and the fight uses it on that browser. Nothing is shipped as default yet:
  once the user picks, put the files in `DEFAULT_SAMPLES` and drop the unused candidates.
- **Open items:** (1) Final SFX picks (see above). (2) BGM file support
  (user will provide music). (3) VN body after `twrpg:vn-ready` (see Act 3.5). (4) Real-device FPS unchecked
  (scene ≈ 110k tris after plate tessellation). (5) Hero death pose / 2D king sprite to match the 3D design.
