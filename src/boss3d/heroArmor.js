// Partial knight armor layered cleanly over the hero's white tee and blue shorts.
// Features a full-face medieval knight helm (horizontal eye visor slits + vertical mouth breather slits),
// armored neck gorget, bright steel half-cuirass, 360° laminated fauld + full rear culet + larger hip tassets
// (hiding the hips/buttocks completely while letting the white tee sleeves/lower band & blue shorts legs peek out),
// layered pauldrons, forearm vambraces, half-gauntlets, winged knee poleyns, strapped greaves, and knight boots.

import * as THREE from 'three';

function mkMesh(geo, mat, castShadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

// Smooth wrapped lofted shell (supports full 360° or partial arc phiStart..phiStart+phiLength).
// Passes signed theta ∈ [-PI, +PI] to shape(th, v, r, lx, lz) for exact left/right symmetry.
function loft(rings, mat, {
  segs = 28,
  phiStart = 0,
  phiLength = Math.PI * 2,
  capTop = false,
  capBot = false,
  shape = null,
} = {}) {
  const full = Math.abs(phiLength - Math.PI * 2) < 1e-4;
  const rows = rings.length;
  const cols = segs + 1;
  const pos = [];
  const uv = [];
  const idx = [];

  for (let r = 0; r < rows; r++) {
    const rg = rings[r];
    const v = rows > 1 ? r / (rows - 1) : 0;
    const rx = rg.rx;
    const rz = rg.rz;
    const ox = rg.ox || 0;
    const oz = rg.oz || 0;

    for (let c = 0; c <= segs; c++) {
      const u = c / segs;
      const thRaw = phiStart + u * phiLength;
      let th = thRaw % (Math.PI * 2);
      if (th > Math.PI) th -= Math.PI * 2;
      if (th < -Math.PI) th += Math.PI * 2;
      let lx = Math.sin(th) * rx;
      let lz = Math.cos(th) * rz;
      let ly = 0;

      if (shape) {
        const mod = shape(th, v, r, lx, lz);
        if (mod) {
          if (mod.s !== undefined) {
            lx *= mod.s;
            lz *= mod.s;
          }
          if (mod.dx) lx += mod.dx;
          if (mod.dy) ly += mod.dy;
          if (mod.dz) lz += mod.dz;
        }
      }
      pos.push(ox + lx, rg.y + ly, oz + lz);
      uv.push(u, v);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < segs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }

  const descending = rows >= 2 && rings[rows - 1].y < rings[0].y;
  if (descending) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
  }

  const addCap = (ringIdx, isEnd) => {
    const rg = rings[ringIdx];
    const ci = pos.length / 3;
    pos.push(rg.ox || 0, rg.y, rg.oz || 0);
    uv.push(0.5, isEnd ? 1 : 0);
    const flip = descending ? isEnd : !isEnd;
    for (let c = 0; c < segs; c++) {
      const a = ringIdx * cols + c;
      const b = a + 1;
      if (flip) idx.push(ci, b, a);
      else idx.push(ci, a, b);
    }
  };
  if (full && capBot) addCap(0, false);
  if (full && capTop) addCap(rows - 1, true);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();

  if (full) {
    const norm = g.attributes.normal;
    for (let r = 0; r < rows; r++) {
      const i0 = r * cols;
      const i1 = r * cols + segs;
      const nx = norm.getX(i0) + norm.getX(i1);
      const ny = norm.getY(i0) + norm.getY(i1);
      const nz = norm.getZ(i0) + norm.getZ(i1);
      const l = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i0, nx / l, ny / l, nz / l);
      norm.setXYZ(i1, nx / l, ny / l, nz / l);
    }
    norm.needsUpdate = true;
  }
  return mkMesh(g, mat);
}

// True subdivided 3D curved solid plate (front grid + back grid + stitched perimeter thickness).
// Every interior vertex lies strictly on the curved cylindrical surface — ZERO flat-chord clipping!
function forgedPlate(mat, {
  nu = 10,
  nv = 6,
  R = 0.12,
  thick = 0.008,
  widthFn = () => 0.04,
  yBotFn = () => -0.04,
  yTopFn = () => 0.04,
  reliefFn = () => 0,
  flare = 0,
} = {}) {
  const cols = nu + 1;
  const rows = nv + 1;
  const nVerts = cols * rows;
  const pos = [];
  const uv = [];
  const idx = [];

  const evalPt = (u, v, radOffset) => {
    const hw = widthFn(v);
    const arcX = u * hw;
    const yb = yBotFn(u);
    const yt = yTopFn(u);
    const y = yb + ((v + 1) * 0.5) * (yt - yb);
    const rel = reliefFn(u, v) - Math.min(0, y) * flare + radOffset;
    if (R > 0) {
      const ang = arcX / R;
      const rad = R + rel;
      return [Math.sin(ang) * rad, y, Math.cos(ang) * rad - R];
    }
    return [arcX, y, rel];
  };

  for (let side = 0; side < 2; side++) {
    const off = side === 0 ? thick * 0.5 : -thick * 0.5;
    for (let r = 0; r < rows; r++) {
      const v = -1 + (2 * r) / nv;
      for (let c = 0; c < cols; c++) {
        const u = -1 + (2 * c) / nu;
        const [x, y, z] = evalPt(u, v, off);
        pos.push(x, y, z);
        uv.push((u + 1) * 0.5, (v + 1) * 0.5);
      }
    }
  }

  for (let r = 0; r < nv; r++) {
    for (let c = 0; c < nu; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, b, e, a, e, d);
      const ba = nVerts + a, bb = nVerts + b, bd = nVerts + d, be = nVerts + e;
      idx.push(ba, be, bb, ba, bd, be);
    }
  }

  const stitchEdge = (i0, i1) => {
    idx.push(i0, i1, nVerts + i1, i0, nVerts + i1, nVerts + i0);
  };
  for (let c = 0; c < nu; c++) stitchEdge(c + 1, c);
  for (let c = 0; c < nu; c++) stitchEdge(nv * cols + c, nv * cols + c + 1);
  for (let r = 0; r < nv; r++) stitchEdge(r * cols, (r + 1) * cols);
  for (let r = 0; r < nv; r++) stitchEdge((r + 1) * cols + nu, r * cols + nu);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mkMesh(g, mat);
}

