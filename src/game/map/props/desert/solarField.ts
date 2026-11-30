// Solarfeld (3×2): Reihen geneigter Panels nach Süden (zur Kamera), leichter Glanz, ab und zu
// läuft ein Lichtreflex über das Feld. Alles Instanzen (wenige Draw-Calls).
import * as THREE from 'three';
import { box, mat, PALETTE, type PropBuilder } from '../common';
import { BarBuilder, boxMatrix, UNIT_BOX } from './util';

const PANEL_COLOR = 0x3a62a8;

export const solarField: PropBuilder = (ctx) => {
  const g = new THREE.Group();
  const W = ctx.w;
  const D = ctx.h;
  const rows = Math.max(1, Math.round(D * 1.5)); // 3 Reihen bei 2 Tiles Tiefe
  const perRow = Math.max(1, Math.round(W * 1.35)); // 4 Panels bei 3 Tiles Breite
  const tableW = W * 0.88;
  const pw = tableW / perRow - 0.03;
  const pd = (D / rows) * 0.62;
  const tilt = 0.45; // Neigung nach Süden (+z)

  // Kies-Fläche und Zaun.
  g.add(box(W * 0.96, 0.02, D * 0.94, mat(0xb9a58a), 0, -0.01, 0));
  const fence = new BarBuilder();
  const fx = W * 0.47;
  const fz = D * 0.46;
  const steps = 9;
  for (let i = 0; i <= steps; i++) {
    const x = -fx + (2 * fx * i) / steps;
    fence.bar(x, 0, -fz, x, 0.12, -fz, 0.015).bar(x, 0, fz, x, 0.12, fz, 0.015);
  }
  for (let i = 0; i <= 6; i++) {
    const z = -fz + (2 * fz * i) / 6;
    fence.bar(-fx, 0, z, -fx, 0.12, z, 0.015).bar(fx, 0, z, fx, 0.12, z, 0.015);
  }
  fence.bar(-fx, 0.11, -fz, fx, 0.11, -fz, 0.008).bar(-fx, 0.11, fz, fx, 0.11, fz, 0.008);
  fence.bar(-fx, 0.11, -fz, -fx, 0.11, fz, 0.008).bar(fx, 0.11, -fz, fx, 0.11, fz, 0.008);
  fence.bar(-fx, 0.06, -fz, fx, 0.06, -fz, 0.008).bar(-fx, 0.06, fz, fx, 0.06, fz, 0.008);
  g.add(fence.build(mat(0x8d8a86, { metalness: 0.3 })));

  // Panels, Rahmen, Zellenlinien und Stützen.
  const n = rows * perRow;
  const panels = new THREE.InstancedMesh(UNIT_BOX, new THREE.MeshStandardMaterial({ color: PANEL_COLOR, flatShading: true, roughness: 0.22, metalness: 0.55 }), n);
  const frames = new BarBuilder();
  const lines = new BarBuilder();
  const posts = new BarBuilder();
  const m = new THREE.Matrix4();
  const rot = new THREE.Matrix4().makeRotationX(tilt);
  const local = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const place = (out: THREE.Matrix4, x: number, y: number, z: number, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number) => {
    // Box im geneigten Panel-Koordinatensystem (lx, ly, lz) → Welt.
    local.makeTranslation(x, y, z).multiply(rot);
    boxMatrix(tmp, lx, ly, lz, sx, sy, sz);
    return out.multiplyMatrices(local, tmp);
  };
  const glint: number[] = []; // Diagonal-Position je Panel für den Lichtreflex
  let i = 0;
  for (let rI = 0; rI < rows; rI++) {
    const z = -D / 2 + (rI + 0.5) * (D / rows) + 0.02;
    const y = 0.16;
    for (let p = 0; p < perRow; p++) {
      const x = -tableW / 2 + (p + 0.5) * (tableW / perRow);
      panels.setMatrixAt(i, place(m, x, y, z, 0, 0.012, 0, pw, 0.014, pd));
      panels.setColorAt(i, new THREE.Color(1, 1, 1));
      glint.push((x + W / 2) / W + (rI / rows) * 0.5);
      i++;
      // Zellenlinien quer und längs
      for (let k = 1; k < 3; k++) lines.push(place(new THREE.Matrix4(), x, y, z, -pw / 2 + (k * pw) / 3, 0.02, 0, 0.006, 0.004, pd));
      lines.push(place(new THREE.Matrix4(), x, y, z, 0, 0.02, 0, pw, 0.004, 0.006));
      frames.push(place(new THREE.Matrix4(), x, y, z, 0, 0, 0, pw + 0.02, 0.012, pd + 0.02));
    }
    // Stützen: vorne kurz, hinten lang (Panel kippt nach Süden).
    const dz = Math.cos(tilt) * pd * 0.4;
    const dy = Math.sin(tilt) * pd * 0.4;
    for (let p = 0; p <= perRow; p++) {
      const x = -tableW / 2 + p * (tableW / perRow);
      posts.bar(x, 0, z + dz, x, y - dy, z + dz, 0.02).bar(x, 0, z - dz, x, y + dy, z - dz, 0.02);
    }
    posts.bar(-tableW / 2, y - 0.02, z, tableW / 2, y - 0.02, z, 0.02);
  }
  panels.computeBoundingSphere();
  g.add(panels, frames.build(mat(0xc9cdd2, { metalness: 0.5, roughness: 0.4 })), lines.build(mat(0x8fa8cf)), posts.build(mat(PALETTE.steel)));

  // Wechselrichter-Häuschen mit kleiner grüner LED.
  g.add(box(0.22, 0.14, 0.14, mat(0xd9d2c7), W * 0.38, 0, -D * 0.38));
  g.add(box(0.03, 0.03, 0.01, new THREE.MeshBasicMaterial({ color: 0x5dff8f }), W * 0.33, 0.09, -D * 0.38 + 0.075));

  // Lichtreflex: alle ~7 s läuft ein heller Streifen diagonal über die Panels.
  const arr = panels.instanceColor!.array as Float32Array;
  return {
    object: g,
    update(time) {
      const cycle = (time % 7) / 7; // 0..1
      const front = cycle * 2.2 - 0.4;
      for (let k = 0; k < n; k++) {
        const d = Math.abs(glint[k] - front);
        const v = 1 + Math.max(0, 1 - d * 6) * 1.6 + Math.sin(time * 0.7 + k) * 0.04;
        arr[k * 3] = v;
        arr[k * 3 + 1] = v;
        arr[k * 3 + 2] = v;
      }
      panels.instanceColor!.needsUpdate = true;
    },
  };
};
