// Dörfer am Rand des Geschehens: Häuser, Menschen, Schafe und Hühner auf Feldern abseits des Pfads
// (dort, wo keine schießenden Türme stehen dürfen). Die Bewohner laufen gemütlich herum.
// Wird in der Nähe ein Rechenzentrum gebaut, erschrecken alle (Hüpfer + "!") und rennen vom Lärm weg bis vom Spielfeld.
// Steht ein Haus genau auf dem Bauplatz, wird es plattgemacht.
// Alles per InstancedMesh (ein Mesh pro Körperteil), keine Allokationen pro Frame.
import * as THREE from 'three';
import type { TowerDef } from '../shared/types';
import type { Game, Tower } from './engine';

/** So weit reicht der Lärm eines Rechenzentrums (Tiles). Gleich groß wie die Schallwellen in view.ts. */
export const LOUD_RADIUS = 3;
/** Laut sind Gebäude, die nicht schießen, aber Credits verdienen (Rechenzentrum). */
export const isLoud = (def: TowerDef) => def.damage === 0 && (def.income ?? 0) > 0;

type Kind = 'person' | 'sheep' | 'chicken';
type State = 'idle' | 'scared' | 'flee' | 'gone';

interface Critter {
  kind: Kind;
  x: number; z: number;
  homeX: number; homeZ: number;
  tx: number; tz: number; wait: number; // Wanderziel und Pause
  dir: number; // Blickrichtung um Y, 0 = +Z
  state: State;
  t: number; // Zeit im aktuellen Zustand
  alarm: number; // > 0: Sekunden, bis die Schallwelle ankommt
  fleeX: number; fleeZ: number;
  phase: number;
  color: THREE.Color;
}

interface House { x: number; z: number; c: number; r: number; rot: number; alive: boolean; wall: THREE.Color; roof: THREE.Color }

const WALK = { person: 0.25, sheep: 0.18, chicken: 0.32 };
const RUN = { person: 2.1, sheep: 2.6, chicken: 3.1 };
const SCARE_TIME = 0.4;
const HEAD = { person: 0.33, sheep: 0.26, chicken: 0.2 }; // Höhe des "!"
const SHIRTS = [0x6a9bcc, 0xd97757, 0x8fb8a3, 0xe2b04f, 0xb8a7ff, 0xc0392b];
const WALLS = [0xe9dcc8, 0xd8c8b0, 0xf3ece2];
const ROOFS = [0xa0442a, 0x7a3a24, 0x6b5446];

// Körperteile pro Art: Geometrie (Ursprung am Boden, Blick +Z) und Farbe ("own" = Farbe des Tiers bzw. Hemds).
type Part = { geo: THREE.BufferGeometry; color: number | 'own' };
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const PARTS: Record<Kind, Part[]> = {
  person: [
    { geo: box(0.08, 0.07, 0.06, 0, 0.035, 0), color: 0x3a3330 }, // Beine
    { geo: box(0.1, 0.12, 0.07, 0, 0.13, 0), color: 'own' }, // Hemd
    { geo: box(0.08, 0.08, 0.08, 0, 0.235, 0), color: 0xf0c8a0 }, // Kopf
  ],
  sheep: [
    { geo: box(0.14, 0.05, 0.08, 0, 0.025, 0), color: 0x2a2420 }, // Beine
    { geo: box(0.18, 0.11, 0.13, 0, 0.11, 0), color: 'own' }, // Wolle
    { geo: box(0.07, 0.07, 0.07, 0, 0.14, 0.1), color: 0x2a2420 }, // Kopf
  ],
  chicken: [
    { geo: box(0.08, 0.07, 0.09, 0, 0.07, 0), color: 'own' }, // Körper
    { geo: box(0.03, 0.03, 0.03, 0, 0.125, 0.035), color: 0xd8401c }, // Kamm
    { geo: box(0.02, 0.02, 0.03, 0, 0.1, 0.06), color: 0xffb23c }, // Schnabel
  ],
};

export class VillageView {
  private readonly critters: Critter[] = [];
  private readonly houses: House[] = [];
  private readonly loud: { x: number; z: number }[] = [];
  private readonly meshes = {} as Record<Kind, THREE.InstancedMesh[]>;
  private readonly houseMeshes: THREE.InstancedMesh[];
  private readonly alert: THREE.InstancedMesh;
  private readonly tmp = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly cols: number;
  private readonly rows: number;

