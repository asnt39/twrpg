// Procedural PBR texture sets, painted on canvases at load time.
// Each set is albedo (sRGB) + normal (from a height field, Sobel) + roughness (linear).
// No image files: the arena ships as code, like the rest of the game.

import * as THREE from 'three';
import { makeFbm, makeRidged, makeVoronoi, mulberry32, clamp01, smoothstep, lerp } from './noise.js';

let maxAniso = 4;
export function setMaxAnisotropy(n) {
  maxAniso = Math.max(1, Math.min(8, n));
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(cnv, { srgb = false, repeat = [1, 1], wrap = true } = {}) {
  const t = new THREE.CanvasTexture(cnv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = maxAniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Writes albedo / normal / roughness canvases from float fields.
// alb: Float32Array(w*h*3) sRGB 0..1, H: height 0..1, R: roughness 0..1, alpha optional.
function bake(w, h, alb, H, R, normalStrength, alpha = null, wrapNormals = true) {
  const cA = canvas(w, h);
  const cN = canvas(w, h);
  const cR = canvas(w, h);
  const iA = cA.getContext('2d').createImageData(w, h);
  const iN = cN.getContext('2d').createImageData(w, h);
  const iR = cR.getContext('2d').createImageData(w, h);
  const dA = iA.data;
  const dN = iN.data;
  const dR = iR.data;
  for (let y = 0; y < h; y++) {
    const ym = wrapNormals ? (y - 1 + h) % h : Math.max(0, y - 1);
    const yp = wrapNormals ? (y + 1) % h : Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xm = wrapNormals ? (x - 1 + w) % w : Math.max(0, x - 1);
      const xp = wrapNormals ? (x + 1) % w : Math.min(w - 1, x + 1);
      // Sobel-ish gradient (canvas rows run down, texture v runs up).
      const gx =
        (H[y * w + xm] - H[y * w + xp]) * 2 +
        (H[ym * w + xm] - H[ym * w + xp]) +
        (H[yp * w + xm] - H[yp * w + xp]);
      const gy =
        (H[yp * w + x] - H[ym * w + x]) * 2 +
        (H[yp * w + xm] - H[ym * w + xm]) +
        (H[yp * w + xp] - H[ym * w + xp]);
      let nx = gx * normalStrength;
      let ny = gy * normalStrength;
      let nz = 1;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const o = i * 4;
      dN[o] = (nx * 0.5 + 0.5) * 255;
      dN[o + 1] = (ny * 0.5 + 0.5) * 255;
      dN[o + 2] = (nz * 0.5 + 0.5) * 255;
      dN[o + 3] = 255;
      dA[o] = clamp01(alb[i * 3]) * 255;
      dA[o + 1] = clamp01(alb[i * 3 + 1]) * 255;
      dA[o + 2] = clamp01(alb[i * 3 + 2]) * 255;
      dA[o + 3] = alpha ? clamp01(alpha[i]) * 255 : 255;
      const r = clamp01(R[i]) * 255;
      // Roughness lives in G for three.js (metalness reads B if shared).
      dR[o] = r;
      dR[o + 1] = r;
      dR[o + 2] = r;
      dR[o + 3] = 255;
    }
  }
  cA.getContext('2d').putImageData(iA, 0, 0);
  cN.getContext('2d').putImageData(iN, 0, 0);
  cR.getContext('2d').putImageData(iR, 0, 0);
  return { cA, cN, cR };
}

function finishSet(baked, repeat, wrap = true) {
  return {
    map: toTexture(baked.cA, { srgb: true, repeat, wrap }),
    normalMap: toTexture(baked.cN, { repeat, wrap }),
    roughnessMap: toTexture(baked.cR, { repeat, wrap }),
  };
}

// ---------------------------------------------------------------- floor

// Irregular worn flagstones with mortar, cracks, moss in the joints and standing
// water that pools in the low stones (near-mirror roughness, flattened normals).
export function floorSet(size = 1024, repeat = 4) {
  const w = size;
  const h = size;
  const alb = new Float32Array(w * h * 3);
  const H = new Float32Array(w * h);
  const R = new Float32Array(w * h);

  const vor = makeVoronoi(9, 11, 0.8);
  const warp = makeFbm(5, 3, 21);
  const warp2 = makeFbm(5, 3, 22);
  const detail = makeFbm(48, 4, 23);
  const grain = makeFbm(160, 2, 24);
  const cracks = makeRidged(9, 3, 25);
  const blotch = makeFbm(3, 4, 26);
  const puddle = makeFbm(2, 4, 27);
  const moss = makeFbm(12, 3, 28);
  const chips = makeFbm(30, 3, 29);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = y * w + x;
      const wu = u + (warp(u, v) - 0.5) * 0.045;
      const wv = v + (warp2(u, v) - 0.5) * 0.045;
      const c = vor(wu, wv);
      const edge = c.f2 - c.f1;
      const id = c.id;

      const chip = chips(u, v);
      const mortarW = 0.025 + chip * 0.035;
      const stone = smoothstep(mortarW, mortarW + 0.035, edge);
      const bevel = Math.sqrt(smoothstep(mortarW, mortarW + 0.28, edge));
      const tilt = (c.dx * (id - 0.5) + c.dy * (((id * 7.3) % 1) - 0.5)) * 0.14;
      const d = detail(u, v);
      const g = grain(u, v);
      const crackOn = id < 0.45 ? smoothstep(0.86, 0.95, cracks(u, v)) : 0;

      let height = stone * (0.5 + bevel * 0.32 + tilt + (d - 0.5) * 0.16 + (g - 0.5) * 0.04);
      height += (1 - stone) * (0.12 + (d - 0.5) * 0.1);
      height -= crackOn * 0.22 * stone;

      // Standing water: settles in low patches and fills joints.
      const pud = smoothstep(0.6, 0.67, puddle(u, v) + (0.5 - height) * 0.12);
      const waterLevel = 0.5;
      const wet = smoothstep(0.5, 0.6, puddle(u, v));
      if (pud > 0) height = lerp(height, Math.max(height, waterLevel), pud);

      // Albedo: per-stone tint, darker cavities, moss in joints, wet darkening.
      const tone = 0.3 + id * 0.15 + (blotch(u, v) - 0.5) * 0.2;
      const cool = ((id * 13.7) % 1) * 0.05;
      let r = tone * (1.0 - cool) * (0.92 + d * 0.16);
      let gg = tone * (0.97 - cool * 0.4) * (0.92 + d * 0.16);
      let b = tone * (0.92 + cool) * (0.92 + d * 0.16);
      const mortarCol = 0.17 + d * 0.06;
      r = lerp(mortarCol, r, stone);
      gg = lerp(mortarCol * 0.97, gg, stone);
      b = lerp(mortarCol * 0.92, b, stone);
      const cavity = smoothstep(0.55, 0.2, height);
      r *= 1 - cavity * 0.3;
      gg *= 1 - cavity * 0.3;
      b *= 1 - cavity * 0.28;
      const mossAmt = smoothstep(0.55, 0.75, moss(u, v)) * (1 - stone * 0.85) * 0.85;
      r = lerp(r, 0.16, mossAmt);
      gg = lerp(gg, 0.2, mossAmt);
      b = lerp(b, 0.11, mossAmt);
      r *= 1 - crackOn * 0.5;
      gg *= 1 - crackOn * 0.5;
      b *= 1 - crackOn * 0.5;
      const darken = 1 - wet * 0.22 - pud * 0.3;
      alb[i * 3] = r * darken;
      alb[i * 3 + 1] = gg * darken;
      alb[i * 3 + 2] = b * darken * 1.02;

      let rough = stone > 0.5 ? 0.72 + (g - 0.5) * 0.2 + (1 - bevel) * 0.08 : 0.92;
      rough = lerp(rough, 0.42, wet);
      rough = lerp(rough, 0.05, pud);
      R[i] = rough;
      H[i] = height;
    }
  }
  return finishSet(bake(w, h, alb, H, R, 5.5), [repeat, repeat]);
}

