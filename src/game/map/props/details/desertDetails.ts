// Wüsten-Details: Ölpumpen mit Zaun, rollende Steppenläufer, Straßenschild "Stargate 5 mi",
// Strommasten mit Leitungen (vom Solarfeld zu den Rechenzentren) und Windräder.
import * as THREE from 'three';
import { mat, PALETTE, type PropBuilder } from '../common';
import { Batch, GEO, labelMaterial, Movers, PLANE, rand, seedOf } from './kit';

const IRON = 0x3a3a40;
const WOOD = 0x8a6a52;

/** Zaun um die Grundfläche (Pfosten + zwei Latten), mit Tor auf der Südseite. */
function fence(b: Batch, w: number, h: number, inset = 0.08) {
  const x0 = -w / 2 + inset;
  const x1 = w / 2 - inset;
  const z0 = -h / 2 + inset;
  const z1 = h / 2 - inset;
  const side = (ax: number, az: number, bx: number, bz: number, gate: boolean) => {
    const len = Math.hypot(bx - ax, bz - az);
    const ry = Math.atan2(bx - ax, bz - az);
    const n = Math.max(2, Math.round(len / 0.2));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (gate && Math.abs(k - 0.5) < 0.12) continue;
      b.box(WOOD, ax + (bx - ax) * k, 0, az + (bz - az) * k, 0.025, 0.1, 0.025);
    }
    const seg = gate ? [[0, 0.4], [0.6, 1]] : [[0, 1]];
    for (const [s, e] of seg) {
      const mx = ax + (bx - ax) * (s + e) * 0.5;
      const mz = az + (bz - az) * (s + e) * 0.5;
      for (const y of [0.04, 0.08]) b.box(WOOD, mx, y, mz, 0.012, 0.012, len * (e - s), ry);
    }
  };
  side(x0, z0, x1, z0, false);
  side(x1, z0, x1, z1, false);
  side(x0, z1, x1, z1, true);
  side(x0, z0, x0, z1, false);
}

/** Gittermast mit Querträger, Höhe ~1.1. Gibt die Aufhängepunkte der Leitungen zurück. */
function pylon(b: Batch) {
  const H = 1.05;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(GEO.box, PALETTE.steel, sx * 0.09, 0, sz * 0.09, 0.022, H, 0.022, 0, 'metal', -sz * 0.08, sx * 0.08);
  for (const y of [0.25, 0.5, 0.75]) {
    const s = 0.2 - y * 0.15;
    b.box(PALETTE.steel, 0, y, -s / 2, s, 0.012, 0.012, 0, 'metal');
    b.box(PALETTE.steel, 0, y, s / 2, s, 0.012, 0.012, 0, 'metal');
    b.box(PALETTE.steel, -s / 2, y, 0, 0.012, 0.012, s, 0, 'metal');
    b.box(PALETTE.steel, s / 2, y, 0, 0.012, 0.012, s, 0, 'metal');
  }
  b.box(PALETTE.steel, 0, H - 0.12, 0, 0.62, 0.03, 0.03, 0, 'metal'); // Querträger
  b.box(PALETTE.steel, 0, H - 0.02, 0, 0.3, 0.025, 0.025, 0, 'metal');
  const hooks: [number, number, number][] = [
    [-0.29, H - 0.2, 0],
    [0.29, H - 0.2, 0],
    [-0.13, H - 0.1, 0],
    [0.13, H - 0.1, 0],
  ];
  for (const [x, y] of hooks) b.add(GEO.cyl, 0x6e8f8a, x, y, 0, 0.025, 0.08, 0.025);
  b.box(PALETTE.stone, 0, 0, 0, 0.26, 0.03, 0.26); // Fundament
  return hooks;
}

const WIRE = new THREE.LineBasicMaterial({ color: 0x2a2320 });

