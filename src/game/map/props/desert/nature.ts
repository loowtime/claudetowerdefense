// Natur in der Wüste: Tafelberg (Mesa, 2×2) aus roten Gesteinsschichten und Saguaro-Kaktus.
// Form per Seed aus der Tile-Position: jede Mesa und jeder Kaktus sieht etwas anders aus.
import * as THREE from 'three';
import { mat, type PropBuilder } from '../common';
import { rng } from './util';

// ---------- Mesa ----------

const STRATA = [0xa9532f, 0xc06a3e, 0x9a4a2c, 0xb85f38];
const MESA_TOP = 0xd08b5b;

/** Schräger 8-Eck-Block, Ränder unregelmäßig (gleiche Ecke = gleicher Versatz, keine Risse). */
function rockLayer(rTop: number, rBot: number, h: number, rand: () => number) {
  const seg = 8;
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1);
  const jitter: number[] = [];
  for (let i = 0; i <= seg; i++) jitter.push(0.82 + rand() * 0.3);
  jitter[seg] = jitter[0];
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    if (Math.abs(x) < 1e-5 && Math.abs(z) < 1e-5) continue; // Deckel-Mitte
    let a = Math.atan2(x, z);
    if (a < 0) a += Math.PI * 2;
    const k = jitter[Math.round((a / (Math.PI * 2)) * seg) % seg];
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  geo.translate(0, h / 2, 0);
  return geo;
}

const ROCK_GEO = new THREE.IcosahedronGeometry(1, 0);

export const mesa: PropBuilder = (ctx) => {
  const g = new THREE.Group();
  const rand = rng(ctx.c * 97 + ctx.r * 13 + 1);
  const R = Math.min(ctx.w, ctx.h) * 0.46; // Radius am Fuß
  const sx = ctx.w >= ctx.h ? 1 : 0.85;
  const sz = ctx.h >= ctx.w ? 1 : 0.85;
  const layers = 3 + (rand() > 0.5 ? 1 : 0);
  const total = 0.72 + rand() * 0.22;
  let y = -0.04;
  let r = R;
  let ox = 0;
  let oz = 0;
  for (let i = 0; i < layers; i++) {
    const h = (total / layers) * (0.8 + rand() * 0.4);
    const top = r * (0.9 - rand() * 0.06);
    const geo = rockLayer(top, r, h, rand);
    const m = new THREE.Mesh(geo, mat(STRATA[(i + ctx.c) % STRATA.length], { roughness: 0.95 }));
    m.position.set(ox, y, oz);
    m.scale.set(sx, 1, sz);
    m.rotation.y = rand() * Math.PI;
    g.add(m);
    y += h;
    r = top * (0.97 - rand() * 0.04);
    ox += (rand() - 0.5) * 0.06;
    oz += (rand() - 0.5) * 0.06;
  }
  // Heller, flacher Deckel.
  const cap = new THREE.Mesh(rockLayer(r * 0.97, r, 0.05, rand), mat(MESA_TOP, { roughness: 0.95 }));
  cap.position.set(ox, y - 0.005, oz);
  cap.scale.set(sx, 1, sz);
  g.add(cap);

  // Geröll am Fuß und ein kleiner Felsturm daneben.
  const rocks = new THREE.InstancedMesh(ROCK_GEO, mat(0xa45a36, { roughness: 0.95 }), 10);
  const o = new THREE.Object3D();
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2;
    const d = R * (0.95 + rand() * 0.15);
    const s = 0.04 + rand() * 0.06;
    o.position.set(Math.sin(a) * d * sx, s * 0.4, Math.cos(a) * d * sz);
    o.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    o.scale.set(s * 1.2, s, s);
    o.updateMatrix();
    rocks.setMatrixAt(i, o.matrix);
  }
  const sa = rand() * Math.PI * 2;
  o.position.set(Math.sin(sa) * R * 1.0 * sx, 0.12, Math.cos(sa) * R * 1.0 * sz);
  o.rotation.set(0, rand() * 3, 0);
  o.scale.set(0.07, 0.2, 0.07);
  o.updateMatrix();
  rocks.setMatrixAt(9, o.matrix);
  rocks.computeBoundingSphere();
  g.add(rocks);
  return { object: g };
};