  constructor(scene: THREE.Scene, game: Game, private readonly onDust: (x: number, z: number) => void) {
    this.cols = game.cols;
    this.rows = game.rows;
    this.generate(game);

    const material = () => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
    const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.color.set(0xffffff));
      scene.add(mesh);
      return mesh;
    };
    for (const kind of Object.keys(PARTS) as Kind[]) {
      const n = this.critters.filter((c) => c.kind === kind).length;
      this.meshes[kind] = PARTS[kind].map((p) => instanced(p.geo, material(), n));
    }
    // Haus: Wände, Dach (vierseitige Pyramide), Tür.
    this.houseMeshes = [
      instanced(box(0.42, 0.3, 0.38, 0, 0.15, 0), material(), this.houses.length),
      instanced(new THREE.ConeGeometry(0.34, 0.24, 4).rotateY(Math.PI / 4).scale(1.25, 1, 1.15).translate(0, 0.42, 0), material(), this.houses.length),
      instanced(box(0.08, 0.14, 0.02, 0, 0.07, 0.195), material(), this.houses.length),
    ];
    // Rotes "!" über erschrockenen Bewohnern.
    const mark = new THREE.BoxGeometry(0.03, 0.09, 0.03).translate(0, 0.075, 0);
    const dot = new THREE.BoxGeometry(0.03, 0.03, 0.03);
    this.alert = instanced(mergeBoxes(mark, dot), new THREE.MeshBasicMaterial({ color: 0xe74c3c }), this.critters.length);
    this.syncHouses();
  }

  // Ein Turm wurde gebaut: Ist er laut, macht er ein Haus auf seinem Feld platt und schreckt die Umgebung auf.
  onTowerPlaced(t: Tower) {
    if (!isLoud(t.def)) return;
    this.loud.push({ x: t.x, z: t.y });
    for (const h of this.houses) {
      if (h.alive && h.c === t.c && h.r === t.r) {
        h.alive = false;
        this.onDust(h.x, h.z);
      }
    }
    this.syncHouses();
    for (const c of this.critters) this.alarm(c, t.x, t.y);
  }

  update(dt: number) {
    if (dt <= 0) return;
    for (const c of this.critters) {
      if (c.state === 'gone') continue;
      c.t += dt;
      if (c.alarm > 0 && (c.alarm -= dt) <= 0) this.setState(c, 'scared');
      if (c.state === 'idle') this.wander(c, dt);
      else if (c.state === 'scared') {
        c.dir = turnTo(c.dir, Math.atan2(c.fleeX, c.fleeZ), dt * 10);
        if (c.t >= SCARE_TIME) this.setState(c, 'flee');
      } else {
        // Flucht: weg vom Lärm, leicht im Zickzack, bis vom Spielfeld.
        const wobble = Math.sin(c.t * 7 + c.phase) * 0.35;
        const vx = c.fleeX - c.fleeZ * wobble, vz = c.fleeZ + c.fleeX * wobble;
        const len = Math.hypot(vx, vz) || 1;
        c.x += (vx / len) * RUN[c.kind] * dt;
        c.z += (vz / len) * RUN[c.kind] * dt;
        c.dir = Math.atan2(vx, vz);
        if (c.x < -1.5 || c.z < -1.5 || c.x > this.cols + 1.5 || c.z > this.rows + 1.5) c.state = 'gone';
      }
    }
    this.syncCritters();
  }

  private alarm(c: Critter, x: number, z: number) {
    if (c.state !== 'idle' || c.alarm > 0) return;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d > LOUD_RADIUS) return;
    c.alarm = 0.05 + d / 5; // die Schallwelle braucht etwas, bis sie ankommt
    const len = d || 1;
    c.fleeX = (c.x - x) / len || 1;
    c.fleeZ = (c.z - z) / len;
  }

  private setState(c: Critter, state: State) {
    c.state = state;
    c.t = 0;
  }

  private wander(c: Critter, dt: number) {
    if (c.wait > 0) {
      c.wait -= dt;
      return;
    }
    const dx = c.tx - c.x, dz = c.tz - c.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.02) {
      c.wait = 0.8 + Math.random() * 2.5;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.42;
      c.tx = c.homeX + Math.cos(a) * r;
      c.tz = c.homeZ + Math.sin(a) * r;
      return;
    }
    const step = Math.min(d, WALK[c.kind] * dt);
    c.x += (dx / d) * step;
    c.z += (dz / d) * step;
    c.dir = turnTo(c.dir, Math.atan2(dx, dz), dt * 6);
  }

  private syncCritters() {
    for (const kind of Object.keys(this.meshes) as Kind[]) for (const m of this.meshes[kind]) m.count = 0;
    this.alert.count = 0;
    const o = this.tmp;
    for (const c of this.critters) {
      if (c.state === 'gone') continue;
      // Hüpfen: kleiner Gang-Wipper, großer Schreck-Hüpfer, schnelles Rennen.
      let hop = 0;
      if (c.state === 'idle') hop = c.wait > 0 ? 0 : Math.abs(Math.sin(c.t * 9 + c.phase)) * 0.015;
      else if (c.state === 'scared') hop = Math.sin(Math.min(1, c.t / SCARE_TIME) * Math.PI) * 0.14;
      else hop = Math.abs(Math.sin(c.t * (c.kind === 'person' ? 16 : 20))) * (c.kind === 'person' ? 0.04 : 0.07);
      o.position.set(c.x, hop, c.z);
      o.rotation.set(0, c.dir, 0);
      o.updateMatrix();
      const parts = PARTS[c.kind], meshes = this.meshes[c.kind];
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i], n = m.count++, col = parts[i].color;
        m.setMatrixAt(n, o.matrix);
        m.setColorAt(n, col === 'own' ? c.color : this.color.set(col));
      }
      if (c.state !== 'idle') {
        o.position.y = hop + HEAD[c.kind] + Math.sin(c.t * 12) * 0.01;
        o.updateMatrix();
        this.alert.setMatrixAt(this.alert.count++, o.matrix);
      }
    }
    for (const kind of Object.keys(this.meshes) as Kind[]) {
      for (const m of this.meshes[kind]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
    this.alert.instanceMatrix.needsUpdate = true;
  }

  private syncHouses() {
    const [walls, roofs, doors] = this.houseMeshes;
    walls.count = roofs.count = doors.count = 0;
    for (const h of this.houses) {
      if (!h.alive) continue;
      this.tmp.position.set(h.x, 0, h.z);
      this.tmp.rotation.set(0, h.rot, 0);
      this.tmp.updateMatrix();
      const i = walls.count++;
      roofs.count++;
      doors.count++;
      walls.setMatrixAt(i, this.tmp.matrix);
      roofs.setMatrixAt(i, this.tmp.matrix);
      doors.setMatrixAt(i, this.tmp.matrix);
      walls.setColorAt(i, h.wall);
      roofs.setColorAt(i, h.roof);
      doors.setColorAt(i, this.color.set(0x4a3c34));
    }
    for (const m of this.houseMeshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // Dörfer auf Feldern, die nicht am Pfad liegen. Gleiche Map = gleiche Dörfer (fester Zufall aus dem Map-Namen).
  private generate(game: Game) {
    const rand = mulberry32(hash(game.map.name ?? 'map'));
    const key = (c: number, r: number) => `${c},${r}`;
    const free = new Set<string>();
    for (let r = 0; r < game.rows; r++) {
      for (let c = 0; c < game.cols; c++) {
        const k = key(c, r);
        if (!game.pathTiles.has(k) && !game.blocked.has(k) && !game.nextToPath(c, r)) free.add(k);
      }
    }
    const tiles = [...free].map((k) => k.split(',').map(Number) as [number, number]);
    shuffle(tiles, rand);
    const centers: [number, number][] = [];
    const maxVillages = Math.min(5, Math.max(1, Math.round(tiles.length / 22)));
    for (const t of tiles) {
      if (centers.length >= maxVillages) break;
      if (centers.every(([c, r]) => Math.hypot(c - t[0], r - t[1]) >= 4)) centers.push(t);
    }
    const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
    for (const [cc, cr] of centers) {
      // Bis zu drei Häuser: Mitte plus freie Nachbarfelder.
      const spots: [number, number][] = [[cc, cr]];
      for (const [dc, dr] of shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][], rand)) {
        if (spots.length < 3 && free.has(key(cc + dc, cr + dr))) spots.push([cc + dc, cr + dr]);
      }
      for (const [c, r] of spots) {
        free.delete(key(c, r));
        this.houses.push({
          c, r, x: c + 0.5 + (rand() - 0.5) * 0.15, z: r + 0.5 + (rand() - 0.5) * 0.15,
          rot: Math.floor(rand() * 4) * (Math.PI / 2) + (rand() - 0.5) * 0.3,
          alive: true, wall: new THREE.Color(pick(WALLS)), roof: new THREE.Color(pick(ROOFS)),
        });
      }
      // Bewohner rund um die Häuser.
      const residents: [Kind, number][] = [['person', 3], ['sheep', 2], ['chicken', 2]];
      for (const [kind, count] of residents) {
        for (let i = 0; i < count; i++) {
          const [c, r] = pick(spots);
          const a = rand() * Math.PI * 2, d = 0.3 + rand() * 0.15;
          const x = c + 0.5 + Math.cos(a) * d, z = r + 0.5 + Math.sin(a) * d;
          const color = kind === 'person' ? pick(SHIRTS) : kind === 'sheep' ? pick([0xf3ece2, 0xe9dcc8, 0xd8d0c4]) : pick([0xf3ece2, 0xa0602a]);
          this.critters.push({
            kind, x, z, homeX: x, homeZ: z, tx: x, tz: z, wait: rand() * 2, dir: rand() * Math.PI * 2,
            state: 'idle', t: rand() * 10, alarm: 0, fleeX: 0, fleeZ: 1, phase: rand() * 10, color: new THREE.Color(color),
          });
        }
      }
    }
  }
}

function turnTo(from: number, to: number, k: number) {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + diff * Math.min(1, k);
}

function mergeBoxes(...geos: THREE.BufferGeometry[]) {
  const positions: number[] = [], normals: number[] = [], index: number[] = [];
  for (const g of geos) {
    const base = positions.length / 3;
    positions.push(...g.attributes.position.array);
    normals.push(...g.attributes.normal.array);
    index.push(...Array.from(g.index!.array, (i) => i + base));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setIndex(index);
  return out;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