// Helper: solid curved vertical plate bar placed strictly around an elliptical visor cylinder (rx, rz, oz).
// Used to forge real physical vertical divider bars between the eye slits and vertical mouth breather slits!
function visorBar(mat, {
  thCenter = 0,
  halfSpan = 0.05,
  yBot = 0.02,
  yTop = 0.08,
  rx = 0.112,
  rz = 0.128,
  oz = -0.004,
  thick = 0.009,
  prow = 0.016,
  nu = 3,
  nv = 5,
} = {}) {
  const cols = nu + 1;
  const rows = nv + 1;
  const nVerts = cols * rows;
  const pos = [];
  const uv = [];
  const idx = [];

  const evalPt = (u, v, radOff) => {
    const th = thCenter + u * halfSpan;
    const y = yBot + ((v + 1) * 0.5) * (yTop - yBot);
    const front = Math.max(0, Math.cos(th));
    const prowAmt = prow * Math.exp(-Math.pow(th / 0.42, 2)) * front;
    // Slight inward taper toward chin (lower y) so the visor follows the classic armet jawline!
    const chinTaper = y < 0.09 ? (0.09 - y) * 0.18 : 0;
    const curRx = rx * (1 - chinTaper * 0.55);
    const curRz = rz * (1 - chinTaper * 0.25);
    const lx = Math.sin(th) * (curRx + radOff);
    const lz = oz + Math.cos(th) * (curRz + radOff) + prowAmt;
    return [lx, y, lz];
  };

  for (let side = 0; side < 2; side++) {
    const off = side === 0 ? thick * 0.5 : -thick * 0.5;
    for (let r = 0; r < rows; r++) {
      const v = -1 + (2 * r) / nv;
      for (let c = 0; c < cols; c++) {
        const u = -1 + (2 * c) / nu;
        const [x, y, z] = evalPt(u, v, off);
        pos.push(x, y, z);
        uv.push((u + 1) * 0.5, (v + 1) * 0.5);
      }
    }
  }

  for (let r = 0; r < nv; r++) {
    for (let c = 0; c < nu; c++) {
      const a = r * cols + c, b = a + 1, d = (r + 1) * cols + c, e = d + 1;
      idx.push(a, b, e, a, e, d);
      const ba = nVerts + a, bb = nVerts + b, bd = nVerts + d, be = nVerts + e;
      idx.push(ba, be, bb, ba, bd, be);
    }
  }
  const stitch = (i0, i1) => idx.push(i0, i1, nVerts + i1, i0, nVerts + i1, nVerts + i0);
  for (let c = 0; c < nu; c++) stitch(c + 1, c);
  for (let c = 0; c < nu; c++) stitch(nv * cols + c, nv * cols + c + 1);
  for (let r = 0; r < nv; r++) stitch(r * cols, (r + 1) * cols);
  for (let r = 0; r < nv; r++) stitch((r + 1) * cols + nu, r * cols + nu);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mkMesh(g, mat);
}