// ---------------------------------------------------------------- pillar

// Stacked ashlar courses with chipped arrises, rain streaks and moss creeping down.
export function pillarSet(w = 512, h = 1024) {
  const alb = new Float32Array(w * h * 3);
  const H = new Float32Array(w * h);
  const R = new Float32Array(w * h);
  const rand = mulberry32(91);
  const rows = 3;
  const rowEdges = [];
  for (let r = 0; r < rows; r++) {
    const blocks = [];
    let x = rand();
    const n = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k++) {
      blocks.push(x % 1);
      x += 1 / n + (rand() - 0.5) * 0.08;
    }
    rowEdges.push({ blocks: blocks.sort((a, b) => a - b), tone: rand() });
  }
  const detail = makeFbm(24, 4, 41);
  const grain = makeFbm(96, 2, 42);
  const streakN = makeFbm(40, 3, 43);
  const chipN = makeFbm(18, 3, 44);
  const mossN = makeFbm(6, 3, 45);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const rowF = v * rows;
    const row = Math.floor(rowF);
    const fy = rowF - row;
    const re = rowEdges[row % rows];
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = y * w + x;
      // Column drums: one stone per course, so no vertical joints; fluted shaft.
      const dj = 1;
      const blockIdx = 0;
      const fl = Math.cos(u * Math.PI * 2 * 18);
      const flute = Math.pow(Math.max(0, fl), 3);
      const dh = Math.min(fy, 1 - fy) / rows; // to horizontal joint, in v units
      const de = Math.min(dj * (w / h) * 0.5, dh * 1.2);
      const chip = chipN(u, v);
      const mortarW = 0.004 + chip * 0.006;
      const stone = smoothstep(mortarW, mortarW + 0.006, de);
      const bevel = Math.sqrt(smoothstep(mortarW, mortarW + 0.035, de));
      const d = detail(u, v);
      const g = grain(u, v);
      let height = stone * (0.55 + bevel * 0.3 + (d - 0.5) * 0.2 - flute * 0.22 * bevel) + (1 - stone) * 0.15;

      const streak = smoothstep(0.55, 0.8, streakN(u * 1.0, v * 0.12 + u * 0.02));
      const mossAmt = smoothstep(0.6, 0.78, mossN(u, v)) * smoothstep(0.2, 1, v);
      const bt = ((re.tone + blockIdx * 0.37) % 1) * 0.1;
      let tone = 0.36 + bt + (d - 0.5) * 0.12 + (g - 0.5) * 0.05;
      tone = lerp(0.12, tone, stone);
      tone *= 1 - streak * 0.35;
      tone *= 1 - flute * 0.18;
      let r = tone;
      let gg = tone * 0.98;
      let b = tone * 0.95;
      r = lerp(r, 0.15, mossAmt);
      gg = lerp(gg, 0.19, mossAmt);
      b = lerp(b, 0.1, mossAmt);
      alb[i * 3] = r;
      alb[i * 3 + 1] = gg;
      alb[i * 3 + 2] = b;
      R[i] = lerp(0.82 + (g - 0.5) * 0.15, 0.5, streak * 0.8);
      H[i] = height;
    }
  }
  return finishSet(bake(w, h, alb, H, R, 4.5), [1, 1]);
}

