// Lab switches for the model viewer (?boss3d=1&view=1).
//
// New looks for the demon king (heavier double-layer cape, stronger glow hierarchy with an
// attack pulse, a more armour-like plate, blade aura, horn veins) are tried out in the
// viewer first. LAB is false everywhere else, so the fight renders exactly as before.
// `&lab=0` turns them off inside the viewer too, for a before/after comparison.

const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

export const LAB = q.get('view') === '1' && q.get('lab') !== '0';

// Filled in by index.js before the actors are built.
export const labCfg = { quality: 'high' };

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 0..1: how "charged" the king is at clip time t of an attack. Rises before each strike
// window, holds through it and fades after, so the eyes/core swell into the hit instead
// of blinking on. attack: an entry of boss.js ATTACKS (clip-time windows) or undefined.
export function attackPulse(attack, t) {
  if (!attack) return 0;
  const wins = [];
  for (const w of attack.trail || []) wins.push(w);
  for (const h of attack.hits || []) wins.push(h.t);
  if (attack.plantAt != null) wins.push([attack.plantAt - 0.05, attack.plantAt + 0.25]);
  if (attack.glint != null) wins.push([attack.glint, attack.glint + 0.12]);
  for (const s of attack.shots || []) wins.push([s.at - 0.05, s.at + 0.12]);
  let k = 0;
  for (const [a, b] of wins) {
    let v;
    if (t < a) v = smooth(a - 0.45, a, t);
    else if (t <= b) v = 1;
    else v = Math.exp(-(t - b) / 0.35);
    if (v > k) k = v;
  }
  return k;
}
