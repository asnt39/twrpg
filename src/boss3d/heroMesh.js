// Anatomical procedural human body builder for the hero (white crew-neck tee + 2D-matched blue shorts).
// Engineered with:
//   - Signed theta (-PI..+PI) in loft() for exact left/right facial & body symmetry
//   - Co-centric multi-ring hemispherical dome caps at every limb joint (shoulder, elbow, wrist, knee, ankle)
//     so bending joints stay 100% seamless with zero dark flat-cap cut lines or floating gaps
//   - Continuous shoulder-to-sleeve drape, snug crew-neck collar, natural shorts silhouette (no boxy diaper)
//   - Sculpted face (symmetric recessed almond eyes, brows, nose, mouth, jaw, ears) + full layered black hair.

import * as THREE from 'three';

function mkMesh(geo, mat, castShadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

// Smooth wrapped lofted surface from ordered rings:
//   ring = { y, rx, rz, ox = 0, oz = 0, rxTilt = 0 }
// Passes signed theta ∈ [-PI, +PI] to shape(th, v, r, lx, lz) so left/right symmetry is exact!
// theta = 0 is +Z (front), +PI/2 is +X (left), -PI/2 is -X (right), ±PI is -Z (back).
function loft(rings, mat, { segs = 28, capTop = false, capBot = false, shape = null, uScale = 1, vScale = 1 } = {}) {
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
    const ct = Math.cos(rg.rxTilt || 0);
    const st = Math.sin(rg.rxTilt || 0);

    for (let c = 0; c <= segs; c++) {
      const u = c / segs;
      const thRaw = u * Math.PI * 2;
      const th = thRaw > Math.PI ? thRaw - Math.PI * 2 : thRaw;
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

      const py = rg.y + ly * ct - lz * st;
      const pz = oz + ly * st + lz * ct;
      pos.push(ox + lx, py, pz);
      uv.push(u * uScale, v * vScale);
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

  // Flip winding if rings descend in Y so normals always face outward.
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
    const centerIdx = pos.length / 3;
    pos.push(rg.ox || 0, rg.y, rg.oz || 0);
    uv.push(0.5, isEnd ? 1 : 0);
    const flip = descending ? isEnd : !isEnd;
    for (let c = 0; c < segs; c++) {
      const a = ringIdx * cols + c;
      const b = a + 1;
      if (flip) idx.push(centerIdx, b, a);
      else idx.push(centerIdx, a, b);
    }
  };
  if (capBot) addCap(0, false);
  if (capTop) addCap(rows - 1, true);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();

  // Stitch seam normals at c = 0 and c = segs for continuous cylindrical lighting.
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

  return mkMesh(g, mat);
}

// Helper: build smooth hemispherical dome rings (eliminates flat wooden-doll joint seams!).
// dir = +1 domes upward (+Y) from cy, dir = -1 domes downward (-Y) from cy.
function domeRings(cy, rx, rz, ry, dir, { ox = 0, oz = 0, steps = 4, includeBase = false } = {}) {
  const out = [];
  const start = includeBase ? 0 : 1;
  for (let i = start; i <= steps; i++) {
    const a = (i / steps) * (Math.PI * 0.5);
    const c = Math.max(0.03, Math.cos(a));
    const s = Math.sin(a);
    out.push({ y: cy + dir * ry * s, rx: rx * c, rz: rz * c, ox, oz });
  }
  return out;
}

// Up-stabilized tapered spline tube (never flips width/height on straight horizontal curves).
function ribbonTube(points, rFn, mat, { tubular = 12, radial = 8, flatX = 1, flatZ = 1, closedTip = true, upHint = null } = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = radial + 1;
  const refUp = upHint ? new THREE.Vector3(...upHint).normalize() : new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);
  const T = new THREE.Vector3();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();

  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    curve.getTangentAt(t, T).normalize();
    const uRef = Math.abs(T.dot(refUp)) > 0.92 ? altUp : refUp;
    X.crossVectors(uRef, T).normalize();
    Y.crossVectors(T, X).normalize();
    const r = typeof rFn === 'function' ? rFn(t) : rFn * (1 - t);
    for (let j = 0; j <= radial; j++) {
      const u = j / radial;
      const a = u * Math.PI * 2;
      const cx = Math.cos(a) * r * flatX;
      const sy = Math.sin(a) * r * flatZ;
      pos.push(
        p.x + cx * X.x + sy * Y.x,
        p.y + cx * X.y + sy * Y.y,
        p.z + cx * X.z + sy * Y.z,
      );
      uv.push(u, t);
    }
  }
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const d = (i + 1) * cols + j;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  if (closedTip) {
    const end = curve.getPointAt(1);
    const ci = pos.length / 3;
    pos.push(end.x, end.y, end.z);
    uv.push(0.5, 1);
    for (let j = 0; j < radial; j++) {
      const a = tubular * cols + j;
      idx.push(a, a + 1, ci);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mkMesh(g, mat);
}

function strand(pts, w0, h0, mat, { tubular = 10, radial = 6, tipPow = 1.5, upHint = null } = {}) {
  return ribbonTube(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    (t) => Math.max(0.002, 1 - Math.pow(t, tipPow)),
    mat,
    { tubular, radial, flatX: w0, flatZ: h0, closedTip: true, upHint },
  );
}

// ------------------------------------------------------------------ head & face

function buildHead(j, mat) {
  const h = j.head;

  // Athletic young-man skull & face: defined tapered jaw & chin, symmetric sockets, cheekbones, crown.
  const headRings = [
    { y: -0.004, rx: 0.032, rz: 0.034, oz: 0.008 }, // chin underside
    { y: 0.012, rx: 0.048, rz: 0.062, oz: 0.018 },  // chin tip
    { y: 0.034, rx: 0.068, rz: 0.082, oz: 0.016 },  // jaw / lower lip level
    { y: 0.062, rx: 0.081, rz: 0.094, oz: 0.014 },  // mouth / cheek level
    { y: 0.092, rx: 0.090, rz: 0.100, oz: 0.009 },  // cheekbones
    { y: 0.118, rx: 0.092, rz: 0.103, oz: 0.005 },  // eye midpoint (true 50% head height!)
    { y: 0.146, rx: 0.094, rz: 0.106, oz: 0.000 },  // brow ridge / temples
    { y: 0.178, rx: 0.090, rz: 0.104, oz: -0.006 }, // forehead
    { y: 0.208, rx: 0.075, rz: 0.090, oz: -0.011 }, // upper crown
    { y: 0.228, rx: 0.045, rz: 0.056, oz: -0.013 },
    { y: 0.236, rx: 0.008, rz: 0.010, oz: -0.013 },
  ];

  // th is SIGNED (-PI..+PI), so Math.abs(th) is 100% mirror-symmetric left & right!
  const faceShape = (th, v) => {
    const absTh = Math.abs(th);
    const front = Math.max(0, Math.cos(th));
    const back = Math.max(0, -Math.cos(th));
    let dx = 0, dz = 0;

    // Tapered heroic chin & subtle jawline corner (symmetric).
    if (v > 0.06 && v < 0.34) {
      const k = Math.sin(((v - 0.06) / 0.28) * Math.PI);
      dz += Math.pow(front, 3.6) * 0.014 * k;
      const gonial = Math.exp(-Math.pow((absTh - 1.75) / 0.42, 2));
      dx += Math.sign(th) * 0.007 * gonial * k;
    }

    // Soft cheekbone prominence.
    if (v > 0.35 && v < 0.6) {
      const cheek = Math.exp(-Math.pow((absTh - 0.72) / 0.32, 2)) * Math.exp(-Math.pow((v - 0.45) / 0.1, 2));
      dz += cheek * 0.006;
      dx += Math.sign(th) * cheek * 0.004;
    }

    // Symmetric orbital eye sockets & gentle brow ridge above them.
    if (v > 0.4 && v < 0.7 && front > 0.2) {
      const eyeX = Math.exp(-Math.pow((absTh - 0.38) / 0.20, 2));
      const socket = eyeX * Math.exp(-Math.pow((v - 0.50) / 0.065, 2));
      dz -= socket * 0.011;
      const brow = Math.exp(-Math.pow((v - 0.61) / 0.045, 2)) * Math.pow(front, 1.6);
      dz += brow * 0.0055;
    }

    // Gentle mouth area fullness (upper & lower lip cushion).
    if (v > 0.20 && v < 0.36 && front > 0.6) {
      const lipZone = Math.exp(-Math.pow(absTh / 0.28, 2));
      const upper = Math.exp(-Math.pow((v - 0.305) / 0.025, 2));
      const crease = Math.exp(-Math.pow((v - 0.275) / 0.014, 2));
      const lower = Math.exp(-Math.pow((v - 0.245) / 0.028, 2));
      dz += lipZone * (upper * 0.0045 - crease * 0.0038 + lower * 0.004);
    }

    // Occipital fullness at back of skull.
    if (v > 0.35 && v < 0.86) {
      const k = Math.sin(((v - 0.35) / 0.51) * Math.PI);
      dz -= back * back * 0.012 * k;
    }

    return { dx, dz };
  };

  h.add(loft(headRings, mat.skin, { segs: 36, capTop: true, capBot: true, shape: faceShape }));

  // Sculpted nose: smooth bridge curving from brow down into a soft triangular tip & nostril wings.
  const nose = loft([
    { y: 0.134, rx: 0.006, rz: 0.008, oz: 0.106 },
    { y: 0.118, rx: 0.007, rz: 0.014, oz: 0.111 },
    { y: 0.098, rx: 0.009, rz: 0.020, oz: 0.117 },
    { y: 0.086, rx: 0.014, rz: 0.017, oz: 0.116 }, // tip + subtle nostril width
    { y: 0.080, rx: 0.010, rz: 0.011, oz: 0.109 },
  ], mat.skin, { segs: 16, capTop: true, capBot: true });
  h.add(nose);

  // Subtle determined mouth crease + soft lower lip shadow seated cleanly ON the face surface (z ~ 0.119).
  const mouthLine = strand([
    [-0.020, 0.0605, 0.111],
    [-0.009, 0.0595, 0.1175],
    [0.0, 0.0590, 0.1195],
    [0.009, 0.0595, 0.1175],
    [0.020, 0.0605, 0.111],
  ], 0.0024, 0.0018, mat.lip, { tubular: 10, radial: 5, tipPow: 1.0, upHint: [0, 1, 0] });
  h.add(mouthLine);

  const lowerLipShadow = strand([
    [-0.012, 0.0505, 0.114],
    [0.0, 0.0495, 0.118],
    [0.012, 0.0505, 0.114],
  ], 0.0032, 0.0016, mat.skinShadow, { tubular: 6, radial: 5, tipPow: 1.0, upHint: [0, 1, 0] });
  h.add(lowerLipShadow);

  // Symmetric expressive eyes seated right at the orbital sockets (surface z at th=±0.38 is ~0.091).
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(sx * 0.034, 0.117, 0.092);
    eg.rotation.y = sx * 0.26;

    const sclera = mkMesh(new THREE.SphereGeometry(0.0165, 14, 10), mat.sclera, false);
    sclera.scale.set(1.20, 0.70, 0.65);
    eg.add(sclera);

    const iris = mkMesh(new THREE.SphereGeometry(0.0102, 12, 10), mat.iris, false);
    iris.scale.set(0.96, 0.98, 0.45);
    iris.position.set(0, -0.0005, 0.0085);
    eg.add(iris);

    const pupil = mkMesh(new THREE.SphereGeometry(0.0056, 8, 6), mat.heroEye, false);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.set(0, -0.0005, 0.0112);
    eg.add(pupil);

    const glint = mkMesh(new THREE.SphereGeometry(0.0024, 6, 6), mat.eyeGlint, false);
    glint.position.set(0.0032, 0.0028, 0.0126);
    eg.add(glint);

    // Clean arched upper lash/eyelid line framing the almond eye.
    const lid = strand([
      [-sx * 0.019, 0.001, 0.004],
      [-sx * 0.007, 0.0105, 0.0105],
      [sx * 0.008, 0.010, 0.010],
      [sx * 0.020, 0.002, 0.002],
    ], 0.0032, 0.0026, mat.hair, { tubular: 8, radial: 5, tipPow: 1.0, upHint: [0, 0, 1] });
    eg.add(lid);
    h.add(eg);

    // Symmetric tapered dark eyebrows seated cleanly ON the brow ridge (surface z ~ 0.109).
    const brow = strand([
      [sx * 0.012, 0.136, 0.1095],
      [sx * 0.035, 0.141, 0.1055],
      [sx * 0.056, 0.138, 0.091],
    ], 0.0052, 0.0032, mat.hair, { tubular: 8, radial: 5, tipPow: 1.15, upHint: [0, 0, 1] });
    h.add(brow);

    // Natural anatomical ears nestled smoothly against temples (partially framed by side hair).
    const earOuter = loft([
      { y: 0.088, rx: 0.009, rz: 0.013 },
      { y: 0.104, rx: 0.012, rz: 0.018 },
      { y: 0.124, rx: 0.012, rz: 0.019 },
      { y: 0.136, rx: 0.008, rz: 0.013 },
    ], mat.skin, { segs: 12, capTop: true, capBot: true });
    earOuter.position.set(sx * 0.090, 0, -0.008);
    earOuter.rotation.set(0.12, sx * -0.25, sx * -0.10);
    h.add(earOuter);
  }

  // ---- Cohesive, full dark-charcoal hair volume (zero bald scalp gaps, natural tapered nape).
  const hairBase = loft([
    { y: 0.046, rx: 0.056, rz: 0.058, oz: -0.056 }, // tapered V-nape cleanly hugging neck back
    { y: 0.082, rx: 0.088, rz: 0.094, oz: -0.032 },
    { y: 0.128, rx: 0.103, rz: 0.114, oz: -0.017 },
    { y: 0.168, rx: 0.106, rz: 0.119, oz: -0.011 },
    { y: 0.204, rx: 0.096, rz: 0.109, oz: -0.010 },
    { y: 0.232, rx: 0.068, rz: 0.078, oz: -0.011 },
    { y: 0.246, rx: 0.020, rz: 0.024, oz: -0.011 },
  ], mat.hair, {
    segs: 28, capTop: true, capBot: true,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      let dy = 0, dz = 0, s = 1;
      // Curve the front hairline naturally above the brow/temples (no bald gaps at crown!).
      if (v < 0.62 && front > 0.15) {
        const lift = (0.62 - v) / 0.62;
        dz -= Math.pow(front, 1.5) * lift * 0.052;
        dy += Math.pow(front, 1.3) * lift * 0.052;
      }
      // Subtle tapered V-shape at the rear nape (not a blunt straight-across shelf!).
      if (v < 0.25 && back > 0.3) {
        dy -= Math.pow(back, 2.2) * (0.25 - v) * 0.08;
      }
      // Gentle organic hair mass waves.
      s += Math.sin(absTh * 5 + v * 3) * 0.015;
      return { s, dy, dz };
    },
  });
  h.add(hairBase);

  // Full overlapping bangs/fringe & soft swept layers (thick, cohesive locks — never spiky wires).
  const bangs = [
    // Sweeping front fringe covering the forehead softly right above the brows
    [[[-0.072, 0.202, 0.042], [-0.088, 0.172, 0.086], [-0.084, 0.136, 0.092]], 0.028, 0.014],
    [[[-0.044, 0.214, 0.050], [-0.058, 0.180, 0.102], [-0.054, 0.144, 0.108]], 0.032, 0.015],
    [[[-0.012, 0.218, 0.054], [-0.020, 0.184, 0.110], [-0.014, 0.146, 0.115]], 0.034, 0.015],
    [[[0.020, 0.216, 0.052], [0.022, 0.182, 0.108], [0.030, 0.145, 0.112]], 0.032, 0.015],
    [[[0.052, 0.208, 0.044], [0.064, 0.176, 0.098], [0.066, 0.140, 0.102]], 0.030, 0.014],
    [[[0.076, 0.196, 0.032], [0.092, 0.165, 0.076], [0.090, 0.130, 0.082]], 0.026, 0.013],
    // Side framing locks in front of ears
    [[[-0.086, 0.185, 0.020], [-0.102, 0.142, 0.028], [-0.096, 0.094, 0.030]], 0.020, 0.011],
    [[[0.086, 0.185, 0.020], [0.102, 0.142, 0.028], [0.096, 0.094, 0.030]], 0.020, 0.011],
    // Soft crown & back layering (low profile, natural RPG hero fullness)
    [[[-0.035, 0.236, -0.018], [-0.074, 0.228, -0.048], [-0.102, 0.186, -0.072]], 0.036, 0.016],
    [[[0.035, 0.236, -0.018], [0.074, 0.228, -0.048], [0.102, 0.186, -0.072]], 0.036, 0.016],
    [[[0.0, 0.240, -0.024], [0.0, 0.226, -0.085], [0.0, 0.172, -0.120]], 0.042, 0.018],
    [[[-0.048, 0.178, -0.088], [-0.056, 0.122, -0.108], [-0.036, 0.056, -0.084]], 0.034, 0.015],
    [[[0.0, 0.182, -0.096], [0.0, 0.120, -0.118], [0.0, 0.044, -0.088]], 0.038, 0.016],
    [[[0.048, 0.178, -0.088], [0.056, 0.122, -0.108], [0.036, 0.056, -0.084]], 0.034, 0.015],
  ];
  for (const [pts, w0, h0] of bangs) {
    h.add(strand(pts, w0, h0, mat.hair, { tubular: 10, radial: 7, tipPow: 1.45, upHint: [0, 0, 1] }));
  }
}

