// Stadt-Details: Mini-Dörfer, Autos auf einer Ringstraße, Claude-Café, Foodtruck, Billboard "AGI soon™".
import * as THREE from 'three';
import { PALETTE, type PropBuilder } from '../common';
import { Batch, GEO, labelMaterial, Movers, PLANE, rand, seedOf } from './kit';

const WALLS = [0xf3ece2, 0xe8d7c0, 0xcfe0d6, 0xf0d6c8, 0xd9cfe8];
const ROOFS = [PALETTE.sonnet, 0xb5643c, 0x5d5a66, 0x8a4a3a, PALETTE.opus];
const CLOTHES = [PALETTE.sonnet, PALETTE.haiku, PALETTE.fable, PALETTE.opus, 0x3f6fa0, 0x4a3c34];
const SKIN = [0xe8c4a0, 0xc99a74, 0x8d5f43, 0xf0d2b6];
const CARS = [PALETTE.sonnet, PALETTE.opus, PALETTE.haiku, PALETTE.fable, PALETTE.cream, 0x3f6fa0, 0xc0392b];
const ASPHALT = 0x3b3633;
const LEAF = [0x4e7a3a, 0x5f8a45, 0x3f6a34];

/** Kleiner Baum (Stamm + Krone). */
function tree(b: Batch, x: number, z: number, s: number, col: number) {
  b.add(GEO.cyl, 0x4a3c34, x, 0, z, 0.025 * s, 0.08 * s, 0.025 * s);
  b.add(GEO.cone, col, x, 0.05 * s, z, 0.12 * s, 0.2 * s, 0.12 * s);
}

/** Sitzende/stehende Person. */
function person(b: Batch, x: number, y: number, z: number, cloth: number, skin: number, h = 0.1) {
  b.add(GEO.cyl, cloth, x, y, z, 0.045, h, 0.045);
  b.add(GEO.ico, skin, x, y + h, z, 0.045, 0.045, 0.045);
}

/** Rauch-/Dampfwölkchen, die aus Punkten aufsteigen und verblassen. */
function puffs(points: [number, number, number][], color: number, per = 3, rise = 0.35, size = 0.07, speed = 0.4) {
  const m = new Movers(points.length * per, [{ geo: GEO.ico, color, size: [1, 1, 1] }]);
  return {
    group: m.group,
    update(t: number) {
      points.forEach(([x, y, z], p) => {
        for (let j = 0; j < per; j++) {
          const k = (t * speed + j / per + p * 0.37) % 1;
          const s = (0.3 + k) * size * Math.min(1, (1 - k) * 3);
          m.place(p * per + j, x + Math.sin(k * 5 + p) * 0.03, y + k * rise, z, k * 3, 0, 0, Math.max(0.001, s));
        }
      });
      m.commit();
    },
  };
}

/** Punkt auf einem Rechteck mit runden Ecken (Halbachsen a, b, Eckradius r), Strecke s ab oben links. */
function roundRect(a: number, b: number, r: number, s: number, out: { x: number; z: number; ry: number }) {
  const sx = 2 * (a - r);
  const sz = 2 * (b - r);
  const q = (Math.PI / 2) * r;
  const L = 2 * sx + 2 * sz + 4 * q;
  s = ((s % L) + L) % L;
  const arc = (cx: number, cz: number, th0: number, d: number) => {
    const th = th0 + d / r;
    out.x = cx + Math.cos(th) * r;
    out.z = cz + Math.sin(th) * r;
    out.ry = Math.atan2(-Math.sin(th), Math.cos(th));
  };
  const line = (x: number, z: number, dx: number, dz: number, d: number) => {
    out.x = x + dx * d;
    out.z = z + dz * d;
    out.ry = Math.atan2(dx, dz);
  };
  if (s < sx) return line(-a + r, -b, 1, 0, s);
  s -= sx;
  if (s < q) return arc(a - r, -b + r, -Math.PI / 2, s);
  s -= q;
  if (s < sz) return line(a, -b + r, 0, 1, s);
  s -= sz;
  if (s < q) return arc(a - r, b - r, 0, s);
  s -= q;
  if (s < sx) return line(a - r, b, -1, 0, s);
  s -= sx;
  if (s < q) return arc(-a + r, b - r, Math.PI / 2, s);
  s -= q;
  if (s < sz) return line(-a, b - r, 0, -1, s);
  s -= sz;
  return arc(-a + r, -b + r, Math.PI, s);
}
const roundRectLength = (a: number, b: number, r: number) => 4 * (a - r) + 4 * (b - r) + 2 * Math.PI * r;