// ---------------------------------------------------------------- rock (cliffs)

export function rockSet(size = 512) {
  const w = size;
  const h = size;
  const alb = new Float32Array(w * h * 3);
  const H = new Float32Array(w * h);
  const R = new Float32Array(w * h);
  const base = makeFbm(4, 5, 61);
  const strata = makeFbm(3, 3, 62);
  const cr = makeRidged(6, 4, 63);
  const fine = makeFbm(64, 3, 64);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = y * w + x;
      const s = strata(u * 0.5, v);
      const bands = Math.sin((v * 9 + s * 3) * Math.PI * 2) * 0.5 + 0.5;
      const c = cr(u, v);
      const height = base(u, v) * 0.6 + bands * 0.15 + fine(u, v) * 0.15 - smoothstep(0.82, 0.95, c) * 0.3;
      const tone = 0.2 + base(u, v) * 0.14 + bands * 0.04;
      alb[i * 3] = tone * 0.98;
      alb[i * 3 + 1] = tone * 0.95;
      alb[i * 3 + 2] = tone * 0.93;
      R[i] = 0.88 - fine(u, v) * 0.1;
      H[i] = height;
    }
  }
  return finishSet(bake(w, h, alb, H, R, 6), [1, 1]);
}

// ---------------------------------------------------------------- metal