function rivet(parent, mat, x, y, z, r = 0.0058) {
  const m = mkMesh(new THREE.SphereGeometry(r, 7, 5), mat, false);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// ------------------------------------------------------------------ 1. Full-Face Medieval Knight Helm
// Covers the entire head & face with:
//   - Crisp horizontal visor eye slits (split cleanly by a central bronze/steel nasal bridge)
//   - 6 real recessed vertical mouth breather slits (3 left + 3 right of the pointed chin prow)
//   - Sculpted pointed armet snout/keel, bronze crown comb, temple pivot rivets, and flared rear nape guard
//   - Armored neck collar/gorget bridging chin cleanly into the cuirass (zero bare neck gap!)

function buildHelm(j, mat) {
  const h = j.head;
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;
  const V = mat.voidFace || mat.heroSole;

  // ---- A. Deep-black inner backing behind the eye slits & vertical mouth breather slits.
  // Sits 8mm inside the outer visor steel -> 100% crisp dark slit contrast, ZERO z-fighting!
  h.add(loft([
    { y: -0.005, rx: 0.088, rz: 0.106, oz: -0.004 },
    { y: 0.050, rx: 0.100, rz: 0.118, oz: -0.004 },
    { y: 0.115, rx: 0.103, rz: 0.120, oz: -0.004 },
    { y: 0.155, rx: 0.102, rz: 0.116, oz: -0.006 },
  ], V, {
    segs: 28, capBot: true,
    shape: (th) => {
      const front = Math.max(0, Math.cos(th));
      return { dz: Math.exp(-Math.pow(th / 0.44, 2)) * front * 0.011 };
    },
  }));

  // ---- B. Upper Skull Dome + Flared Rear Neck-Guard (y = 0.128..0.256 in front, sweeping down to 0.018 at back/sides).
  // Leaves a REAL physical horizontal eye-slit opening across the front at y = 0.104..0.128!
  const upperDome = loft([
    { y: 0.016, rx: 0.098, rz: 0.118, oz: -0.022 }, // rear nape guard base
    { y: 0.070, rx: 0.108, rz: 0.124, oz: -0.014 },
    { y: 0.128, rx: 0.113, rz: 0.127, oz: -0.006 }, // brow line (upper edge of eye slit)
    { y: 0.172, rx: 0.112, rz: 0.125, oz: -0.007 },
    { y: 0.212, rx: 0.099, rz: 0.112, oz: -0.009 },
    { y: 0.238, rx: 0.068, rz: 0.080, oz: -0.010 },
    { y: 0.252, rx: 0.024, rz: 0.030, oz: -0.010 },
    { y: 0.257, rx: 0.004, rz: 0.005, oz: -0.010 },
  ], A, {
    segs: 36, capTop: true,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      let dy = 0, dz = 0;

      // Lift front lower edge of upper dome cleanly to y = 0.128 across the entire eye-slit span (|th| <= 0.92),
      // then curve smoothly down past the temples so the horizontal eye slits stay razor-sharp end to end!
      if (v < 0.30 && absTh < 1.34) {
        const lift = (0.30 - v) / 0.30;
        const mask = absTh <= 0.92 ? 1.0 : Math.cos(((absTh - 0.92) / 0.42) * Math.PI * 0.5);
        const nasalDip = Math.exp(-Math.pow(absTh / 0.15, 2)) * 0.008;
        dy += lift * mask * (0.114 - nasalDip);
        dz += Math.pow(front, 2.0) * lift * 0.010;
      }
      // Subtle forged medial crest along crown.
      if (v > 0.34 && absTh < 0.32) {
        const crest = Math.exp(-Math.pow(absTh / 0.14, 2));
        dy += crest * 0.009 * Math.sin(((v - 0.34) / 0.66) * Math.PI);
        dz += crest * 0.006 * front;
      }
      // Flared medieval sallet tail at the back of the neck.
      if (v < 0.30 && back > 0.2) {
        const k = (0.30 - v) / 0.30;
        dz -= Math.pow(back, 1.8) * k * 0.026;
        dy -= Math.pow(back, 1.8) * k * 0.012;
      }
      return { dy, dz };
    },
  });
  h.add(upperDome);

  // ---- C. Antique-Bronze Upper Brow Visor Trim (razor-sharp top edge of the eye slits!).
  h.add(visorBar(G, {
    thCenter: 0, halfSpan: 1.12, yBot: 0.123, yTop: 0.135,
    rx: 0.114, rz: 0.129, oz: -0.005, thick: 0.009, prow: 0.015, nu: 16, nv: 2,
  }));

  // ---- D. Central Forged Vertical Nasal Bridge splitting the eye slit into crisp left & right eye openings!
  h.add(visorBar(G, {
    thCenter: 0, halfSpan: 0.09, yBot: 0.095, yTop: 0.134,
    rx: 0.115, rz: 0.130, oz: -0.004, thick: 0.010, prow: 0.018, nu: 4, nv: 4,
  }));

  // ---- E. Sculpted Full Lower Visor / Bevor (Cheeks + Pointed Jaw/Chin + 6 REAL Vertical Mouth Breather Slits!)
  // Structure across front [-1.35..+1.35 rad]:
  //   - Upper cheek rim right below the eye slit: y = 0.080..0.104 (with bronze upper lip trim)
  //   - Solid steel chin cup below the vertical breather slits: y = -0.008..0.026 (wraps smoothly under jaw!)
  //   - Solid outer cheek/jaw flanks outside the breather vent zone: |th| = 0.72..1.38
  //   - Inside the breather vent zone (y = 0.024..0.082, |th| < 0.72):
  //       Central prow keel bar (th = 0) + 2 vertical steel divider bars per side ->
  //       creates 3 crisp vertical dark breathing slits on the left + 3 on the right = 6 vertical mouth vents!

  // 1) Upper cheek bar (immediately below the eye slit at y = 0.104)
  h.add(visorBar(A, {
    thCenter: 0, halfSpan: 1.32, yBot: 0.080, yTop: 0.104,
    rx: 0.113, rz: 0.127, oz: -0.004, thick: 0.009, prow: 0.018, nu: 18, nv: 3,
  }));
  // Thin antique-bronze trim lining the bottom of the eye slit!
  h.add(visorBar(G, {
    thCenter: 0, halfSpan: 1.08, yBot: 0.099, yTop: 0.106,
    rx: 0.1145, rz: 0.1285, oz: -0.004, thick: 0.0095, prow: 0.018, nu: 16, nv: 2,
  }));

  // 2) Solid steel chin guard & under-chin sweep (y = -0.012..0.028)
  h.add(visorBar(A, {
    thCenter: 0, halfSpan: 1.38, yBot: -0.010, yTop: 0.028,
    rx: 0.110, rz: 0.125, oz: -0.004, thick: 0.0095, prow: 0.018, nu: 18, nv: 4,
  }));
  // Antique-bronze bottom chin rim accent
  h.add(visorBar(G, {
    thCenter: 0, halfSpan: 1.24, yBot: -0.013, yTop: -0.005,
    rx: 0.111, rz: 0.126, oz: -0.004, thick: 0.010, prow: 0.018, nu: 16, nv: 2,
  }));
  // Closed underside chin floor so looking slightly upward never reveals hollow air!
  h.add(loft([
    { y: -0.010, rx: 0.092, rz: 0.106, oz: -0.002 },
    { y: -0.018, rx: 0.062, rz: 0.072, oz: -0.004 },
  ], L, { segs: 22, capBot: true }));

  // 3) Solid steel left & right cheek flanks bridging upper cheek rim to chin guard outside the mouth vents
  for (const sx of [-1, 1]) {
    h.add(visorBar(A, {
      thCenter: sx * 1.04, halfSpan: 0.36, yBot: 0.022, yTop: 0.084,
      rx: 0.113, rz: 0.127, oz: -0.004, thick: 0.009, prow: 0.018, nu: 6, nv: 4,
    }));
  }

  // 4) Central forged steel mouth-prow keel bar (th = 0) + 2 vertical steel divider bars on each side
  //    -> leaves 6 razor-sharp vertical dark breathing slits (3 left + 3 right at ±0.16, ±0.37, ±0.58 rad)!
  h.add(visorBar(A, {
    thCenter: 0, halfSpan: 0.105, yBot: 0.022, yTop: 0.084,
    rx: 0.114, rz: 0.128, oz: -0.004, thick: 0.0095, prow: 0.020, nu: 4, nv: 4,
  }));
  // Thin bronze vertical prow highlight right down the nose/chin center!
  h.add(visorBar(G, {
    thCenter: 0, halfSpan: 0.032, yBot: -0.008, yTop: 0.098,
    rx: 0.116, rz: 0.131, oz: -0.004, thick: 0.008, prow: 0.021, nu: 2, nv: 5,
  }));

  for (const sx of [-1, 1]) {
    // Divider bar 1 (between slit 1 & slit 2)
    h.add(visorBar(A, {
      thCenter: sx * 0.265, halfSpan: 0.060, yBot: 0.022, yTop: 0.084,
      rx: 0.1135, rz: 0.1275, oz: -0.004, thick: 0.009, prow: 0.018, nu: 3, nv: 4,
    }));
    // Divider bar 2 (between slit 2 & slit 3)
    h.add(visorBar(A, {
      thCenter: sx * 0.475, halfSpan: 0.060, yBot: 0.022, yTop: 0.084,
      rx: 0.1135, rz: 0.1275, oz: -0.004, thick: 0.009, prow: 0.018, nu: 3, nv: 4,
    }));
  }

  // ---- F. Raised Antique-Bronze Central Crown Comb + Temple Visor Pivot Bosses.
  const combCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.138, 0.132),
    new THREE.Vector3(0, 0.198, 0.112),
    new THREE.Vector3(0, 0.252, 0.052),
    new THREE.Vector3(0, 0.263, -0.014),
    new THREE.Vector3(0, 0.244, -0.088),
    new THREE.Vector3(0, 0.180, -0.130),
    new THREE.Vector3(0, 0.085, -0.144),
    new THREE.Vector3(0, 0.022, -0.152),
  ]);
  h.add(mkMesh(new THREE.TubeGeometry(combCurve, 28, 0.008, 6, false), G));

  for (const sx of [-1, 1]) {
    rivet(h, G, sx * 0.115, 0.114, 0.012, 0.0095); // visor hinge pivot boss
    rivet(h, G, sx * 0.112, 0.062, -0.012, 0.0058);
    rivet(h, G, sx * 0.104, 0.022, 0.026, 0.0055);
  }

  // ---- G. Armored Neck Collar / Aventail on j.neck (bridges full-face helm down to cuirass — zero bare neck gap!).
  j.neck.add(loft([
    { y: -0.036, rx: 0.086, rz: 0.082, oz: -0.002 },
    { y: 0.010, rx: 0.068, rz: 0.068, oz: 0.000 },
    { y: 0.058, rx: 0.064, rz: 0.065, oz: 0.002 },
    { y: 0.092, rx: 0.066, rz: 0.068, oz: 0.004 },
  ], L, { segs: 22 }));
  // Segmented steel throat gorget ring around lower neck.
  j.neck.add(loft([
    { y: -0.026, rx: 0.089, rz: 0.085, oz: 0.000 },
    { y: 0.018, rx: 0.072, rz: 0.072, oz: 0.002 },
  ], A, { segs: 24 }));
  j.neck.add(loft([
    { y: 0.015, rx: 0.073, rz: 0.073, oz: 0.002 },
    { y: 0.024, rx: 0.072, rz: 0.072, oz: 0.002 },
  ], G, { segs: 24 }));
}