/** Durchhängende Leitungen von jedem Haken in Richtung +z über `len` Einheiten. */
function wires(group: THREE.Group, hooks: [number, number, number][], len: number) {
  const pts: number[] = [];
  const N = 10;
  for (const [x, y] of hooks) {
    for (let i = 0; i < N; i++) {
      for (const k of [i / N, (i + 1) / N]) pts.push(x, y - 0.18 * 4 * k * (1 - k), len * k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.LineSegments(g, WIRE));
}

export const DESERT_DETAILS: Record<string, PropBuilder> = {
  // Ölpumpen ("Pferdekopf") nicken im Takt, Zaun drumherum, kleiner Tank.
  pumpJack: (ctx) => {
    const b = new Batch();
    fence(b, ctx.w, ctx.h);
    const group = new THREE.Group();
    const beams: { beam: THREE.Group; crank: THREE.Group; ph: number }[] = [];
    const n = ctx.w * ctx.h;
    for (let i = 0; i < n; i++) {
      const x = -ctx.w / 2 + (i % ctx.w) + 0.5;
      const z = -ctx.h / 2 + Math.floor(i / ctx.w) + 0.5;
      b.box(PALETTE.stone, x, 0, z, 0.5, 0.03, 0.18);
      // A-Bock
      for (const s of [-1, 1]) {
        b.add(GEO.box, IRON, x - 0.07, 0.03, z + s * 0.05, 0.025, 0.3, 0.025, 0, 'base', 0, -0.25);
        b.add(GEO.box, IRON, x + 0.07, 0.03, z + s * 0.05, 0.025, 0.3, 0.025, 0, 'base', 0, 0.25);
      }
      b.box(0x5d5a66, x + 0.18, 0.03, z, 0.12, 0.08, 0.12); // Motor
      b.add(GEO.cyl, 0x2b2b2b, x - 0.2, 0, z, 0.025, 0.12, 0.025); // Bohrloch
      // Balken mit Pferdekopf, Drehpunkt oben auf dem Bock
      const beam = new THREE.Group();
      beam.position.set(x, 0.32, z);
      const bb = new Batch();
      bb.box(PALETTE.opus, 0, -0.02, 0, 0.44, 0.04, 0.04);
      bb.add(GEO.box, PALETTE.sonnet, -0.23, -0.11, 0, 0.06, 0.15, 0.05, 0, 'base', 0, 0.15); // Pferdekopf
      bb.box(IRON, 0.2, -0.08, 0, 0.02, 0.08, 0.06);
      bb.build(beam);
      const crank = new THREE.Group();
      crank.position.set(x + 0.18, 0.13, z);
      new Batch().box(IRON, 0, -0.1, 0.08, 0.1, 0.13, 0.03).box(IRON, 0, -0.1, -0.08, 0.1, 0.13, 0.03).build(crank);
      group.add(beam, crank);
      beams.push({ beam, crank, ph: i * 1.7 });
    }
    // Öltank in der Ecke
    b.add(GEO.cyl, PALETTE.cream, ctx.w / 2 - 0.2, 0, -ctx.h / 2 + 0.2, 0.18, 0.2, 0.18);
    b.add(GEO.cyl, PALETTE.sonnet, ctx.w / 2 - 0.2, 0.2, -ctx.h / 2 + 0.2, 0.19, 0.02, 0.19);
    b.build(group);
    return {
      object: group,
      update(t) {
        for (const p of beams) {
          p.beam.rotation.z = Math.sin(t * 1.6 + p.ph) * 0.3;
          p.crank.rotation.z = t * 1.6 + p.ph;
        }
      },
    };
  },

  // Steppenläufer, vom Wind von West nach Ost über das Tile (und etwas darüber hinaus) gerollt.
  tumbleweeds: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 41);
    const n = 3;
    const m = new Movers(n, [
      { geo: GEO.ico, color: 0xc4a46c, at: [0, -0.5, 0], size: [1, 1, 1] },
      { geo: GEO.ico, color: 0x8a6d44, at: [0, -0.48, 0], size: [1.15, 0.95, 1.1] },
    ]);
    const span = ctx.w + 0.4;
    const w = Array.from({ length: n }, (_, i) => ({ ph: i / n + rnd() * 0.1, z: (rnd() - 0.5) * (ctx.h - 0.2), s: 0.17 + rnd() * 0.06, sp: 0.09 + rnd() * 0.04 }));
    return {
      object: m.group,
      update(t) {
        w.forEach((p, i) => {
          const k = (t * p.sp + p.ph) % 1;
          const x = -span / 2 + k * span;
          const hop = Math.abs(Math.sin(t * 4 + i * 2)) * 0.08;
          const fade = Math.min(1, k * 8, (1 - k) * 8);
          m.place(i, x, p.s * 0.5 + hop, p.z + Math.sin(t + i) * 0.1, 0, 0, -x / p.s, p.s * Math.max(0.01, fade));
        });
        m.commit();
      },
    };
  },

  // Grünes Autobahnschild "STARGATE 5 mi", zur Kamera gedreht.
  roadSign: () => {
    const b = new Batch();
    for (const x of [-0.3, 0.3]) b.box(PALETTE.steel, x, 0, 0, 0.035, 0.8, 0.035, 0, 'metal');
    b.box(0x1f5a36, 0, 0.42, 0.028, 0.9, 0.42, 0.02);
    b.add(GEO.cone, 0x4e7a3a, 0.36, 0, 0.18, 0.08, 0.22, 0.08); // Kaktus daneben
    b.add(GEO.cone, 0x4e7a3a, -0.33, 0, 0.22, 0.05, 0.14, 0.05);
    b.add(GEO.ico, 0x9c7b55, -0.15, 0, 0.25, 0.08, 0.05, 0.06); // Stein
    const group = b.build();
    const face = new THREE.Mesh(PLANE, labelMaterial(['STARGATE', '5 mi'], { bg: '#1F6B3E', fg: '#F3ECE2', border: '#F3ECE2', w: 256, h: 120, glow: 0.35 }));
    face.scale.set(0.88, 0.4, 1);
    face.position.set(0, 0.63, 0.04);
    group.add(face);
    return { object: group };
  },

  // Strommast mit Leitungen zum nächsten Mast, 2 Tiles weiter in Drehrichtung (rot 0 = Süden, 3 = Westen).
  pylon: () => {
    const b = new Batch();
    const hooks = pylon(b);
    const group = b.build();
    wires(group, hooks, 2);
    return { object: group };
  },

  // Letzter Mast vor dem Rechenzentrum: Umspannwerk mit Trafo, keine weiterführenden Leitungen.
  pylonEnd: () => {
    const b = new Batch();
    pylon(b);
    b.box(0x5d5a66, 0.28, 0, 0.28, 0.16, 0.14, 0.12);
    b.box(PALETTE.haiku, 0.28, 0.06, 0.341, 0.03, 0.03, 0.005, 0, 'glow');
    for (let i = 0; i < 3; i++) b.add(GEO.cyl, 0x6e8f8a, 0.22 + i * 0.06, 0.14, 0.28, 0.02, 0.06, 0.02);
    const group = b.build();
    return { object: group };
  },

  // Windräder (eins pro Tile, bei Platz zwei), Rotor zeigt zur Kamera und dreht sich.
  windTurbines: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 51);
    const b = new Batch();
    const group = new THREE.Group();
    const rotors: { g: THREE.Group; sp: number }[] = [];
    const bladeMat = mat(PALETTE.cream);
    const blade = new THREE.BoxGeometry(0.045, 0.52, 0.014).translate(0, 0.26, 0);
    for (let tc = 0; tc < ctx.w; tc++) {
      for (let tr = 0; tr < ctx.h; tr++) {
        const x = -ctx.w / 2 + tc + 0.5 + (rnd() - 0.5) * 0.2;
        const z = -ctx.h / 2 + tr + 0.5 + (rnd() - 0.5) * 0.2;
        const H = 1.5 + rnd() * 0.25;
        b.add(GEO.cyl, PALETTE.cream, x, 0, z, 0.06, H, 0.06);
        b.box(PALETTE.stone, x, 0, z, 0.16, 0.03, 0.16);
        b.box(PALETTE.cream, x, H - 0.03, z - 0.03, 0.08, 0.07, 0.18);
        b.box(PALETTE.sonnet, x, H + 0.0, z - 0.11, 0.082, 0.02, 0.02, 0, 'base'); // Akzentstreifen
        const rotor = new THREE.Group();
        rotor.position.set(x, H + 0.005, z + 0.07);
        const hub = new THREE.Mesh(GEO.ico, bladeMat);
        hub.scale.setScalar(0.06);
        hub.position.y = -0.03;
        rotor.add(hub);
        for (let i = 0; i < 3; i++) {
          const bm = new THREE.Mesh(blade, bladeMat);
          bm.rotation.z = (i / 3) * Math.PI * 2;
          rotor.add(bm);
        }
        group.add(rotor);
        rotors.push({ g: rotor, sp: 1.2 + rnd() * 0.5 });
      }
    }
    b.build(group);
    return { object: group, update: (t) => rotors.forEach((r) => void (r.g.rotation.z = -t * r.sp)) };
  },
};

