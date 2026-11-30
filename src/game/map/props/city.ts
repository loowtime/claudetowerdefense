// Stadt-Props: Claude-HQ (Ziel), Hügel, Painted Ladies, Pyramiden-Hochhaus, Häuser, Cable Car, Bäume, Palmen.
// Low-Poly, flat-shaded (Team-Stil). Statische Teile werden pro Prop und Material zu einem Mesh gebacken
// (city/kit.ts), bewegte Teile (Schild, Cable Car, Baumkronen) bleiben eigene Gruppen.
// Koordinaten: Mitte der Grundfläche = (0, 0, 0), +z zeigt nach Süden zur Kamera.
import * as THREE from 'three';
import { bake, GEO, Kit, rng } from './city/kit';
import { mat, PALETTE, type PropBuilder, type PropContext } from './common';

// ---------- Materialien ----------
const M = {
  stone: mat(PALETTE.stone),
  cream: mat(PALETTE.cream),
  sonnet: mat(PALETTE.sonnet),
  paving: mat(0xd9c7ad),
  door: mat(0x6a3b2a),
  roof: mat(0x5b4a52),
  roofBlue: mat(0x4f5868),
  window: mat(0xffd38a, { emissive: 0xffa94d, emissiveIntensity: 0.85 }),
  windowDim: mat(0x3a302c, { emissive: 0xffb870, emissiveIntensity: 0.3 }),
  towerGlass: mat(0x4a3a30, { emissive: 0xffb060, emissiveIntensity: 0.6 }),
  leaf: mat(0x5d7a3e),
  leafDark: mat(0x4f6b37),
  leafLight: mat(0x6e8c4a),
  palmLeaf: mat(0x6e9a4a),
  palmLeafDark: mat(0x5a8540),
  trunk: mat(0x6b4a32),
  palmTrunk: mat(0x8c6e4f),
  palmTrunkDark: mat(0x7a5e42),
  coconut: mat(0x5a4030),
  grass: mat(0x6f8a4a),
  hill: mat(0x6e7f4a),
  hillLight: mat(0x7f9152),
  hillDark: mat(0x5f6f40),
  rock: mat(0x8a7e72),
  red: mat(PALETTE.bridgeRed),
  white: mat(0xf1ebe4),
  steel: mat(PALETTE.steel, { metalness: 0.4, roughness: 0.5 }),
  chassis: mat(0x2a2420),
  wood: mat(0x8a6a4a),
  lamp: mat(0xffe0a8, { emissive: 0xffc070, emissiveIntensity: 1.2 }),
};
const PASTELS = [0xe9b8a0, 0xa8c8c0, 0xe7d38a, 0xc6a8d8, 0x9fbfdc, 0xe8a8a8, 0xb8d4a0];

// Geteilte, animierte Materialien (Werte werden aus der Zeit gesetzt, mehrfaches update() schadet nicht).
const sparkleMat = new THREE.MeshStandardMaterial({ color: PALETTE.sonnet, emissive: 0xe0622f, emissiveIntensity: 0.6, flatShading: true, roughness: 0.6 });
const haloMat = new THREE.MeshBasicMaterial({ color: 0xff9a5c, map: glowTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff4a3a, emissive: 0xff2a1a, emissiveIntensity: 0.3, flatShading: true });

/** Weicher, runder Lichtschein (einmal erzeugt, 64 × 64). */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const seedOf = (ctx: PropContext) => ctx.c * 73.1 + ctx.r * 19.7 + 1;