// ------------------------------------------------------------------ neck & torso & shorts

function buildNeck(j, mat) {
  // Continuous neck from deep inside the crew-neck collar up smoothly into the jaw/skull base.
  const neckRings = [
    { y: -0.052, rx: 0.086, rz: 0.074, oz: -0.004 }, // sits snug inside tee neckline (no dark hollow gap!)
    { y: -0.018, rx: 0.062, rz: 0.060, oz: -0.002 },
    { y: 0.016, rx: 0.050, rz: 0.051, oz: 0.000 },
    { y: 0.056, rx: 0.048, rz: 0.050, oz: 0.002 },
    { y: 0.096, rx: 0.049, rz: 0.053, oz: 0.006 },   // tucks cleanly into skull base
  ];
  j.neck.add(loft(neckRings, mat.skin, { segs: 22, capTop: true, capBot: true }));
}

function buildTorsoAndShorts(j, mat) {
  // ---- White crew-neck t-shirt (natural athletic fit, clean collar, continuous sloping shoulders).
  // Lower tee on j.spine: sits strictly OUTSIDE the shorts waistband so zero clipping ever occurs!
  const waistRings = [
    { y: -0.048, rx: 0.168, rz: 0.120, oz: 0.002 },  // bottom hem neatly over shorts waist
    { y: -0.015, rx: 0.164, rz: 0.116, oz: 0.002 },
    { y: 0.055, rx: 0.156, rz: 0.112, oz: 0.000 },   // athletic waist taper
    { y: 0.135, rx: 0.164, rz: 0.118, oz: -0.001 },  // lower ribcage
    { y: 0.210, rx: 0.176, rz: 0.124, oz: -0.001 },  // tucks smoothly into chest
  ];
  j.spine.add(loft(waistRings, mat.tee, {
    segs: 30,
    shape: (th, v) => {
      const back = Math.max(0, -Math.cos(th));
      const fold = Math.sin(Math.abs(th) * 4 + v * 3) * 0.004 * (1 - v * 0.5);
      // Gentle natural lumbar curve in back (keeps profile athletic, not barrel-bellied).
      const lumbar = back * back * Math.exp(-Math.pow((v - 0.35) / 0.25, 2)) * 0.008;
      return { s: 1 + fold, dz: lumbar };
    },
  }));
  // Subtle stitched hem lip at bottom of t-shirt.
  j.spine.add(loft([
    { y: -0.050, rx: 0.1695, rz: 0.1215, oz: 0.002 },
    { y: -0.036, rx: 0.1685, rz: 0.1205, oz: 0.002 },
  ], mat.teeShadow, { segs: 30 }));

  // Upper torso / chest tee: lean athletic chest, sloping trapezius shoulders, snug crew-neck collar.
  const chestRings = [
    { y: -0.055, rx: 0.166, rz: 0.118, oz: -0.001 }, // seamless overlap with spine
    { y: 0.030, rx: 0.174, rz: 0.124, oz: 0.000 },
    { y: 0.115, rx: 0.186, rz: 0.128, oz: 0.002 },
    { y: 0.195, rx: 0.200, rz: 0.126, oz: 0.002 },   // chest / armpit line
    { y: 0.252, rx: 0.208, rz: 0.112, oz: -0.002 },  // shoulder slope line (meets arm sleeve flush!)
    { y: 0.285, rx: 0.155, rz: 0.094, oz: -0.004 },  // trapezius slope
    { y: 0.304, rx: 0.092, rz: 0.076, oz: -0.004 },  // collarbone / neck base
    { y: 0.306, rx: 0.064, rz: 0.062, oz: -0.002 },  // snug crew-neck opening around neck!
  ];
  j.chest.add(loft(chestRings, mat.tee, {
    segs: 34,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const absSin = Math.abs(Math.sin(th));
      let dy = 0, dz = 0;

      // Subtle lean pectoral contour (flatter, athletic — never barrel-chested!).
      if (v > 0.32 && v < 0.78 && front > 0.1) {
        const pecH = Math.exp(-Math.pow((v - 0.56) / 0.16, 2));
        const pecX = Math.exp(-Math.pow((absTh - 0.55) / 0.36, 2));
        const sternum = Math.exp(-Math.pow(absTh / 0.16, 2));
        dz += (pecX * 0.010 - sternum * 0.005) * pecH * front;
      }

      // Scapula & spine groove in back.
      if (v > 0.28 && v < 0.82 && back > 0.1) {
        const bkH = Math.exp(-Math.pow((v - 0.58) / 0.20, 2));
        const scap = Math.exp(-Math.pow((absSin - 0.50) / 0.30, 2));
        const furrow = Math.exp(-Math.pow(absSin / 0.14, 2));
        dz -= (scap * 0.009 - furrow * 0.007) * bkH * back;
      }

      // Gentle front crew-neck dip.
      if (v > 0.84) {
        dy -= Math.pow(front, 2.0) * 0.016 * ((v - 0.84) / 0.16);
      }

      return { dy, dz };
    },
  }));

  // Snug ribbed crew-neck collar sitting right against the neck/trapezius (zero hollow black cavern!).
  const collar = mkMesh(new THREE.TorusGeometry(0.068, 0.009, 8, 24), mat.teeShadow);
  collar.rotation.set(Math.PI / 2 + 0.18, 0, 0);
  collar.scale.set(1.06, 0.94, 1.0);
  collar.position.set(0, 0.298, 0.003);
  j.chest.add(collar);

  // ---- Blue shorts (exact 2D sprite sky-blue #81c5f0 / #5896c6, natural athletic fit, zero diaper block!).
  // Upper waist sits strictly INSIDE the white tee hem (rx=0.156, rz=0.110), then rounds naturally into thighs.
  const hipRings = [
    { y: -0.140, rx: 0.080, rz: 0.072, oz: -0.004 }, // smooth rounded pelvic crotch taper (NO flat shelf!)
    { y: -0.112, rx: 0.142, rz: 0.104, oz: -0.005 },
    { y: -0.070, rx: 0.166, rz: 0.116, oz: -0.005 }, // natural glute/hip fullness
    { y: -0.020, rx: 0.165, rz: 0.115, oz: -0.002 },
    { y: 0.025, rx: 0.156, rz: 0.110, oz: 0.000 },   // waistband cleanly tucked under white tee hem!
    { y: 0.068, rx: 0.148, rz: 0.104, oz: 0.000 },
  ];
  j.hips.add(loft(hipRings, mat.shorts, {
    segs: 30, capBot: true,
    shape: (th, v) => {
      const absTh = Math.abs(th);
      const back = Math.max(0, -Math.cos(th));
      let dz = 0;
      // Subtle, natural rounded glute curve (never a sharp rectangular block!).
      if (v > 0.12 && v < 0.72 && back > 0.15) {
        const gH = Math.sin(((v - 0.12) / 0.60) * Math.PI);
        const cheek = Math.exp(-Math.pow((Math.PI - absTh - 0.45) / 0.42, 2));
        const cleft = Math.exp(-Math.pow((Math.PI - absTh) / 0.14, 2));
        dz -= (cheek * 0.009 - cleft * 0.005) * gH * back;
      }
      return { dz };
    },
  }));
}

