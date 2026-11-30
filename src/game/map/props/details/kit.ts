// Werkzeugkasten für die kleinen Details: gemeinsame Geometrien, Batches (InstancedMesh statt vieler Meshes)
// und Text-Schilder. Ziel: viele winzige Teile pro Tile, aber nur wenige Draw-Calls und keine Allokationen pro Frame.
import * as THREE from 'three';
import { mat } from '../common';

// Einheits-Geometrien, Unterkante auf y = 0, Größe 1. Einmal pro Modul, von allen Details geteilt.
export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  /** Satteldach: dreiseitiges Prisma, First entlang x. */
  roof: new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 6).scale(1, 1, 1.15).translate(0, 0.25, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7, 1).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 7, 1).translate(0, 0.5, 0),
  /** flacher Schirm (Sonnenschirm, Markise) */
  umbrella: new THREE.ConeGeometry(0.5, 0.35, 8, 1).translate(0, 0.175, 0),
  ico: new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0),
  /** Vogelflügel: dünnes Dreieck, Wurzel bei x = 0, Spitze bei x = 1 */
  wing: (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0, 0, 0.5, 1, 0, 0.15, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.15], 3));
    g.computeVertexNormals();
    return g;
  })(),
};

// Weißes Grundmaterial: Farbe kommt pro Instanz (instanceColor). Glow = warm leuchtende Fenster/Lampen am Abend.
const BASE = mat(0xffffff);
const GLOW = mat(0xffffff, { emissive: 0xffc98a, emissiveIntensity: 0.9 });
const METAL = mat(0xffffff, { metalness: 0.6, roughness: 0.4 });
export type Finish = 'base' | 'glow' | 'metal';
const FINISH: Record<Finish, THREE.Material> = { base: BASE, glow: GLOW, metal: METAL };

const _o = new THREE.Object3D();
const _c = new THREE.Color();

/** Sammelt statische Teile und baut am Ende ein InstancedMesh pro (Geometrie, Finish). */
export class Batch {
  private parts = new Map<string, { geo: THREE.BufferGeometry; finish: Finish; m: THREE.Matrix4[]; c: number[] }>();

  /** Teil bei (x, y, z) mit Größe (sx, sy, sz) und Drehung ry (um y), optional rx/rz. */
  add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, finish: Finish = 'base', rx = 0, rz = 0) {
    const key = `${geo.uuid}|${finish}`;
    let p = this.parts.get(key);
    if (!p) this.parts.set(key, (p = { geo, finish, m: [], c: [] }));
    _o.position.set(x, y, z);
    _o.rotation.set(rx, ry, rz, 'YXZ');
    _o.scale.set(sx, sy, sz);
    _o.updateMatrix();
    p.m.push(_o.matrix.clone());
    p.c.push(color);
    return this;
  }

  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, finish: Finish = 'base') {
    return this.add(GEO.box, color, x, y, z, w, h, d, ry, finish);
  }

  build(into: THREE.Group = new THREE.Group()) {
    for (const p of this.parts.values()) {
      const im = new THREE.InstancedMesh(p.geo, FINISH[p.finish], p.m.length);
      p.m.forEach((m, i) => {
        im.setMatrixAt(i, m);
        im.setColorAt(i, _c.set(p.c[i]));
      });
      im.frustumCulled = false;
      into.add(im);
    }
    return into;
  }
}

/**
 * Bewegte Gruppen gleicher Objekte (Autos, Vögel, Surfer): ein InstancedMesh pro Bauteil.
 * Pro Frame: place(i, …) setzt die Lage von Objekt i, die Bauteile folgen. Teile mit `animated` bekommen
 * ihre eigene lokale Matrix über setLocal(i, part, …) (z. B. Flügelschlag).
 */
export class Movers {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private locals: THREE.Matrix4[];
  private perInstanceLocal: (THREE.Matrix4[] | null)[];
  private world: THREE.Matrix4[];
  private tmp = new THREE.Matrix4();