// Hammered, scratched plate. Tinted per material, so albedo stays near neutral.
// dent: depth of the hammered Voronoi dimples (the hero's beaten steel); the demon
// king's forged plate uses almost none, so its armour reads as flat sheets with worn
// scratches instead of a lumpy, moulded surface.
export function metalSet(size = 512, { dent = 0.35, cells = 14, rough = 0.36, scratches = 420 } = {}) {
  const w = size;
  const h = size;
  const alb = new Float32Array(w * h * 3);
  const H = new Float32Array(w * h);
  const R = new Float32Array(w * h);
  const dents = makeVoronoi(cells, 71, 1);
  const grime = makeFbm(4, 4, 72);
  const fine = makeFbm(90, 2, 73);
  const blot = makeFbm(10, 3, 74);

  // Scratch buffer: random strokes, mostly along one direction.
  const scratch = new Float32Array(w * h);
  const rand = mulberry32(75);
  for (let s = 0; s < scratches; s++) {
    let x = rand() * w;
    let y = rand() * h;
    const ang = (rand() < 0.7 ? 0.2 : 1.6) + (rand() - 0.5) * 0.6;
    const len = 10 + rand() * 90;
    const str = 0.3 + rand() * 0.7;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    for (let k = 0; k < len; k++) {
      const xi = ((Math.floor(x) % w) + w) % w;
      const yi = ((Math.floor(y) % h) + h) % h;
      scratch[yi * w + xi] = Math.max(scratch[yi * w + xi], str * (1 - k / len));
      x += dx;
      y += dy;
    }
  }

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = y * w + x;
      const c = dents(u, v);
      const dentH = c.f1 * c.f1 * dent;
      const gr = smoothstep(0.45, 0.75, grime(u, v));
      const sc = scratch[i];
      const f = fine(u, v);
      const height = 0.6 - dentH + (f - 0.5) * 0.04 - sc * 0.08;
      const tone = (0.55 + (blot(u, v) - 0.5) * 0.18) * (1 - gr * 0.55) + sc * 0.25;
      alb[i * 3] = tone;
      alb[i * 3 + 1] = tone;
      alb[i * 3 + 2] = tone;
      R[i] = clamp01(rough + gr * 0.4 + (f - 0.5) * 0.12 - sc * 0.22 + c.f1 * 0.06);
      H[i] = height;
    }
  }
  return finishSet(bake(w, h, alb, H, R, 2.2), [1, 1]);
}

// ---------------------------------------------------------------- chain mail

// Interlocked rings, tiled: dark steel with bright ring rims, deep holes between them.
export function mailSet(size = 256, rings = 24, repeat = [5, 5]) {
  const w = size;
  const h = size;
  const alb = new Float32Array(w * h * 3);
  const H = new Float32Array(w * h);
  const R = new Float32Array(w * h);
  const grime = makeFbm(6, 3, 91);
  const cell = w / rings;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // Two offset ring lattices (brick-like), each ring a torus profile.
      let best = 0;
      for (let k = 0; k < 2; k++) {
        const ox = k ? cell * 0.5 : 0;
        const oy = k ? cell * 0.5 : 0;
        const fx = (((x + ox) % cell) + cell) % cell - cell / 2;
        const fy = (((y + oy) % cell) + cell) % cell - cell / 2;
        const d = Math.hypot(fx, fy) / (cell * 0.5);
        const ring = Math.max(0, 1 - Math.abs(d - 0.72) / 0.26);
        best = Math.max(best, ring * (k ? 0.85 : 1));
      }
      const g = grime(x / w, y / h);
      H[i] = best;
      const tone = (0.16 + best * 0.5) * (0.75 + g * 0.5);
      alb[i * 3] = tone;
      alb[i * 3 + 1] = tone * 1.02;
      alb[i * 3 + 2] = tone * 1.08;
      R[i] = clamp01(0.62 - best * 0.3 + g * 0.15);
    }
  }
  return finishSet(bake(w, h, alb, H, R, 3.2), repeat);
}

// ---------------------------------------------------------------- cloth

