# HANDOFF.md

## Current State (Act 1 MVP Complete)
- Playable 16-bit Pixel RPG Act 1 prototype verified on desktop (`1280x720`) and mobile portrait (`390x844`) with 0 JS errors.
- Implemented twisted mechanics:
  - Unrestricted equip slots (`head`, `weapon`, `boots`): `iron_sword` in `boots` renders twin blades under feet, scrapes ground with sparks/SFX, and slices bushes; `village_pig` in `head` rides on player's head.
  - Living `village_pig` can be picked up directly into inventory (no dialogue) and equipped in `weapon` to fire spinning pig projectiles (cooldown-based, A-option) that break the south `gate` in 3 hits.
  - Entering the `portal` triggers a CRT glitch transition into the Act 2 JSON terminal (`GameState.serialize()`).

## Next Planned Tasks (from User)
1. **Expand Map:** Enlarge Act 1 village map beyond `22x16` (e.g., `32x24`) and add more props/areas (well, interior/chest, extra villagers).
2. **Add Interactions:** More twisted object-to-item interactions and reactive NPC dialogues.
3. **Add Next Stage (Act 2):** Replace or extend the Act 2 terminal ending into an actual playable Act 2 map carrying over `getExportableGameState()`.
4. **Graphics Polish:** Extra walk frames, animated water tiles, richer shadows/particles, or drop-in PNG sprites in `assets/`.