// ---------- Claude-HQ (Ziel, 2 × 2) ----------
const claudeHQ: PropBuilder = (ctx) => {
  const k = new Kit();
  const W = Math.min(ctx.w, ctx.h * 1.4) || 2;
  const s = W / 2; // alles für 2 × 2 entworfen, skaliert mit
  k.root.scale.setScalar(s);

  // Sockel und Terrasse
  k.box(M.stone, 1.9, 0.08, 1.9);
  k.box(M.paving, 1.0, 0.03, 0.42, 0, 0.08, 0.6);
  // Erdgeschoss: Creme mit orangefarbenem Sockelband und Dachplatte
  k.box(M.sonnet, 1.56, 0.1, 1.16, 0, 0.08, -0.2);
  k.box(M.cream, 1.5, 0.52, 1.1, 0, 0.18, -0.2);
  k.box(M.sonnet, 1.68, 0.08, 1.28, 0, 0.7, -0.2);
  // Obergeschoss in Claude-Orange, Creme-Dach
  k.box(M.sonnet, 0.96, 0.38, 0.76, 0, 0.78, -0.32);
  k.box(M.cream, 1.06, 0.06, 0.86, 0, 1.16, -0.32);

  // Fenster vorne (z = 0.35) und an den Seiten, warm erleuchtet
  for (const x of [-0.6, -0.36, 0.36, 0.6]) k.box(M.window, 0.17, 0.26, 0.03, x, 0.28, 0.355);
  for (const x of [-0.28, 0, 0.28]) k.box(M.window, 0.16, 0.17, 0.03, x, 0.88, 0.065);
  for (const z of [-0.45, -0.05]) {
    k.box(M.window, 0.03, 0.24, 0.2, 0.755, 0.3, z);
    k.box(M.window, 0.03, 0.24, 0.2, -0.755, 0.3, z);
  }
  // Tür mit Vordach
  k.box(M.door, 0.22, 0.36, 0.03, 0, 0.18, 0.355);
  k.box(M.sonnet, 0.42, 0.04, 0.2, 0, 0.56, 0.44);
  // Laternen und Pflanzkübel an der Terrasse
  for (const x of [-0.42, 0.42]) {
    k.part(GEO.cyl, M.stone, 0.03, 0.3, 0.03, x, 0.11, 0.76);
    k.part(GEO.ico, M.lamp, 0.07, 0.07, 0.07, x, 0.44, 0.76);
    k.box(M.sonnet, 0.16, 0.1, 0.16, x * 1.8, 0.08, 0.66);
    k.part(GEO.ico, M.leafLight, 0.2, 0.18, 0.2, x * 1.8, 0.24, 0.66);
  }
  // Dachgarten
  for (const [x, z] of [[-0.62, 0.2], [0.62, 0.2], [-0.62, -0.68], [0.62, -0.68]]) k.part(GEO.ico, M.leaf, 0.14, 0.12, 0.14, x, 0.82, z);

  // Schild: großes Claude-Sternchen über dem Dach, leicht zur Kamera geneigt
  k.part(GEO.cyl, M.stone, 0.035, 0.42, 0.035, -0.14, 1.22, -0.32);
  k.part(GEO.cyl, M.stone, 0.035, 0.42, 0.035, 0.14, 1.22, -0.32);
  const sign = new THREE.Group();
  sign.position.set(0, 1.78, -0.3);
  sign.rotation.x = -0.42;
  k.root.add(sign);
  const spin = new THREE.Group();
  sign.add(spin);
  const rays = 10;
  for (let i = 0; i < rays; i++) {
    const len = (i % 2 ? 0.34 : 0.44) * (0.92 + ((i * 37) % 10) / 60);
    const ray = k.part(GEO.spike, sparkleMat, 0.17, len, 0.08, 0, 0, 0, spin);
    ray.rotation.z = (i / rays) * Math.PI * 2 + (i % 3) * 0.04;
  }
  k.part(GEO.ico, sparkleMat, 0.24, 0.24, 0.12, 0, 0, 0, spin);
  const halo = k.part(GEO.disc, haloMat, 1.5, 1.5, 1, 0, 0, -0.06, sign);
  halo.renderOrder = 2;
  halo.userData.noBake = true; // eigenes Mesh behalten (transparent, renderOrder)

  bake(k.root, [sign]);
  return {
    object: k.root,
    update(t) {
      const p = 0.5 + 0.5 * Math.sin(t * 1.8);
      sparkleMat.emissiveIntensity = 0.35 + 0.45 * p;
      haloMat.opacity = 0.3 + 0.35 * p;
      sign.scale.setScalar(1 + 0.04 * p);
      spin.rotation.z = t * 0.15;
    },
  };
};

