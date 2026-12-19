// Anatomical procedural human body builder for the hero (white crew-neck tee + 2D-matched blue shorts).
// Built from continuous lofted cross-sections with organic radial shaping so every joint transitions
// smoothly (no floating cylinders, boxy hands/feet, or egg heads). Zero armor or new clips yet.

import * as THREE from 'three';

function mkMesh(geo, mat, castShadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

// Smooth wrapped lofted tube from ordered rings:
//   ring = { y, rx, rz, ox = 0, oz = 0, rxTilt = 0, rzTilt = 0, fn(theta, r, x, z) -> [dx, dy, dz] }
// Produces watertight UVs and seamless vertex normals across the θ=0/2π wrap.
function loft(rings, mat, { segs = 24, capTop = false, capBot = false, shape = null, uScale = 1, vScale = 1 } = {}) {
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
      const th = u * Math.PI * 2;
      // theta = 0 is +Z (front), +PI/2 is +X (character's left), PI is -Z (back).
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

      // Optional forward/back cross-section tilt (e.g. collar opening, shorts hem, ankle cut).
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
      // Winding facing outward when rings ascend in +Y (or flip automatically below).
      idx.push(a, b, d, b, e, d);
    }
  }

  // Flip winding if rings were authored top-to-bottom (descending Y) so normals face outward.
  if (rows >= 2 && rings[rows - 1].y < rings[0].y) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
  }

  const addCap = (ringIdx, isTop) => {
    const rg = rings[ringIdx];
    const centerIdx = pos.length / 3;
    pos.push(rg.ox || 0, rg.y, rg.oz || 0);
    uv.push(0.5, isTop ? 1 : 0);
    const ascending = rows >= 2 ? rings[rows - 1].y > rings[0].y : true;
    const flip = ascending ? !isTop : isTop;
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

  // Stitch seam normals at c = 0 and c = segs so lighting wraps cleanly without a vertical line.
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

// Tapered curved loft along a 3D spline with an explicit up-stabilized frame so flatX = width
// and flatZ = thickness NEVER twist 90° around straight horizontal curves (e.g. forefoot, toes, hair).
function ribbonTube(points, rFn, mat, { tubular = 14, radial = 8, flatX = 1, flatZ = 1, closedTip = true, upHint = null } = {}) {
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

// Smooth flat-tapered hair strand locked along a scalp curve with a ridge silhouette.
function hairLock(pts, w0, h0, mat, { tubular = 12, radial = 6, tipPow = 1.4 } = {}) {
  return ribbonTube(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    (t) => Math.max(0.0018, (1 - Math.pow(t, tipPow)) * 1.0),
    mat,
    { tubular, radial, flatX: w0, flatZ: h0, closedTip: true },
  );
}

// ------------------------------------------------------------------ anatomy parts

function buildHead(j, mat) {
  const h = j.head;
  // Anatomical head profile (y = 0 at skull base / atlas joint, crown around y = 0.245).
  // Sculpted jawline, chin projection, cheekbones, temple width, occipital back fullness.
  const headRings = [
    { y: -0.025, rx: 0.044, rz: 0.048, oz: -0.008 }, // tucks seamlessly into neck
    { y: 0.004, rx: 0.056, rz: 0.068, oz: 0.006 },   // under-chin / jaw angle
    { y: 0.032, rx: 0.072, rz: 0.088, oz: 0.022 },   // jawline & chin
    { y: 0.068, rx: 0.086, rz: 0.098, oz: 0.018 },   // mouth / lower cheek
    { y: 0.104, rx: 0.096, rz: 0.105, oz: 0.010 },   // cheekbones
    { y: 0.132, rx: 0.098, rz: 0.109, oz: 0.005 },   // eye level
    { y: 0.162, rx: 0.099, rz: 0.112, oz: -0.001 },  // brow ridge / temples
    { y: 0.194, rx: 0.094, rz: 0.109, oz: -0.008 },  // forehead / parietal
    { y: 0.222, rx: 0.076, rz: 0.092, oz: -0.014 },  // upper crown
    { y: 0.240, rx: 0.044, rz: 0.055, oz: -0.016 },
    { y: 0.248, rx: 0.008, rz: 0.010, oz: -0.016 },
  ];

  const faceShape = (th, v, r, lx, lz) => {
    const front = Math.max(0, Math.cos(th));
    const back = Math.max(0, -Math.cos(th));
    const absSin = Math.abs(Math.sin(th));
    let dx = 0, dy = 0, dz = 0;

    // Taper chin gently into a heroic young-man jawline (not a round ball, not a sharp wedge).
    if (v > 0.1 && v < 0.35) {
      const k = Math.sin(((v - 0.1) / 0.25) * Math.PI);
      dz += Math.pow(front, 3.2) * 0.016 * k;
      dx -= Math.sign(Math.sin(th)) * Math.pow(absSin, 2) * 0.006 * k;
      // Subtle jaw corner (gonial angle) toward the sides/back.
      const gonial = Math.exp(-Math.pow((Math.abs(th) - 1.95) / 0.45, 2));
      dx += Math.sign(Math.sin(th)) * 0.008 * gonial * k;
    }

    // Cheekbone lift + soft cheek hollow.
    if (v > 0.36 && v < 0.62) {
      const cheek = Math.exp(-Math.pow((Math.abs(th) - 0.78) / 0.34, 2)) * Math.exp(-Math.pow((v - 0.48) / 0.1, 2));
      dz += cheek * 0.007;
      dx += Math.sign(Math.sin(th)) * cheek * 0.005;
    }

    // Eye socket recess & subtle brow ridge overhang.
    if (v > 0.44 && v < 0.68 && front > 0.3) {
      const eyeX = Math.exp(-Math.pow((Math.abs(th) - 0.43) / 0.21, 2));
      const socket = eyeX * Math.exp(-Math.pow((v - 0.54) / 0.068, 2));
      dz -= socket * 0.014;
      const brow = Math.exp(-Math.pow((v - 0.64) / 0.045, 2)) * Math.pow(front, 1.8);
      dz += brow * 0.0075;
    }

    // Occipital skull fullness at back.
    if (v > 0.35 && v < 0.85) {
      const k = Math.sin(((v - 0.35) / 0.5) * Math.PI);
      dz -= back * back * 0.01 * k;
    }

    return { dx, dy, dz };
  };

  h.add(loft(headRings, mat.skin, { segs: 32, capTop: true, capBot: true, shape: faceShape }));

  // Sculpted nose flowing smoothly from the brow bridge down to the tip & nostrils.
  const nose = loft([
    { y: 0.144, rx: 0.008, rz: 0.010, oz: 0.105 },
    { y: 0.128, rx: 0.010, rz: 0.015, oz: 0.109 },
    { y: 0.106, rx: 0.013, rz: 0.019, oz: 0.114 },
    { y: 0.094, rx: 0.016, rz: 0.016, oz: 0.113 },
    { y: 0.088, rx: 0.012, rz: 0.011, oz: 0.104 },
  ], mat.skin, { segs: 14, capTop: true, capBot: true });
  h.add(nose);

  // Subtle determined mouth line (deterministic curve, soft shadow tone — never painted lipstick).
  const lip = hairLock([
    [-0.022, 0.064, 0.097],
    [-0.008, 0.0615, 0.105],
    [0.0, 0.061, 0.106],
    [0.008, 0.0615, 0.105],
    [0.022, 0.064, 0.097],
  ], 0.0034, 0.0024, mat.lip, { tubular: 10, radial: 5, tipPow: 1.0 });
  h.add(lip);

  // Lower lip soft volume.
  const lowLip = mkMesh(new THREE.SphereGeometry(0.014, 10, 6), mat.skinShadow, false);
  lowLip.scale.set(1.35, 0.36, 0.55);
  lowLip.position.set(0, 0.056, 0.099);
  h.add(lowLip);

  // Almond eyes (sclera + dark navy-charcoal iris + pupil + glint matching 2D sprite).
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(sx * 0.036, 0.129, 0.092);
    eg.rotation.y = sx * 0.24;
    eg.rotation.x = 0.04;

    const sclera = mkMesh(new THREE.SphereGeometry(0.0155, 12, 10), mat.sclera, false);
    sclera.scale.set(1.18, 0.74, 0.68);
    eg.add(sclera);

    const iris = mkMesh(new THREE.SphereGeometry(0.0096, 12, 10), mat.iris, false);
    iris.scale.set(0.95, 1.0, 0.45);
    iris.position.set(-sx * 0.001, -0.0005, 0.009);
    eg.add(iris);

    const pupil = mkMesh(new THREE.SphereGeometry(0.0052, 8, 6), mat.heroEye, false);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.set(-sx * 0.001, -0.0005, 0.0115);
    eg.add(pupil);

    const glint = mkMesh(new THREE.SphereGeometry(0.0022, 6, 6), mat.eyeGlint, false);
    glint.position.set(0.0032, 0.003, 0.0128);
    eg.add(glint);

    // Upper eyelid crease / lash line so eyes look human, never stickers.
    const lid = hairLock([
      [-sx * 0.018, 0.003, 0.006],
      [-sx * 0.006, 0.010, 0.011],
      [sx * 0.008, 0.009, 0.010],
      [sx * 0.019, 0.002, 0.003],
    ], 0.0032, 0.0026, mat.hair, { tubular: 8, radial: 5, tipPow: 1.0 });
    eg.add(lid);
    h.add(eg);

    // Tapered expressive eyebrows slightly angled inward (determined look).
    const brow = hairLock([
      [sx * 0.014, 0.149, 0.105],
      [sx * 0.036, 0.155, 0.102],
      [sx * 0.058, 0.152, 0.088],
    ], 0.0065, 0.0036, mat.hair, { tubular: 8, radial: 5, tipPow: 1.2 });
    h.add(brow);

    // Sculpted ears angled back flush with temples.
    const ear = mkMesh(new THREE.TorusGeometry(0.019, 0.0075, 7, 12, Math.PI * 1.45), mat.skin);
    ear.scale.set(0.75, 1.32, 0.65);
    ear.position.set(sx * 0.095, 0.118, -0.008);
    ear.rotation.set(0.12, sx * (Math.PI * 0.42), sx * -0.18);
    h.add(ear);

    const earInner = mkMesh(new THREE.SphereGeometry(0.014, 8, 8), mat.skinShadow, false);
    earInner.scale.set(0.45, 1.15, 0.72);
    earInner.position.set(sx * 0.092, 0.116, -0.006);
    earInner.rotation.y = sx * 0.2;
    h.add(earInner);
  }

  // ---- Hair: inner scalp volume + nape taper + 22 curved layered locks (2D sprite vibe).
  const cap = loft([
    { y: 0.055, rx: 0.072, rz: 0.075, oz: -0.050 }, // nape tapering cleanly behind neck
    { y: 0.098, rx: 0.098, rz: 0.102, oz: -0.028 },
    { y: 0.145, rx: 0.108, rz: 0.116, oz: -0.018 },
    { y: 0.185, rx: 0.110, rz: 0.120, oz: -0.013 },
    { y: 0.222, rx: 0.092, rz: 0.104, oz: -0.014 },
    { y: 0.246, rx: 0.054, rz: 0.064, oz: -0.014 },
    { y: 0.256, rx: 0.012, rz: 0.014, oz: -0.014 },
  ], mat.hair, {
    segs: 24, capTop: true, capBot: true,
    shape: (th, v) => {
      // Pull front hairline up above the brow so the face stays completely open & clear.
      const front = Math.max(0, Math.cos(th));
      if (v < 0.65 && front > 0.25) {
        return { dz: -front * (1 - v) * 0.065, dy: front * (0.65 - v) * 0.045 };
      }
      return null;
    },
  });
  h.add(cap);

  // Crown & messy back/side locks matching the 2D black-haired hero silhouette.
  const locks = [
    // Asymmetric messy fringe framing the forehead (never a flat box!).
    [[[-0.015, 0.245, 0.02], [-0.042, 0.218, 0.088], [-0.068, 0.172, 0.112], [-0.072, 0.146, 0.108]], 0.026, 0.011],
    [[[0.01, 0.248, 0.02], [-0.012, 0.222, 0.092], [-0.028, 0.176, 0.116], [-0.018, 0.149, 0.114]], 0.028, 0.011],
    [[[0.025, 0.246, 0.018], [0.028, 0.22, 0.09], [0.036, 0.175, 0.113], [0.052, 0.15, 0.106]], 0.025, 0.011],
    [[[0.048, 0.238, 0.01], [0.066, 0.21, 0.078], [0.082, 0.168, 0.095], [0.085, 0.132, 0.084]], 0.024, 0.011],
    [[[-0.052, 0.236, 0.008], [-0.078, 0.206, 0.072], [-0.095, 0.162, 0.084], [-0.098, 0.125, 0.072]], 0.024, 0.011],
    // Sideburns / cheek-framing locks
    [[[-0.084, 0.205, 0.02], [-0.106, 0.16, 0.035], [-0.105, 0.112, 0.038], [-0.092, 0.078, 0.04]], 0.02, 0.009],
    [[[0.084, 0.205, 0.02], [0.106, 0.16, 0.035], [0.105, 0.112, 0.038], [0.092, 0.078, 0.04]], 0.02, 0.009],
    // Swept crown volume (soft organic silhouettes, not stiff spikes)
    [[[0.0, 0.252, -0.02], [-0.01, 0.27, 0.015], [-0.02, 0.264, 0.055]], 0.034, 0.014],
    [[[-0.04, 0.244, -0.02], [-0.078, 0.258, -0.002], [-0.112, 0.238, -0.016]], 0.032, 0.013],
    [[[0.04, 0.244, -0.02], [0.08, 0.258, -0.004], [0.115, 0.236, -0.018]], 0.032, 0.013],
    [[[-0.03, 0.246, -0.055], [-0.068, 0.242, -0.106], [-0.096, 0.198, -0.128]], 0.032, 0.013],
    [[[0.03, 0.246, -0.055], [0.068, 0.242, -0.106], [0.096, 0.198, -0.128]], 0.032, 0.013],
    [[[0.0, 0.248, -0.058], [0.002, 0.238, -0.12], [0.006, 0.186, -0.142]], 0.036, 0.015],
    // Back nape layers covering the back of the skull seamlessly down to the upper neck
    [[[-0.082, 0.19, -0.052], [-0.104, 0.142, -0.076], [-0.092, 0.085, -0.082], [-0.072, 0.046, -0.072]], 0.03, 0.012],
    [[[-0.042, 0.192, -0.088], [-0.055, 0.138, -0.112], [-0.048, 0.078, -0.104], [-0.032, 0.038, -0.086]], 0.034, 0.013],
    [[[0.0, 0.195, -0.098], [0.0, 0.136, -0.124], [0.0, 0.072, -0.112], [0.0, 0.032, -0.09]], 0.038, 0.014],
    [[[0.042, 0.192, -0.088], [0.055, 0.138, -0.112], [0.048, 0.078, -0.104], [0.032, 0.038, -0.086]], 0.034, 0.013],
    [[[0.082, 0.19, -0.052], [0.104, 0.142, -0.076], [0.092, 0.085, -0.082], [0.072, 0.046, -0.072]], 0.03, 0.012],
  ];
  for (const [pts, w0, h0] of locks) {
    h.add(hairLock(pts, w0, h0, mat.hair));
  }
}

function buildNeck(j, mat) {
  // Continuous neck descending deep into the chest collar with trapezius & clavicle flare
  // so there is NEVER a floating cylinder gap even when looking up or turning the head.
  const neckRings = [
    { y: -0.068, rx: 0.116, rz: 0.086, oz: -0.008 }, // broad trapezius base inside collar
    { y: -0.032, rx: 0.084, rz: 0.072, oz: -0.005 },
    { y: -0.006, rx: 0.060, rz: 0.060, oz: -0.003 },
    { y: 0.025, rx: 0.051, rz: 0.053, oz: -0.002 },
    { y: 0.062, rx: 0.049, rz: 0.051, oz: 0.000 },
    { y: 0.105, rx: 0.050, rz: 0.054, oz: 0.004 },   // tucks cleanly inside jaw/head base
  ];
  j.neck.add(loft(neckRings, mat.skin, {
    segs: 20, capTop: true, capBot: true,
    shape: (th, v) => {
      // Subtle sternocleidomastoid ridges running down the front sides of the neck.
      const scm = Math.exp(-Math.pow((Math.abs(th) - 0.55) / 0.22, 2)) * (1 - Math.abs(v - 0.45));
      // Adam's apple hint.
      const adam = Math.pow(Math.max(0, Math.cos(th)), 8) * Math.exp(-Math.pow((v - 0.56) / 0.14, 2));
      return { dz: scm * 0.004 + adam * 0.0055 };
    },
  }));
}

function buildTorsoAndShorts(j, mat) {
  // ---- White cotton tee: athletic natural torso spanning spine -> chest smoothly.
  // Lower tee drape lives on j.spine and overlaps cleanly over the blue shorts waistband.
  const waistRings = [
    { y: -0.072, rx: 0.172, rz: 0.124, oz: 0.006 },  // bottom hem draping softly over shorts
    { y: -0.045, rx: 0.168, rz: 0.120, oz: 0.005 },
    { y: 0.015, rx: 0.156, rz: 0.114, oz: 0.002 },   // natural athletic waist
    { y: 0.095, rx: 0.158, rz: 0.116, oz: -0.002 },  // lower ribcage
    { y: 0.165, rx: 0.172, rz: 0.126, oz: -0.002 },
    { y: 0.235, rx: 0.184, rz: 0.130, oz: -0.002 },  // tucks smoothly inside chest mesh
  ];
  j.spine.add(loft(waistRings, mat.tee, {
    segs: 28,
    shape: (th, v) => {
      // Gentle natural cotton fabric wrinkles near the waist/hem + lower back curve.
      const back = Math.max(0, -Math.cos(th));
      const fold = Math.sin(th * 5.0 + v * 4.0) * 0.003 * (1 - v * 0.5);
      const lumbar = back * back * Math.exp(-Math.pow((v - 0.35) / 0.25, 2)) * 0.01;
      return { s: 1 + fold, dz: lumbar };
    },
  }));
  // Stitched hem band on bottom of t-shirt + dark underside lip so no hollow gap shows below.
  j.spine.add(loft([
    { y: -0.074, rx: 0.174, rz: 0.126, oz: 0.006 },
    { y: -0.058, rx: 0.173, rz: 0.125, oz: 0.006 },
  ], mat.teeShadow, { segs: 28 }));
  j.spine.add(loft([
    { y: -0.073, rx: 0.170, rz: 0.122, oz: 0.006 },
    { y: -0.050, rx: 0.148, rz: 0.105, oz: 0.004 },
  ], mat.teeInner, { segs: 22 }));

  // Upper torso / chest tee with anatomical pectorals, sternum valley, scapulae, and shoulder slope.
  const chestRings = [
    { y: -0.055, rx: 0.168, rz: 0.122, oz: -0.002 }, // overlaps spine smoothly
    { y: 0.025, rx: 0.180, rz: 0.130, oz: 0.000 },   // lower ribs
    { y: 0.105, rx: 0.194, rz: 0.138, oz: 0.004 },   // lower pec line
    { y: 0.185, rx: 0.208, rz: 0.142, oz: 0.006 },   // chest fullness
    { y: 0.248, rx: 0.214, rz: 0.132, oz: 0.002 },   // upper chest / shoulder line
    { y: 0.285, rx: 0.185, rz: 0.114, oz: -0.004 },  // trapezius slope
    { y: 0.308, rx: 0.118, rz: 0.090, oz: -0.008 },  // crew-neck shoulder base
    { y: 0.312, rx: 0.078, rz: 0.074, oz: -0.005 },  // collar opening
  ];
  j.chest.add(loft(chestRings, mat.tee, {
    segs: 32,
    shape: (th, v) => {
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const absSin = Math.abs(Math.sin(th));
      let dx = 0, dz = 0, dy = 0;

      // Subtle natural pectoral mounds & sternum dip (athletic, NOT inflated).
      if (v > 0.3 && v < 0.78 && front > 0.1) {
        const pecH = Math.exp(-Math.pow((v - 0.54) / 0.16, 2));
        const pecX = Math.exp(-Math.pow((absSin - 0.52) / 0.34, 2));
        const sternum = Math.exp(-Math.pow(absSin / 0.18, 2));
        dz += (pecX * 0.015 - sternum * 0.008) * pecH * front;
      }

      // Shoulder blades (scapulae) + centre spine furrow.
      if (v > 0.25 && v < 0.82 && back > 0.1) {
        const bkH = Math.exp(-Math.pow((v - 0.58) / 0.2, 2));
        const scap = Math.exp(-Math.pow((absSin - 0.54) / 0.3, 2));
        const furrow = Math.exp(-Math.pow(absSin / 0.14, 2));
        dz -= (scap * 0.012 - furrow * 0.009) * bkH * back;
      }

      // Broaden deltoid corners at top sides cleanly into shoulder joints.
      if (v > 0.55 && v < 0.88) {
        const k = Math.sin(((v - 0.55) / 0.33) * Math.PI);
        dx += Math.sign(Math.sin(th)) * Math.pow(absSin, 2.2) * 0.012 * k;
      }

      // Soft front crew-neck dip at collar ring.
      if (v > 0.85) {
        dy -= Math.pow(front, 2.2) * 0.018 * ((v - 0.85) / 0.15);
      }

      return { dx, dy, dz };
    },
  }));

  // Ribbed crew-neck collar ring sitting seamlessly around the neck base.
  const collar = mkMesh(new THREE.TorusGeometry(0.082, 0.0105, 8, 24), mat.teeShadow);
  collar.rotation.set(Math.PI / 2 + 0.14, 0, 0);
  collar.scale.set(1.06, 0.94, 1.0);
  collar.position.set(0, 0.302, 0.002);
  j.chest.add(collar);

  // Subtle dark neck-line shadow inside collar opening.
  const collarIn = mkMesh(new THREE.TorusGeometry(0.073, 0.006, 6, 20), mat.teeInner, false);
  collarIn.rotation.set(Math.PI / 2 + 0.14, 0, 0);
  collarIn.scale.set(1.04, 0.92, 1.0);
  collarIn.position.set(0, 0.295, 0.001);
  j.chest.add(collarIn);

  // ---- Blue shorts (exact 2D sprite sky-blue #81c5f0 / shadow #5896c6, grounded for PBR).
  const hipRings = [
    { y: -0.145, rx: 0.172, rz: 0.118, oz: -0.002 }, // crotch / upper shorts skirt transition
    { y: -0.095, rx: 0.180, rz: 0.130, oz: -0.006 }, // glute fullness
    { y: -0.025, rx: 0.178, rz: 0.128, oz: -0.004 },
    { y: 0.045, rx: 0.168, rz: 0.122, oz: 0.000 },   // waistband level
    { y: 0.098, rx: 0.160, rz: 0.116, oz: 0.002 },   // tucks cleanly inside white tee hem
  ];
  j.hips.add(loft(hipRings, mat.shorts, {
    segs: 28, capBot: true,
    shape: (th, v) => {
      const back = Math.max(0, -Math.cos(th));
      const front = Math.max(0, Math.cos(th));
      const absSin = Math.abs(Math.sin(th));
      let dz = 0;
      // Natural gluteal contour on the rear of the shorts.
      if (v < 0.65 && back > 0.1) {
        const gH = Math.exp(-Math.pow((v - 0.32) / 0.24, 2));
        const cheek = Math.exp(-Math.pow((absSin - 0.48) / 0.34, 2));
        const cleft = Math.exp(-Math.pow(absSin / 0.12, 2));
        dz -= (cheek * 0.018 - cleft * 0.009) * gH * back;
      }
      // Slight front crease & soft drape.
      if (v > 0.15 && v < 0.7 && front > 0.5) {
        dz += Math.pow(front, 3) * 0.006 * (1 - v);
      }
      return { dz };
    },
  }));

  // Elastic/ribbed shorts waistband peeking just below the hem when moving/bending.
  const wb = loft([
    { y: 0.025, rx: 0.172, rz: 0.125, oz: 0.000 },
    { y: 0.072, rx: 0.166, rz: 0.120, oz: 0.001 },
  ], mat.shortsDark, { segs: 26 });
  j.hips.add(wb);

  // Subtle cotton drawstring cord tied at the front of the shorts waist.
  for (const sx of [-1, 1]) {
    const cord = ribbonTube([
      new THREE.Vector3(sx * 0.006, 0.044, 0.123),
      new THREE.Vector3(sx * 0.020, 0.020, 0.130),
      new THREE.Vector3(sx * 0.026, -0.022, 0.132),
    ], () => 0.0042, mat.drawstring, { tubular: 7, radial: 5 });
    j.hips.add(cord);
  }
}

function buildArm(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const ua = j['uArm' + side];

  // Seamless shoulder cap + short tee sleeve draping over the deltoid & upper arm.
  const sleeveRings = [
    { y: 0.068, rx: 0.012, rz: 0.012 },             // rounded cap tucked inside torso shoulder
    { y: 0.056, rx: 0.058, rz: 0.062 },
    { y: 0.022, rx: 0.075, rz: 0.076 },             // deltoid curve
    { y: -0.040, rx: 0.074, rz: 0.075 },
    { y: -0.105, rx: 0.070, rz: 0.071 },
    { y: -0.138, rx: 0.069, rz: 0.070 },            // sleeve cuff
  ];
  ua.add(loft(sleeveRings, mat.tee, {
    segs: 22, capTop: true,
    shape: (th, v) => {
      // Soft cloth fullness outward on lateral side.
      const lat = Math.max(0, Math.sin(th) * sx);
      return { dx: sx * lat * 0.006 * (1 - v * 0.4) };
    },
  }));
  // Double-stitched sleeve cuff & dark inner ring closing the sleeve cleanly around the bicep.
  ua.add(loft([
    { y: -0.140, rx: 0.0705, rz: 0.0715 },
    { y: -0.125, rx: 0.070, rz: 0.071 },
  ], mat.teeShadow, { segs: 22 }));
  ua.add(loft([
    { y: -0.139, rx: 0.068, rz: 0.069 },
    { y: -0.118, rx: 0.050, rz: 0.052 },
  ], mat.teeInner, { segs: 18 }));

  // Sculpted bare upper arm (deltoid base -> bicep/tricep fullness -> slight elbow taper).
  ua.add(loft([
    { y: 0.045, rx: 0.052, rz: 0.056 },
    { y: -0.030, rx: 0.056, rz: 0.058 },            // deltoid insertion
    { y: -0.115, rx: 0.051, rz: 0.054 },
    { y: -0.185, rx: 0.049, rz: 0.053, oz: 0.003 }, // bicep/tricep peak
    { y: -0.255, rx: 0.044, rz: 0.046 },
    { y: -S.uArm - 0.012, rx: 0.041, rz: 0.042 },   // overlaps elbow seamlessly
  ], mat.skin, {
    segs: 20, capTop: true, capBot: true,
    shape: (th, v) => {
      const front = Math.max(0, Math.cos(th));
      const back = Math.max(0, -Math.cos(th));
      const k = Math.sin(v * Math.PI);
      return { dz: (front * 0.0055 - back * 0.004) * k };
    },
  }));

  // Forearm with real human anatomy: rounded elbow cap -> wide brachioradialis -> oval tapered wrist.
  const fa = j['fArm' + side];
  fa.add(loft([
    { y: 0.038, rx: 0.020, rz: 0.022, oz: -0.004 }, // overlapping elbow dome
    { y: 0.018, rx: 0.039, rz: 0.042, oz: -0.004 },
    { y: -0.015, rx: 0.042, rz: 0.044, oz: -0.002 },
    { y: -0.068, rx: 0.044, rz: 0.046, oz: 0.002 }, // widest forearm muscle swell
    { y: -0.145, rx: 0.038, rz: 0.039 },
    { y: -0.215, rx: 0.031, rz: 0.033 },
    { y: -S.fArm - 0.010, rx: 0.027, rz: 0.034 },   // flattened oval wrist into palm
  ], mat.skin, {
    segs: 20, capTop: true, capBot: true,
    shape: (th, v) => {
      // Slight lateral flare right below elbow (brachioradialis).
      const lat = Math.max(0, Math.sin(th) * sx);
      const bulge = Math.exp(-Math.pow((v - 0.25) / 0.18, 2));
      return { dx: sx * lat * 0.0045 * bulge };
    },
  }));

  // Sculpted bare hand: tapered palm + curved thumb + 4 graduated curved fingers.
  // Grip runs along local Z at y = -S.hand * 0.5 (same convention as rig.js!).
  const hd = j['hand' + side];
  const back = sx; // +1 for left hand back (+X), -1 for right sword hand back (-X)
  const gy = -S.hand * 0.5;
  hd.add(loft([
    { y: 0.012, rx: 0.024, rz: 0.033 },             // overlaps wrist smoothly
    { y: -0.015, rx: 0.023, rz: 0.039, ox: back * 0.002 },
    { y: -0.052, rx: 0.021, rz: 0.042, ox: back * 0.004 }, // knuckle arch
    { y: -0.072, rx: 0.016, rz: 0.038, ox: back * 0.002 },
  ], mat.skin, { segs: 16, capTop: true, capBot: true }));

  // 4 graduated fingers (index -> pinky): right hand closes around sword handle; left hand curls naturally.
  const zOffsets = [0.028, 0.009, -0.010, -0.028];
  const fLens = [0.068, 0.074, 0.068, 0.054];
  const fRads = [0.0086, 0.0088, 0.0082, 0.0070];
  for (let k = 0; k < 4; k++) {
    const z = zOffsets[k];
    const len = fLens[k];
    const r = fRads[k];
    const grip = side === 'R';
    // Curl inward toward palm (-back side).
    const pts = grip
      ? [
          [back * 0.011, -0.056, z],
          [back * 0.008, -0.056 - len * 0.38, z],
          [-back * 0.016, gy - 0.024, z],
          [-back * 0.024, gy + 0.008, z],
        ]
      : [
          [back * 0.010, -0.060, z],
          [back * 0.004, -0.060 - len * 0.42, z],
          [-back * 0.010, -0.060 - len * 0.72, z],
          [-back * 0.020, -0.060 - len * 0.88, z],
        ];
    hd.add(hairLock(pts, r, r * 0.92, mat.skin, { tubular: 7, radial: 6, tipPow: 2.2 }));
  }

  // Sculpted thumb with thenar base pressing across the index finger.
  const thumbPts = side === 'R'
    ? [
        [-back * 0.012, -0.018, 0.032],
        [-back * 0.024, -0.036, 0.038],
        [-back * 0.020, gy - 0.002, 0.022],
        [-back * 0.006, gy - 0.004, 0.008],
      ]
    : [
        [-back * 0.012, -0.022, 0.033],
        [-back * 0.020, -0.048, 0.042],
        [-back * 0.014, -0.072, 0.038],
      ];
  hd.add(hairLock(thumbPts, 0.0102, 0.0096, mat.skin, { tubular: 7, radial: 6, tipPow: 1.9 }));
}

function buildLeg(j, mat, side, S) {
  const sx = side === 'L' ? 1 : -1;
  const th = j['thigh' + side];

  // Blue shorts leg opening seamlessly overlapping the pelvis shorts & bare thigh.
  const sLegRings = [
    { y: 0.075, rx: 0.098, rz: 0.106, ox: -sx * 0.012 }, // tucks deep into hip shell
    { y: 0.010, rx: 0.106, rz: 0.112, ox: -sx * 0.004 },
    { y: -0.080, rx: 0.103, rz: 0.108 },
    { y: -0.175, rx: 0.097, rz: 0.100 },
    { y: -0.228, rx: 0.094, rz: 0.097 },                 // mid-thigh hem
  ];
  th.add(loft(sLegRings, mat.shorts, {
    segs: 24, capTop: true,
    shape: (t, v) => {
      // Gentle loose cloth fold around the shorts leg.
      return { s: 1 + Math.sin(t * 4 + sx) * 0.012 * v };
    },
  }));
  // Stitched double-hem cuff & dark interior ring (zero hollow peek from low angles).
  th.add(loft([
    { y: -0.230, rx: 0.0955, rz: 0.0985 },
    { y: -0.212, rx: 0.095, rz: 0.098 },
  ], mat.shortsDark, { segs: 24 }));
  th.add(loft([
    { y: -0.229, rx: 0.093, rz: 0.096 },
    { y: -0.195, rx: 0.074, rz: 0.077 },
  ], mat.shortsInner, { segs: 20 }));

  // Sculpted bare thigh (quadriceps + hamstring fullness tapering cleanly into knee).
  th.add(loft([
    { y: 0.030, rx: 0.084, rz: 0.092 },
    { y: -0.120, rx: 0.082, rz: 0.088, oz: 0.004 },
    { y: -0.235, rx: 0.074, rz: 0.078, oz: 0.004 },
    { y: -0.340, rx: 0.065, rz: 0.068, oz: 0.002 },
    { y: -0.415, rx: 0.058, rz: 0.061 },
    { y: -S.thigh - 0.014, rx: 0.055, rz: 0.058 },
  ], mat.skin, {
    segs: 22, capTop: true, capBot: true,
    shape: (t, v) => {
      const front = Math.max(0, Math.cos(t));
      const back = Math.max(0, -Math.cos(t));
      const k = Math.sin(v * Math.PI);
      return { dz: (front * 0.007 - back * 0.006) * k };
    },
  }));

  // Sculpted shin: overlapping knee dome/patella -> posterior gastrocnemius calf -> slim ankle & malleolus bumps.
  const sh = j['shin' + side];
  sh.add(loft([
    { y: 0.044, rx: 0.022, rz: 0.024, oz: 0.002 },       // rounded knee cap dome
    { y: 0.018, rx: 0.054, rz: 0.058, oz: 0.004 },       // knee joint
    { y: -0.040, rx: 0.053, rz: 0.056, oz: 0.002 },
    { y: -0.128, rx: 0.059, rz: 0.066, oz: -0.008 },     // high posterior calf bulge
    { y: -0.215, rx: 0.054, rz: 0.060, oz: -0.007 },
    { y: -0.315, rx: 0.041, rz: 0.045, oz: -0.002 },     // Achilles taper
    { y: -0.388, rx: 0.036, rz: 0.041 },                 // ankle bones
    { y: -S.shin - 0.014, rx: 0.037, rz: 0.044, oz: 0.004 }, // overlaps foot seamlessly
  ], mat.skin, {
    segs: 22, capTop: true, capBot: true,
    shape: (t, v) => {
      const front = Math.max(0, Math.cos(t));
      const back = Math.max(0, -Math.cos(t));
      const absSin = Math.abs(Math.sin(t));
      let dx = 0, dz = 0;
      // Sharp-yet-soft shinbone crest (anterior tibia).
      if (v > 0.15 && v < 0.8) dz += Math.pow(front, 5) * 0.0045;
      // Calf fullness slightly higher on posterior.
      if (v > 0.18 && v < 0.56) dz -= back * Math.exp(-Math.pow((v - 0.34) / 0.14, 2)) * 0.009;
      // Subtle ankle malleolus bumps (inner slightly higher than outer).
      const ankle = Math.exp(-Math.pow((v - 0.89) / 0.06, 2));
      dx += Math.sign(Math.sin(t)) * Math.pow(absSin, 3) * 0.0055 * ankle;
      return { dx, dz };
    },
  }));

  // ---- Anatomically sculpted bare foot (heel -> arch -> ball -> sloped instep -> 5 graduated toes).
  // rig.js seats j.foot* at y = +S.ankle (0.06m) above the ground, so soleY = -S.ankle lands flush at y = 0.
  const ft = j['foot' + side];
  const soleY = -S.ankle;
  const foot = loft([
    { y: soleY, rx: 0.030, rz: 0.036, oz: -0.048 },      // flat heel contact
    { y: soleY + 0.022, rx: 0.036, rz: 0.054, oz: -0.032 },
    { y: soleY + 0.042, rx: 0.039, rz: 0.072, oz: -0.008 }, // instep
    { y: soleY + 0.072, rx: 0.037, rz: 0.050, oz: -0.004 }, // ankle socket overlaps shin cleanly
  ], mat.skin, { segs: 18, capTop: true, capBot: true });
  ft.add(foot);

  // Forefoot bridge extending smoothly from instep down to the ball of the foot (horizontal wide, flat sole).
  const bridgePts = [
    new THREE.Vector3(0, soleY + 0.032, -0.015),
    new THREE.Vector3(-sx * 0.002, soleY + 0.025, 0.048),
    new THREE.Vector3(-sx * 0.004, soleY + 0.020, 0.105),
    new THREE.Vector3(-sx * 0.004, soleY + 0.017, 0.132),
  ];
  ft.add(ribbonTube(bridgePts, (t) => 1.0 - t * 0.06, mat.skin, {
    tubular: 12, radial: 12, flatX: 0.042, flatZ: 0.019, closedTip: true, upHint: [0, 1, 0],
  }));

  // 5 graduated sculpted toes (big toe on medial side = -sx, curving back to pinky = +sx).
  const toeSpecs = [
    [-sx * 0.026, 0.042, 0.0112], // big toe
    [-sx * 0.009, 0.044, 0.0084], // second toe
    [sx * 0.007, 0.039, 0.0078],  // third toe
    [sx * 0.021, 0.032, 0.0070],  // fourth toe
    [sx * 0.034, 0.024, 0.0062],  // pinky toe
  ];
  for (const [tx, tLen, tRad] of toeSpecs) {
    ft.add(hairLock([
      [tx, soleY + 0.015, 0.118],
      [tx, soleY + 0.013, 0.118 + tLen * 0.58],
      [tx, soleY + 0.009, 0.118 + tLen],
    ], tRad, tRad * 0.78, mat.skin, { tubular: 6, radial: 6, tipPow: 2.3 }));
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
