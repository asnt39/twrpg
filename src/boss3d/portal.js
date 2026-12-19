// The way out: once the demon king is gone, a cold white-blue tear opens where the hero
// walked in. It is the one clean, bright thing in the arena, so it reads as "not from here".
// Standing ring + swirling disc + a thin light pillar you can see from across the floor,
// a ground ring and slow motes. Everything is added on open() and removed on dispose().

import * as THREE from 'three';

const DISC_FRAG = /* glsl */ `
  uniform float uTime; uniform float uOpen; uniform float uSurge; uniform float uFade;
  varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec2 c = vUv - 0.5;
    float r = length(c) * 2.0;
    float a = atan(c.y, c.x);
    float sw = a + r * 5.0 - uTime * 1.6;
    float f = n(vec2(sw * 1.6, r * 6.0 - uTime * 0.8)) * 0.6 + n(vec2(sw * 4.0, r * 14.0 + uTime)) * 0.4;
    float core = smoothstep(1.0, 0.0, r);
    float edge = smoothstep(0.62, 0.98, r) * (1.0 - smoothstep(0.98, 1.0, r));
    vec3 deep = vec3(0.10, 0.22, 0.55);
    vec3 hi = vec3(1.4, 2.1, 2.8);
    vec3 col = mix(deep, hi, pow(f, 2.2) * core + edge * 0.9);
    // A thin magenta/cyan fringe: the tear doesn't belong in this genre.
    col += vec3(0.9, 0.1, 0.7) * smoothstep(0.9, 0.97, r + (f - 0.5) * 0.08) * (1.0 - smoothstep(0.97, 1.0, r)) * 0.8;
    col += vec3(2.4, 2.8, 3.0) * smoothstep(0.35, 0.0, r) * (0.25 + uSurge * 1.5);
    float alpha = clamp((core * 0.75 + edge) * smoothstep(uOpen * 1.02, uOpen * 0.9, r), 0.0, 1.0);
    gl_FragColor = vec4(col * alpha * (0.85 + uSurge) * uFade, 1.0);
  }`;

