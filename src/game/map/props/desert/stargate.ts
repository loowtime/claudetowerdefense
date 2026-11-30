// Stargate-Baustelle (Spawn, 2×3): riesiges, unfertiges Rechenzentrum. Der Weg läuft in der mittleren
// Tile-Reihe (lokal z ∈ [-0.5, 0.5]) entlang x durch ein Ring-Tor – dort steht nichts außer Tor-Bogen
// und einem durchsichtigen Schimmer. Norden (hinter dem Weg): Stahlskelett, Gerüst, Turmdrehkran.
// Süden (vor dem Weg, zur Kamera): nur flache Dinge (Container, Bagger, Baumaterial, Absperrung).
import * as THREE from 'three';
import { box, mat, PALETTE, type PropBuilder } from '../common';
import { BarBuilder, LED_COLORS, LedBank, rng, UNIT_BOX } from './util';

const CONCRETE = 0x9a9086;
const PRIMER = PALETTE.sonnet; // Rostschutz-Farbe der Stahlträger
const CRANE = PALETTE.opus;
const WOOD = 0xb08a5a;

export const stargate: PropBuilder = (ctx) => {
  const g = new THREE.Group();
  const rand = rng(ctx.c * 7 + ctx.r * 3 + 11);
  const W = ctx.w; // 2 (x, Wegrichtung)
  const D = ctx.h; // 3 (z)
  const halfW = W / 2;
  const north = -D / 2; // z-Rand Norden
  const south = D / 2;
  const edge = 0.56; // Abstand der Bebauung von der Wegmitte (Weg-Tile endet bei 0.5)

  const concrete = mat(CONCRETE);
  const steel = mat(PRIMER, { roughness: 0.7 });
  const darkMetal = mat(0x3d3b40, { metalness: 0.5, roughness: 0.45 });

  // ---------- Fundamente ----------
  const padD = south - edge - 0.04;
  g.add(box(W - 0.04, 0.035, padD, concrete, 0, -0.03, -(edge + padD / 2)));
  g.add(box(W - 0.04, 0.035, padD, concrete, 0, -0.03, edge + padD / 2));

  // ---------- Tor (Hufeisen über dem Weg) ----------
  // Extrudierter Bogen mit Tiefe in Wegrichtung: liest sich auch von schräg oben (Kamera im Süden).
  const gateX = 0.05;
  const R = 0.66; // Außenradius (z), Innenradius R - T lässt das Weg-Tile (±0.46) frei
  const T = 0.14;
  const pillarH = 0.3;
  const depth = 0.26;
  const ri = R - T;
  const arch = new THREE.Shape();
  arch.moveTo(-R, 0);
  arch.lineTo(-R, pillarH);
  arch.absarc(0, pillarH, R, Math.PI, 0, true);
  arch.lineTo(R, 0);
  arch.lineTo(ri, 0);
  arch.lineTo(ri, pillarH);
  arch.absarc(0, pillarH, ri, 0, Math.PI, false);
  arch.lineTo(-ri, 0);
  arch.lineTo(-R, 0);
  const archGeo = new THREE.ExtrudeGeometry(arch, { depth, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -depth / 2);
  const gateMetal = mat(0x7a7680, { metalness: 0.45, roughness: 0.45 });
  const gate = new THREE.Mesh(archGeo, gateMetal);
  gate.rotation.y = Math.PI / 2;
  gate.position.set(gateX, 0, 0);
  g.add(gate);
  // Goldene Innenkante (Zierleiste auf beiden Seiten).
  const trimGeo = new THREE.TorusGeometry(ri + 0.02, 0.018, 3, 12, Math.PI);
  const gold = mat(PALETTE.opus, { metalness: 0.6, roughness: 0.35 });
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(trimGeo, gold);
    t.rotation.y = Math.PI / 2;
    t.position.set(gateX + sx * (depth / 2 + 0.005), pillarH, 0);
    g.add(t);
  }
  // Sockel der Pfeiler.
  g.add(box(depth + 0.1, 0.06, T + 0.08, concrete, gateX, 0, -(ri + T / 2)));
  g.add(box(depth + 0.1, 0.06, T + 0.08, concrete, gateX, 0, ri + T / 2));

  // Chevrons auf beiden Torseiten und oben: leuchten nacheinander auf (wählt an), dann pulsiert das Tor.
  const CHEV = 7;
  const chevrons = new THREE.InstancedMesh(UNIT_BOX, new THREE.MeshBasicMaterial({ color: 0xffffff }), CHEV * 2);
  const o = new THREE.Object3D();
  for (let side = 0; side < 2; side++) {
    for (let k = 0; k < CHEV; k++) {
      const a = (k / (CHEV - 1)) * Math.PI;
      const rr = R - T / 2;
      o.position.set(gateX + (side ? 1 : -1) * (depth / 2 + 0.012), pillarH + Math.sin(a) * rr, Math.cos(a) * rr);
      o.rotation.set(-a + Math.PI / 2, 0, 0);
      o.scale.set(0.025, 0.09, 0.06);
      o.updateMatrix();
      chevrons.setMatrixAt(side * CHEV + k, o.matrix);
      chevrons.setColorAt(side * CHEV + k, CHEV_OFF);
    }
  }
  chevrons.computeBoundingSphere();
  g.add(chevrons);

  // Schimmer im Tor (durchsichtig, Weg bleibt sichtbar).
  const shape = new THREE.Shape();
  const sr = ri - 0.01;
  shape.moveTo(-sr, 0);
  shape.lineTo(-sr, pillarH);
  shape.absarc(0, pillarH, sr, Math.PI, 0, true);
  shape.lineTo(sr, 0);
  shape.lineTo(-sr, 0);
  const horizonMat = new THREE.MeshBasicMaterial({ color: PALETTE.fable, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const horizon = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), horizonMat);
  horizon.rotation.y = Math.PI / 2;
  horizon.position.set(gateX, 0.02, 0);
  g.add(horizon);

  // Warnleuchte oben auf dem Tor: dreht sich, pulsiert orange.
  const topY = pillarH + R + 0.02;
  g.add(box(0.08, 0.04, 0.08, darkMetal, gateX, topY - 0.01, 0));
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff9a3a, emissive: 0xff7a1a, emissiveIntensity: 1.5, flatShading: true });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.06, 7), beaconMat);
  beacon.position.set(gateX, topY + 0.06, 0);
  g.add(beacon);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = new THREE.Group();
  beams.position.copy(beacon.position);
  const beamGeo = new THREE.PlaneGeometry(0.34, 0.05).translate(0.17, 0, 0);
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.rotation.y = i * Math.PI;
    beams.add(b);
  }
  g.add(beams);

  // ---------- Absperrung entlang des Wegs (rot-weiß) ----------
  const barrier = new THREE.InstancedMesh(UNIT_BOX, mat(0xffffff, { roughness: 0.6 }), 40);
  let bi = 0;
  const red = new THREE.Color(0xc23b2e);
  const white = new THREE.Color(0xf1ece4);
  for (const side of [-1, 1]) {
    const segs = 14;
    const len = (W - 0.12) / segs;
    for (let s = 0; s < segs; s++) {
      const x = -halfW + 0.06 + (s + 0.5) * len;
      if (Math.abs(x - gateX) < depth / 2 + 0.07) continue; // Torpfeiler
      o.position.set(x, 0.075, side * edge);
      o.rotation.set(0, 0, 0);
      o.scale.set(len, 0.035, 0.02);
      o.updateMatrix();
      barrier.setMatrixAt(bi, o.matrix);
      barrier.setColorAt(bi++, s % 2 ? red : white);
    }
  }
  const posts = new BarBuilder();
  for (const side of [-1, 1]) for (const x of [-0.92, -0.5, 0.45, 0.92]) posts.bar(x, 0, side * edge, x, 0.1, side * edge, 0.018);
  g.add(posts.build(mat(0x5b5552)));
  barrier.count = bi;
  barrier.computeBoundingSphere();
  g.add(barrier);

  // ---------- Norden: Stahlskelett des Rechenzentrums ----------
  const hx0 = -halfW + 0.06;
  const hx1 = 0.42;
  const hz0 = north + 0.1;
  const hz1 = -edge - 0.12;
  const level = 0.36;
  const frame = new BarBuilder();
  const colsX = [hx0, (hx0 * 2 + hx1) / 3, (hx0 + hx1 * 2) / 3, hx1];
  const colsZ = [hz0, hz1];
  for (let i = 0; i < colsX.length; i++) {
    for (let j = 0; j < colsZ.length; j++) {
      // Oberstes Stockwerk unfertig: Stützen unterschiedlich hoch.
      const h = (i + j) % 3 === 0 ? level * 3 : level * 2 + 0.12 + rand() * 0.18;
      frame.bar(colsX[i], 0, colsZ[j], colsX[i], h, colsZ[j], 0.04);
    }
  }
  for (let lv = 1; lv <= 3; lv++) {
    const y = lv * level;
    for (const z of colsZ) frame.bar(hx0, y, z, lv === 3 ? colsX[1] : hx1, y, z, 0.035);
    for (let i = 0; i < colsX.length; i++) if (lv < 3 || i === 0) frame.bar(colsX[i], y, hz0, colsX[i], y, hz1, 0.035);
  }
  // Diagonale Aussteifungen an der Westseite.
  frame.bar(hx0, 0, hz0, hx0, level, hz1, 0.025).bar(hx0, level, hz0, hx0, level * 2, hz1, 0.025);
  g.add(frame.build(steel));
  // Geschossdecken (oberste nur halb).
  const slabD = hz1 - hz0 + 0.08;
  const slabZ = (hz0 + hz1) / 2;
  g.add(box(hx1 - hx0 + 0.08, 0.03, slabD, concrete, (hx0 + hx1) / 2, level - 0.03, slabZ));
  g.add(box(hx1 - hx0 + 0.08, 0.03, slabD, concrete, (hx0 + hx1) / 2, level * 2 - 0.03, slabZ));
  g.add(box(colsX[1] - hx0 + 0.04, 0.03, slabD, concrete, (hx0 + colsX[1]) / 2, level * 3 - 0.03, slabZ));
  // Fassade: Rückwand und Westwand im Erdgeschoss geschlossen (dunkle Paneele).
  const panel = mat(0x7d8088, { metalness: 0.25, roughness: 0.6 });
  g.add(box(hx1 - hx0, level - 0.03, 0.03, panel, (hx0 + hx1) / 2, 0, hz0 + 0.02));
  g.add(box(hx1 - hx0, level * 0.6, 0.03, panel, (hx0 + colsX[2]) / 2 - 0.05, level, hz0 + 0.02));
  g.add(box(0.03, level - 0.03, hz1 - hz0, panel, hx0 + 0.02, 0, slabZ));

  // Erste Server-Racks im Erdgeschoss, schon in Betrieb (blaue LEDs).
  const leds = new LedBank();
  const rackMat = mat(0x24272c);
  for (let i = 0; i < 4; i++) {
    const x = hx0 + 0.14 + i * 0.12;
    g.add(box(0.09, 0.24, 0.12, rackMat, x, 0, slabZ - 0.05));
    for (let k = 0; k < 4; k++) leds.add(x + (k % 2 ? 0.02 : -0.02), 0.06 + k * 0.045, slabZ + 0.012, k % 3 ? LED_COLORS.blue : LED_COLORS.green, 3 + rand() * 6);
  }

  // Gerüst vor der Südfassade des Skeletts (Holzbohlen, Stahlrohre).
  const scaf = new BarBuilder();
  const sz0 = hz1 + 0.03;
  const sz1 = hz1 + 0.11;
  for (const x of [hx0, (hx0 + hx1) / 2, hx1 - 0.1]) {
    scaf.bar(x, 0, sz0, x, level * 2.4, sz0, 0.015).bar(x, 0, sz1, x, level * 2.4, sz1, 0.015);
  }
  for (let lv = 1; lv <= 2; lv++) {
    const y = lv * level + 0.08;
    scaf.bar(hx0, y, sz1, hx1 - 0.1, y, sz1, 0.012); // Geländer
  }
  scaf.bar(hx0, 0.02, sz1, (hx0 + hx1) / 2, level, sz1, 0.01).bar((hx0 + hx1) / 2, level, sz1, hx1 - 0.1, level * 2, sz1, 0.01);
  g.add(scaf.build(mat(PALETTE.steel, { metalness: 0.4 })));
  const planks = new BarBuilder();
  for (let lv = 1; lv <= 2; lv++) planks.box((hx0 + hx1 - 0.1) / 2, lv * level - 0.01, (sz0 + sz1) / 2, hx1 - 0.1 - hx0, 0.015, sz1 - sz0 + 0.02);
  g.add(planks.build(mat(WOOD)));

  // Schweißfunke oben am Skelett.
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xcfe6ff });
  const spark = box(0.035, 0.035, 0.035, sparkMat, colsX[1], level * 2 + 0.01, hz1);
  g.add(spark);

  // ---------- Turmdrehkran (Nordost) ----------
  const cx = halfW - 0.22;
  const cz = north + 0.28;
  const MH = 2.0;
  const m = 0.055; // halbe Mastbreite
  g.add(box(0.24, 0.08, 0.24, concrete, cx, 0, cz));
  const mast = new BarBuilder();
  const corners: [number, number][] = [[-m, -m], [m, -m], [m, m], [-m, m]];
  for (const [dx, dz] of corners) mast.bar(cx + dx, 0.06, cz + dz, cx + dx, MH, cz + dz, 0.018);
  const segH = 0.2;
  for (let y = 0.06; y < MH - 0.01; y += segH) {
    const y2 = Math.min(MH, y + segH);
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f];
      const [bx, bz] = corners[(f + 1) % 4];
      mast.bar(cx + ax, y, cz + az, cx + bx, y, cz + bz, 0.012);
      mast.bar(cx + ax, y, cz + az, cx + bx, y2, cz + bz, 0.01);
    }
  }
  const craneMat = mat(CRANE, { roughness: 0.6 });
  g.add(mast.build(craneMat));

  // Drehteil: Ausleger zeigt nach Westen, schwenkt langsam.
  const slew = new THREE.Group();
  slew.position.set(cx, MH, cz);
  g.add(slew);
  const L = 1.75; // Ausleger
  const CL = 0.5; // Gegenausleger
  const jib = new BarBuilder();
  const jh = 0.09;
  const jw = 0.045;
  jib.bar(-CL, 0, -jw, L, 0, -jw, 0.016).bar(-CL, 0, jw, L, 0, jw, 0.016).bar(0, jh, 0, L, jh * 0.4, 0, 0.014);
  const nSeg = 10;
  for (let s = 0; s < nSeg; s++) {
    const x0 = (s / nSeg) * L;
    const x1 = ((s + 1) / nSeg) * L;
    const yTop1 = jh * (1 - (0.6 * (s + 1)) / nSeg);
    jib.bar(x0, 0, -jw, x1, yTop1, 0, 0.009).bar(x0, 0, jw, x1, yTop1, 0, 0.009);
    jib.bar(x0, 0, -jw, x0, 0, jw, 0.009);
  }
  // Turmspitze und Abspannungen.
  const apex = 0.36;
  jib.bar(-m, 0, -m, 0, apex, 0, 0.016).bar(m, 0, m, 0, apex, 0, 0.016).bar(-m, 0, m, 0, apex, 0, 0.016).bar(m, 0, -m, 0, apex, 0, 0.016);
  jib.bar(0, apex, 0, L * 0.62, jh * 0.6, 0, 0.007).bar(0, apex, 0, -CL, 0.02, 0, 0.007);
  slew.add(jib.build(craneMat));
  // Gegengewicht und Führerhaus.
  slew.add(box(0.16, 0.1, 0.13, concrete, -CL + 0.1, -0.06, 0));
  slew.add(box(0.1, 0.09, 0.08, mat(0xe8e2d6), 0.06, -0.1, 0.09));
  slew.add(box(0.02, 0.05, 0.07, mat(0x1d232b, { metalness: 0.5, roughness: 0.2 }), 0.115, -0.08, 0.09));
  // Rotes Warnlicht an der Auslegerspitze.
  const tipMat = new THREE.MeshBasicMaterial({ color: LED_COLORS.red });
  slew.add(box(0.035, 0.035, 0.035, tipMat, L, 0.01, 0));
  // Laufkatze, Seil und Last (ein Server-Rack, das eingebaut wird).
  const trolley = new THREE.Group();
  slew.add(trolley);
  trolley.add(box(0.08, 0.03, 0.1, darkMetal, 0, -0.035, 0));
  const cable = new THREE.Mesh(UNIT_BOX, mat(0x2a2a2a));
  cable.scale.set(0.008, 1, 0.008);
  trolley.add(cable);
  const load = new THREE.Group();
  trolley.add(load);
  load.add(box(0.05, 0.035, 0.05, craneMat, 0, -0.005, 0)); // Haken
  load.add(box(0.11, 0.2, 0.11, rackMat, 0, -0.22, 0));
  const loadLeds = new LedBank();
  for (let k = 0; k < 3; k++) loadLeds.add(0, -0.16 - k * 0.045, 0.058, LED_COLORS.amber, 1.5 + rand() * 3);
  load.add(loadLeds.build(0.05, 0.012, 0.008));

  // ---------- Süden (flach, zur Kamera) ----------
  // Baucontainer.
  const ox = -halfW + 0.42;
  const oz = edge + 0.5;
  g.add(box(0.66, 0.22, 0.27, mat(0xd8dde2, { roughness: 0.7 }), ox, 0, oz));
  g.add(box(0.68, 0.02, 0.29, mat(0x6d7a86), ox, 0.22, oz));
  const win = mat(0x2a3440, { metalness: 0.4, roughness: 0.25 });
  for (const wx of [-0.2, 0.02, 0.22]) g.add(box(0.12, 0.07, 0.01, win, ox + wx, 0.1, oz + 0.14));
  g.add(box(0.06, 0.15, 0.01, mat(0x6d7a86), ox - 0.29, 0, oz + 0.14));
  // Fenster-Licht im Container (warm, abends).
  g.add(box(0.1, 0.05, 0.005, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), ox + 0.22, 0.11, oz + 0.146));

  // Bagger mit beweglichem Arm.
  const ex = halfW - 0.32;
  const ez = edge + 0.44;
  const excav = new THREE.Group();
  excav.position.set(ex, 0, ez);
  excav.rotation.y = Math.PI + 0.4;
  g.add(excav);
  const yellow = mat(CRANE, { roughness: 0.55 });
  excav.add(box(0.26, 0.05, 0.05, mat(0x2b2b2e), 0, 0, -0.07));
  excav.add(box(0.26, 0.05, 0.05, mat(0x2b2b2e), 0, 0, 0.07));
  excav.add(box(0.22, 0.07, 0.17, yellow, 0, 0.05, 0));
  excav.add(box(0.09, 0.09, 0.1, yellow, -0.04, 0.12, -0.02));
  excav.add(box(0.005, 0.06, 0.08, win, 0.006, 0.135, -0.02));
  const boom = new THREE.Group();
  boom.position.set(0.05, 0.12, 0.04);
  excav.add(boom);
  const armBars = new BarBuilder().bar(0, 0, 0, 0.16, 0.12, 0, 0.035).bar(0.16, 0.12, 0, 0.26, 0.02, 0, 0.03);
  boom.add(armBars.build(yellow));
  boom.add(box(0.06, 0.05, 0.07, darkMetal, 0.27, -0.02, 0));

  // Baumaterial: Rohrstapel, Kabeltrommel, Sandhaufen, Pylonen.
  const pipeGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6);
  const pipes = new THREE.InstancedMesh(pipeGeo, mat(PALETTE.steel, { metalness: 0.5, roughness: 0.45 }), 6);
  let pi = 0;
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 3 - row; k++) {
      o.position.set(0, 0.03 + row * 0.042, south - 0.3 + (k - (2 - row) / 2) * 0.052);
      o.rotation.set(0, 0, Math.PI / 2);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      pipes.setMatrixAt(pi++, o.matrix);
    }
  }
  pipes.computeBoundingSphere();
  g.add(pipes);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 8), mat(WOOD));
  spool.rotation.x = Math.PI / 2;
  spool.position.set(0.2, 0.08, edge + 0.22);
  g.add(spool);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.075, 8), mat(0x1f1f1f)).translateX(0.2).translateY(0.08).translateZ(edge + 0.22).rotateX(Math.PI / 2));
  const dirt = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 6), mat(0xa77b4f, { roughness: 1 }));
  dirt.position.set(0.4, 0.06, south - 0.2);
  dirt.scale.set(1.2, 1, 0.8);
  g.add(dirt);
  const coneGeo = new THREE.ConeGeometry(0.03, 0.08, 6).translate(0, 0.04, 0);
  const cones = new THREE.InstancedMesh(coneGeo, mat(0xff7a2a, { roughness: 0.6 }), 4);
  const conePos: [number, number][] = [[0.62, edge + 0.08], [0.82, edge + 0.08], [0.55, -edge - 0.08], [0.88, -edge - 0.08]];
  conePos.forEach(([x, z], k) => {
    o.position.set(x, 0, z);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, 1, 1);
    o.updateMatrix();
    cones.setMatrixAt(k, o.matrix);
  });
  cones.computeBoundingSphere();
  g.add(cones);

  // Flutlichtmast an der Südostecke, strahlt aufs Tor.
  const lx = halfW - 0.08;
  const lz = south - 0.1;
  g.add(new BarBuilder().bar(lx, 0, lz, lx, 0.62, lz, 0.025).bar(lx - 0.09, 0.62, lz, lx + 0.04, 0.62, lz, 0.015).build(mat(0x5b5552)));
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
  for (const dx of [-0.07, 0.02]) {
    const lamp = box(0.06, 0.04, 0.03, lampMat, lx + dx, 0.6, lz - 0.02);
    lamp.rotation.x = 0.5;
    g.add(lamp);
  }

  g.add(leds.build(0.025, 0.014, 0.008));

  // ---------- Animation ----------
  const tmpColor = new THREE.Color();
  const chevArr = chevrons.instanceColor!.array as Float32Array;
  return {
    object: g,
    update(time) {
      leds.update(time, 3);
      loadLeds.update(time, 9);

      // Kran: Schwenk vor allem nach Norden, damit die Last nicht über dem Weg hängt.
      slew.rotation.y = Math.PI - 0.3 + Math.sin(time * 0.22) * 0.55;
      trolley.position.x = 0.75 + Math.sin(time * 0.31 + 1) * 0.35;
      const drop = 0.4 + Math.sin(time * 0.43) * 0.15;
      cable.position.y = -0.05 - drop / 2;
      cable.scale.y = drop;
      load.position.y = -0.05 - drop;
      load.rotation.y = Math.sin(time * 0.6) * 0.4;
      tipMat.color.copy((time % 1.4) < 0.2 ? LED_COLORS.red : DIM_RED);

      // Tor: Chevrons wählen nacheinander an, dann pulsiert alles.
      const cycle = time % 10;
      const lit = Math.floor(cycle / 0.9);
      const full = lit >= CHEV;
      const pulse = 0.6 + 0.4 * Math.sin(time * 6);
      for (let j = 0; j < CHEV * 2; j++) {
        const k = j % CHEV;
        if (full) tmpColor.copy(CHEV_OFF).lerp(CHEV_ON, pulse);
        else tmpColor.copy(k < lit ? CHEV_ON : CHEV_OFF);
        chevArr[j * 3] = tmpColor.r;
        chevArr[j * 3 + 1] = tmpColor.g;
        chevArr[j * 3 + 2] = tmpColor.b;
      }
      chevrons.instanceColor!.needsUpdate = true;
      horizonMat.opacity = (full ? 0.3 : 0.1 + lit * 0.02) + Math.sin(time * 3.1) * 0.04;
      horizon.scale.set(1, 1 + Math.sin(time * 2.3) * 0.015, 1 + Math.sin(time * 1.7) * 0.02);

      // Warnleuchte.
      beams.rotation.y = time * 4;
      beaconMat.emissiveIntensity = 1.2 + Math.sin(time * 8) * 0.6;

      // Schweißfunke: unruhiges Flackern.
      const f = Math.sin(time * 37) * Math.sin(time * 23.3) * Math.sin(time * 0.9);
      spark.visible = f > 0.15;
      spark.scale.setScalar(0.7 + Math.abs(f));

      // Bagger gräbt langsam.
      boom.rotation.z = -0.15 + Math.sin(time * 0.8) * 0.18;
    },
  };
};

const CHEV_ON = new THREE.Color(0xffa040);
const CHEV_OFF = new THREE.Color(0x4a2a18);
const DIM_RED = new THREE.Color(0x3a1512);
