// Kleine Helfer für die Wüsten-Props: Zufall mit Seed, Balken-Matrizen, blinkende LED-Reihen.
import * as THREE from 'three';

/** Deterministischer Zufall (gleiche Tile = gleiches Aussehen). */
export function rng(seed: number) {
  let s = (Math.floor(seed) * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Hash 0..1 aus zwei Zahlen (für Blinkmuster, ohne Allokation). */
export function hash(a: number, b: number) {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Einheitswürfel 1×1×1, Mitte im Ursprung. Für InstancedMesh-Balken. */
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/** Matrix für einen Balken (Einheitswürfel) von a nach b mit Dicke t. */
export function barMatrix(out: THREE.Matrix4, ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number) {
  _a.set(ax, ay, az);
  _b.set(bx, by, bz);
  _mid.addVectors(_a, _b).multiplyScalar(0.5);
  _dir.subVectors(_b, _a);
  const len = _dir.length();
  _q.setFromUnitVectors(_up, _dir.normalize());
  _s.set(t, len, t);
  return out.compose(_mid, _q, _s);
}

/** Matrix für eine achsparallele Box (Mitte, Größe). */
export function boxMatrix(out: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, d: number) {
  _mid.set(x, y, z);
  _q.identity();
  _s.set(w, h, d);
  return out.compose(_mid, _q, _s);
}

/** Sammelt Balken/Boxen und baut daraus ein InstancedMesh (1 Draw-Call). */
export class BarBuilder {
  private readonly mats: THREE.Matrix4[] = [];
  bar(ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number) {
    this.mats.push(barMatrix(new THREE.Matrix4(), ax, ay, az, bx, by, bz, t));
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number) {
    this.mats.push(boxMatrix(new THREE.Matrix4(), x, y, z, w, h, d));
    return this;
  }
  /** Fertige Matrix übernehmen (z. B. für gedrehte Teile). */
  push(matrix: THREE.Matrix4) {
    this.mats.push(matrix);
    return this;
  }
  build(material: THREE.Material, geometry: THREE.BufferGeometry = UNIT_BOX) {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, this.mats.length));
    this.mats.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.count = this.mats.length;
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }
}

// LEDs: unbeleuchtetes Material, Farbe pro Instanz. Ein Material für alle LED-Gruppen.
const LED_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffffff });
export const LED_COLORS = {
  green: new THREE.Color(0x5dff8f),
  blue: new THREE.Color(0x63c4ff),
  amber: new THREE.Color(0xffb54a),
  red: new THREE.Color(0xff4a3a),
  white: new THREE.Color(0xfff4e0),
};

/**
 * Viele kleine LEDs als ein InstancedMesh, die wie Server-Aktivität flackern.
 * `add` sammelt Positionen, `build` erzeugt das Mesh, `update(time)` lässt sie blinken.
 */
export class LedBank {
  private readonly pos: number[] = [];
  private readonly cols: THREE.Color[] = [];
  private readonly rates: number[] = [];
  private on!: Float32Array; // lineare Farben an
  mesh!: THREE.InstancedMesh;

  add(x: number, y: number, z: number, color: THREE.Color, rate = 2 + Math.random() * 6) {
    this.pos.push(x, y, z);
    this.cols.push(color);
    this.rates.push(rate);
  }

  build(w: number, h: number, d: number) {
    const n = this.cols.length;
    const geo = new THREE.BoxGeometry(w, h, d);
    this.mesh = new THREE.InstancedMesh(geo, LED_MATERIAL, Math.max(1, n));
    this.on = new Float32Array(n * 3);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      m.makeTranslation(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.mesh.setMatrixAt(i, m);
      this.mesh.setColorAt(i, this.cols[i]);
      this.on[i * 3] = this.cols[i].r;
      this.on[i * 3 + 1] = this.cols[i].g;
      this.on[i * 3 + 2] = this.cols[i].b;
    }
    this.mesh.count = n;
    this.mesh.computeBoundingSphere();
    return this.mesh;
  }

  /** Flackern: pro LED eigener Takt, an/aus per Hash, manche leuchten ruhig. */
  update(time: number, seed: number) {
    const arr = this.mesh.instanceColor!.array as Float32Array;
    const n = this.rates.length;
    for (let i = 0; i < n; i++) {
      const tick = Math.floor(time * this.rates[i] + i * 0.37);
      const hv = hash(tick + seed, i);
      const k = hv > 0.35 ? 1 : 0.12;
      arr[i * 3] = this.on[i * 3] * k;
      arr[i * 3 + 1] = this.on[i * 3 + 1] * k;
      arr[i * 3 + 2] = this.on[i * 3 + 2] * k;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