// ------------------------------------------------------------------ 2. Half-Breastplate, Belt & Full Hip/Rear Armor Skirt

function buildCuirassAndBelt(j, mat) {
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;

  // ---- A. Sculpted Medieval Half-Cuirass on j.chest (y = 0.022..0.272):
  // Clears white tee cleanly all the way up to the collarbone neckline (zero submerged edge!),
  // while leaving the white tee sleeves and lower white torso band cleanly visible!
  const cuirassRings = [
    { y: 0.022, rx: 0.192, rz: 0.139, oz: 0.000 },
    { y: 0.082, rx: 0.200, rz: 0.145, oz: 0.002 },
    { y: 0.148, rx: 0.210, rz: 0.150, oz: 0.004 },
    { y: 0.205, rx: 0.216, rz: 0.148, oz: 0.004 },
    { y: 0.246, rx: 0.196, rz: 0.142, oz: 0.003 },
    { y: 0.268, rx: 0.158, rz: 0.132, oz: 0.002 },
  ];
  j.chest.add(loft(cuirassRings, A, {
    segs: 36,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      let dy = 0, dz = 0;

      if (front > 0.1) {
        const keel = Math.exp(-Math.pow(absTh / 0.24, 2));
        dz += keel * 0.015 * Math.sin(v * Math.PI);
        if (v < 0.25) dy -= Math.pow(front, 2.1) * ((0.25 - v) / 0.25) * 0.028;
        if (v > 0.72) dy -= Math.pow(front, 2.0) * ((v - 0.72) / 0.28) * 0.024;
      }
      if (back > 0.15) {
        const spineDip = Math.exp(-Math.pow((Math.PI - absTh) / 0.18, 2));
        dz += spineDip * 0.006 * Math.sin(v * Math.PI);
      }
      const side = Math.exp(-Math.pow((absTh - Math.PI * 0.5) / 0.34, 2));
      if (v > 0.42) {
        dy -= side * ((v - 0.42) / 0.58) * 0.068;
      }
      return { dy, dz };
    },
  }));

  // Antique-bronze bottom waist rim & upper neckline trim of cuirass.
  j.chest.add(loft([
    { y: 0.016, rx: 0.194, rz: 0.141, oz: 0.000 },
    { y: 0.030, rx: 0.195, rz: 0.142, oz: 0.001 },
  ], G, {
    segs: 36,
    shape: (th) => ({ dy: -Math.pow(Math.max(0, Math.cos(th)), 2.1) * 0.028 }),
  }));
  j.chest.add(loft([
    { y: 0.260, rx: 0.162, rz: 0.136, oz: 0.003 },
    { y: 0.271, rx: 0.159, rz: 0.134, oz: 0.003 },
  ], G, {
    segs: 36,
    shape: (th) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const side = Math.exp(-Math.pow((absTh - Math.PI * 0.5) / 0.34, 2));
      return { dy: -Math.pow(front, 2.0) * 0.024 - side * 0.068 };
    },
  }));

  // Forged antique-bronze vertical center accent strip along the breastplate prow.
  const keelStrip = forgedPlate(G, {
    nu: 6, nv: 8, R: 0.19, thick: 0.006,
    widthFn: (v) => 0.010 + Math.max(0, v) * 0.003 - Math.max(0, -v) * 0.004,
    yTopFn: () => 0.095,
    yBotFn: (u) => -0.105 + Math.abs(u) * 0.012,
    reliefFn: (u, v) => (1 - Math.abs(u)) * 0.005 + Math.cos(v * Math.PI * 0.5) * 0.006,
  });
  keelStrip.position.set(0, 0.126, 0.160);
  j.chest.add(keelStrip);

  // Broad dark-leather shoulder harness straps + antique-bronze front chest buckles.
  for (const sx of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.118, 0.215, 0.130),
      new THREE.Vector3(sx * 0.136, 0.284, 0.052),
      new THREE.Vector3(sx * 0.136, 0.286, -0.044),
      new THREE.Vector3(sx * 0.118, 0.212, -0.118),
    ]);
    j.chest.add(mkMesh(new THREE.TubeGeometry(strapCurve, 16, 0.0155, 6, false), L));
    const sBuckle = forgedPlate(G, {
      nu: 4, nv: 3, R: 0.19, thick: 0.007,
      widthFn: () => 0.016,
      yTopFn: () => 0.014,
      yBotFn: () => -0.014,
    });
    sBuckle.position.set(sx * 0.120, 0.218, 0.138);
    sBuckle.rotation.y = sx * 0.42;
    j.chest.add(sBuckle);
    rivet(j.chest, G, sx * 0.120, 0.212, -0.126, 0.0068);
  }

  // ---- B. Heavy Dark-Leather Knight Belt over the lower white tee (j.spine).
  j.spine.add(loft([
    { y: -0.022, rx: 0.189, rz: 0.143, oz: 0.001 },
    { y: 0.026, rx: 0.186, rz: 0.140, oz: 0.001 },
  ], L, { segs: 34 }));
  j.spine.add(loft([
    { y: 0.022, rx: 0.188, rz: 0.142, oz: 0.001 },
    { y: 0.028, rx: 0.187, rz: 0.141, oz: 0.001 },
  ], G, { segs: 34 }));
  j.spine.add(loft([
    { y: -0.024, rx: 0.191, rz: 0.1445, oz: 0.001 },
    { y: -0.017, rx: 0.1905, rz: 0.144, oz: 0.001 },
  ], G, { segs: 34 }));

  const buckle = forgedPlate(G, {
    nu: 8, nv: 4, R: 0.186, thick: 0.011,
    widthFn: () => 0.034,
    yTopFn: () => 0.028,
    yBotFn: () => -0.028,
    reliefFn: (u, v) => (1 - Math.abs(u) * 0.4) * (1 - Math.abs(v) * 0.3) * 0.005,
  });
  buckle.position.set(0, 0.002, 0.147);
  j.spine.add(buckle);

  // Compact leather pouch seated cleanly at the front-left waist (strictly clear of lateral hip armor!).
  const pouch = forgedPlate(L, {
    nu: 8, nv: 6, R: 0.18, thick: 0.019,
    widthFn: (v) => 0.025 - Math.max(0, -v) * 0.003,
    yTopFn: () => 0.026,
    yBotFn: (u) => -0.030 + Math.abs(u) * 0.005,
    reliefFn: (u, v) => Math.cos(u * Math.PI * 0.5) * Math.cos(v * Math.PI * 0.5) * 0.006,
  });
  pouch.position.set(0.130, -0.015, 0.116);
  pouch.rotation.y = Math.PI * 0.24;
  j.spine.add(pouch);
  rivet(j.spine, G, 0.140, -0.005, 0.126, 0.0054);

  // ---- C. FULL 360° LAMINATED HIP ARMOR SKIRT (Fauld + Full Rear Culet + Larger Articulated Tassets on j.hips)
  // Completely covers the hips, pelvis, and buttocks from front, side, AND rear so NO shorts-butt shows,
  // while flaring smoothly outward around the thighs (+25..35mm clearance even in Idle stride!)
  // and letting the lower blue shorts hems + bare thighs read cleanly beneath!

  // 1) Upper 360° steel fauld lame wrapping completely around waist-to-pelvis (y = +0.024..-0.056)
  // Scoops smoothly up slightly over the front thigh flex zones (|th| ~ 0.55) so raising either leg NEVER clips!
  j.hips.add(loft([
    { y: -0.056, rx: 0.204, rz: 0.152, oz: -0.002 },
    { y: 0.024, rx: 0.189, rz: 0.138, oz: 0.000 },
  ], A, {
    segs: 36,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const bot = 1 - v;
      const thighFlex = Math.exp(-Math.pow((absTh - 0.58) / 0.32, 2));
      return {
        dy: -bot * (Math.pow(front, 4.0) * 0.026 + Math.pow(back, 1.5) * 0.018) + bot * thighFlex * 0.016,
        dz: -bot * back * 0.008 + bot * front * 0.010,
      };
    },
  }));

  // 2) Second overlapping 360° flared steel fauld lame: full depth at back & sides (-0.122) + center front apron (-0.156),
  // gracefully arched higher over front left/right thigh hinge zones so articulated thigh tassets swing seamlessly beneath!
  j.hips.add(loft([
    { y: -0.122, rx: 0.218, rz: 0.164, oz: -0.006 },
    { y: -0.048, rx: 0.201, rz: 0.149, oz: -0.002 },
  ], A, {
    segs: 36,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const bot = 1 - v;
      const centerDip = Math.exp(-Math.pow(absTh / 0.22, 2)) * front;
      const thighArch = Math.exp(-Math.pow((absTh - 0.58) / 0.34, 2));
      return {
        dy: -bot * (centerDip * 0.036 + Math.pow(back, 1.5) * 0.024) + bot * thighArch * 0.052,
        dz: -bot * back * 0.014 + bot * front * 0.014,
      };
    },
  }));
  // Bronze trim border along second fauld lame
  j.hips.add(loft([
    { y: -0.126, rx: 0.220, rz: 0.166, oz: -0.006 },
    { y: -0.115, rx: 0.218, rz: 0.164, oz: -0.006 },
  ], G, {
    segs: 36,
    shape: (th) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const centerDip = Math.exp(-Math.pow(absTh / 0.22, 2)) * front;
      const thighArch = Math.exp(-Math.pow((absTh - 0.58) / 0.34, 2));
      return {
        dy: -(centerDip * 0.036 + Math.pow(back, 1.5) * 0.024) + thighArch * 0.052,
        dz: -back * 0.014 + front * 0.014,
      };
    },
  }));

  // 3) FULL REAR CULET (Layered buttock armor skirt covering entire back & rear-sides down to y = -0.246!)
  const culetSpan = Math.PI * 1.14;
  j.hips.add(loft([
    { y: -0.186, rx: 0.224, rz: 0.174, oz: -0.010 },
    { y: -0.112, rx: 0.212, rz: 0.156, oz: -0.008 },
  ], A, {
    segs: 24, phiStart: Math.PI - culetSpan * 0.5, phiLength: culetSpan,
    shape: (th, v) => {
      const back = Math.max(0, -Math.cos(th));
      const bot = 1 - v;
      return { dy: -bot * Math.pow(back, 1.5) * 0.020, dz: -bot * back * 0.010 };
    },
  }));
  j.hips.add(loft([
    { y: -0.242, rx: 0.230, rz: 0.186, oz: -0.012 },
    { y: -0.176, rx: 0.220, rz: 0.170, oz: -0.010 },
  ], A, {
    segs: 24, phiStart: Math.PI - culetSpan * 0.46, phiLength: culetSpan * 0.92,
    shape: (th, v) => {
      const back = Math.max(0, -Math.cos(th));
      const bot = 1 - v;
      return { dy: -bot * Math.pow(back, 1.8) * 0.022, dz: -bot * back * 0.012 };
    },
  }));
  j.hips.add(loft([
    { y: -0.246, rx: 0.232, rz: 0.188, oz: -0.012 },
    { y: -0.235, rx: 0.230, rz: 0.186, oz: -0.012 },
  ], G, {
    segs: 24, phiStart: Math.PI - culetSpan * 0.46, phiLength: culetSpan * 0.92,
    shape: (th) => {
      const back = Math.max(0, -Math.cos(th));
      return { dy: -Math.pow(back, 1.8) * 0.022, dz: -back * 0.012 };
    },
  }));

  // 4) BROAD OUTER-HIP LATERAL TASSETS + CENTER FRONT APRON SHIELD ON j.hips
  // (Front thigh tassets are mounted directly on j.thighL/j.thighR in buildLegArmor so they move with each leg!)
  const centerFlap = forgedPlate(A, {
    nu: 6, nv: 6, R: 0.19, thick: 0.0095, flare: 0.10,
    widthFn: (v) => 0.036 + (v + 1) * 0.009,
    yTopFn: () => 0.008,
    yBotFn: (u) => -0.118 + Math.abs(u) * 0.018,
    reliefFn: (u) => (1 - Math.abs(u)) * 0.008,
  });
  centerFlap.position.set(0, -0.078, 0.168);
  j.hips.add(centerFlap);

  const centerFlapTrim = forgedPlate(G, {
    nu: 6, nv: 2, R: 0.19, thick: 0.011, flare: 0.10,
    widthFn: () => 0.038,
    yTopFn: (u) => -0.106 + Math.abs(u) * 0.018,
    yBotFn: (u) => -0.121 + Math.abs(u) * 0.018,
    reliefFn: (u) => (1 - Math.abs(u)) * 0.008,
  });
  centerFlapTrim.position.set(0, -0.078, 0.168);
  j.hips.add(centerFlapTrim);

  for (const sx of [-1, 1]) {
    const sideTasset = forgedPlate(A, {
      nu: 10, nv: 8, R: 0.19, thick: 0.010, flare: 0.18,
      widthFn: (v) => 0.070 + (v + 1) * 0.010,
      yTopFn: () => 0.010,
      yBotFn: (u) => -0.155 + Math.abs(u) * 0.028,
      reliefFn: (u) => (1 - Math.abs(u)) * 0.008,
    });
    sideTasset.position.set(sx * 0.214, -0.088, -0.012);
    sideTasset.rotation.set(0, sx * Math.PI * 0.5, sx * -0.12);
    j.hips.add(sideTasset);

    const sideTrim = forgedPlate(G, {
      nu: 10, nv: 2, R: 0.19, thick: 0.0115, flare: 0.18,
      widthFn: () => 0.071,
      yTopFn: (u) => -0.142 + Math.abs(u) * 0.028,
      yBotFn: (u) => -0.158 + Math.abs(u) * 0.028,
      reliefFn: (u) => (1 - Math.abs(u)) * 0.008,
    });
    sideTrim.position.set(sx * 0.214, -0.088, -0.012);
    sideTrim.rotation.set(0, sx * Math.PI * 0.5, sx * -0.12);
    j.hips.add(sideTrim);

    rivet(j.hips, G, sx * 0.222, -0.096, 0.024, 0.006);
    rivet(j.hips, G, sx * 0.222, -0.096, -0.046, 0.006);
  }
}

