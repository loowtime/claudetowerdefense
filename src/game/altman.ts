// RAM-Gegner in 3D: ein Voxel-Kopf (Karikatur, gleicher Voxel-Stil wie Clawd) über einem hängenden weißen
// Geister-T-Shirt mit schwarzem OpenAI-Knoten. Der Kopf neigt sich ständig nach links und rechts, das Shirt schwingt nach.
// Hinter ihm hängen 1–3 RAM-Riegel an Kabeln und folgen ihm auf dem Pfad.
// Stärkere Gegner (STRONG: rack, stargate) tragen ein rotes Shirt und schwarze RAM-Riegel.
// Treffer: der hinterste Riegel zerbricht in Splitter. Ohne RAM fliegt nur der Geist; platzt der, gibt es Konfetti.
//
// Gesicht anpassen: FACE ist die Vorderansicht, ein Zeichen = ein Voxel (Legende bei COLORS).
// Shirt-Aufdruck: OPENAI_KNOT. Vorschau: npm run dev → /scripts/assets/altman.html
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Enemy } from './engine';

/** RAM-Riegel pro Gegnertyp. Nur diese Typen zeichnet AltmanView, alle anderen weiter view.ts. */
/** Abstand der Riegel auf dem Pfad; spacing in content.ts muss dazu passen (Test in engine.test.ts). */
export const RAM_GAP = 0.75;
export const RAM_STICKS: Record<string, number> = { ram64: 3, ram16: 2, ram8: 1, altman: 0, rack: 3, stargate: 3 };
/** Stärkere Stufen: rotes Shirt, schwarzer RAM. Größe kommt über scale aus content.ts. */
const STRONG = new Set(['rack', 'stargate']);

// Breite freie Stirn, kurzer Seitenschwung, tiefe kleine Augen, lange Nase und ein einseitiges Lächeln.
// prettier-ignore
const FACE = [
  '......HHHHHH......',
  '....HHHHHHHHHH....',
  '...HHHHHHHHHHHH...',
  '..HHHHHHhHHHHHHH..',
  '..HHHHHHHHpSSSHH..',
  '..HHHSSSSSSSSSHH..',
  '..HhSSSSSSSSSSgH..',
  '..HSSSSSSSSSSSSg..',
  '..sSSSSSSSSSSSSs..',
  '..sSBBBBSSBBBBSs..',
  '..sSsEWsSSsWESss..',
  '..sSSssSSNSSssSs..',
  '..sSSSSSSNNSSSSs..',
  '..sSSSSSSNNSSSSs..',
  '...sSSSsnSSSSSs...',
  '...sSLSSSSSLLSs...',
  '....sSLLLLLSSs....',
  '....sSSSssSSSs....',
  '.....sSSSSSSs.....',
  '......ssssss......',
];

// 18×18-Pixelmaske nach der OpenAI-Kontur (Simple Icons v14, openai.svg).
// Sechs verschlungene Bänder mit versetzten Durchlässen und freiem Zentrum, keine Blütenblätter.
// Der Knoten ersetzt den Text: beides wäre auf diesem weltmaßgleichen Shirt nicht lesbar.
// prettier-ignore
const OPENAI_KNOT = [
  '......####........',
  '.....##..####.....',
  '....#....######...',
  '...##..###.....#..',
  '.####.##...#...##.',
  '.#.##.#..#####..#.',
  '##.##.#.##...####.',
  '#..##.##..##...##.',
  '##.##.#....###..#.',
  '.#..###....#.##.##',
  '.##...##..##.##..#',
  '.####...##.#.##.##',
  '.#..#####..#.##.#.',
  '.##...#...##.####.',
  '..#.....###..##...',
  '...######....#....',
  '.....####..##.....',
  '........####......',
] as const;

const COLORS: Record<string, number> = {
  H: 0x302a27, // Dunkelbraunes Haar
  h: 0x51453b, // Zurückhaltende Strähnen im Seitenschwung
  g: 0x81796e, // Wenig Grau an den Schläfen
  p: 0xd9a888, // Scheitel (Kopfhaut)
  S: 0xeab894, // Haut
  s: 0xd49c78, // Haut im Schatten (Seiten)
  B: 0x2e2018, // Brauen
  W: 0xf4f1ea, // Augenweiß
  E: 0x2b4a66, // Iris
  N: 0xd9a07e, // Nasenrücken
  n: 0xb78265, // Nasenschatten
  L: 0xa96f5e, // Schmaler geschlossener Mund
  T: 0xf2f0ea, // T-Shirt (weiß)
  c: 0xd6d1c7, // Kragen
  R: 0xc8322d, // T-Shirt der stärkeren Gegner (rot)
  r: 0x9e2420, // roter Kragen
  w: 0x1a1a1a, // Aufdruck (schwarz)
};