// ------------------------------------------------------------------ arms & hands (seamless dome joints)

function buildArm(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const ua = j['uArm' + side];

  // Fitted short cotton sleeve that continues the chest's shoulder slope cleanly (ZERO marshmallow pads!).
  // Top cap sits flush at y = +0.036 (never towers above the collarbone) and tucks inward into chest.
  const sleeveRings = [
    ...domeRings(0.008, 0.064, 0.065, 0.032, +1, { ox: -sx * 0.006, steps: 4, includeBase: false }).reverse(),
    { y: 0.008, rx: 0.064, rz: 0.065, ox: -sx * 0.006 },
    { y: -0.048, rx: 0.061, rz: 0.062, ox: -sx * 0.002 },
    { y: -0.106, rx: 0.058, rz: 0.059 },
    { y: -0.142, rx: 0.057, rz: 0.058 }, // fitted cotton sleeve cuff
  ];
  ua.add(loft(sleeveRings, mat.tee, { segs: 24 }));
  // Subtle stitched sleeve hem + dark inner taper ring closing snugly onto bare upper arm.
  ua.add(loft([
    { y: -0.144, rx: 0.058, rz: 0.059 },
    { y: -0.130, rx: 0.0575, rz: 0.0585 },
  ], mat.teeShadow, { segs: 24 }));
  ua.add(loft([
    { y: -0.143, rx: 0.056, rz: 0.057 },
    { y: -0.122, rx: 0.046, rz: 0.048 },
  ], mat.teeInner, { segs: 20 }));

  // Sculpted bare upper arm: top stays STRICTLY INSIDE the sleeve (y <= +0.012, rx <= 0.046 — zero skin poke!),
  // and bottom ends in a smooth co-centric hemispherical dome centered right at elbow pivot y = -S.uArm!
  const elbowR = 0.040;
  const uArmRings = [
    ...domeRings(-0.02, 0.046, 0.048, 0.030, +1, { steps: 3 }).reverse(),
    { y: -0.020, rx: 0.046, rz: 0.048 },
    { y: -0.110, rx: 0.048, rz: 0.051 },
    { y: -0.185, rx: 0.047, rz: 0.050, oz: 0.002 }, // bicep/tricep fullness
    { y: -0.250, rx: 0.042, rz: 0.044 },
    { y: -S.uArm, rx: elbowR, rz: elbowR },          // exact pivot radius
    ...domeRings(-S.uArm, elbowR, elbowR, elbowR, -1, { steps: 4 }),
  ];
  ua.add(loft(uArmRings, mat.skin, {
    segs: 22,
    shape: (th, v) => {
      if (v < 0.25 || v > 0.78) return null;
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const k = Math.sin(((v - 0.25) / 0.53) * Math.PI);
      return { dz: (front * 0.0045 - back * 0.0035) * k };
    },
  }));

  // Sculpted forearm: starts with matching co-centric elbow dome (r = elbowR at y = 0), swells at
  // brachioradialis, tapers to oval wrist, and ends in a smooth dome centered at wrist pivot y = -S.fArm!
  const fa = j['fArm' + side];
  const wristRx = 0.025, wristRz = 0.032;
  const fArmRings = [
    ...domeRings(0, elbowR, elbowR, elbowR, +1, { steps: 4 }).reverse(),
    { y: 0.0, rx: elbowR, rz: elbowR },
    { y: -0.055, rx: 0.043, rz: 0.045, oz: 0.002 }, // brachioradialis fullness
    { y: -0.135, rx: 0.037, rz: 0.039 },
    { y: -0.210, rx: 0.029, rz: 0.033 },
    { y: -S.fArm, rx: wristRx, rz: wristRz },
    ...domeRings(-S.fArm, wristRx, wristRz, 0.024, -1, { steps: 3 }),
  ];
  fa.add(loft(fArmRings, mat.skin, {
    segs: 22,
    shape: (th, v) => {
      const lat = Math.max(0, Math.sin(th) * sx);
      const bulge = Math.exp(-Math.pow((v - 0.30) / 0.16, 2));
      return { dx: sx * lat * 0.004 * bulge };
    },
  }));

  // Sculpted bare hand: starts with matching wrist dome at y = 0, flat tapered palm, natural fingers + thumb.
  const hd = j['hand' + side];
  const back = sx;
  const gy = -S.hand * 0.5;
  const palmRings = [
    ...domeRings(0, wristRx, wristRz, 0.022, +1, { steps: 3 }).reverse(),
    { y: 0.0, rx: wristRx, rz: wristRz },
    { y: -0.022, rx: 0.022, rz: 0.037, ox: back * 0.002 },
    { y: -0.054, rx: 0.019, rz: 0.040, ox: back * 0.004 }, // knuckle arch
    ...domeRings(-0.054, 0.019, 0.040, 0.016, -1, { ox: back * 0.004, steps: 3 }),
  ];
  hd.add(loft(palmRings, mat.skin, { segs: 18 }));

  // 4 graduated fingers (index -> pinky): right hand closes around sword grip; left hand relaxed natural curve.
  const zOffsets = [0.027, 0.009, -0.009, -0.026];
  const fLens = [0.066, 0.072, 0.066, 0.052];
  const fRads = [0.0082, 0.0084, 0.0078, 0.0068];
  for (let k = 0; k < 4; k++) {
    const z = zOffsets[k];
    const len = fLens[k];
    const r = fRads[k];
    const grip = side === 'R';
    const pts = grip
      ? [
          [back * 0.009, -0.054, z],
          [back * 0.006, -0.054 - len * 0.38, z],
          [-back * 0.015, gy - 0.022, z],
          [-back * 0.022, gy + 0.006, z],
        ]
      : [
          [back * 0.008, -0.058, z],
          [back * 0.003, -0.058 - len * 0.42, z],
          [-back * 0.008, -0.058 - len * 0.74, z],
          [-back * 0.016, -0.058 - len * 0.90, z],
        ];
    hd.add(strand(pts, r, r * 0.92, mat.skin, { tubular: 7, radial: 6, tipPow: 2.2 }));
  }

  const thumbPts = side === 'R'
    ? [
        [-back * 0.011, -0.018, 0.031],
        [-back * 0.023, -0.036, 0.037],
        [-back * 0.019, gy - 0.002, 0.021],
        [-back * 0.006, gy - 0.004, 0.008],
      ]
    : [
        [-back * 0.011, -0.020, 0.032],
        [-back * 0.019, -0.046, 0.040],
        [-back * 0.013, -0.070, 0.036],
      ];
  hd.add(strand(thumbPts, 0.0096, 0.0090, mat.skin, { tubular: 7, radial: 6, tipPow: 1.9 }));
}