const PILLAR_FRAG = /* glsl */ `
  uniform float uTime; uniform float uA; varying vec2 vUv;
  void main(){
    float x = abs(vUv.x - 0.5) * 2.0;
    float fall = pow(1.0 - vUv.y, 1.6);
    float flick = 0.85 + 0.15 * sin(uTime * 3.0 + vUv.y * 20.0);
    float a = (1.0 - smoothstep(0.0, 1.0, x)) * fall * flick * uA;
    gl_FragColor = vec4(vec3(0.55, 0.8, 1.4) * a, 1.0);
  }`;

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export class Portal {
  // pos: ground point; faceTo: point the disc faces (the arena centre).
  constructor(scene, pos, faceTo) {
    this.scene = scene;
    this.pos = pos.clone();
    this.faceTo = faceTo.clone();
    this.root = null;
    this.open = 0; // 0..1 grow-in
    this.active = false;
    this.surge = 0;
    this.t = 0;
    this.radius = 1.15;
  }

  openNow() {
    if (this.root) return;
    const root = new THREE.Group();
    root.position.copy(this.pos);
    root.lookAt(this.faceTo.x, this.pos.y, this.faceTo.z);
    this.root = root;

    const R = this.radius;
    const cy = R + 0.12;
    // Ring: bright emissive torus so bloom picks it up.
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.3, 3.2) });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 12, 96), ringMat);
    ring.position.y = cy;
    root.add(ring);
    // Outer thin ring, slightly behind, slower.
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(R * 1.12, 0.018, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.0, 1.8) }));
    ring2.position.y = cy;
    root.add(ring2);
    this.ring = ring;
    this.ring2 = ring2;
    this.ringBase = [ringMat.color.clone(), ring2.material.color.clone()];

    this.discMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uSurge: { value: 0 }, uFade: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: DISC_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 64), this.discMat);
    disc.position.y = cy;
    disc.renderOrder = 7;
    root.add(disc);

    // Light pillar: two crossed vertical cards, visible over the whole arena.
    this.pillarMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: PILLAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const pg = new THREE.PlaneGeometry(1.4, 26);
    pg.translate(0, 13, 0);
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Mesh(pg, this.pillarMat);
      p.rotation.y = i * Math.PI / 2;
      p.renderOrder = 5;
      root.add(p);
    }

    // Ground ring decal.
    this.groundMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.9, 1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const gr = new THREE.Mesh(new THREE.RingGeometry(R * 0.9, R * 1.25, 64), this.groundMat);
    gr.rotation.x = -Math.PI / 2;
    gr.position.y = 0.02;
    root.add(gr);

    this.light = new THREE.PointLight(0x9cc8ff, 0, 14, 1.6);
    this.light.position.set(0, cy, 0.4);
    root.add(this.light);

    // Motes drifting up into the tear.
    const N = 70;
    const g = new THREE.BufferGeometry();
    this.mote = new Float32Array(N * 3);
    this.moteV = new Float32Array(N);
    for (let i = 0; i < N; i++) this._resetMote(i, true);
    g.setAttribute('position', new THREE.BufferAttribute(this.mote, 3).setUsage(THREE.DynamicDrawUsage));
    // Round soft dots instead of square points.
    const dc = document.createElement('canvas');
    dc.width = dc.height = 32;
    const dg = dc.getContext('2d');
    const grd = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.5)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = grd;
    dg.fillRect(0, 0, 32, 32);
    this.moteTex = new THREE.CanvasTexture(dc);
    this.moteMat = new THREE.PointsMaterial({ color: new THREE.Color(1.2, 1.8, 2.6), map: this.moteTex, size: 0.07, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(g, this.moteMat);
    pts.frustumCulled = false;
    root.add(pts);

    this.scene.add(root);
    this.active = true;
  }

  _resetMote(i, spread) {
    const a = Math.random() * Math.PI * 2;
    const r = this.radius * (0.4 + Math.random() * 1.2);
    this.mote[i * 3] = Math.cos(a) * r;
    this.mote[i * 3 + 1] = spread ? Math.random() * 3 : 0;
    this.mote[i * 3 + 2] = Math.sin(a) * r * 0.5;
    this.moteV[i] = 0.3 + Math.random() * 0.7;
  }

  // World-space centre of the disc (for camera / HUD guidance).
  centre(out) {
    return out.set(this.pos.x, this.pos.y + this.radius + 0.12, this.pos.z);
  }

  // Horizontal distance from a point to the portal's base.
  dist(p) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
  }

  // camPos (optional): the disc and pillar dim when the camera is right on top of them, so a
  // follow camera that ends up inside the ring doesn't blow the whole frame out to white.
  update(dt, camPos) {
    if (!this.root) return;
    let fade = 1;
    if (camPos) {
      const d = Math.hypot(camPos.x - this.pos.x, camPos.y - (this.pos.y + this.radius), camPos.z - this.pos.z);
      fade = Math.min(1, Math.max(0.12, (d - 0.8) / 2.6));
    }
    this.discMat.uniforms.uFade.value = fade;
    this.ring.material.color.copy(this.ringBase[0]).multiplyScalar(fade);
    this.ring2.material.color.copy(this.ringBase[1]).multiplyScalar(fade);
    this.t += dt;
    this.open = Math.min(1, this.open + dt / 1.6);
    const e = 1 - Math.pow(1 - this.open, 3);
    this.discMat.uniforms.uTime.value = this.t;
    this.discMat.uniforms.uOpen.value = e;
    this.surge *= Math.exp(-dt * 1.5);
    this.discMat.uniforms.uSurge.value = this.surge;
    this.ring.scale.setScalar(0.2 + 0.8 * e);
    this.ring2.scale.setScalar((0.2 + 0.8 * e) * (1 + 0.02 * Math.sin(this.t * 2)));
    this.ring2.rotation.z = this.t * 0.3;
    this.pillarMat.uniforms.uTime.value = this.t;
    this.pillarMat.uniforms.uA.value = (e * (0.55 + 0.1 * Math.sin(this.t * 1.3)) + this.surge * 0.6) * fade;
    this.groundMat.opacity = e * (0.35 + 0.15 * Math.sin(this.t * 2.2));
    this.light.intensity = (e * (9 + 2 * Math.sin(this.t * 3.1)) + this.surge * 30) * fade;
    this.moteMat.opacity = e * 0.9 * fade;
    for (let i = 0; i < this.moteV.length; i++) {
      this.mote[i * 3 + 1] += this.moteV[i] * dt;
      // Pull toward the disc plane as they rise.
      this.mote[i * 3 + 2] *= Math.exp(-dt * 0.8);
      if (this.mote[i * 3 + 1] > 3.2) this._resetMote(i, false);
    }
    this.root.children.forEach((c) => {
      if (c.isPoints) c.geometry.attributes.position.needsUpdate = true;
    });
  }

  dispose() {
    if (!this.root) return;
    if (this.moteTex) this.moteTex.dispose();
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.scene.remove(this.root);
    this.root = null;
    this.active = false;
  }
}