export const TOWN_DETAILS: Record<string, PropBuilder> = {
  // Mini-Dorf: pro Tile eine Gasse mit 4–6 Häuschen, Bäume, warmes Licht in den Fenstern, Rauch aus Kaminen.
  village: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 21);
    const b = new Batch();
    const chimneys: [number, number, number][] = [];
    let churchDone = ctx.w * ctx.h < 2;
    for (let tr = 0; tr < ctx.h; tr++) {
      const zc = -ctx.h / 2 + tr + 0.5;
      // Gasse schlängelt sich leicht durchs Dorf.
      const wob = rnd() * 6;
      const lane = (x: number) => zc + Math.sin(x * 2.4 + wob) * 0.05;
      for (let x = -ctx.w / 2 + 0.05; x < ctx.w / 2 - 0.05; x += 0.08) {
        const ry = Math.atan2(0.08, lane(x + 0.04) - lane(x - 0.04));
        b.box(PALETTE.path, x + 0.04, 0, lane(x + 0.04), 0.11, 0.012, 0.1, ry);
      }
      for (let tc = 0; tc < ctx.w; tc++) {
        const xc = -ctx.w / 2 + tc + 0.5;
        for (const side of [-1, 1]) {
          const slots = rnd() < 0.5 ? [-0.3, 0.02, 0.3] : [-0.22, 0.2];
          for (const dx of slots) {
            const x = xc + dx + (rnd() - 0.5) * 0.06;
            const z = lane(x) + side * (0.24 + rnd() * 0.06);
            if (!churchDone && side === -1) {
              // Kirche mit Turm in größeren Dörfern
              churchDone = true;
              b.box(PALETTE.cream, x, 0, z, 0.3, 0.16, 0.2);
              b.add(GEO.roof, 0x5d5a66, x, 0.16, z, 0.32, 0.16, 0.22);
              b.box(PALETTE.cream, x + 0.1, 0, z, 0.09, 0.32, 0.09);
              b.add(GEO.cone, 0x5d5a66, x + 0.1, 0.32, z, 0.11, 0.18, 0.11);
              b.box(0xffd9a0, x - 0.04, 0.05, z + 0.101, 0.05, 0.06, 0.01, 0, 'glow');
              continue;
            }
            if (rnd() < 0.18) {
              tree(b, x, z, 0.9 + rnd() * 0.5, LEAF[Math.floor(rnd() * 3)]);
              continue;
            }
            const w = 0.15 + rnd() * 0.07;
            const d = 0.14 + rnd() * 0.04;
            const h = rnd() < 0.25 ? 0.2 : 0.1 + rnd() * 0.05; // ab und zu zweistöckig
            const ry = (side === -1 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5; // Front grob zur Gasse
            const cos = Math.cos(ry);
            const sin = Math.sin(ry);
            const at = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
            if (rnd() < 0.5) {
              const [gx, gz] = at(0, -0.04);
              b.box(0x5f7a45, gx, 0, gz, w + 0.08, 0.008, d + 0.1, ry); // Garten
            }
            b.box(WALLS[Math.floor(rnd() * WALLS.length)], x, 0, z, w, h, d, ry);
            b.add(GEO.roof, ROOFS[Math.floor(rnd() * ROOFS.length)], x, h, z, w + 0.03, 0.15, d + 0.03, ry);
            const [dx1, dz1] = at(-w * 0.2, d / 2 + 0.003);
            b.box(0x4a3c34, dx1, 0, dz1, 0.035, 0.06, 0.008, ry); // Tür
            const [wx, wz] = at(w * 0.18, d / 2 + 0.003);
            b.box(0xffd59a, wx, h * 0.45, wz, 0.04, 0.035, 0.008, ry, 'glow'); // Fenster
            if (rnd() < 0.5) {
              const [bx, bz] = at(w / 2 + 0.04, 0.02);
              b.add(GEO.ico, LEAF[Math.floor(rnd() * 3)], bx, 0, bz, 0.06, 0.05, 0.06); // Busch
            }
            if (rnd() < 0.35) {
              const [cx, cz] = at(w * 0.25, 0);
              b.box(0x6b5446, cx, h, cz, 0.03, 0.12, 0.03);
              if (chimneys.length < 3) chimneys.push([cx, h + 0.13, cz]);
            }
          }
        }
        // Gartenzaun-Stück und Laterne an der Gasse
        for (let i = 0; i < 4; i++) b.box(PALETTE.cream, xc - 0.42 + i * 0.05, 0, zc + 0.43, 0.012, 0.05, 0.012);
        b.box(PALETTE.cream, xc - 0.345, 0.03, zc + 0.43, 0.17, 0.01, 0.01);
        b.box(0x3a3a40, xc + 0.15, 0, zc + 0.07, 0.012, 0.15, 0.012);
        b.box(0xffe2b0, xc + 0.15, 0.15, zc + 0.07, 0.03, 0.03, 0.03, 0, 'glow');
      }
    }
    const group = b.build();
    const smoke = puffs(chimneys, 0xcfc8c0, 3, 0.3, 0.06, 0.3);
    group.add(smoke.group);
    return { object: group, update: smoke.update };
  },

  // Ringstraße mit kleinen Autos in beide Richtungen, in der Mitte ein Diner mit Parkplatz und Bäumen.
  carLoop: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 31);
    const b = new Batch();
    const inset = 0.22;
    const A = ctx.w / 2 - inset;
    const B = ctx.h / 2 - inset;
    const R = Math.min(0.28, A, B);
    const L = roundRectLength(A, B, R);
    const p = { x: 0, z: 0, ry: 0 };
    // Straße aus kurzen Stücken entlang der Bahn (statisch, ein Draw-Call).
    const pieces = Math.ceil(L / 0.1);
    for (let i = 0; i < pieces; i++) {
      roundRect(A, B, R, (i / pieces) * L, p);
      b.box(ASPHALT, p.x, 0, p.z, 0.22, 0.014, 0.115, p.ry);
      if (i % 2 === 0) b.box(PALETTE.cream, p.x, 0.014, p.z, 0.008, 0.003, 0.05, p.ry);
    }
    // Innenfläche: Diner, Parkplatz, Bäume
    const innerW = 2 * A - 0.3;
    const innerH = 2 * B - 0.3;
    if (innerW > 0.5 && innerH > 0.3) {
      b.box(0x55504c, 0.1, 0, 0.02, innerW * 0.5, 0.008, innerH * 0.6);
      for (let i = 0; i < 4; i++) b.box(CARS[Math.floor(rnd() * CARS.length)], -0.05 + i * 0.09, 0.008, 0.1, 0.055, 0.04, 0.09);
      const dx = -innerW / 2 + 0.2;
      b.box(PALETTE.cream, dx, 0, -0.02, 0.3, 0.13, 0.2);
      b.box(PALETTE.sonnet, dx, 0.13, -0.02, 0.32, 0.03, 0.22);
      b.box(0xffd59a, dx, 0.04, 0.081, 0.24, 0.05, 0.01, 0, 'glow');
      b.box(0x3a3a40, dx + 0.17, 0, 0.1, 0.015, 0.22, 0.015);
      b.box(PALETTE.opus, dx + 0.17, 0.22, 0.1, 0.12, 0.06, 0.02, 0, 'glow');
    }
    for (let i = 0; i < 5; i++) tree(b, (rnd() - 0.5) * innerW, (rnd() < 0.5 ? -1 : 1) * innerH * 0.42, 0.8 + rnd() * 0.4, LEAF[i % 3]);
    const group = b.build();

    // Autos: vorwärts = +z (Fahrzeuglänge entlang z).
    const n = Math.max(3, Math.min(7, Math.round(L / 0.8)));
    const cars = new Movers(n, [
      { geo: GEO.box, color: (i) => CARS[i % CARS.length], at: [0, 0.015, 0], size: [0.07, 0.04, 0.14] },
      { geo: GEO.box, color: (i) => CARS[i % CARS.length], at: [0, 0.055, -0.01], size: [0.06, 0.03, 0.07] },
      { geo: GEO.box, color: 0x2e3440, at: [0, 0.056, 0.0], size: [0.062, 0.022, 0.05] }, // Scheiben
      { geo: GEO.box, color: 0xfff2c8, finish: 'glow', at: [0, 0.025, 0.071], size: [0.06, 0.012, 0.004] }, // Scheinwerfer
      { geo: GEO.box, color: 0xc0392b, at: [0, 0.03, -0.071], size: [0.06, 0.01, 0.004] }, // Rücklicht
    ]);
    const lane = 0.042;
    const st = Array.from({ length: n }, (_, i) => ({ off: (i / n) * L + rnd() * 0.2, sp: 0.32 + rnd() * 0.12, rev: i % 2 === 1 }));
    group.add(cars.group);
    return {
      object: group,
      update(t) {
        st.forEach((c, i) => {
          // Spur: Hin- und Gegenrichtung leicht versetzt.
          const s = c.rev ? -(t * c.sp) + c.off : t * c.sp + c.off;
          roundRect(A + (c.rev ? lane : -lane), B + (c.rev ? lane : -lane), R, s, p);
          cars.place(i, p.x, 0.014, p.z, c.rev ? p.ry + Math.PI : p.ry);
        });
        cars.commit();
      },
    };
  },

  // Kleines Claude-oranges Café mit Terrasse, Markise und dampfender Tasse auf dem Dach.
  coffeeShop: () => {
    const b = new Batch();
    const zB = -0.16;
    b.box(PALETTE.sonnet, 0, 0, zB, 0.46, 0.24, 0.3);
    b.box(PALETTE.cream, 0, 0.24, zB, 0.48, 0.025, 0.32);
    b.box(0xffd59a, -0.1, 0.03, zB + 0.151, 0.18, 0.12, 0.01, 0, 'glow'); // Schaufenster
    b.box(0x4a3c34, 0.12, 0, zB + 0.151, 0.07, 0.15, 0.01); // Tür
    // gestreifte Markise
    for (let i = 0; i < 6; i++) b.add(GEO.box, i % 2 ? PALETTE.cream : PALETTE.sonnet, -0.2 + i * 0.08, 0.19, zB + 0.2, 0.08, 0.01, 0.12, 0, 'base', 0.45, 0);
    // Tasse auf dem Dach
    b.add(GEO.cyl, PALETTE.cream, 0.1, 0.265, zB, 0.13, 0.12, 0.13);
    b.add(GEO.cyl, 0x4a2c1e, 0.1, 0.38, zB, 0.11, 0.008, 0.11);
    b.box(PALETTE.cream, 0.18, 0.3, zB, 0.04, 0.06, 0.02);
    b.box(PALETTE.cream, -0.12, 0.265, zB, 0.1, 0.012, 0.1); // Untertasse daneben
    // Terrasse
    const tables: [number, number, number][] = [[-0.25, 0.18, PALETTE.opus], [0.02, 0.26, PALETTE.haiku], [0.28, 0.15, PALETTE.fable]];
    tables.forEach(([x, z, col], i) => {
      b.add(GEO.cyl, PALETTE.cream, x, 0, z, 0.08, 0.06, 0.08);
      b.box(0x3a3a40, x, 0.06, z, 0.01, 0.12, 0.01);
      b.add(GEO.umbrella, col, x, 0.16, z, 0.2, 0.22, 0.2);
      person(b, x - 0.07, 0, z + 0.02, CLOTHES[i % CLOTHES.length], SKIN[i % 4], 0.08);
      if (i !== 1) person(b, x + 0.07, 0, z - 0.02, CLOTHES[(i + 2) % CLOTHES.length], SKIN[(i + 1) % 4], 0.08);
    });
    b.box(PALETTE.path, 0, 0, 0.18, 0.9, 0.008, 0.5); // Pflaster
    const group = b.build();
    // Schild über der Tür
    const sign = new THREE.Mesh(PLANE, labelMaterial(['CLAUDE CAFÉ'], { bg: '#F3ECE2', fg: '#D97757', w: 256, h: 64, glow: 0.4 }));
    sign.scale.set(0.36, 0.09, 1);
    sign.position.set(0, 0.29, zB + 0.162);
    group.add(sign);
    const steam = puffs([[0.1, 0.4, zB]], 0xf3ece2, 4, 0.3, 0.05, 0.5);
    group.add(steam.group);
    return { object: group, update: steam.update };
  },

  // Foodtruck mit Schlange davor, Grill dampft.
  foodTruck: () => {
    const b = new Batch();
    const z0 = -0.12;
    const body = PALETTE.cream;
    b.box(body, -0.05, 0.05, z0, 0.44, 0.2, 0.2);
    b.box(PALETTE.fable, -0.05, 0.08, z0 + 0.101, 0.44, 0.03, 0.002); // Streifen
    b.box(body, 0.23, 0.05, z0, 0.13, 0.14, 0.19); // Fahrerhaus
    b.box(0x2e3440, 0.29, 0.12, z0, 0.01, 0.06, 0.16); // Frontscheibe
    b.box(0xffd59a, -0.08, 0.13, z0 + 0.101, 0.24, 0.09, 0.005, 0, 'glow'); // Ausgabe
    b.add(GEO.box, PALETTE.sonnet, -0.08, 0.235, z0 + 0.14, 0.28, 0.01, 0.1, 0, 'base', 0.35, 0); // Klappe
    for (const x of [-0.2, 0.1, 0.24]) for (const z of [z0 - 0.09, z0 + 0.09]) b.add(GEO.cyl, 0x2b2b2b, x, 0.035, z, 0.07, 0.03, 0.07, 0, 'base', Math.PI / 2);
    b.box(0x3a3a40, -0.2, 0.25, z0, 0.05, 0.05, 0.05); // Abzug
    // Schlange
    for (let i = 0; i < 4; i++) person(b, -0.05 + i * 0.11, 0, 0.12 + (i % 2) * 0.03, CLOTHES[i % CLOTHES.length], SKIN[i % 4]);
    // Picknicktisch
    b.box(0x8a6a52, -0.3, 0.06, 0.26, 0.2, 0.015, 0.1);
    b.box(0x8a6a52, -0.3, 0, 0.26, 0.02, 0.06, 0.08);
    b.box(0x8a6a52, -0.3, 0.035, 0.19, 0.2, 0.01, 0.04);
    b.box(0x8a6a52, -0.3, 0.035, 0.33, 0.2, 0.01, 0.04);
    const group = b.build();
    const sign = new THREE.Mesh(PLANE, labelMaterial(['TOKEN TACOS'], { bg: '#B8A7FF', fg: '#241B17', w: 256, h: 64, glow: 0.3 }));
    sign.scale.set(0.3, 0.075, 1);
    sign.position.set(-0.08, 0.215, z0 + 0.103);
    group.add(sign);
    const smoke = puffs([[-0.2, 0.31, z0]], 0xd8d0c8, 3, 0.3, 0.06, 0.45);
    group.add(smoke.group);
    return { object: group, update: smoke.update };
  },

  // Plakatwand "AGI soon™" mit zwei Lampen, Vorderseite zur Kamera (+z).
  billboard: (ctx) => {
    const b = new Batch();
    const W = Math.min(1.6, ctx.w * 0.8);
    const H = W * 0.33;
    const y0 = 0.35;
    for (const x of [-W * 0.3, W * 0.3]) b.box(0x4a3c34, x, 0, -0.02, 0.05, y0 + H, 0.05);
    b.box(0x2b2420, 0, y0 - 0.02, -0.05, W + 0.06, H + 0.04, 0.04); // Rahmen/Rückseite
    b.box(0x4a3c34, 0, y0 - 0.06, 0.03, W, 0.02, 0.1); // Laufsteg
    for (const x of [-W * 0.3, W * 0.3]) {
      b.box(0x3a3a40, x, y0 + H + 0.02, 0.0, 0.015, 0.015, 0.12);
      b.box(0xfff2c8, x, y0 + H, 0.07, 0.06, 0.03, 0.03, 0, 'glow');
    }
    const group = b.build();
    const face = new THREE.Mesh(PLANE, labelMaterial(['AGI soon™'], { bg: '#F3ECE2', fg: '#241B17', border: '#D97757', w: 512, h: 170, glow: 0.45 }));
    face.scale.set(W, H, 1);
    face.position.set(0, y0 + H / 2, -0.028);
    group.add(face);
    return { object: group };
  },
};
