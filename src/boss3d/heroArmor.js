// Partial knight armor layered cleanly over the hero's white tee and blue shorts.
// Keeps the white tee collar/sleeves/hem, sky-blue shorts, bare biceps/elbows, and bare thighs
// clearly visible while adding a well-proportioned medieval open-face helm, half-cuirass,
// pauldrons, vambraces, half-gauntlets, belt + lateral tassets, knee poleyns, strapped greaves,
// and steel-capped leather boots with zero skin/hair poke-through.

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
// Local surface: u ∈ [-1, 1] wraps horizontally along cylinder of radius R centered at (0, y, -R);
// v ∈ [-1, 1] runs vertically from bottom (-1) to top (+1).
// widthFn(v) -> half arc-width at height v; yBotFn(u) / yTopFn(u) -> local y bounds at u.
// reliefFn(u, v) -> extra outward radial relief (keel, dome, nasal crest, etc.).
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

  // Front face vertices [0 .. nVerts-1], Back face vertices [nVerts .. 2*nVerts-1]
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

  // Front faces (outward +Z normal: CCW from +Z -> a, b, e, a, e, d)
  for (let r = 0; r < nv; r++) {
    for (let c = 0; c < nu; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      idx.push(a, b, e, a, e, d);
      // Back faces (reversed winding -> inward -Z normal)
      const ba = nVerts + a, bb = nVerts + b, bd = nVerts + d, be = nVerts + e;
      idx.push(ba, be, bb, ba, bd, be);
    }
  }

  // Stitch perimeter edges so the plate is a watertight solid with clean forged thickness.
  const stitchEdge = (i0, i1) => {
    idx.push(i0, i1, nVerts + i1, i0, nVerts + i1, nVerts + i0);
  };
  for (let c = 0; c < nu; c++) stitchEdge(c + 1, c); // bottom edge
  for (let c = 0; c < nu; c++) stitchEdge(nv * cols + c, nv * cols + c + 1); // top edge
  for (let r = 0; r < nv; r++) stitchEdge(r * cols, (r + 1) * cols); // left edge
  for (let r = 0; r < nv; r++) stitchEdge((r + 1) * cols + nu, r * cols + nu); // right edge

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

// ------------------------------------------------------------------ 1. Open-Face Knight Helm