// ---------- Hügel (2 × 1), einer davon mit Sutro-Sendemast ----------
const hill: PropBuilder = (ctx) => {
  const k = new Kit();
  const R = rng(seedOf(ctx));
  const w = ctx.w, h = ctx.h;
  const blobs: [THREE.Material, number, number, number, number, number][] = [
    [M.hill, 0, 0.95 * w, 0.85, 0.95 * h, 0],
    [M.hillLight, -0.24 * w, 0.55 * w, 0.62, 0.75 * h, 0.1 * h],
    [M.hillDark, 0.28 * w, 0.48 * w, 0.5, 0.7 * h, -0.06 * h],
  ];
  for (const [m, x, sx, sy, sz, z] of blobs) {
    const b = k.part(GEO.blob, m, sx, sy, sz, x, 0, z);
    b.rotation.y = R() < 0.5 ? 0 : Math.PI; // nur 0/180°, sonst dreht sich die gestauchte Form quer
  }
  for (let i = 0; i < 3; i++) k.part(GEO.ico, M.rock, 0.1, 0.07, 0.08, (R() - 0.5) * w * 0.8, 0.04, (R() - 0.2) * h * 0.4);
  // kleine Bäume am Hang
  for (let i = 0; i < 2; i++) {
    const x = (i ? 0.32 : -0.38) * w, z = 0.18 * h;
    k.part(GEO.cyl, M.trunk, 0.04, 0.12, 0.04, x, 0.18, z);
    k.part(GEO.ico, M.leafDark, 0.18, 0.2, 0.18, x, 0.34, z);
  }
  // Sutro-Tower: rot-weißer Dreibein-Mast, nicht auf jedem Hügel (fest nach Spalte, gleiche Map = gleiches Bild)
  if (ctx.c % 3 === 0) {
    const top = 0.38, H = 1.0;
    for (let leg = 0; leg < 3; leg++) {
      const a = (leg / 3) * Math.PI * 2;
      for (let seg = 0; seg < 4; seg++) {
        const y0 = top + (seg * H) / 4;
        const spread = 0.14 * (1 - seg / 4) + 0.03;
        const m = k.part(GEO.cyl, seg % 2 ? M.white : M.red, 0.035, H / 4 + 0.01, 0.035, Math.cos(a) * spread, y0, Math.sin(a) * spread);
        m.rotation.set(-Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14);
      }
    }
    for (const y of [top + 0.5, top + 0.85]) k.box(M.red, 0.26, 0.025, 0.04, 0, y, 0);
    k.part(GEO.cyl, M.white, 0.02, 0.18, 0.02, 0, top + H, 0);
  }
  bake(k.root);
  return { object: k.root };
};

// ---------- Painted Ladies (2 × 2): Reihe bunter viktorianischer Häuser vor einem kleinen Park ----------
const paintedLadies: PropBuilder = (ctx) => {
  const k = new Kit();
  const R = rng(seedOf(ctx));
  const w = ctx.w, h = ctx.h;
  const n = Math.max(2, Math.round(w * 2.5));
  const hw = (w * 0.94) / n; // Hausbreite
  const depth = h * 0.42;
  const zc = -h * 0.22; // Häuser in der hinteren Hälfte, Park vorne
  const front = zc + depth / 2;
  k.box(M.stone, w * 0.98, 0.04, h * 0.5, 0, 0, zc);
  for (let i = 0; i < n; i++) {
    const x = -w * 0.47 + hw * (i + 0.5);
    const color = mat(PASTELS[(i + Math.floor(R() * 3)) % PASTELS.length]);
    const bodyH = 0.5 + R() * 0.08;
    k.box(color, hw * 0.96, bodyH, depth, x, 0.04, zc);
    k.box(M.cream, hw, 0.035, depth + 0.02, x, 0.04 + bodyH, zc); // Gesims
    // Giebel zur Straße: Dach dunkel, Giebeldreieck vorne in Hausfarbe mit kleinem Fenster
    const roofM = R() < 0.5 ? M.roof : M.roofBlue;
    k.part(GEO.gable, roofM, depth - 0.03, 0.24, hw * 1.02, x, 0.075 + bodyH, zc - 0.02).rotation.y = Math.PI / 2;
    k.part(GEO.gable, color, depth, 0.21, hw * 0.88, x, 0.075 + bodyH, zc).rotation.y = Math.PI / 2;
    // Erker mit Fenstern über zwei Etagen, Tür daneben, Treppe
    k.box(color, hw * 0.44, bodyH * 0.8, 0.08, x - hw * 0.18, 0.08, front + 0.04);
    k.box(M.cream, hw * 0.5, 0.025, 0.1, x - hw * 0.18, 0.08 + bodyH * 0.8, front + 0.04);
    k.box(M.window, hw * 0.3, 0.1, 0.02, x - hw * 0.18, 0.15, front + 0.085);
    k.box(M.window, hw * 0.3, 0.1, 0.02, x - hw * 0.18, 0.34, front + 0.085);
    k.box(M.door, hw * 0.24, 0.17, 0.02, x + hw * 0.2, 0.06, front + 0.005);
    k.box(M.window, hw * 0.2, 0.09, 0.02, x + hw * 0.2, 0.36, front + 0.005);
    k.box(M.cream, hw * 0.3, 0.04, 0.08, x + hw * 0.2, 0.0, front + 0.04);
    k.part(GEO.gable, M.window, 0.02, 0.07, hw * 0.24, x, 0.12 + bodyH, front + 0.005).rotation.y = Math.PI / 2;
  }
  // Park (Alamo Square) vorne
  k.box(M.grass, w * 0.96, 0.03, h * 0.42, 0, 0, h * 0.26);
  k.box(M.paving, w * 0.9, 0.035, 0.06, 0, 0, h * 0.1);
  for (const fx of [-0.3, 0.05, 0.32]) {
    const x = fx * w, z = h * (0.28 + R() * 0.12);
    k.part(GEO.cyl, M.trunk, 0.035, 0.12, 0.035, x, 0.03, z);
    k.part(GEO.ico, R() < 0.5 ? M.leaf : M.leafLight, 0.2, 0.18, 0.2, x, 0.2, z);
  }
  bake(k.root);
  return { object: k.root };
};