// ------------------------------------------------------------------ 3. Pauldrons, Vambraces & Hand Plates

function buildArmArmor(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;
  const ua = j['uArm' + side];

  // Layered 2-lame steel pauldron over outer shoulder (stops at -0.096 so white sleeve cuff & bare bicep/elbow stay visible!).
  const outAng = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  const span = Math.PI * 1.26;
  const scale = side === 'L' ? 1.06 : 1.00;

  ua.add(loft([
    { y: 0.038 * scale, rx: 0.024 * scale, rz: 0.026 * scale, ox: -sx * 0.014 },
    { y: 0.025 * scale, rx: 0.060 * scale, rz: 0.062 * scale, ox: -sx * 0.008 },
    { y: -0.010, rx: 0.069 * scale, rz: 0.070 * scale, ox: -sx * 0.003 },
    { y: -0.058, rx: 0.071 * scale, rz: 0.072 * scale, ox: -sx * 0.002 },
  ], A, { segs: 16, phiStart: outAng - span * 0.5, phiLength: span }));

  ua.add(loft([
    { y: -0.062, rx: 0.073 * scale, rz: 0.074 * scale, ox: -sx * 0.002 },
    { y: -0.050, rx: 0.072 * scale, rz: 0.073 * scale, ox: -sx * 0.002 },
  ], G, { segs: 16, phiStart: outAng - span * 0.5, phiLength: span }));

  ua.add(loft([
    { y: -0.048, rx: 0.065 * scale, rz: 0.066 * scale, ox: -sx * 0.001 },
    { y: -0.096, rx: 0.068 * scale, rz: 0.069 * scale, ox: 0 },
  ], A, { segs: 14, phiStart: outAng - span * 0.44, phiLength: span * 0.88 }));

  ua.add(loft([
    { y: -0.110, rx: 0.057, rz: 0.059 },
    { y: -0.094, rx: 0.057, rz: 0.059 },
  ], L, { segs: 20 }));

  rivet(ua, G, sx * (0.071 * scale - 0.002), -0.026, 0.025, 0.0056);
  rivet(ua, G, sx * (0.071 * scale - 0.002), -0.026, -0.025, 0.0056);

  // ---- Forearm steel vambrace (starts below bare elbow at -0.080 so bare elbow & upper forearm stay visible!).
  const fa = j['fArm' + side];
  fa.add(loft([
    { y: -0.080, rx: 0.047, rz: 0.049 },
    { y: -0.145, rx: 0.044, rz: 0.046 },
    { y: -0.215, rx: 0.037, rz: 0.041 },
    { y: -S.fArm + 0.008, rx: 0.038, rz: 0.043 },
  ], A, {
    segs: 20,
    shape: (th) => {
      const lat = Math.max(0, Math.sin(th) * sx);
      return { dx: sx * Math.pow(lat, 3) * 0.006 };
    },
  }));

  fa.add(loft([
    { y: -0.085, rx: 0.0485, rz: 0.0505 },
    { y: -0.075, rx: 0.048, rz: 0.050 },
  ], G, { segs: 20 }));
  fa.add(loft([
    { y: -S.fArm + 0.005, rx: 0.040, rz: 0.045 },
    { y: -S.fArm + 0.017, rx: 0.039, rz: 0.044 },
  ], G, { segs: 20 }));
  fa.add(loft([
    { y: -0.128, rx: 0.0475, rz: 0.0495 },
    { y: -0.114, rx: 0.0475, rz: 0.0495 },
  ], L, { segs: 20 }));
  fa.add(loft([
    { y: -0.200, rx: 0.0405, rz: 0.0445 },
    { y: -0.186, rx: 0.041, rz: 0.045 },
  ], L, { segs: 20 }));

  // ---- Half-gauntlet back-of-hand plate + bronze knuckle bar + leather wrist strap.
  const hd = j['hand' + side];
  const back = sx;
  const handPlate = forgedPlate(A, {
    nu: 6, nv: 5, R: 0.068, thick: 0.0065,
    widthFn: (v) => 0.032 + (1 - v) * 0.003,
    yTopFn: () => 0.022,
    yBotFn: (u) => -0.030 + Math.abs(u) * 0.006,
    reliefFn: (u) => (1 - Math.abs(u)) * 0.0035,
  });
  handPlate.position.set(back * 0.028, -0.033, 0.001);
  handPlate.rotation.set(0, back * Math.PI * 0.5, back * -0.06);
  hd.add(handPlate);

  const knuckle = forgedPlate(G, {
    nu: 6, nv: 2, R: 0.068, thick: 0.007,
    widthFn: () => 0.035,
    yTopFn: () => 0.007,
    yBotFn: () => -0.007,
    reliefFn: (u) => (1 - Math.abs(u) * 0.5) * 0.003,
  });
  knuckle.position.set(back * 0.030, -0.055, 0.001);
  knuckle.rotation.y = back * Math.PI * 0.5;
  hd.add(knuckle);

  hd.add(loft([
    { y: -0.016, rx: 0.027, rz: 0.041, ox: back * 0.002 },
    { y: -0.002, rx: 0.029, rz: 0.038 },
  ], L, { segs: 16 }));
}

