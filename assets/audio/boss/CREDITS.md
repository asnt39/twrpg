# Act 3 boss SFX — sources

Every file under `candidates/` is a trimmed, peak-normalised, mono 44.1 kHz cut of a CC0 (public domain) sound. No attribution is required; it is listed here anyway.

| Prefix | Author | Pack | License |
|---|---|---|---|
| `snm-` | StillNorthMedia | Medieval Sound Effects: Weapon Impacts / Weapon Textures — https://opengameart.org/content/medieval-sound-effects-weapon-impacts , https://opengameart.org/content/medieval-sound-effects-weapon-textures | CC0 (real recordings) |
| `sn-` | StarNinjas | 20 Sword Sound Effects (Attacks and Clashes) — https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | CC0 |
| `sp-` | SpritePilot | Combat sound effects — https://spritepilot.com/free-game-assets/sound-effects/combat | CC0 (how they were made is not stated) |
| `rpg-` | artisticdude | RPG Sound Pack — https://opengameart.org/content/rpg-sound-pack | CC0 |
| `bmac-` | BMacZero | Metal Impact Sounds — https://opengameart.org/content/metal-impact-sounds | CC0 |

The viewer's sound panel lists them from `candidates/index.json`. Once picks are final, the chosen files go into `DEFAULT_SAMPLES` in `src/boss3d/audio3d.js` and the rest of `candidates/` can be deleted.