// Heavy wool weave with a burnt, torn hem (alpha cut, use alphaTest).
// v = 1 is the pinned top edge, v = 0 the free hem.
export function clothSet(size = 512, tear = 0.22, seed = 81, opts = {}) {
  const bright = opts.bright ?? 1;
  const goldTrim = !!opts.goldTrim;
  const w = size;
  const h = size;
  const alb = new Float32Array(w * h * 3);
  const H = new Float32Array(w * h);
  const R = new Float32Array(w * h);
  const A = new Float32Array(w * h);
  const tearN = makeFbm(9, 4, seed);
  const holes = makeVoronoi(10, seed + 1, 1);
  const dirt = makeFbm(4, 4, seed + 2);
  const fib = makeFbm(120, 2, seed + 3);
  for (let y = 0; y < h; y++) {
    const vTex = 1 - y / h; // texture v (flipY)
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const i = y * w + x;
      const weave = Math.sin(u * w * 0.9) * Math.sin((1 - vTex) * h * 0.9);
      const f = fib(u, vTex);
      const tn = tearN(u, 0.3);
      const hemLine = tear * (0.25 + tn * 1.3);
      const hv = holes(u, vTex);
      const hole = vTex < 0.45 && hv.f1 < 0.12 * (1 - vTex / 0.45) && hv.id < 0.35;
      const cut = vTex < hemLine || hole;
      const burn = smoothstep(hemLine + 0.12, hemLine, vTex);
      const dd = dirt(u, vTex);
      const tone = 0.16 + dd * 0.08 + weave * 0.012 + (f - 0.5) * 0.04;
      const baseTone = tone * bright;
      alb[i * 3] = baseTone * (1 - burn * 0.55) * 1.05;
      alb[i * 3 + 1] = baseTone * (1 - burn * 0.6) * 0.82;
      alb[i * 3 + 2] = baseTone * (1 - burn * 0.6) * 0.8;
      H[i] = 0.5 + weave * 0.08 + (f - 0.5) * 0.15;
      R[i] = 0.9 + (f - 0.5) * 0.1;
      if (goldTrim && !cut) {
        const edgeSide = u < 0.042 || u > 0.958;
        const edgeLine = (u >= 0.042 && u < 0.05) || (u > 0.95 && u <= 0.958);
        const hemBand = vTex >= hemLine + 0.045 && vTex <= hemLine + 0.095;
        if (edgeSide || hemBand) {
          const wear = (0.85 + dd * 0.3) * (1 - burn * 0.35);
          alb[i * 3] = 0.72 * wear;
          alb[i * 3 + 1] = 0.56 * wear;
          alb[i * 3 + 2] = 0.24 * wear;
          H[i] += 0.08;
          R[i] = 0.42;
        } else if (edgeLine) {
          alb[i * 3] *= 0.38;
          alb[i * 3 + 1] *= 0.35;
          alb[i * 3 + 2] *= 0.35;
        }
      }
      A[i] = cut ? 0 : 1;
    }
  }
  const baked = bake(w, h, alb, H, R, 2.5, A);
  return {
    map: toTexture(baked.cA, { srgb: true }),
    normalMap: toTexture(baked.cN),
    roughnessMap: toTexture(baked.cR),
  };
}

// ---------------------------------------------------------------- emissive / decals

// Glowing glyphs down the fuller of the demon king's greatsword (emissive mask).
export function bladeRuneTex(w = 64, h = 512) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const rand = mulberry32(101);
  const cx = w / 2;
  g.lineCap = 'round';
  for (let y = 40; y < h - 70; y += 34) {
    const strokes = 3 + Math.floor(rand() * 3);
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? '#3a0804' : '#ff5a2a';
      g.lineWidth = pass === 0 ? 7 : 2.2;
      const r2 = mulberry32(1000 + y);
      for (let s = 0; s < strokes; s++) {
        const x0 = cx + (r2() - 0.5) * 18;
        const y0 = y + r2() * 22;
        const x1 = cx + (r2() - 0.5) * 18;
        const y1 = y + r2() * 22;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
    }
  }
  const t = toTexture(c, { srgb: true, wrap: false });
  return t;
}

