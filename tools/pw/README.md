# Playwright checks (Act 3)

Static server from the repo root: `python3 -m http.server 8765`.
Needs `playwright` and a local copy of three@0.187.0 (the sandbox blocks the CDN): `THREE_DIR=/path/to/three/package`.
Run from anywhere: `node tools/pw/det.js` (fight regression), `twod.js` (2D still boots), `nf.js` (heavy cooldown, death immunity, victory), `act3.js` (Act 2 ending -> Act 3), `sfx.js` (viewer sound panel).
Screenshots land in the current directory.
