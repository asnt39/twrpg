# Act 3 3D models (optional overrides)

`src/boss3d/models.js` checks for these files with a HEAD request. If a file is missing (404) the built-in
procedural rigs are used, so the fight always works without them.

| File | Role | Normalised height |
| --- | --- | --- |
| `assets/models/hero.glb` | player | 1.8 m |
| `assets/models/demonlord.glb` | demon king | 3.4 m |

## Conventions
- glTF 2.0 binary, Y-up, character faces **+Z**, feet on y = 0, any scale (it is normalised by height).
- Clip names are matched case-insensitively; `Armature|` prefixes, spaces, `_`, `-` and `.` are ignored.
- Two empties (or bones) parented to the weapon: **`SwordBase`** and **`SwordTip`**. They drive the blade
  trail and hit sparks. Without them the right-hand bone is used and a warning is logged.
- Root motion is ignored: gameplay moves the root. Keep the hips over the origin.

## Clip names
Hero (`HERO_ANIMS`): `Idle`, `Walk`, `Run`, `Roll`, `Backstep`, `Attack1`, `Attack2`, `Attack3`, `Heavy`,
`RollAttack`, `Parry`, `Guard`, `Deflect`, `GuardHit`, `Riposte`, `Hit`, `Knockdown`, `Death`

Demon king (`BOSS_ANIMS`): `Idle`, `Walk`, `Combo`, `Thrust`, `Leap`, `Wave`, `RuneSlam`, `Roar`, `Stagger`,
`Riposted`, `Death`, `Intro`

`Idle`, `Walk`, `Run`, `Guard` loop; the rest play once. Clip lengths are stretched to the gameplay timings in
`player.js` (`ATTACKS`) and `boss.js` (`ATTACKS`), so author them at any length; the key poses should land at the
same fraction of the clip as in `src/boss3d/clips.js` (for example the combo's first slam at 1.17 s of 3.3 s).