function buildHelm(j, mat) {
  const h = j.head;
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;

  // Classic medieval open-face sallet/barbute helm:
  // Encloses skull & nape with >= 14mm clearance over the head while leaving the sculpted
  // eyes, nose, mouth, and chin cleanly framed under an arched brow & slim cheekplates.
  const helmShape = (th, v) => {
    const absTh = Math.abs(th);
    const front = Math.max(0, Math.cos(th));
    const back = Math.max(0, -Math.cos(th));
    let dy = 0, dz = 0;

    // Open-face window in front: lifts lower front rim cleanly above eyebrows (y ~ 0.144 at center,
    // arching gracefully to y ~ 0.152 over eyes, dropping down around temples to cover ears/nape).
    if (v < 0.45 && front > 0.04) {
      const lift = (0.45 - v) / 0.45;
      const eyeArch = Math.sin(Math.min(1, absTh / 1.15) * Math.PI);
      const liftAmt = Math.pow(front, 0.72) * (0.092 + eyeArch * 0.018);
      dy += lift * liftAmt;
      dz += Math.pow(front, 2.0) * lift * 0.004;
    }
    // Forged central medial ridge along the crown.
    if (v > 0.35 && absTh < 0.34) {
      const crest = Math.exp(-Math.pow(absTh / 0.14, 2));
      dy += crest * 0.009 * Math.sin(((v - 0.35) / 0.65) * Math.PI);
      dz += crest * 0.006 * front;
    }
    // Swept medieval sallet tail flare at the rear nape.
    if (v < 0.32 && back > 0.2) {
      const k = (0.32 - v) / 0.32;
      dz -= Math.pow(back, 1.8) * k * 0.022;
      dy -= Math.pow(back, 1.8) * k * 0.010;
    }
    return { dy, dz };
  };

  const helmRings = [
    { y: 0.052, rx: 0.102, rz: 0.120, oz: -0.022 }, // flared medieval neck guard at rear
    { y: 0.090, rx: 0.109, rz: 0.122, oz: -0.015 },
    { y: 0.134, rx: 0.112, rz: 0.124, oz: -0.008 }, // brow/temple line (+19mm over head rx=0.093)
    { y: 0.174, rx: 0.111, rz: 0.123, oz: -0.008 },
    { y: 0.210, rx: 0.098, rz: 0.111, oz: -0.010 },
    { y: 0.235, rx: 0.068, rz: 0.080, oz: -0.011 },
    { y: 0.249, rx: 0.025, rz: 0.031, oz: -0.011 },
    { y: 0.254, rx: 0.004, rz: 0.005, oz: -0.011 },
  ];
  h.add(loft(helmRings, A, { segs: 34, capTop: true, shape: helmShape }));

  // Matching inner dark leather liner inset 4mm inside the helm rim (uses SAME helmShape so it never peeks below the arch!).
  const linerRings = helmRings.slice(0, 4).map((rg) => ({
    y: rg.y + 0.004, rx: rg.rx - 0.004, rz: rg.rz - 0.004, oz: rg.oz,
  }));
  h.add(loft(linerRings, L, { segs: 28, shape: (th, v) => helmShape(th, v * 0.43) }));

  // Forged antique-bronze brow trim band hugging the helmet brow curve with a crisp short nasal point.
  const browTrim = forgedPlate(G, {
    nu: 14, nv: 3, R: 0.117, thick: 0.007,
    widthFn: () => 0.112,
    yTopFn: (u) => 0.014 + Math.sin(Math.abs(u) * Math.PI) * 0.005,
    yBotFn: (u) => {
      const nasal = Math.exp(-Math.pow(u / 0.13, 2));
      return -0.001 + Math.sin(Math.abs(u) * Math.PI) * 0.005 - nasal * 0.018;
    },
    reliefFn: (u) => Math.exp(-Math.pow(u / 0.22, 2)) * 0.005,
  });
  browTrim.position.set(0, 0.145, 0.118);
  h.add(browTrim);

  // Raised antique-bronze central crown comb hugging the exact dome contour (NO world-Y scale bug!).
  const combCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.158, 0.118),
    new THREE.Vector3(0, 0.208, 0.100),
    new THREE.Vector3(0, 0.252, 0.046),
    new THREE.Vector3(0, 0.260, -0.016),
    new THREE.Vector3(0, 0.242, -0.088),
    new THREE.Vector3(0, 0.184, -0.128),
    new THREE.Vector3(0, 0.095, -0.140),
    new THREE.Vector3(0, 0.048, -0.146),
  ]);
  h.add(mkMesh(new THREE.TubeGeometry(combCurve, 26, 0.0075, 6, false), G));

  // Sculpted steel cheekplates curving smoothly along the jaw (framing face cleanly without obstructing eyes/mouth).
  for (const sx of [-1, 1]) {
    const cheek = forgedPlate(A, {
      nu: 8, nv: 6, R: 0.106, thick: 0.0075,
      widthFn: (v) => {
        const t = (v + 1) * 0.5; // 0 = chin tip, 1 = temple hinge
        return 0.018 + Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI) * 0.022;
      },
      yTopFn: () => 0.052,
      yBotFn: (u) => -0.056 + Math.abs(u) * 0.014,
      reliefFn: (u, v) => (1 - Math.abs(u)) * 0.004 * (1 - Math.abs(v) * 0.5),
    });
    cheek.position.set(sx * 0.102, 0.086, 0.010);
    cheek.rotation.set(0.06, sx * (Math.PI * 0.44), sx * -0.10);
    h.add(cheek);

    // Bronze temple hinge rivets.
    rivet(h, G, sx * 0.109, 0.138, 0.024, 0.0065);
    rivet(h, G, sx * 0.108, 0.118, -0.010, 0.0052);
  }
}

// ------------------------------------------------------------------ 2. Half-Breastplate & Waist Belt