// ------------------------------------------------------------------ 4. Winged Knee Poleyns, Greaves & Boots

function buildLegArmor(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;
  const th = j['thigh' + side];
  const sh = j['shin' + side];

  // ---- Articulated 2-lame Front/Outer Thigh Tassets mounted directly on j.thigh*!
  // Moves WITH the leg in Idle, Run, Roll, and every Attack so blue shorts can NEVER clip through!
  // Clears sLegRings (rx=0.082..0.086, rz=0.086..0.092) by +15..19mm while leaving bare lower thighs visible!
  const tSpan = Math.PI * 0.96;
  const tCenter = sx * 0.24; // covers front (+Z) and sweeps cleanly around the outer thigh (+X/-X)
  th.add(loft([
    { y: -0.128, rx: 0.102, rz: 0.108, ox: -sx * 0.004 },
    { y: -0.040, rx: 0.100, rz: 0.106, ox: -sx * 0.010 },
  ], A, {
    segs: 16, phiStart: tCenter - tSpan * 0.5, phiLength: tSpan,
    shape: (ang, v) => {
      const front = Math.max(0, Math.cos(ang - tCenter));
      return { dy: -(1 - v) * front * 0.014, dz: (1 - v) * front * 0.005 };
    },
  }));
  th.add(loft([
    { y: -0.212, rx: 0.101, rz: 0.106, ox: -sx * 0.001 },
    { y: -0.118, rx: 0.101, rz: 0.107, ox: -sx * 0.004 },
  ], A, {
    segs: 16, phiStart: tCenter - tSpan * 0.45, phiLength: tSpan * 0.90,
    shape: (ang, v) => {
      const front = Math.max(0, Math.cos(ang - tCenter));
      return { dy: -(1 - v) * front * 0.020, dz: (1 - v) * front * 0.006 };
    },
  }));
  // Antique-bronze lower V-border trim along the articulated thigh tasset!
  th.add(loft([
    { y: -0.216, rx: 0.1025, rz: 0.1075, ox: -sx * 0.001 },
    { y: -0.204, rx: 0.102, rz: 0.107, ox: -sx * 0.001 },
  ], G, {
    segs: 16, phiStart: tCenter - tSpan * 0.45, phiLength: tSpan * 0.90,
    shape: (ang) => {
      const front = Math.max(0, Math.cos(ang - tCenter));
      return { dy: -front * 0.020, dz: front * 0.006 };
    },
  }));
  // Bronze articulation rivets on upper thigh tasset lame
  rivet(th, G, sx * 0.068, -0.075, 0.082, 0.0055);
  rivet(th, G, -sx * 0.022, -0.075, 0.104, 0.0055);

  // ---- Articulated winged medieval knee poleyn overlapping the greave top cleanly!
  const poleyn = forgedPlate(A, {
    nu: 12, nv: 8, R: 0.068, thick: 0.0095,
    widthFn: (v) => 0.058 * Math.sqrt(Math.max(0.24, 1 - v * v * 0.66)),
    yTopFn: (u) => 0.056 - Math.abs(u) * 0.020,
    yBotFn: (u) => -0.064 + Math.abs(u) * 0.018,
    reliefFn: (u, v) => {
      const keel = (1 - Math.abs(u)) * 0.010 * Math.cos(v * Math.PI * 0.45);
      const wing = Math.max(0, u * sx - 0.35) * 0.008 * Math.cos(v * Math.PI * 0.5);
      return keel + wing;
    },
  });
  poleyn.position.set(0, 0.002, 0.068);
  sh.add(poleyn);

  const poleynTrim = forgedPlate(G, {
    nu: 10, nv: 2, R: 0.069, thick: 0.0105,
    widthFn: () => 0.044,
    yTopFn: (u) => 0.058 - Math.abs(u) * 0.018,
    yBotFn: (u) => 0.048 - Math.abs(u) * 0.018,
    reliefFn: (u) => (1 - Math.abs(u)) * 0.006,
  });
  poleynTrim.position.set(0, 0.002, 0.068);
  sh.add(poleynTrim);

  rivet(sh, G, 0, 0.004, 0.082, 0.0072);
  sh.add(loft([
    { y: -0.026, rx: 0.058, rz: 0.061 },
    { y: -0.008, rx: 0.059, rz: 0.062 },
  ], L, { segs: 20 }));

  // ---- Contoured steel shin greave with bronze top rim & 2 leather calf straps.
  const greaveSpan = Math.PI * 1.25;
  sh.add(loft([
    { y: -0.054, rx: 0.061, rz: 0.064, oz: 0.004 },
    { y: -0.135, rx: 0.065, rz: 0.070, oz: -0.002 },
    { y: -0.235, rx: 0.059, rz: 0.064, oz: -0.002 },
    { y: -0.345, rx: 0.049, rz: 0.053, oz: 0.002 },
    { y: -S.shin + 0.032, rx: 0.048, rz: 0.052, oz: 0.003 },
  ], A, {
    segs: 18,
    phiStart: -greaveSpan * 0.5,
    phiLength: greaveSpan,
    shape: (th) => {
      const ridge = Math.exp(-Math.pow(th / 0.22, 2));
      return { dz: ridge * 0.008 };
    },
  }));

  sh.add(loft([
    { y: -0.060, rx: 0.0625, rz: 0.0655, oz: 0.004 },
    { y: -0.050, rx: 0.062, rz: 0.065, oz: 0.004 },
  ], G, { segs: 16, phiStart: -greaveSpan * 0.5, phiLength: greaveSpan }));

  sh.add(loft([
    { y: -0.148, rx: 0.062, rz: 0.070, oz: -0.006 },
    { y: -0.128, rx: 0.063, rz: 0.071, oz: -0.006 },
  ], L, { segs: 22 }));
  sh.add(loft([
    { y: -0.285, rx: 0.050, rz: 0.056, oz: -0.003 },
    { y: -0.265, rx: 0.052, rz: 0.058, oz: -0.003 },
  ], L, { segs: 22 }));

  // ---- Sturdy dark-leather knight boots with steel sabaton toe-cap & dorsal instep plate (world y = 0.000m).
  const ft = j['foot' + side];
  const soleY = -S.ankle;

  ft.add(loft([
    { y: soleY + 0.016, rx: 0.046, rz: 0.068, oz: -0.016 },
    { y: soleY + 0.044, rx: 0.047, rz: 0.070, oz: -0.008 },
    { y: 0.008, rx: 0.045, rz: 0.052, oz: -0.002 },
    { y: 0.048, rx: 0.046, rz: 0.052, oz: 0.000 },
  ], L, { segs: 20, capTop: true, capBot: true }));

  const sole = mkMesh(new THREE.BoxGeometry(0.094, 0.016, 0.258), mat.heroSole);
  sole.position.set(-sx * 0.002, soleY + 0.008, 0.046);
  ft.add(sole);

  const vamp = mkMesh(new THREE.SphereGeometry(0.047, 16, 12), L);
  vamp.scale.set(0.98, 0.62, 1.85);
  vamp.position.set(-sx * 0.002, soleY + 0.032, 0.078);
  ft.add(vamp);

  const toeCap = mkMesh(new THREE.SphereGeometry(0.045, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), A);
  toeCap.scale.set(0.98, 0.68, 1.38);
  toeCap.position.set(-sx * 0.002, soleY + 0.018, 0.118);
  ft.add(toeCap);

  const instepPlate = forgedPlate(A, {
    nu: 8, nv: 5, R: 0.062, thick: 0.008,
    widthFn: (v) => 0.040 + (1 - Math.abs(v)) * 0.004,
    yTopFn: () => 0.036,
    yBotFn: (u) => -0.038 + Math.abs(u) * 0.008,
    reliefFn: (u) => (1 - Math.abs(u)) * 0.006,
  });
  instepPlate.position.set(-sx * 0.002, soleY + 0.049, 0.068);
  instepPlate.rotation.x = -0.80;
  ft.add(instepPlate);

  ft.add(loft([
    { y: 0.014, rx: 0.047, rz: 0.054, oz: -0.002 },
    { y: 0.026, rx: 0.0475, rz: 0.0545, oz: -0.002 },
  ], G, { segs: 20 }));

  ft.add(loft([
    { y: soleY + 0.016, rx: 0.048, rz: 0.062, oz: -0.026 },
    { y: soleY + 0.046, rx: 0.048, rz: 0.058, oz: -0.022 },
  ], A, { segs: 12, phiStart: Math.PI * 0.6, phiLength: Math.PI * 0.8 }));
}

export function buildHeroArmor(rig, mat, S) {
  const j = rig.j;
  buildHelm(j, mat);
  buildCuirassAndBelt(j, mat);
  for (const side of ['L', 'R']) {
    buildArmArmor(j, mat, side, S);
    buildLegArmor(j, mat, side, S);
  }
}