  constructor(
    readonly count: number,
    parts: { geo: THREE.BufferGeometry; color: number | ((i: number) => number); finish?: Finish; at?: [number, number, number]; size?: [number, number, number]; rot?: [number, number, number]; animated?: boolean }[],
  ) {
    this.locals = parts.map((p) => {
      _o.position.set(...(p.at ?? [0, 0, 0]));
      _o.rotation.set(...(p.rot ?? [0, 0, 0]), 'YXZ');
      _o.scale.set(...(p.size ?? [1, 1, 1]));
      _o.updateMatrix();
      return _o.matrix.clone();
    });
    this.perInstanceLocal = parts.map((p) => (p.animated ? Array.from({ length: count }, () => new THREE.Matrix4()) : null));
    this.world = Array.from({ length: count }, () => new THREE.Matrix4());
    for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geo, FINISH[p.finish ?? 'base'], count);
      for (let i = 0; i < count; i++) im.setColorAt(i, _c.set(typeof p.color === 'function' ? p.color(i) : p.color));
      im.frustumCulled = false; // bewegte Instanzen (CLAUDE.md)
      this.meshes.push(im);
      this.group.add(im);
    }
  }

  /** Lage von Objekt i setzen (Position, Gierwinkel, optional Neigung/Rollen, Skalierung). */
  place(i: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) {
    _o.position.set(x, y, z);
    _o.rotation.set(rx, ry, rz, 'YXZ');
    _o.scale.setScalar(s);
    _o.updateMatrix();
    this.world[i].copy(_o.matrix);
  }

  /** Eigene lokale Matrix für ein animiertes Bauteil. */
  setLocal(i: number, part: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx = 1, sy = 1, sz = 1) {
    _o.position.set(x, y, z);
    _o.rotation.set(rx, ry, rz, 'YXZ');
    _o.scale.set(sx, sy, sz);
    _o.updateMatrix();
    this.perInstanceLocal[part]![i].copy(_o.matrix);
  }

  /** Alle Instanz-Matrizen schreiben (einmal pro Frame nach place/setLocal). */
  commit() {
    for (let p = 0; p < this.meshes.length; p++) {
      const im = this.meshes[p];
      const per = this.perInstanceLocal[p];
      for (let i = 0; i < this.count; i++) im.setMatrixAt(i, this.tmp.multiplyMatrices(this.world[i], per ? per[i] : this.locals[p]));
      im.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Kleines deterministisches Rauschen (gleiche Map = gleiches Aussehen). */
export function rand(seed: number) {
  let s = Math.floor(Math.abs(seed) * 9301 + 49297) % 233280 || 1;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** Seed aus der Tile-Position, damit jedes Detail anders aussieht. */
export const seedOf = (c: number, r: number) => c * 131 + r * 17 + 7;

// Text-Schilder (Straßenschild, Billboard): CanvasTexture, pro Text einmal erzeugt.
const labelCache = new Map<string, THREE.MeshStandardMaterial>();
export function labelMaterial(lines: string[], opts: { bg: string; fg: string; border?: string; w?: number; h?: number; glow?: number }) {
  const key = JSON.stringify([lines, opts]);
  let m = labelCache.get(key);
  if (m) return m;
  const W = opts.w ?? 256;
  const H = opts.h ?? 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = opts.bg;
  g.fillRect(0, 0, W, H);
  if (opts.border) {
    g.strokeStyle = opts.border;
    g.lineWidth = H * 0.06;
    g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12);
  }
  g.fillStyle = opts.fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const size = Math.floor((H * 0.7) / lines.length);
  g.font = `bold ${size}px system-ui, sans-serif`;
  lines.forEach((t, i) => g.fillText(t, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.05, W * 0.88));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: opts.glow ?? 0.25 });
  labelCache.set(key, m);
  return m;
}

/** Fläche (Breite w, Höhe h) für Schilder, Vorderseite zeigt nach +z (zur Kamera). */
export const PLANE = new THREE.PlaneGeometry(1, 1);