// The demon king's seal carved into the arena floor: white = groove.
export function sealTex(size = 1024) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);
  const s = size / 2;
  g.translate(s, s);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineCap = 'round';
  const ring = (r, wdt) => {
    g.lineWidth = wdt;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  };
  ring(s * 0.97, size * 0.006);
  ring(s * 0.9, size * 0.003);
  ring(s * 0.62, size * 0.005);
  ring(s * 0.56, size * 0.0025);
  ring(s * 0.22, size * 0.004);
  // Glyph band between the outer rings.
  const rand = mulberry32(202);
  const glyphs = 48;
  g.lineWidth = size * 0.0035;
  for (let k = 0; k < glyphs; k++) {
    const a = (k / glyphs) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.translate(0, -s * 0.935);
    const n = 2 + Math.floor(rand() * 3);
    for (let q = 0; q < n; q++) {
      g.beginPath();
      g.moveTo((rand() - 0.5) * s * 0.05, (rand() - 0.5) * s * 0.045);
      g.lineTo((rand() - 0.5) * s * 0.05, (rand() - 0.5) * s * 0.045);
      g.stroke();
    }
    g.restore();
  }
  // Thorned spokes and a crown sigil in the middle.
  g.lineWidth = size * 0.004;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, -s * 0.24);
    g.lineTo(0, -s * 0.55);
    g.stroke();
    for (let t = 0.3; t < 0.54; t += 0.07) {
      g.beginPath();
      g.moveTo(0, -s * t);
      g.lineTo(s * 0.025, -s * (t + 0.03));
      g.moveTo(0, -s * t);
      g.lineTo(-s * 0.025, -s * (t + 0.03));
      g.stroke();
    }
    g.restore();
  }
  // Crown: seven points rising from a band.
  g.lineWidth = size * 0.005;
  g.beginPath();
  const cw = s * 0.15;
  g.moveTo(-cw, s * 0.06);
  g.lineTo(cw, s * 0.06);
  g.moveTo(-cw, s * 0.06);
  for (let k = 0; k <= 6; k++) {
    const x = -cw + (k / 6) * cw * 2;
    const tip = k % 2 === 0 ? -s * 0.1 : -s * 0.02;
    g.lineTo(x, tip);
    if (k < 6) g.lineTo(x + (cw * 2) / 12, s * 0.02);
  }
  g.stroke();
  const t = toTexture(c, { wrap: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Rune circle used for the delayed floor explosions.
export function runeCircleTex(size = 256) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const s = size / 2;
  g.translate(s, s);
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.lineWidth = size * 0.02;
  g.beginPath();
  g.arc(0, 0, s * 0.92, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = size * 0.01;
  g.beginPath();
  g.arc(0, 0, s * 0.74, 0, Math.PI * 2);
  g.stroke();
  // Two interlocked triangles.
  g.lineWidth = size * 0.012;
  for (let tri = 0; tri < 2; tri++) {
    g.beginPath();
    for (let k = 0; k <= 3; k++) {
      const a = (k / 3) * Math.PI * 2 + tri * Math.PI;
      const x = Math.sin(a) * s * 0.74;
      const y = -Math.cos(a) * s * 0.74;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  const rand = mulberry32(303);
  g.lineWidth = size * 0.009;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.translate(0, -s * 0.83);
    for (let q = 0; q < 2; q++) {
      g.beginPath();
      g.moveTo((rand() - 0.5) * s * 0.08, (rand() - 0.5) * s * 0.08);
      g.lineTo((rand() - 0.5) * s * 0.08, (rand() - 0.5) * s * 0.08);
      g.stroke();
    }
    g.restore();
  }
  const t = toTexture(c, { wrap: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Radial cracks left in the floor by heavy impacts (white = crack, alpha-ish).
export function crackTex(size = 256, seed = 404) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const s = size / 2;
  const rand = mulberry32(seed);
  g.translate(s, s);
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  const branch = (x, y, ang, len, wdt, depth) => {
    let px = x;
    let py = y;
    const steps = 6;
    g.lineWidth = wdt;
    g.beginPath();
    g.moveTo(px, py);
    for (let k = 0; k < steps; k++) {
      ang += (rand() - 0.5) * 0.7;
      px += Math.cos(ang) * (len / steps);
      py += Math.sin(ang) * (len / steps);
      g.lineTo(px, py);
      if (depth < 2 && rand() < 0.25) {
        g.stroke();
        branch(px, py, ang + (rand() - 0.5) * 1.6, len * 0.45, wdt * 0.6, depth + 1);
        g.lineWidth = wdt;
        g.beginPath();
        g.moveTo(px, py);
      }
      wdt *= 0.85;
      g.lineWidth = wdt;
    }
    g.stroke();
  };
  const n = 9;
  for (let k = 0; k < n; k++) {
    branch(0, 0, (k / n) * Math.PI * 2 + rand() * 0.5, s * (0.6 + rand() * 0.35), size * 0.022, 0);
  }
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(0, 0, s * 0.12, 0, Math.PI * 2);
  g.fill();
  const t = toTexture(c, { wrap: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Irregular blood pool + radiating droplets alpha map for floor stains.
export function bloodTex(size = 256, seed = 601) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const s = size / 2;
  const rand = mulberry32(seed);
  g.translate(s, s);
  g.fillStyle = '#fff';

  const lobes = 7;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const dist = s * (0.04 + rand() * 0.18);
    const rx = s * (0.16 + rand() * 0.16);
    const ry = rx * (0.65 + rand() * 0.55);
    g.save();
    g.translate(Math.cos(a) * dist, Math.sin(a) * dist);
    g.rotate(rand() * Math.PI);
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  const drops = 18;
  for (let i = 0; i < drops; i++) {
    const a = rand() * Math.PI * 2;
    const dist = s * (0.28 + Math.pow(rand(), 0.7) * 0.62);
    const rx = s * (0.02 + rand() * 0.055);
    const ry = rx * (0.55 + rand() * 0.9);
    g.save();
    g.translate(Math.cos(a) * dist, Math.sin(a) * dist);
    g.rotate(a);
    g.beginPath();
    g.ellipse(0, 0, ry, rx, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  const t = toTexture(c, { wrap: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Soft round sprite (particles, glows).
export function softDotTex(size = 64) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const d = Math.sqrt(dx * dx + dy * dy) * 2;
      const a = Math.pow(clamp01(1 - d), 2.2);
      const o = (y * size + x) * 4;
      img.data[o] = 255;
      img.data[o + 1] = 255;
      img.data[o + 2] = 255;
      img.data[o + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = toTexture(c, { wrap: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------------------------------------------------------------- hero PBR sets
// Grounded fabric, skin, and hair textures matched to assets/hero/twrpg_hero_eyes_fixed_160x128.png
// (tee #f8f8fa, shorts #81c5f0/#5896c6, skin #fec398/#e29878, hair #14121c/#282634).
export function heroTexSets(size = 256) {
  const w = size;
  const h = size;
  const n = w * h;

  // 1) White cotton jersey t-shirt (muted ivory-white so ACES bloom never clips it).
  const tee = (() => {
    const alb = new Float32Array(n * 3);
    const H = new Float32Array(n);
    const R = new Float32Array(n);
    const fold = makeFbm(5, 3, 701);
    const micro = makeFbm(36, 3, 702);
    const grime = makeFbm(8, 3, 703);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const i = y * w + x;
        const kx = Math.sin(u * w * 1.4);
        const ky = Math.sin(v * h * 1.7 + Math.sin(u * w * 1.4) * 0.4);
        const knit = kx * 0.5 + ky * 0.5;
        const f = fold(u * 2.0, v * 0.8);
        const m = micro(u, v);
        const gr = grime(u, v);
        // Subtle dusty darkening near the lower hem & soft natural cotton tonal variation.
        const hemWear = smoothstep(0.25, 0.0, v) * 0.07;
        const shade = 0.84 + (f - 0.5) * 0.09 + (m - 0.5) * 0.035 + weaveClamp(knit) * 0.014 - gr * 0.035 - hemWear;
        alb[i * 3] = shade * 0.99;
        alb[i * 3 + 1] = shade * 0.995;
        alb[i * 3 + 2] = shade * 0.975;
        H[i] = 0.5 + knit * 0.14 + (f - 0.5) * 0.18 + (m - 0.5) * 0.08;
        R[i] = 0.88 + (m - 0.5) * 0.08 + (1 - f) * 0.04;
      }
    }
    return finishSet(bake(w, h, alb, H, R, 1.4), [2, 2]);
  })();

  // 2) Blue cotton-twill shorts sampled from the 2D RPG sprite (#81c5f0 base / #5896c6 shadow).
  const shorts = (() => {
    const alb = new Float32Array(n * 3);
    const H = new Float32Array(n);
    const R = new Float32Array(n);
    const fold = makeFbm(5, 3, 711);
    const micro = makeFbm(42, 3, 712);
    const grain = makeFbm(90, 2, 713);
    // Grounded sRGB targets preserving the exact hue/value identity of #81c5f0 & #5896c6 in 3D PBR.
    const baseR = 0x72 / 255, baseG = 0xb5 / 255, baseB = 0xe2 / 255;
    const shdR = 0x4b / 255, shdG = 0x82 / 255, shdB = 0xb0 / 255;
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const i = y * w + x;
        const twill = Math.sin((u * w + v * h) * 0.95);
        const f = fold(u * 1.6, v * 1.2);
        const m = micro(u, v);
        const g = grain(u, v);
        const mix = clamp01(0.22 + (1 - f) * 0.34 + (m - 0.5) * 0.12 + smoothstep(0.18, 0.0, v) * 0.25);
        const texVar = 1 + twill * 0.022 + (g - 0.5) * 0.04;
        alb[i * 3] = lerp(baseR, shdR, mix) * texVar;
        alb[i * 3 + 1] = lerp(baseG, shdG, mix) * texVar;
        alb[i * 3 + 2] = lerp(baseB, shdB, mix) * texVar;
        H[i] = 0.5 + twill * 0.18 + (f - 0.5) * 0.16 + (g - 0.5) * 0.08;
        R[i] = 0.84 + (m - 0.5) * 0.09 + mix * 0.05;
      }
    }
    return finishSet(bake(w, h, alb, H, R, 1.85), [2, 2]);
  })();

  // 3) Natural human skin (grounded from #fec398 / #e29878 with subtle warmth and pore micro-normal).
  const skin = (() => {
    const alb = new Float32Array(n * 3);
    const H = new Float32Array(n);
    const R = new Float32Array(n);
    const mottle = makeFbm(7, 3, 721);
    const blush = makeFbm(3, 3, 722);
    const pores = makeFbm(80, 2, 723);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const i = y * w + x;
        const mo = mottle(u, v);
        const bl = blush(u, v);
        const po = pores(u, v);
        const tone = 0.92 + (mo - 0.5) * 0.08 + (po - 0.5) * 0.02;
        const r = lerp(0.86, 0.82, bl) * tone;
        const g = lerp(0.67, 0.59, bl) * tone;
        const b = lerp(0.54, 0.46, bl) * tone;
        alb[i * 3] = r;
        alb[i * 3 + 1] = g;
        alb[i * 3 + 2] = b;
        H[i] = 0.5 + (po - 0.5) * 0.28 + (mo - 0.5) * 0.08;
        R[i] = 0.58 + (mo - 0.5) * 0.1 + (po - 0.5) * 0.06;
      }
    }
    return finishSet(bake(w, h, alb, H, R, 0.7), [2, 2]);
  })();

  // 4) Combed dark hair strands (from #14121c / #282634).
  const hair = (() => {
    const sw = Math.max(64, size >> 1);
    const sh = Math.max(64, size >> 1);
    const sn = sw * sh;
    const alb = new Float32Array(sn * 3);
    const H = new Float32Array(sn);
    const R = new Float32Array(sn);
    const strand = makeFbm(26, 3, 731);
    const sheen = makeFbm(6, 2, 732);
    for (let y = 0; y < sh; y++) {
      const v = y / sh;
      for (let x = 0; x < sw; x++) {
        const u = x / sw;
        const i = y * sw + x;
        const s1 = Math.sin(u * Math.PI * 38 + strand(u * 2, v * 0.4) * 2.2);
        const s2 = strand(u * 4.0, v * 0.35);
        const shv = sheen(u * 2.0, v * 0.6);
        const k = clamp01(0.45 + s1 * 0.2 + (s2 - 0.5) * 0.35);
        alb[i * 3] = lerp(0x14 / 255, 0x30 / 255, k);
        alb[i * 3 + 1] = lerp(0x12 / 255, 0x2d / 255, k);
        alb[i * 3 + 2] = lerp(0x1c / 255, 0x3e / 255, k);
        H[i] = 0.5 + s1 * 0.32 + (s2 - 0.5) * 0.25;
        R[i] = 0.46 + (1 - k) * 0.16 + (shv - 0.5) * 0.08;
      }
    }
    return finishSet(bake(sw, sh, alb, H, R, 1.8), [1, 1]);
  })();

  return { tee, shorts, skin, hair };
}

function weaveClamp(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}