function buildCuirassAndBelt(j, mat) {
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;

  // Sleek medieval half-cuirass on j.chest (y = 0.022..0.280):
  // Leaves white crew-neck collar, white tee sleeves, and lower white tee torso cleanly visible!
  // Generous clearance (+14..18mm) over chest tee (rx=0.178..0.205, rz=0.125..0.129).
  const cuirassRings = [
    { y: 0.022, rx: 0.192, rz: 0.139, oz: 0.000 }, // crisp waist edge above lower tee
    { y: 0.082, rx: 0.200, rz: 0.143, oz: 0.002 },
    { y: 0.148, rx: 0.210, rz: 0.145, oz: 0.004 }, // sculpted chest fullness
    { y: 0.205, rx: 0.216, rz: 0.140, oz: 0.003 }, // armpit rim
    { y: 0.252, rx: 0.194, rz: 0.124, oz: -0.002 },
    { y: 0.278, rx: 0.130, rz: 0.101, oz: -0.004 }, // low gorget collar below white crew-neck
  ];
  j.chest.add(loft(cuirassRings, A, {
    segs: 36,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      let dy = 0, dz = 0;

      // Subtle medieval prow ridge down the front center + heroic V-point dip at bottom waist.
      if (front > 0.1) {
        const keel = Math.exp(-Math.pow(absTh / 0.24, 2));
        dz += keel * 0.015 * Math.sin(v * Math.PI);
        if (v < 0.25) dy -= Math.pow(front, 2.1) * ((0.25 - v) / 0.25) * 0.028;
        if (v > 0.78) dy -= Math.pow(front, 1.8) * ((v - 0.78) / 0.22) * 0.020;
      }
      // Subtle sculpted backplate spine groove.
      if (back > 0.15) {
        const spineDip = Math.exp(-Math.pow((Math.PI - absTh) / 0.18, 2));
        dz += spineDip * 0.006 * Math.sin(v * Math.PI);
      }
      // Clean scooped armholes on the sides (absTh ~ PI/2) so white tee sleeves emerge seamlessly.
      const side = Math.exp(-Math.pow((absTh - Math.PI * 0.5) / 0.36, 2));
      if (v > 0.42) {
        dy -= side * ((v - 0.42) / 0.58) * 0.068;
      }
      return { dy, dz };
    },
  }));

  // Antique-bronze bottom waist rim matching the cuirass V-dip.
  j.chest.add(loft([
    { y: 0.016, rx: 0.194, rz: 0.141, oz: 0.000 },
    { y: 0.030, rx: 0.195, rz: 0.142, oz: 0.001 },
  ], G, {
    segs: 36,
    shape: (th) => {
      const front = Math.max(0, Math.cos(th));
      return { dy: -Math.pow(front, 2.1) * 0.028 };
    },
  }));

  // Raised bronze gorget collar rim framing the white tee crew-neck cleanly without touching skin.
  const gorget = mkMesh(new THREE.TorusGeometry(0.112, 0.010, 8, 26), G);
  gorget.rotation.set(Math.PI / 2 + 0.28, 0, 0);
  gorget.scale.set(1.12, 0.90, 1.0);
  gorget.position.set(0, 0.268, 0.006);
  j.chest.add(gorget);

  // Forged antique-bronze vertical center accent strip hugging the breastplate prow curve.
  const keelStrip = forgedPlate(G, {
    nu: 6, nv: 8, R: 0.19, thick: 0.006,
    widthFn: (v) => 0.010 + Math.max(0, v) * 0.003 - Math.max(0, -v) * 0.004,
    yTopFn: () => 0.095,
    yBotFn: (u) => -0.105 + Math.abs(u) * 0.012,
    reliefFn: (u, v) => (1 - Math.abs(u)) * 0.005 + Math.cos(v * Math.PI * 0.5) * 0.006,
  });
  keelStrip.position.set(0, 0.128, 0.158);
  j.chest.add(keelStrip);

  // Dark leather shoulder harness straps over the trapezius with bronze chest rivets.
  for (const sx of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.122, 0.208, 0.124),
      new THREE.Vector3(sx * 0.140, 0.278, 0.052),
      new THREE.Vector3(sx * 0.140, 0.282, -0.042),
      new THREE.Vector3(sx * 0.122, 0.205, -0.114),
    ]);
    j.chest.add(mkMesh(new THREE.TubeGeometry(strapCurve, 16, 0.0115, 6, false), L));
    rivet(j.chest, G, sx * 0.124, 0.210, 0.134, 0.0072);
    rivet(j.chest, G, sx * 0.124, 0.208, -0.122, 0.0065);
  }

  // ---- Dark leather adventurer waist belt over the lower white tee (j.spine).
  // Clears waist tee (rx=0.174..0.180, rz=0.128..0.134) cleanly with zero clipping.
  j.spine.add(loft([
    { y: -0.020, rx: 0.187, rz: 0.141, oz: 0.001 },
    { y: 0.024, rx: 0.185, rz: 0.139, oz: 0.001 },
  ], L, { segs: 34 }));

  // Antique-bronze upper & lower belt piping.
  j.spine.add(loft([
    { y: 0.020, rx: 0.187, rz: 0.141, oz: 0.001 },
    { y: 0.026, rx: 0.186, rz: 0.140, oz: 0.001 },
  ], G, { segs: 34 }));
  j.spine.add(loft([
    { y: -0.022, rx: 0.189, rz: 0.1425, oz: 0.001 },
    { y: -0.016, rx: 0.1885, rz: 0.142, oz: 0.001 },
  ], G, { segs: 34 }));

  // Bevelled antique-bronze front belt buckle (true curved forgedPlate).
  const buckle = forgedPlate(G, {
    nu: 8, nv: 4, R: 0.185, thick: 0.010,
    widthFn: () => 0.032,
    yTopFn: () => 0.027,
    yBotFn: () => -0.027,
    reliefFn: (u, v) => (1 - Math.abs(u) * 0.4) * (1 - Math.abs(v) * 0.3) * 0.004,
  });
  buckle.position.set(0, 0.002, 0.145);
  j.spine.add(buckle);

  // Small dark-leather adventurer pouch on the left-front hip.
  const pouch = forgedPlate(L, {
    nu: 8, nv: 6, R: 0.17, thick: 0.024,
    widthFn: (v) => 0.032 - Math.max(0, -v) * 0.004,
    yTopFn: () => 0.036,
    yBotFn: (u) => -0.038 + Math.abs(u) * 0.006,
    reliefFn: (u, v) => Math.cos(u * Math.PI * 0.5) * Math.cos(v * Math.PI * 0.5) * 0.008,
  });
  pouch.position.set(0.186, -0.016, 0.048);
  pouch.rotation.y = Math.PI * 0.40;
  j.spine.add(pouch);
  rivet(j.spine, G, 0.200, -0.004, 0.052, 0.0062);

  // ---- Compact angled steel lateral hip tassets on j.hips (outer hips ONLY — sky-blue shorts stay clearly visible!).
  for (const sx of [-1, 1]) {
    const tasset = forgedPlate(A, {
      nu: 8, nv: 6, R: 0.15, thick: 0.009, flare: 0.14,
      widthFn: (v) => 0.044 + (v + 1) * 0.006,
      yTopFn: () => 0.008,
      yBotFn: (u) => -0.112 + Math.abs(u) * 0.020,
      reliefFn: (u) => (1 - Math.abs(u)) * 0.007,
    });
    tasset.position.set(sx * 0.186, -0.012, 0.004);
    tasset.rotation.set(0, sx * Math.PI * 0.5, sx * -0.10);
    j.hips.add(tasset);

    rivet(j.hips, G, sx * 0.196, -0.016, 0.028, 0.0058);
    rivet(j.hips, G, sx * 0.196, -0.016, -0.020, 0.0058);
  }
}