// ---------- Pyramiden-Hochhaus (Transamerica-Stil, höchstes Gebäude der Stadt) ----------
let pyramidGeos: { seg: THREE.BufferGeometry; y: number; hgt: number; glass: boolean }[] | null = null;
const TOWER_HW = 0.27; // halbe Breite am Boden
const TOWER_H = 2.6; // Höhe der (gedachten) Spitze
const halfWidthAt = (y: number) => TOWER_HW * (1 - y / TOWER_H);
function pyramidSegments() {
  if (pyramidGeos) return pyramidGeos;
  pyramidGeos = [];
  let y = 0.04;
  let glass = true;
  while (y < 2.15) {
    const hgt = glass ? 0.04 : y < 0.2 ? 0.1 : 0.17;
    const inset = glass ? 0.985 : 1;
    const g = new THREE.CylinderGeometry(halfWidthAt(y + hgt) * Math.SQRT2 * inset, halfWidthAt(y) * Math.SQRT2 * inset, hgt, 4, 1)
      .rotateY(Math.PI / 4)
      .translate(0, hgt / 2, 0);
    pyramidGeos.push({ seg: g, y, hgt, glass });
    y += hgt;
    glass = !glass;
  }
  return pyramidGeos;
}

const pyramidTower: PropBuilder = (ctx) => {
  const k = new Kit();
  const s = Math.min(ctx.w, ctx.h);
  k.root.scale.setScalar(s);
  k.box(M.stone, 0.94, 0.04, 0.94);
  k.box(M.paving, 0.8, 0.012, 0.8, 0, 0.04, 0);
  // Fuß mit Arkaden
  k.box(M.windowDim, TOWER_HW * 2 + 0.04, 0.12, TOWER_HW * 2 + 0.04, 0, 0.04, 0);
  for (const [x, z] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.36], [0.36, -0.36]]) k.part(GEO.ico, M.leafLight, 0.12, 0.12, 0.12, x, 0.1, z);
  let top = 0;
  for (const { seg, y, hgt, glass } of pyramidSegments()) {
    k.part(seg, glass ? M.towerGlass : M.cream, 1, 1, 1, 0, y + 0.12, 0);
    top = y + hgt + 0.12;
  }
  // Krone und Spitze
  const hw = halfWidthAt(top - 0.12);
  k.part(GEO.pyramid, M.cream, hw * 2.1, 0.26, hw * 2.1, 0, top, 0);
  k.part(GEO.cone, M.white, 0.04, 0.34, 0.04, 0, top + 0.2, 0);
  k.part(GEO.ico, beaconMat, 0.05, 0.05, 0.05, 0, top + 0.55, 0);
  // Die zwei "Flügel" (Aufzugsschächte) links und rechts
  for (const sx of [-1, 1]) k.box(M.cream, 0.07, 0.62, 0.13, sx * (halfWidthAt(1.75) + 0.02), 1.38, 0);
  bake(k.root);
  return {
    object: k.root,
    update(t) {
      beaconMat.emissiveIntensity = t % 2 < 0.25 ? 3 : 0.25;
    },
  };
};

