// Küste und Wasser: Surfer, Möwen, Pelikane, Pier mit Riesenrad, Strandleben.
import * as THREE from 'three';
import { mat, PALETTE, type PropBuilder } from '../common';
import { Batch, GEO, Movers, rand, seedOf } from './kit';

export const WATER_Y = -0.16; // Wasseroberfläche in mapScene.ts
const SKIN = [0xe8c4a0, 0xc99a74, 0x8d5f43, 0xf0d2b6];
const SWIM = [PALETTE.sonnet, PALETTE.haiku, PALETTE.fable, PALETTE.opus, 0x3f6fa0, 0xe9dcc8];
const WETSUIT = 0x23232a;

/** Vogelschwarm (Bauteile: Körper, Kopf/Schnabel, Flügel rechts, Flügel links). Vorwärts = +z. */
function birdMovers(count: number, body: number, wing: number, beak: number, size: number) {
  return new Movers(count, [
    { geo: GEO.ico, color: body, at: [0, -size * 0.25, 0], size: [size * 0.45, size * 0.4, size] },
    { geo: GEO.cone, color: beak, at: [0, 0, size * 0.5], size: [size * 0.12, size * 0.45, size * 0.12], rot: [Math.PI / 2, 0, 0] },
    { geo: GEO.wing, color: wing, size: [size * 1.4, 1, size * 0.55], animated: true },
    { geo: GEO.wing, color: wing, size: [size * 1.4, 1, size * 0.55], animated: true },
  ]);
}

function flap(m: Movers, i: number, angle: number, size: number) {
  m.setLocal(i, 2, size * 0.18, 0, 0, 0, 0, angle, size * 1.4, 1, size * 0.55);
  m.setLocal(i, 3, -size * 0.18, 0, 0, 0, Math.PI, angle, size * 1.4, 1, size * 0.55);
}