// ------------------------------------------------------------------ legs & bare feet (seamless dome joints)

function buildLeg(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const th = j['thigh' + side];

  // Fitted athletic blue shorts leg that blends flush inside the rounded hip silhouette (NO boxy thigh step!).
  // Outer edge at y=0: x = 0.100 + (-0.014 + 0.088) = 0.174 (matches hip rx 0.166 smoothly!).
  const sLegRings = [
    ...domeRings(0.018, 0.086, 0.094, 0.048, +1, { ox: -sx * 0.018, steps: 3 }).reverse(),
    { y: 0.018, rx: 0.086, rz: 0.094, ox: -sx * 0.018 },
    { y: -0.055, rx: 0.088, rz: 0.095, ox: -sx * 0.008 },
    { y: -0.145, rx: 0.086, rz: 0.090, ox: -sx * 0.002 },
    { y: -0.215, rx: 0.084, rz: 0.087 }, // mid-thigh shorts hem
  ];
  th.add(loft(sLegRings, mat.shorts, { segs: 24 }));
  // Stitched hem band + dark inner cuff lip.
  th.add(loft([
    { y: -0.217, rx: 0.085, rz: 0.088 },
    { y: -0.200, rx: 0.0845, rz: 0.0875 },
  ], mat.shortsDark, { segs: 24 }));
  th.add(loft([
    { y: -0.216, rx: 0.083, rz: 0.086 },
    { y: -0.186, rx: 0.070, rz: 0.073 },
  ], mat.shortsInner, { segs: 20 }));

  // Sculpted bare thigh ending in a smooth co-centric knee dome centered RIGHT at y = -S.thigh!
  const kneeRx = 0.055, kneeRz = 0.058;
  const thighRings = [
    ...domeRings(-0.02, 0.078, 0.084, 0.04, +1, { steps: 3 }).reverse(),
    { y: -0.020, rx: 0.078, rz: 0.084 },
    { y: -0.140, rx: 0.076, rz: 0.081, oz: 0.004 },
    { y: -0.250, rx: 0.069, rz: 0.073, oz: 0.004 },
    { y: -0.355, rx: 0.060, rz: 0.063, oz: 0.002 },
    { y: -S.thigh, rx: kneeRx, rz: kneeRz },
    ...domeRings(-S.thigh, kneeRx, kneeRz, kneeRz, -1, { steps: 4 }),
  ];
  th.add(loft(thighRings, mat.skin, {
    segs: 24,
    shape: (t, v) => {
      if (v < 0.2 || v > 0.78) return null;
      const front = Math.max(0, Math.cos(t));
      const back = Math.max(0, -Math.cos(t));
      const k = Math.sin(((v - 0.2) / 0.58) * Math.PI);
      return { dz: (front * 0.006 - back * 0.005) * k };
    },
  }));

  // Sculpted shin: starts with matching co-centric knee dome at y = 0 (ZERO dark knee crease!),
  // flows through high posterior calf & shinbone crest, ends in co-centric ankle dome at y = -S.shin!
  const sh = j['shin' + side];
  const ankleRx = 0.037, ankleRz = 0.042;
  const shinRings = [
    ...domeRings(0, kneeRx, kneeRz, kneeRz, +1, { steps: 4 }).reverse(),
    { y: 0.0, rx: kneeRx, rz: kneeRz },
    { y: -0.055, rx: 0.052, rz: 0.055, oz: 0.002 },
    { y: -0.135, rx: 0.058, rz: 0.065, oz: -0.007 }, // gastrocnemius calf peak
    { y: -0.225, rx: 0.052, rz: 0.058, oz: -0.006 },
    { y: -0.325, rx: 0.041, rz: 0.045, oz: -0.002 }, // Achilles taper
    { y: -S.shin, rx: ankleRx, rz: ankleRz },
    ...domeRings(-S.shin, ankleRx, ankleRz, 0.036, -1, { steps: 4 }),
  ];
  sh.add(loft(shinRings, mat.skin, {
    segs: 24,
    shape: (t, v) => {
      if (v < 0.2 || v > 0.85) return null;
      const front = Math.max(0, Math.cos(t));
      const back = Math.max(0, -Math.cos(t));
      const absSin = Math.abs(Math.sin(t));
      let dx = 0, dz = 0;
      if (v > 0.22 && v < 0.78) dz += Math.pow(front, 5) * 0.004;
      if (v > 0.22 && v < 0.56) dz -= back * Math.exp(-Math.pow((v - 0.36) / 0.13, 2)) * 0.007;
      const malleolus = Math.exp(-Math.pow((v - 0.80) / 0.05, 2));
      dx += Math.sign(Math.sin(t)) * Math.pow(absSin, 3) * 0.0045 * malleolus;
      return { dx, dz };
    },
  }));

  // ---- Seamless bare foot: ankle dome matches shin's ankle dome right at y = 0 (ZERO floating peg!),
  // descending smoothly into rounded heel, arched instep, ball of foot, and 5 sculpted toes flush on y = 0.
  const ft = j['foot' + side];
  const soleY = -S.ankle; // -0.060m -> rests flush on ground y = 0.000m
  const ankleFootRings = [
    ...domeRings(0, ankleRx, ankleRz, 0.034, +1, { steps: 4 }).reverse(),
    { y: 0.0, rx: ankleRx, rz: ankleRz },
    { y: soleY + 0.038, rx: 0.039, rz: 0.060, oz: -0.012 }, // instep & Achilles sweep
    { y: soleY + 0.018, rx: 0.037, rz: 0.056, oz: -0.022 }, // heel & mid-foot base
    { y: soleY + 0.002, rx: 0.030, rz: 0.042, oz: -0.032 }, // flat heel pad
  ];
  ft.add(loft(ankleFootRings, mat.skin, { segs: 20, capBot: true }));

  // Forefoot bridge extending smoothly from instep down to the ball of the foot (horizontal wide, flat bottom).
  const bridgePts = [
    new THREE.Vector3(0, soleY + 0.030, -0.018),
    new THREE.Vector3(-sx * 0.002, soleY + 0.024, 0.045),
    new THREE.Vector3(-sx * 0.004, soleY + 0.020, 0.102),
    new THREE.Vector3(-sx * 0.004, soleY + 0.018, 0.132),
  ];
  ft.add(ribbonTube(bridgePts, (t) => 1.0 - t * 0.06, mat.skin, {
    tubular: 12, radial: 12, flatX: 0.043, flatZ: 0.019, closedTip: true, upHint: [0, 1, 0],
  }));

  // 5 graduated sculpted toes (big toe on medial side = -sx, curving back to pinky = +sx).
  const toeSpecs = [
    [-sx * 0.026, 0.042, 0.0112],
    [-sx * 0.009, 0.044, 0.0086],
    [sx * 0.007, 0.039, 0.0078],
    [sx * 0.021, 0.032, 0.0070],
    [sx * 0.034, 0.024, 0.0062],
  ];
  for (const [tx, tLen, tRad] of toeSpecs) {
    ft.add(strand([
      [tx, soleY + 0.015, 0.118],
      [tx, soleY + 0.013, 0.118 + tLen * 0.58],
      [tx, soleY + 0.009, 0.118 + tLen],
    ], tRad, tRad * 0.78, mat.skin, { tubular: 6, radial: 6, tipPow: 2.3, upHint: [0, 1, 0] }));
  }
}

export function buildHeroBody(rig, mat, S) {
  const j = rig.j;
  buildTorsoAndShorts(j, mat);
  buildNeck(j, mat);
  buildHead(j, mat);
  for (const side of ['L', 'R']) {
    buildArm(j, mat, side, S);
    buildLeg(j, mat, side, S);
  }
}