// ------------------------------------------------------------------ 3. Pauldrons, Vambraces & Hand Plates

function buildArmArmor(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;
  const ua = j['uArm' + side];

  // Snug layered 2-lame steel pauldron over outer shoulder (clears white sleeve by ~12mm without floating).
  // Stops at y = -0.096 so the white tee sleeve cuff (-0.140), bare bicep, and bare elbow stay fully visible!
  const outAng = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  const span = Math.PI * 1.24;
  // Slightly fuller protective pauldron on left (lead) shoulder for classic knight silhouette.
  const scale = side === 'L' ? 1.05 : 0.98;

  // Main upper shoulder cop hugging the deltoid.
  ua.add(loft([
    { y: 0.036 * scale, rx: 0.022 * scale, rz: 0.024 * scale, ox: -sx * 0.014 },
    { y: 0.024 * scale, rx: 0.058 * scale, rz: 0.060 * scale, ox: -sx * 0.008 },
    { y: -0.010, rx: 0.067 * scale, rz: 0.068 * scale, ox: -sx * 0.003 },
    { y: -0.056, rx: 0.069 * scale, rz: 0.070 * scale, ox: -sx * 0.002 },
  ], A, { segs: 16, phiStart: outAng - span * 0.5, phiLength: span }));

  // Bronze rim along lower edge of upper shoulder cop.
  ua.add(loft([
    { y: -0.060, rx: 0.071 * scale, rz: 0.072 * scale, ox: -sx * 0.002 },
    { y: -0.049, rx: 0.070 * scale, rz: 0.071 * scale, ox: -sx * 0.002 },
  ], G, { segs: 16, phiStart: outAng - span * 0.5, phiLength: span }));

  // Second overlapping laminated lame below the cop (clears sleeve cuff at -0.140!).
  ua.add(loft([
    { y: -0.046, rx: 0.064 * scale, rz: 0.065 * scale, ox: -sx * 0.001 },
    { y: -0.094, rx: 0.066 * scale, rz: 0.067 * scale, ox: 0 },
  ], A, { segs: 14, phiStart: outAng - span * 0.44, phiLength: span * 0.88 }));

  // Dark leather strap encircling the sleeve neatly beneath the pauldron.
  ua.add(loft([
    { y: -0.110, rx: 0.057, rz: 0.059 },
    { y: -0.094, rx: 0.057, rz: 0.059 },
  ], L, { segs: 20 }));

  rivet(ua, G, sx * (0.069 * scale - 0.002), -0.026, 0.024, 0.0055);
  rivet(ua, G, sx * (0.069 * scale - 0.002), -0.026, -0.024, 0.0055);

  // ---- Forearm steel vambrace (starts below bare elbow at y = -0.080 so bare elbow & upper forearm stay visible!).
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

  // Bronze top & wrist rims + 2 dark leather forearm straps.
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

  // ---- Half-gauntlet back-of-hand plate + bronze knuckle bar + leather wrist strap (fingers stay bare!).
  const hd = j['hand' + side];
  const back = sx; // +1 left hand back (+X), -1 right hand back (-X)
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

// ------------------------------------------------------------------ 4. Knee Guards, Greaves & Boots

function buildLegArmor(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const A = mat.heroPlate;
  const G = mat.heroTrim;
  const L = mat.heroLeather;
  const sh = j['shin' + side];

  // Note: Bare thighs & sky-blue shorts stay 100% visible! Leg armor begins at the knee poleyn.
  // ---- Sculpted steel poleyn (knee guard): true curved grid wrapping OUTSIDE knee sphere (rz=0.058 -> poleyn z=0.068..0.075).
  const poleyn = forgedPlate(A, {
    nu: 10, nv: 8, R: 0.068, thick: 0.009,
    widthFn: (v) => 0.052 * Math.sqrt(Math.max(0.18, 1 - v * v * 0.72)),
    yTopFn: (u) => 0.052 - Math.abs(u) * 0.014,
    yBotFn: (u) => -0.054 + Math.abs(u) * 0.014,
    reliefFn: (u, v) => Math.cos(u * Math.PI * 0.5) * Math.cos(v * Math.PI * 0.5) * 0.010,
  });
  poleyn.position.set(0, 0.002, 0.068);
  sh.add(poleyn);

  // Bronze center knee boss & dark leather rear-knee strap.
  rivet(sh, G, 0, 0.004, 0.081, 0.0072);
  sh.add(loft([
    { y: -0.026, rx: 0.058, rz: 0.061 },
    { y: -0.006, rx: 0.059, rz: 0.062 },
  ], L, { segs: 20 }));

  // ---- Contoured steel shin greave (covers front & sides cleanly down to boot collar, strapped with leather).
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

  // Bronze top rim of greave + 2 dark leather calf straps wrapping full 360°.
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

  // ---- Sturdy dark-leather knight boots with steel sabaton toe-cap & instep plate (j.foot).
  // Replaces bare foot meshes when armored=true so ZERO toes/heels can ever poke through!
  // soleY = -S.ankle (-0.060m) rests flush on floor at world y = 0.000m.
  const ft = j['foot' + side];
  const soleY = -S.ankle;

  // Boot shaft enclosing ankle seamlessly up into the greave cuff (y = +0.048).
  ft.add(loft([
    { y: soleY + 0.016, rx: 0.046, rz: 0.068, oz: -0.016 },
    { y: soleY + 0.044, rx: 0.047, rz: 0.070, oz: -0.008 },
    { y: 0.008, rx: 0.045, rz: 0.052, oz: -0.002 },
    { y: 0.048, rx: 0.046, rz: 0.052, oz: 0.000 },
  ], L, { segs: 20, capTop: true, capBot: true }));

  // Thick dark sole resting flush at soleY (-0.060m).
  const sole = mkMesh(new THREE.BoxGeometry(0.094, 0.016, 0.258), mat.heroSole);
  sole.position.set(-sx * 0.002, soleY + 0.008, 0.046);
  ft.add(sole);

  // Rounded leather forefoot vamp.
  const vamp = mkMesh(new THREE.SphereGeometry(0.047, 16, 12), L);
  vamp.scale.set(0.98, 0.62, 1.85);
  vamp.position.set(-sx * 0.002, soleY + 0.032, 0.078);
  ft.add(vamp);

  // Steel sabaton toe-cap + curved dorsal instep armor plate.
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

  // Antique-bronze ankle collar trim wrapping the boot shaft.
  ft.add(loft([
    { y: 0.014, rx: 0.047, rz: 0.054, oz: -0.002 },
    { y: 0.026, rx: 0.0475, rz: 0.0545, oz: -0.002 },
  ], G, { segs: 20 }));

  // Steel heel guard cup.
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
