# HANDOFF.md

## Current State (Act 1 — village expanded)
- Village map is `32x24` tiles (512x384 px). The 320x180 camera follows the player and clamps at map edges.
- Layout: elder house + farmer house (north), plaza with well (center), pond (west), fenced pig pasture (east),
  bush thicket hiding a chest (south-west), stone gate + portal chamber (south cliff).
- Villagers (`src/npcs.js`): elder, farmer (owns the pig "순돌이"), kid 민수 (wanders the plaza).
  Every line is picked from the current equipment/flags, so each NPC reacts to the twisted loadouts.
- New interactables: well (reflection changes with what's on your head), chest (needs the thicket cut open;
  contains a hint note, sets `flags.chestOpened`), three signposts.
- Twisted mechanics unchanged: sword-boots scrape/cut, pig hat, pig projectile breaks the gate in 3 hits,
  portal → CRT glitch → Act 2 JSON terminal.

## Feel / engine changes
- Interaction only targets what the player is roughly facing (~70° cone), so a nearby sign no longer steals
  the action button while attacking.
- Corner sliding: walking into a corner that is ≤6px off nudges the player around it.
- Props and actors are depth-sorted by their ground line (houses, well, pedestal, chest, NPCs, pig, player).
- Input latches key/touch press edges so taps shorter than a frame are not dropped.
- Pig projectiles fly over the pond.

## Verified
- Scripted Playwright run (1280x720) through the whole loop: elder → sword → well → farmer → pasture → pig →
  cut thicket → chest → kid → pig at gate x3 → portal → glitch. No page errors; only the expected 404s for
  optional PNG overrides. Mobile portrait (iPhone 13 emulation) renders with the touch pad.

## Next Planned Tasks
1. **Interiors:** house interiors were not built (would need a scene/map switch). Doors are currently plain walls.
2. **Add Interactions:** more items (the chest is a natural place for one), more object-to-item rules.
3. **Add Next Stage (Act 2):** replace the JSON terminal with a playable Act 2 map carrying over `getExportableGameState()`.
4. **Graphics Polish:** pond shoreline tiles, walk frames for the kid (front sprite only), richer shadows/particles.