// ---------- Häuser (1 × 1 oder 2 × 1): gemischte kleine Häuser ----------
const houses: PropBuilder = (ctx) => {
  const k = new Kit();
  const R = rng(seedOf(ctx));
  const w = ctx.w, h = ctx.h;
  for (let tx = 0; tx < w; tx++) {
    for (let tz = 0; tz < h; tz++) {
      const cx = tx - w / 2 + 0.5, cz = tz - h / 2 + 0.5;
      k.box(M.grass, 0.94, 0.025, 0.94, cx, 0, cz);
      for (const side of [-1, 1]) {
        const bw = 0.32 + R() * 0.1, bh = 0.24 + R() * 0.2, bd = 0.32 + R() * 0.1;
        const x = cx + side * 0.22, z = cz + (R() - 0.5) * 0.24;
        const color = mat(PASTELS[Math.floor(R() * PASTELS.length)]);
        k.box(color, bw, bh, bd, x, 0.02, z);
        if (R() < 0.7) {
          k.part(GEO.gable, R() < 0.5 ? M.roof : M.sonnet, bw + 0.04, 0.2, bd + 0.04, x, 0.02 + bh, z);
        } else {
          k.box(M.cream, bw + 0.03, 0.04, bd + 0.03, x, 0.02 + bh, z);
        }
        const fz = z + bd / 2 + 0.005;
        k.box(M.door, 0.07, 0.12, 0.02, x + side * 0.06, 0.02, fz);
        k.box(R() < 0.75 ? M.window : M.windowDim, 0.08, 0.07, 0.02, x - side * 0.07, 0.02 + bh * 0.55, fz);
      }
      if (R() < 0.6) k.part(GEO.ico, M.leafLight, 0.14, 0.12, 0.14, cx + (R() - 0.5) * 0.3, 0.05, cz + 0.38);
    }
  }
  bake(k.root);
  return { object: k.root };
};

// ---------- Cable Car (2 × 1): fährt langsam auf seinen Schienen hin und her ----------
const cableCar: PropBuilder = (ctx) => {
  const k = new Kit();
  const L = Math.max(ctx.w, ctx.h);
  const inner = new THREE.Group();
  if (ctx.h > ctx.w) inner.rotation.y = Math.PI / 2; // Strecke entlang der langen Seite
  k.root.add(inner);
  // Straße mit Schienen und Kabelschlitz
  k.box(M.stone, L * 0.98, 0.03, 0.6, 0, 0, 0, inner);
  k.box(M.paving, L * 0.98, 0.032, 0.08, 0, 0, 0.36, inner);
  k.box(M.paving, L * 0.98, 0.032, 0.08, 0, 0, -0.36, inner);
  for (const z of [-0.11, 0.11]) k.box(M.steel, L * 0.96, 0.02, 0.025, 0, 0.03, z, inner);
  k.box(M.chassis, L * 0.96, 0.012, 0.02, 0, 0.03, 0, inner);

  // Wagen
  const car = new THREE.Group();
  inner.add(car);
  k.box(M.chassis, 0.7, 0.06, 0.28, 0, 0.04, 0, car);
  k.box(M.red, 0.82, 0.15, 0.36, 0, 0.09, 0, car);
  k.box(M.cream, 0.62, 0.17, 0.34, 0, 0.24, 0, car);
  for (const z of [-0.172, 0.172]) for (let i = 0; i < 5; i++) k.box(M.window, 0.09, 0.1, 0.012, -0.24 + i * 0.12, 0.28, z, car);
  // offene Enden mit Haltestangen und Bänken
  for (const sx of [-1, 1]) {
    for (const z of [-0.15, 0.15]) k.part(GEO.cyl, M.red, 0.02, 0.17, 0.02, sx * 0.39, 0.24, z, car);
    k.box(M.wood, 0.08, 0.03, 0.3, sx * 0.36, 0.24, 0, car);
    k.part(GEO.ico, M.lamp, 0.045, 0.045, 0.045, sx * 0.415, 0.16, 0, car);
  }
  k.box(M.red, 0.88, 0.035, 0.4, 0, 0.41, 0, car);
  k.box(M.cream, 0.5, 0.045, 0.22, 0, 0.445, 0, car);
  bake(k.root, [car]);

  const travel = Math.max(0, L / 2 - 0.46);
  const phase = seedOf(ctx);
  return {
    object: k.root,
    update(t) {
      const u = Math.sin(t * 0.35 + phase);
      car.position.x = travel * u;
      car.position.y = Math.abs(Math.sin(t * 9)) * 0.004 * Math.abs(Math.cos(t * 0.35 + phase));
    },
  };
};