// ---------- Kaktus (Saguaro) ----------

const TRUNK_GEO = new THREE.CylinderGeometry(1, 1, 1, 7).translate(0, 0.5, 0);
const TIP_GEO = new THREE.SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
const ELBOW_GEO = new THREE.SphereGeometry(1, 7, 4);
const CACTUS_COLORS = [0x5e8f45, 0x6b9a4c, 0x557f3e];

export const cactus: PropBuilder = (ctx) => {
  const g = new THREE.Group();
  const rand = rng(ctx.c * 53 + ctx.r * 29 + 7);
  const green = mat(CACTUS_COLORS[Math.floor(rand() * CACTUS_COLORS.length)], { roughness: 0.8 });
  const s = 0.85 + rand() * 0.35;
  const rT = 0.065;
  const hT = 0.55 * s;

  const part = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    const m = new THREE.Mesh(geo, green);
    m.position.set(x, y, z);
    m.scale.set(rx, ry, rz);
    g.add(m);
    return m;
  };
  part(TRUNK_GEO, 0, -0.02, 0, rT, hT, rT);
  part(TIP_GEO, 0, hT - 0.02, 0, rT, rT * 1.1, rT);

  // Ein bis zwei Arme: kurz waagrecht raus, dann nach oben.
  const arms = rand() > 0.3 ? 2 : 1;
  for (let a = 0; a < arms; a++) {
    const side = a === 0 ? 1 : -1;
    const ra = rT * 0.75;
    const ay = hT * (0.35 + rand() * 0.25);
    const out = 0.09 + rand() * 0.03;
    const up = hT * (0.25 + rand() * 0.25);
    const arm = new THREE.Group();
    arm.rotation.y = (rand() - 0.5) * 0.8;
    g.add(arm);
    const add = (geo: THREE.BufferGeometry, x: number, y: number, sx: number, sy: number, sz: number, rotZ = 0) => {
      const m = new THREE.Mesh(geo, green);
      m.position.set(x * side, y, 0);
      m.scale.set(sx, sy, sz);
      m.rotation.z = rotZ * side;
      arm.add(m);
    };
    add(TRUNK_GEO, 0, ay, ra, out, ra, -Math.PI / 2);
    add(ELBOW_GEO, out, ay, ra, ra, ra);
    add(TRUNK_GEO, out, ay, ra, up, ra);
    add(TIP_GEO, out, ay + up, ra, ra * 1.1, ra);
  }
  // Manchmal eine Blüte oben drauf.
  if (rand() > 0.55) {
    const f = new THREE.Mesh(ELBOW_GEO, mat(0xf2c75c, { emissive: 0x3a2a00 }));
    f.position.set(0, hT + rT * 0.9, 0);
    f.scale.setScalar(0.028);
    g.add(f);
  }
  // Steinchen am Fuß.
  const pebbles = new THREE.InstancedMesh(ROCK_GEO, mat(0x9c8670, { roughness: 0.95 }), 3);
  const o = new THREE.Object3D();
  for (let i = 0; i < 3; i++) {
    const a = rand() * Math.PI * 2;
    const d = 0.14 + rand() * 0.16;
    const ps = 0.025 + rand() * 0.03;
    o.position.set(Math.sin(a) * d, ps * 0.3, Math.cos(a) * d);
    o.rotation.set(rand() * 3, rand() * 3, 0);
    o.scale.set(ps * 1.3, ps, ps);
    o.updateMatrix();
    pebbles.setMatrixAt(i, o.matrix);
  }
  pebbles.computeBoundingSphere();
  g.add(pebbles);
  g.rotation.y = rand() * Math.PI * 2; // wird von mapScene mit rot überschrieben – deshalb inneres Objekt drehen
  const outer = new THREE.Group();
  outer.add(g);
  return { object: outer };
};