export const COAST_DETAILS: Record<string, PropBuilder> = {
  // Möwen kreisen in Schleifen über dem Wasser, schlagen mal mit den Flügeln, mal gleiten sie.
  seagulls: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r));
    const n = Math.min(8, 3 + ctx.w * ctx.h);
    const S = 0.13;
    const m = birdMovers(n, PALETTE.cream, 0xd9dde0, PALETTE.opus, S);
    const R = Math.max(0.45, Math.min(ctx.w, ctx.h) * 0.45);
    const birds = Array.from({ length: n }, () => ({
      r: R * (0.5 + rnd() * 0.5),
      y: 0.6 + rnd() * 0.5,
      sp: (0.5 + rnd() * 0.5) * (rnd() < 0.3 ? -1 : 1),
      ph: rnd() * Math.PI * 2,
      ox: (rnd() - 0.5) * Math.max(0, ctx.w - 2 * R),
      oz: (rnd() - 0.5) * Math.max(0, ctx.h - 2 * R),
      fl: rnd() * 10,
    }));
    return {
      object: m.group,
      update(t) {
        birds.forEach((b, i) => {
          const a = t * b.sp + b.ph;
          const x = b.ox + Math.cos(a) * b.r * 1.2;
          const z = b.oz + Math.sin(a) * b.r;
          const dir = Math.sign(b.sp);
          const ry = Math.atan2(-Math.sin(a) * dir * 1.2, Math.cos(a) * dir);
          m.place(i, x, b.y + Math.sin(t * 1.3 + b.ph) * 0.08, z, ry, 0, -0.35 * dir);
          // Abwechselnd flattern und gleiten.
          const gliding = Math.sin(t * 0.7 + b.fl) > 0.2;
          flap(m, i, gliding ? 0.12 : Math.sin(t * 11 + b.fl) * 0.6, S);
        });
        m.commit();
      },
    };
  },

  // Pelikane: kleine Formation gleitet tief über dem Wasser, einer schwimmt und taucht ab und zu.
  pelicans: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 3);
    const S = 0.2;
    const fly = 4;
    const m = birdMovers(fly + 1, 0x8f857a, 0x6e655c, PALETTE.opus, S);
    const span = Math.max(ctx.w, ctx.h) + 0.6;
    const alongX = ctx.w >= ctx.h;
    const lane = (rnd() - 0.5) * 0.4;
    const swim = { x: (rnd() - 0.5) * (ctx.w - 0.5), z: (rnd() - 0.5) * (ctx.h - 0.5) };
    return {
      object: m.group,
      update(t) {
        const head = ((t * 0.35) % 1) * span - span / 2;
        for (let i = 0; i < fly; i++) {
          // Formation in Reihe, wellenförmig auf und ab.
          const s = head - i * 0.32;
          const along = ((s + span * 1.5) % span) - span / 2;
          const edge = Math.min(1, (span / 2 - Math.abs(along)) / 0.35); // am Rand ein- und ausblenden
          const y = 0.35 + Math.sin(t * 1.6 - i * 0.7) * 0.06;
          const side = lane + (i % 2 ? 0.12 : -0.12) * Math.min(i, 1);
          if (alongX) m.place(i, along, y, side, Math.PI / 2, 0, 0, Math.max(0.01, edge));
          else m.place(i, side, y, along, 0, 0, 0, Math.max(0.01, edge));
          flap(m, i, Math.sin(t * 4 - i) > 0.6 ? Math.sin(t * 9 - i) * 0.4 : 0.05, S);
        }
        // Schwimmender Pelikan: dümpelt, taucht alle paar Sekunden kurz kopfüber.
        const dive = Math.max(0, Math.sin(t * 0.9) - 0.85) * 6;
        m.place(fly, swim.x, WATER_Y + 0.06 + Math.sin(t * 2) * 0.012 - dive * 0.06, swim.z, t * 0.2, dive * 1.2, 0);
        flap(m, fly, -0.15, S);
        m.commit();
      },
    };
  },

  // Surfer reiten auf Wellen Richtung Strand (Osten), andere warten paddelnd auf ihre Welle.
  surfers: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 5);
    const n = Math.min(6, 2 + ctx.w * ctx.h);
    const m = new Movers(n, [
      { geo: GEO.ico, color: (i) => [PALETTE.cream, PALETTE.opus, PALETTE.sonnet, PALETTE.haiku][i % 4], at: [0, 0, 0], size: [0.07, 0.025, 0.26] }, // Brett
      { geo: GEO.cyl, color: WETSUIT, at: [0, 0.02, 0], size: [0.05, 0.1, 0.05] }, // Körper
      { geo: GEO.ico, color: (i) => SKIN[i % 4], at: [0, 0.12, 0], size: [0.05, 0.05, 0.05] }, // Kopf
      { geo: GEO.box, color: 0xcfe8e4, at: [0, -0.02, -0.1], size: [0.12, 0.02, 0.07] }, // Schaum hinter dem Brett
    ]);
    const xMin = -ctx.w / 2 + 0.15;
    const xMax = ctx.w / 2 - 0.1;
    const s = Array.from({ length: n }, (_, i) => ({ z: (rnd() - 0.5) * (ctx.h - 0.4), ph: rnd(), sp: 0.12 + rnd() * 0.08, rides: i % 3 !== 2 }));
    // Wellenkämme, die mit den Surfern mitlaufen.
    const waves = new Movers(n, [{ geo: GEO.ico, color: 0x9fcfcf, size: [0.08, 0.025, 0.42] }]);
    m.group.add(waves.group);
    return {
      object: m.group,
      update(t) {
        s.forEach((p, i) => {
          if (p.rides) {
            const k = (t * p.sp + p.ph) % 1;
            const x = xMin + k * (xMax - xMin);
            const fade = Math.min(1, k * 6, (1 - k) * 6);
            const zig = Math.sin(t * 2 + i) * 0.12;
            // Brett zeigt nach Osten (+x), schwingt leicht hin und her.
            m.place(i, x, WATER_Y + 0.03, p.z + zig, Math.PI / 2 + Math.cos(t * 2 + i) * 0.35, 0, Math.sin(t * 3 + i) * 0.15, Math.max(0.01, fade));
            waves.place(i, x - 0.05, WATER_Y - 0.005, p.z, 0, 0, 0, Math.max(0.01, fade));
          } else {
            m.place(i, xMin + 0.2 + (i % 2) * 0.3, WATER_Y + 0.015 + Math.sin(t * 1.8 + i) * 0.015, p.z, Math.PI / 2 + Math.sin(t * 0.4 + i) * 0.3, Math.sin(t * 1.8 + i) * 0.08, 0, 0.9);
            waves.place(i, 0, -5, 0, 0, 0, 0, 0.01);
          }
        });
        m.commit();
        waves.commit();
      },
    };
  },

  // Pier vom Strand (Osten, +x) ins Meer, mit Lampen, Anglern und einem kleinen Riesenrad am Ende.
  pier: (ctx) => {
    const b = new Batch();
    const len = ctx.w - 0.15;
    const x0 = ctx.w / 2; // Landseite
    const deckY = 0.06;
    const width = 0.38;
    b.box(0x8a6a52, x0 - len / 2, deckY, 0, len, 0.05, width); // Planken
    for (let x = x0 - 0.1; x > x0 - len; x -= 0.28) {
      for (const z of [-width / 2 + 0.03, width / 2 - 0.03]) b.add(GEO.cyl, 0x4a3c34, x, -0.5, z, 0.04, 0.56, 0.04);
    }
    for (const z of [-width / 2, width / 2]) b.box(PALETTE.cream, x0 - len / 2, deckY + 0.11, z, len, 0.02, 0.02); // Geländer
    for (let x = x0 - 0.25; x > x0 - len + 0.1; x -= 0.45) {
      for (const z of [-width / 2, width / 2]) {
        b.box(PALETTE.cream, x, deckY + 0.05, z, 0.02, 0.08, 0.02);
        b.box(0x3a3a40, x, deckY + 0.05, z, 0.015, 0.22, 0.015); // Laterne
        b.box(0xffe2b0, x, deckY + 0.27, z, 0.04, 0.04, 0.04, 0, 'glow');
      }
    }
    // Angler am Geländer (Südseite, zur Kamera).
    const rnd = rand(seedOf(ctx.c, ctx.r));
    for (let i = 0; i < 3; i++) {
      const x = x0 - 0.6 - i * 0.5;
      b.add(GEO.cyl, SWIM[Math.floor(rnd() * SWIM.length)], x, deckY + 0.05, width / 2 - 0.08, 0.06, 0.11, 0.06);
      b.add(GEO.ico, SKIN[i % 4], x, deckY + 0.16, width / 2 - 0.08, 0.06, 0.06, 0.06);
      b.box(0x2b2b2b, x, deckY + 0.2, width / 2 + 0.05, 0.008, 0.008, 0.3, 0, 'base');
    }
    // Imbissbude auf dem Pier.
    b.box(PALETTE.cream, x0 - 0.35, deckY + 0.05, -0.08, 0.22, 0.16, 0.16);
    b.add(GEO.roof, PALETTE.sonnet, x0 - 0.35, deckY + 0.21, -0.08, 0.26, 0.12, 0.2);
    b.box(0xffd9a0, x0 - 0.35, deckY + 0.08, 0.005, 0.12, 0.06, 0.01, 0, 'glow');
    const group = b.build();

    // Riesenrad am Meerende, dreht sich langsam.
    const wheel = new THREE.Group();
    const wb = new Batch();
    const R = 0.34;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      wb.add(GEO.box, PALETTE.cream, 0, 0, 0, 0.015, R, 0.015, 0, 'base', 0, a - Math.PI / 2); // Speiche
      wb.box([PALETTE.sonnet, PALETTE.opus, PALETTE.haiku, PALETTE.fable][i % 4], Math.cos(a) * R, Math.sin(a) * R - 0.04, 0, 0.07, 0.07, 0.07, 0, 'base');
    }
    wb.build(wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 3, 16), mat(0xffd9a0, { emissive: 0xffc98a, emissiveIntensity: 0.8 }));
    wheel.add(rim);
    const hubY = deckY + 0.05 + R + 0.1;
    const wx = x0 - len + 0.3;
    wheel.position.set(wx, hubY, 0);
    group.add(wheel);
    const legs = new Batch();
    for (const z of [-0.06, 0.06]) {
      legs.add(GEO.box, 0x4a3c34, wx - 0.12, deckY + 0.05, z, 0.025, hubY - deckY, 0.025, 0, 'base', 0, -0.3);
      legs.add(GEO.box, 0x4a3c34, wx + 0.12, deckY + 0.05, z, 0.025, hubY - deckY, 0.025, 0, 'base', 0, 0.3);
    }
    legs.build(group);
    return { object: group, update: (t) => void (wheel.rotation.z = t * 0.35) };
  },

  // Strandleben: Sonnenschirme, Handtücher, Leute, Sandburg; einer joggt am Wasser entlang, ein Ball hüpft.
  beachLife: (ctx) => {
    const rnd = rand(seedOf(ctx.c, ctx.r) + 11);
    const b = new Batch();
    const Y = -0.02;
    const spots = Math.round(4 * ctx.w * ctx.h);
    const umbrella = [PALETTE.sonnet, PALETTE.opus, PALETTE.haiku, PALETTE.fable, PALETTE.cream, 0x3f6fa0];
    for (let i = 0; i < spots; i++) {
      const x = (rnd() - 0.5) * (ctx.w - 0.3);
      const z = (rnd() - 0.5) * (ctx.h - 0.25);
      const col = umbrella[Math.floor(rnd() * umbrella.length)];
      b.box(0x3a3a40, x, Y, z, 0.012, 0.2, 0.012); // Stange
      b.add(GEO.umbrella, col, x, Y + 0.17, z, 0.22, 0.25, 0.22, rnd() * 3);
      // Handtuch, darauf jemand liegend
      const tx = x + 0.08;
      b.box(umbrella[Math.floor(rnd() * umbrella.length)], tx, Y, z + 0.06, 0.08, 0.008, 0.16, 0.2);
      if (rnd() < 0.7) {
        b.box(SWIM[Math.floor(rnd() * SWIM.length)], tx, Y + 0.008, z + 0.06, 0.04, 0.025, 0.1, 0.2);
        b.add(GEO.ico, SKIN[Math.floor(rnd() * 4)], tx + 0.01, Y + 0.008, z + 0.13, 0.035, 0.035, 0.035);
      }
      // Stehende Person daneben
      if (rnd() < 0.5) {
        const px = x - 0.1;
        b.add(GEO.cyl, SWIM[Math.floor(rnd() * SWIM.length)], px, Y, z + 0.08, 0.045, 0.1, 0.045);
        b.add(GEO.ico, SKIN[Math.floor(rnd() * 4)], px, Y + 0.1, z + 0.08, 0.045, 0.045, 0.045);
      }
    }
    // Sandburg
    const sx = (rnd() - 0.5) * (ctx.w - 0.4);
    const sz = ctx.h / 2 - 0.15;
    b.box(0xcfb488, sx, Y, sz, 0.12, 0.04, 0.12);
    for (const [dx, dz] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) b.add(GEO.cone, 0xcfb488, sx + dx, Y + 0.04, sz + dz, 0.04, 0.07, 0.04);
    const group = b.build();

    // Jogger am Wassersaum (Westrand) und ein hüpfender Wasserball.
    const runner = new Movers(1, [
      { geo: GEO.cyl, color: PALETTE.sonnet, size: [0.045, 0.1, 0.045] },
      { geo: GEO.ico, color: SKIN[1], at: [0, 0.1, 0], size: [0.045, 0.045, 0.045] },
    ]);
    const ball = new Movers(1, [{ geo: GEO.ico, color: PALETTE.cream, size: [0.06, 0.06, 0.06] }, { geo: GEO.ico, color: PALETTE.sonnet, at: [0, 0.003, 0], size: [0.062, 0.03, 0.062] }]);
    group.add(runner.group, ball.group);
    const half = ctx.h / 2 - 0.12;
    return {
      object: group,
      update(t) {
        const k = Math.sin(t * 0.25);
        runner.place(0, -ctx.w / 2 + 0.1, Y + Math.abs(Math.sin(t * 9)) * 0.015, k * half, Math.cos(t * 0.25) > 0 ? 0 : Math.PI);
        runner.commit();
        ball.place(0, Math.sin(t * 0.8) * (ctx.w / 2 - 0.2), Y + Math.abs(Math.sin(t * 3)) * 0.2, Math.cos(t * 0.5) * (half - 0.1), t * 2, t * 3);
        ball.commit();
      },
    };
  },
};
