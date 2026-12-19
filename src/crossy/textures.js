// Procedural canvas textures for the road scene: asphalt, brushed stainless, a soft ground
// shadow and the scrolling hazard strip that warns of a low-flying car.

import * as THREE from 'three';
import { rng } from './voxel.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Asphalt: mid-grey base, two scales of grain, aggregate specks, darker patched squares and
// a few hairline cracks. Tiles seamlessly (everything wraps).
export function asphaltTex(size = 256) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const r = rng(77);
  g.fillStyle = '#4a4d52';
  g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (r() - 0.5) * 26 + (r() < 0.04 ? 30 : 0) - (r() < 0.05 ? 22 : 0);
    d[i * 4] = Math.max(0, Math.min(255, d[i * 4] + n));
    d[i * 4 + 1] = Math.max(0, Math.min(255, d[i * 4 + 1] + n));
    d[i * 4 + 2] = Math.max(0, Math.min(255, d[i * 4 + 2] + n + 2));
  }
  g.putImageData(img, 0, 0);
  // Patches (resurfaced squares).
  for (let k = 0; k < 5; k++) {
    const x = r() * size;
    const y = r() * size;
    const w = 20 + r() * 60;
    const h = 14 + r() * 40;
    g.fillStyle = `rgba(${r() < 0.5 ? '20,22,26' : '95,98,102'},${0.12 + r() * 0.1})`;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) g.fillRect(x + ox, y + oy, w, h);
  }
  // Cracks.
  g.strokeStyle = 'rgba(18,18,20,0.55)';
  g.lineWidth = 1;
  for (let k = 0; k < 6; k++) {
    let x = r() * size;
    let y = r() * size;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (r() - 0.5) * 18;
      y += (r() - 0.5) * 18;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Concrete shoulder / pavement: lighter, finer, with expansion joints every tile.
export function concreteTex(size = 128) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const r = rng(31);
  g.fillStyle = '#9a9890';
  g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const n = (r() - 0.5) * 18;
    d[i * 4] += n;
    d[i * 4 + 1] += n;
    d[i * 4 + 2] += n - 1;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(60,58,54,0.45)';
  g.fillRect(0, 0, size, 2);
  g.fillRect(0, 0, 2, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fine horizontal streaks: brushed stainless steel.
export function brushedTex(size = 256) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const r = rng(5);
  g.fillStyle = '#c4c6c8';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const y = r() * size;
    const l = 20 + r() * 120;
    const x = r() * size;
    const v = Math.round(150 + r() * 90);
    g.fillStyle = `rgba(${v},${v},${v + 3},0.25)`;
    g.fillRect(x, y, l, 1);
    g.fillRect(x - size, y, l, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Radial soft blob for fake contact shadows (alpha in the red channel via alphaMap).
export function blobTex(size = 128) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// Hazard strip: red chevrons on transparent, pointing +u. Scrolled by offset.x.
export function chevronTex() {
  const w = 128;
  const h = 32;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,1)';
  for (let k = 0; k < 4; k++) {
    const x = k * 32;
    g.beginPath();
    g.moveTo(x + 6, 4);
    g.lineTo(x + 16, 4);
    g.lineTo(x + 26, 16);
    g.lineTo(x + 16, 28);
    g.lineTo(x + 6, 28);
    g.lineTo(x + 16, 16);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Small soft dot for particles.
export function dotTex(size = 64) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// River water: deep-to-light blue with long horizontal ripple streaks and a few glints. Tiles on
// both axes; the scene scrolls offset.x per row to make it flow.
export function waterTex(size = 256) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const r = rng(913);
  g.fillStyle = '#2f8fd0';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const y = r() * size;
    const x = r() * size;
    const l = 30 + r() * 90;
    g.fillStyle = r() < 0.5 ? 'rgba(20,90,160,0.35)' : 'rgba(130,210,250,0.32)';
    for (const ox of [-size, 0, size]) g.fillRect(x + ox, y, l, 2 + Math.floor(r() * 3));
  }
  for (let i = 0; i < 26; i++) {
    const y = r() * size;
    const x = r() * size;
    g.fillStyle = 'rgba(235,250,255,0.85)';
    for (const ox of [-size, 0, size]) g.fillRect(x + ox, y, 6 + r() * 10, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
