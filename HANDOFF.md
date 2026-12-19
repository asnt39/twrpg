# HANDOFF.md

## Current State (Act 1 village + houses → Act 2 castle, playable end to end)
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
- **Act 2 — 마왕성 1층** (`20x28`), reached through the portal glitch. Equipment, inventory and flags carry over
  because it is the same state object.
  1. Falling-rock hall: rocks are aimed where you will be if you keep walking (shadow + grit warning, ~0.8s).
     Anything on the head blocks them (pot clang / pig "꿀!" / sword splits the rock). Bare-headed → bonk,
     fade back to the hall entrance, hint toast.
  2. Sleeping skeleton guard blocking a one-tile doorway. Sword pokes don't wake him; **noise** does
     (`Game.makeNoise`): pot bang, pot/sword/pig boots footsteps, or a thrown pig bouncing nearby. He reacts to
     what woke him, then runs off next to the throne.
  3. Spike floor: any boots item gets you across (per-item line); bare feet → bonk back to the edge.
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

## Verified
- Playwright (1280x720), scripted with real key input where it matters: house doors in/out (no re-entry
  bounce), pot pickup + empty stove, gate x3 → glitch → castle, bare-headed rock bonk + respawn, pot helmet
  through the hall, sword-boots waking the guard, sword boots over spikes, demon king verdict → ending terminal.
- Separate checks: pig throw / pot bang wake the guard, bare-feet spike bonk, pig-boots crossing,
  phone portrait inside a house. Dialogue branches for every NPC across 17 equipment/flag variants.
- No page errors; only the expected 404s for optional PNG overrides.

## Next Planned Tasks
1. **Act 3 hook:** the ending terminal is still the end. `flags.ruleBreaks` / `act2Cleared` are ready to branch on.
2. **Save/Load:** nothing persists across reloads yet (`getExportableGameState()` is the natural payload).
3. **Graphics polish (left):** pond inner corners are still square, guard has one sleep pose, castle torches
   cast no light, farmer/elder have no walk frames (they don't move yet).
4. **Audio:** there is no music, only SFX.