const HEAD_V = 0.044; // 18×20 statt 14×16: gleiche Höhe, Breite +0,022 Welteinheiten
const HEAD_DEPTH = 12; // Tiefe 0,528 statt 0,55 Welteinheiten
const SHIRT_V = 0.028; // Shirt feiner, damit der Aufdruck lesbar ist
const SHIRT_W = 32;
const SHIRT_H = 24;
const SHIRT_DEPTH = 9;
const MODEL_SCALE = 0.72; // Gesamtgröße im Spiel (1 Tile = 1)
const HOVER = 0.1; // Saum über dem Boden
const RAM_HEIGHT = 0.5;
const MAX = 512;
const MAX_PARTICLES = 800;
const GRAVITY = 6;

type Voxels = Map<string, number>;
type Grid = { w: number; h: number; depth: number; size: number };
const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** Füllt eine Vorderansicht in die Tiefe; Ränder abgerundet, Vorderseite trägt die Rasterfarbe. */
function extrude(rows: string[], depth: number, inner: (ch: string, x: number, y: number, z: number, edge: boolean) => number): Voxels {
  const vox: Voxels = new Map();
  rows.forEach((row, y) => {
    const first = row.search(/[^.]/);
    const last = row.length - 1 - [...row].reverse().join('').search(/[^.]/);
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const edge = x === first || x === last;
      for (let z = 0; z < depth; z++) {
        if (edge && (z === 0 || z === depth - 1)) continue;
        vox.set(key(x, y, z), z === depth - 1 ? COLORS[ch] : inner(ch, x, y, z, edge));
      }
    }
  });
  return vox;
}

function buildHead(): Voxels {
  const vox = extrude(FACE, HEAD_DEPTH, (ch, _x, y, z, edge) =>
    'Hhgp'.includes(ch) || (z < 4 && y <= 15) || (edge && y <= 7) ? COLORS.H : edge ? COLORS.s : COLORS.S,
  );
  FACE.forEach((row, y) => [...row].forEach((ch, x) => ch === 'N' && vox.set(key(x, y, HEAD_DEPTH), COLORS.N))); // Nase steht vor
  // Kurzer, flacher Seitenschwung passend zum 18×20-Raster; keine hohe Haartolle.
  for (let x = 4; x < 13; x++) for (let z = 3; z < HEAD_DEPTH - 1; z++) vox.set(key(x, -1, z), COLORS.H);
  for (const y of [10, 11, 12]) for (const z of [5, 6]) vox.set(key(1, y, z), COLORS.s), vox.set(key(FACE[0].length - 2, y, z), COLORS.s); // Ohren
  return vox;
}

/** Geister-Shirt: Schultern, hängende Ärmel, ausgefranster Saum, Aufdruck vorn. */
function buildShirt(body: 'T' | 'R', collarCh: 'c' | 'r'): Voxels {
  const rows: string[] = [];
  for (let y = 0; y < SHIRT_H; y++) {
    let row = '';
    for (let x = 0; x < SHIRT_W; x++) {
      const shoulder = y === 0 ? x >= 7 && x < SHIRT_W - 7 : y === 1 ? x >= 3 && x < SHIRT_W - 3 : true;
      const sleeve = x < 4 || x >= SHIRT_W - 4;
      const torso = x >= 4 && x < SHIRT_W - 4;
      const hem = [3, 2, 1, 0, 1, 2][x % 6]; // Geister-Zacken
      const inSleeve = sleeve && y < 7 + (x % 2) * 2;
      const inTorso = torso && y < SHIRT_H - 4 + hem;
      const collar = y <= 1 && x >= 11 && x < SHIRT_W - 11;
      row += shoulder && (inSleeve || inTorso) ? (collar ? collarCh : body) : '.';
    }
    rows.push(row);
  }
  // Vorderseite färben, keine zusätzlichen Voxel, Materialien oder Draw-Calls.
  const x0 = (SHIRT_W - OPENAI_KNOT[0].length) / 2;
  OPENAI_KNOT.forEach((line, y) => [...line].forEach((pixel, x) => {
    if (pixel !== '#') return;
    const row = rows[y + 2]; // Unter dem Kragen, über den Saumzacken
    rows[y + 2] = row.slice(0, x0 + x) + 'w' + row.slice(x0 + x + 1);
  }));
  return extrude(rows, SHIRT_DEPTH, (ch) => (ch === collarCh ? COLORS[collarCh] : COLORS[body]));
}

