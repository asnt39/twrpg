// Small deterministic noise toolkit for the procedural textures.
// Everything is tileable on the unit square so textures wrap without seams.
// Lattice values are tabulated up front: sampling is a few array reads, which keeps
// a 1024x1024 texture inside a second even on a tablet.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * (3 - 2 * t);

// One octave of tileable value noise with `period` cells across the unit square.
function makeLattice(period, seed) {
  const rand = mulberry32(seed);
  const table = new Float32Array(period * period);
  for (let i = 0; i < table.length; i++) table[i] = rand();
  return function sample(u, v) {
    const x = u * period;
    const y = v * period;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = fade(x - xi);
    const yf = fade(y - yi);
    const x0 = ((xi % period) + period) % period;
    const y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = table[y0 * period + x0];
    const b = table[y0 * period + x1];
    const c = table[y1 * period + x0];
    const d = table[y1 * period + x1];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

// Tileable fBm sampler in [0,1]: `freq` cells at the base octave, doubling per octave.
export function makeFbm(freq, octaves = 4, seed = 1, gain = 0.5) {
  const layers = [];
  let amp = 0.5;
  let norm = 0;
  let f = freq;
  for (let o = 0; o < octaves; o++) {
    layers.push({ s: makeLattice(f, seed * 977 + o * 131), amp });
    norm += amp;
    amp *= gain;
    f *= 2;
  }
  const inv = 1 / norm;
  return function fbm(u, v) {
    let sum = 0;
    for (let i = 0; i < layers.length; i++) sum += layers[i].amp * layers[i].s(u, v);
    return sum * inv;
  };
}

// Ridged fBm: thin creases where the noise crosses its midline (cracks, scratches).
export function makeRidged(freq, octaves = 3, seed = 7) {
  const layers = [];
  let amp = 0.5;
  let norm = 0;
  let f = freq;
  for (let o = 0; o < octaves; o++) {
    layers.push({ s: makeLattice(f, seed * 613 + o * 71), amp });
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  const inv = 1 / norm;
  return function ridged(u, v) {
    let sum = 0;
    for (let i = 0; i < layers.length; i++) {
      const n = layers[i].s(u, v);
      sum += layers[i].amp * (1 - Math.abs(n * 2 - 1));
    }
    return sum * inv;
  };
}

// Tileable jittered-grid Voronoi. Returns nearest distance (f1), second distance (f2),
// a random id of the nearest cell and the offset to its centre, in cell units.
export function makeVoronoi(cells, seed = 3, jitter = 0.85) {
  const rand = mulberry32(seed);
  const pts = new Float32Array(cells * cells * 2);
  const ids = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) {
    pts[i * 2] = 0.5 + (rand() - 0.5) * jitter;
    pts[i * 2 + 1] = 0.5 + (rand() - 0.5) * jitter;
    ids[i] = rand();
  }
  const out = { f1: 0, f2: 0, id: 0, dx: 0, dy: 0 };
  return function voronoi(u, v) {
    const x = u * cells;
    const y = v * cells;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let f1 = 1e9;
    let f2 = 1e9;
    let id = 0;
    let bdx = 0;
    let bdy = 0;
    for (let j = -1; j <= 1; j++) {
      const gy = cy + j;
      const wy = ((gy % cells) + cells) % cells;
      for (let i = -1; i <= 1; i++) {
        const gx = cx + i;
        const wx = ((gx % cells) + cells) % cells;
        const k = wy * cells + wx;
        const dx = gx + pts[k * 2] - x;
        const dy = gy + pts[k * 2 + 1] - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          id = ids[k];
          bdx = dx;
          bdy = dy;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
    out.f1 = f1;
    out.f2 = f2;
    out.id = id;
    out.dx = bdx;
    out.dy = bdy;
    return out;
  };
}

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;