// ---------- Baum: runder Laubbaum oder windschiefe Monterey-Zypresse, wiegt sich leicht ----------
const tree: PropBuilder = (ctx) => {
  const k = new Kit();
  const R = rng(seedOf(ctx));
  const sway = new THREE.Group();
  k.root.add(sway);
  k.part(GEO.ico, M.rock, 0.26, 0.06, 0.26, 0, 0, 0); // Erdhügel am Stamm
  if (R() < 0.5) {
    k.part(GEO.cyl, M.trunk, 0.07, 0.34, 0.07, 0, 0, 0, sway);
    k.part(GEO.ico, M.leaf, 0.46, 0.4, 0.46, 0, 0.46, 0, sway);
    k.part(GEO.ico, M.leafLight, 0.32, 0.3, 0.32, 0.1, 0.62, 0.06, sway);
    k.part(GEO.ico, M.leafDark, 0.3, 0.26, 0.3, -0.13, 0.4, -0.04, sway);
  } else {
    const t1 = k.part(GEO.cyl, M.trunk, 0.06, 0.4, 0.06, 0, 0, 0, sway);
    t1.rotation.z = -0.25;
    k.part(GEO.ico, M.leafDark, 0.62, 0.2, 0.42, 0.12, 0.42, 0, sway);
    k.part(GEO.ico, M.leaf, 0.44, 0.18, 0.32, 0.2, 0.54, 0.02, sway);
  }
  sway.rotation.y = R() * Math.PI * 2;
  bake(k.root, [sway]);
  const phase = R() * 6;
  const baseY = sway.rotation.y;
  return {
    object: k.root,
    update(t) {
      sway.rotation.set(Math.sin(t * 0.9 + phase) * 0.02, baseY, Math.sin(t * 1.2 + phase) * 0.035);
    },
  };
};

// ---------- Palme: gebogener Stamm, hängende Wedel, Krone wiegt sich ----------
const palm: PropBuilder = (ctx) => {
  const k = new Kit();
  const R = rng(seedOf(ctx));
  const lean = new THREE.Group();
  lean.rotation.y = R() * Math.PI * 2;
  k.root.add(lean);
  k.part(GEO.ico, M.rock, 0.2, 0.05, 0.2, 0, 0, 0);
  const segs = 7, segH = 0.13;
  let x = 0;
  for (let i = 0; i < segs; i++) {
    const r = 0.1 - i * 0.006;
    k.part(GEO.cyl, i % 2 ? M.palmTrunkDark : M.palmTrunk, r, segH + 0.01, r, x, i * segH, 0, lean);
    x += 0.006 + i * 0.006;
  }
  const crown = new THREE.Group();
  crown.position.set(x, segs * segH, 0);
  lean.add(crown);
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const f = new THREE.Group();
    f.rotation.y = (i / fronds) * Math.PI * 2 + R() * 0.3;
    crown.add(f);
    const leafM = i % 2 ? M.palmLeaf : M.palmLeafDark;
    const a = 0.95 + R() * 0.2;
    const inner = k.part(GEO.cyl, leafM, 0.025, 0.22, 0.09, 0, 0, 0, f);
    inner.rotation.z = -a;
    const tip = k.part(GEO.spike, leafM, 0.025, 0.26, 0.09, Math.sin(a) * 0.22, Math.cos(a) * 0.22, 0, f);
    tip.rotation.z = -(a + 0.75);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.part(GEO.ico, M.coconut, 0.06, 0.06, 0.06, Math.cos(a) * 0.05, -0.04, Math.sin(a) * 0.05, crown);
  }
  bake(k.root, [crown]);
  const phase = R() * 6;
  return {
    object: k.root,
    update(t) {
      crown.rotation.z = Math.sin(t * 1.3 + phase) * 0.06;
      crown.rotation.x = Math.sin(t * 0.8 + phase) * 0.03;
    },
  };
};

export const CITY_PROPS: Record<string, PropBuilder> = { claudeHQ, hill, paintedLadies, pyramidTower, houses, cableCar, tree, palm };