/** Nur sichtbare Voxel-Flächen. Ursprung: unten mittig. */
function mesh(vox: Voxels, g: Grid): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const dirs: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const h = g.size / 2;
  for (const [k, color] of vox) {
    const [x, y, z] = k.split(',').map(Number);
    c.set(color);
    // Welt: x nach rechts (Sicht von vorn), y nach oben (Rasterzeile 0 = oben), z nach vorn
    const cx = (x - g.w / 2 + 0.5) * g.size;
    const cy = (g.h - y - 0.5) * g.size;
    const cz = (z - g.depth / 2 + 0.5) * g.size;
    for (const [dx, dy, dz] of dirs) {
      if (vox.has(key(x + dx, y + dy, z + dz))) continue;
      const n = [dx, -dy, dz];
      const a = dx ? [0, 1, 0] : [1, 0, 0];
      const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        pos.push(cx + (n[0] + a[0] * s + b[0] * t) * h, cy + (n[1] + a[1] * s + b[1] * t) * h, cz + (n[2] + a[2] * s + b[2] * t) * h);
        nor.push(n[0], n[1], n[2]);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

function colorBox(w: number, h: number, d: number, x: number, y: number, z: number, color: number) {
  const geo = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const c = new THREE.Color(color);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

/** RAM-Riegel (DIMM): Platine, je 4 Chips vorn und hinten, Aufkleber, goldene Kontakte mit Kerbe. Länge entlang X. */
function dimm(board = 0x1e6a3a, chip = 0x161616): THREE.BufferGeometry {
  const L = 0.6, H = 0.17, T = 0.018;
  const parts = [colorBox(L, H, T, 0, 0, 0, board)];
  for (const side of [1, -1]) {
    for (let i = 0; i < 4; i++) parts.push(colorBox(0.11, 0.085, 0.014, -0.21 + i * 0.14, 0.01, side * (T / 2 + 0.006), chip));
  }
  parts.push(colorBox(0.2, 0.035, 0.016, 0, 0.065, T / 2 + 0.007, 0xf4f1ea)); // Aufkleber
  for (let i = 0; i < 20; i++) {
    const x = -L / 2 + 0.03 + i * 0.0285;
    if (Math.abs(x - 0.05) < 0.02) continue; // Kerbe
    parts.push(colorBox(0.018, 0.03, T + 0.004, x, -H / 2 + 0.015, 0, 0xe2b04f));
  }
  return mergeGeometries(parts)!;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.count = 0;
  m.frustumCulled = false; // Instanzen liegen weit weg vom Ursprung der Geometrie
  return m;
}

/** Punkt auf dem Engine-Pfad bei Strecke d (gleiche Rechnung wie pointAt in engine.ts).
 *  d < 0 (Riegel eines gerade gespawnten Gegners): vor dem Pfadanfang in Richtung des ersten Segments verlängert,
 *  damit die Riegel nicht alle auf einem Punkt quer stehen. */
function pointAt(path: Enemy['path'], d: number, out: THREE.Vector3) {
  if (d < 0) {
    const a = path.pts[0], b = path.pts[1], len = path.lens[0] || 1;
    return out.set(a.x + ((b.x - a.x) / len) * d, 0, a.y + ((b.y - a.y) / len) * d);
  }
  for (let i = 0; i < path.lens.length; i++) {
    if (d <= path.lens[i]) {
      const t = path.lens[i] ? d / path.lens[i] : 0;
      const a = path.pts[i], b = path.pts[i + 1];
      return out.set(a.x + (b.x - a.x) * t, 0, a.y + (b.y - a.y) * t);
    }
    d -= path.lens[i];
  }
  const last = path.pts[path.pts.length - 1];
  return out.set(last.x, 0, last.y);
}

const RAM_BITS = [0x1e6a3a, 0x2f8a4e, 0x161616, 0xe2b04f];
const GHOST_BITS = [0xeab894, 0x3b2a20, 0xf2f0ea, 0x1a1a1a, 0x1e6a3a, 0xe2b04f];
const STRONG_BITS = [0xc8322d, 0x9e2420, 0x141414, 0x3a3a3a, 0xe2b04f, 0xeab894];
const SHIRT_HEIGHT = SHIRT_H * SHIRT_V;

// Voxel-Meshing kostet spürbar Zeit: einmal pro App bauen und von allen Ansichten teilen
// (Menü-Vorschau, Kartenfotos, Partie). Werden nie freigegeben.
let cache: Record<'head' | 'shirt' | 'redShirt' | 'ram' | 'blackRam' | 'cable' | 'bit', THREE.BufferGeometry> | null = null;
function geometries() {
  const shirtGrid = { w: SHIRT_W, h: SHIRT_H, depth: SHIRT_DEPTH, size: SHIRT_V };
  return (cache ??= {
    head: mesh(buildHead(), { w: FACE[0].length, h: FACE.length, depth: HEAD_DEPTH, size: HEAD_V }),
    shirt: mesh(buildShirt('T', 'c'), shirtGrid),
    redShirt: mesh(buildShirt('R', 'r'), shirtGrid),
    ram: dimm(),
    blackRam: dimm(0x141414, 0x2e2e2e),
    cable: new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0),
    bit: new THREE.BoxGeometry(0.06, 0.06, 0.06),
  });
}

export class AltmanView {
  private readonly head: THREE.InstancedMesh;
  private readonly shirt: THREE.InstancedMesh;
  private readonly redShirt: THREE.InstancedMesh;
  private readonly ram: THREE.InstancedMesh;
  private readonly blackRam: THREE.InstancedMesh;
  private readonly cables: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private readonly meshes: THREE.InstancedMesh[];
  private readonly p = { pos: new Float32Array(MAX_PARTICLES * 3), vel: new Float32Array(MAX_PARTICLES * 3), life: new Float32Array(MAX_PARTICLES), next: 0 };
  private readonly color = new THREE.Color();
  private readonly base = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly out = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly neck = new THREE.Vector3(0, SHIRT_HEIGHT - 0.02, 0);
  private readonly scl = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(private readonly scene: THREE.Scene) {
    const g = geometries();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.head = instanced(g.head, mat, MAX);
    this.shirt = instanced(g.shirt, mat, MAX);
    this.redShirt = instanced(g.redShirt, mat, MAX);
    this.ram = instanced(g.ram, mat, MAX * 3);
    this.blackRam = instanced(g.blackRam, mat, MAX * 3);
    this.cables = instanced(g.cable, new THREE.MeshLambertMaterial({ color: 0x222222 }), MAX * 3);
    this.bits = instanced(g.bit, new THREE.MeshBasicMaterial(), MAX_PARTICLES);
    this.bits.count = MAX_PARTICLES;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.bits.setMatrixAt(i, this.hidden);
      this.bits.setColorAt(i, this.color.set(0xffffff));
    }
    this.meshes = [this.head, this.shirt, this.redShirt, this.ram, this.blackRam, this.cables, this.bits];
    scene.add(...this.meshes);
  }

  /** Zeichnet alle RAM-Gegner. time in Sekunden, dt für Partikel (0 = Pause). */
  sync(enemies: readonly Enemy[], time: number, camera: THREE.Camera, dt: number) {
    this.head.count = this.shirt.count = this.redShirt.count = this.ram.count = this.blackRam.count = this.cables.count = 0;
    for (const e of enemies) {
      const sticks = RAM_STICKS[e.type];
      if (sticks === undefined || this.head.count >= MAX) continue;
      const i = this.head.count++;
      const strong = STRONG.has(e.type);
      const shirt = strong ? this.redShirt : this.shirt;
      const ram = strong ? this.blackRam : this.ram;
      const s = (e.scale ?? 1) * MODEL_SCALE;

      // Geist: schwebt, schaut zur Kamera (nur um Y gedreht), Shirt schwingt leicht
      const yaw = Math.atan2(camera.position.x - e.x, camera.position.z - e.y);
      const sway = Math.sin(time * 2.2 + e.id) * 0.1;
      this.v.set(e.x, HOVER + Math.sin(time * 3 + e.id) * 0.05, e.y);
      this.quat.setFromEuler(this.euler.set(0, yaw, sway));
      this.base.compose(this.v, this.quat, this.scl.setScalar(s));
      shirt.setMatrixAt(shirt.count++, this.base);

      // Kopf neigt sich ständig nach links und rechts, Drehpunkt am Hals
      const tilt = Math.sin(time * 3.2 + e.id * 1.3) * 0.38 - sway;
      this.local.compose(this.neck, this.quat.setFromEuler(this.euler.set(-0.08, 0, tilt)), this.one);
      this.head.setMatrixAt(i, this.out.multiplyMatrices(this.base, this.local));

      // RAM-Riegel folgen auf dem Pfad, verbunden mit Kabeln (Start: Rücken des Shirts)
      this.a.set(e.x, HOVER + SHIRT_HEIGHT * 0.6 * s, e.y);
      for (let k = 1; k <= sticks; k++) {
        pointAt(e.path, e.d - k * RAM_GAP * (e.scale ?? 1), this.v);
        pointAt(e.path, e.d - k * RAM_GAP * (e.scale ?? 1) + 0.05, this.b); // Richtung entlang des Pfads
        const heading = Math.atan2(this.b.x - this.v.x, this.b.z - this.v.z) - Math.PI / 2;
        this.v.y = (RAM_HEIGHT + Math.sin(time * 3 + e.id + k * 0.9) * 0.08) * (e.scale ?? 1);
        this.quat.setFromEuler(this.euler.set(0, heading, Math.sin(time * 2.5 + k + e.id) * 0.25));
        ram.setMatrixAt(ram.count++, this.out.compose(this.v, this.quat, this.scl.setScalar(0.95 * (e.scale ?? 1))));
        this.cable(this.a, this.v);
        this.a.copy(this.v);
      }
    }
    this.updateParticles(dt);
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  private cable(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = this.b.subVectors(to, from);
    const len = dir.length();
    if (len < 1e-4) return;
    this.quat.setFromUnitVectors(this.up, dir.divideScalar(len));
    this.cables.setMatrixAt(this.cables.count++, this.out.compose(from, this.quat, this.scl.set(1, len, 1)));
  }

  /** Aufrufen, wenn die Engine einen Gegner platzen lässt (Event enemyKilled). */
  pop(e: Enemy) {
    const sticks = RAM_STICKS[e.type];
    if (sticks === undefined) return;
    const s = e.scale ?? 1;
    if (STRONG.has(e.type)) {
      // Starker Gegner platzt ganz (rotes Shirt, schwarzer RAM), heraus kommen die schwächeren Stufen
      this.burst(e.x, HOVER + SHIRT_HEIGHT * MODEL_SCALE * s, e.y, 64, STRONG_BITS, 3.6);
    } else if (sticks > 0) {
      pointAt(e.path, e.d - sticks * RAM_GAP * s, this.v); // der hinterste Riegel zerbricht
      this.burst(this.v.x, RAM_HEIGHT * s, this.v.z, 18, RAM_BITS, 2.2);
    } else {
      this.burst(e.x, HOVER + SHIRT_HEIGHT * MODEL_SCALE * s, e.y, 56, GHOST_BITS, 3.4);
    }
  }

  private burst(x: number, y: number, z: number, n: number, colors: number[], speed: number) {
    const { pos, vel, life } = this.p;
    for (let k = 0; k < n; k++) {
      const i = this.p.next;
      this.p.next = (i + 1) % MAX_PARTICLES;
      pos.set([x, y, z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const r = speed * (0.4 + Math.random() * 0.6);
      vel.set([Math.cos(a) * r * 0.6, 1 + Math.random() * speed, Math.sin(a) * r * 0.6], i * 3);
      life[i] = 0.6 + Math.random() * 0.5;
      this.bits.setColorAt(i, this.color.set(colors[k % colors.length]));
    }
  }

  private updateParticles(dt: number) {
    const { pos, vel, life } = this.p;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        this.bits.setMatrixAt(i, this.hidden);
        continue;
      }
      vel[i * 3 + 1] -= GRAVITY * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] = Math.max(0.03, pos[i * 3 + 1] + vel[i * 3 + 1] * dt);
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      this.local.makeTranslation(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      this.bits.setMatrixAt(i, this.local.scale(this.scl.setScalar(Math.min(1, life[i] * 3))));
    }
  }

  dispose() {
    for (const m of this.meshes) {
      this.scene.remove(m); // Geometrien bleiben im Modul-Cache (geometries())
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
