// Fliehende Menschen: Baut der Spieler ein Rechenzentrum neben Häuser, Cafés, Strand & Co.,
// rennen dort kleine Figuren (bunte Punkte) panisch vom Rechenzentrum weg und verschwinden.
// Ein InstancedMesh mit festem Pool, pro Frame keine Allokationen (CLAUDE.md, Performance-Regeln).
import * as THREE from 'three';
import type { MapDef } from '../shared/types';

/** Deko-Typen, an denen Menschen stehen (src/game/map/props/details, city, coast). */
const PEOPLE_PROPS = new Set(['village', 'houses', 'coffeeShop', 'foodTruck', 'beachLife', 'paintedLadies', 'claudeHQ', 'cableCar', 'pier']);
const NEAR = 2; // Abstand in Tiles zwischen Rechenzentrum und Deko, ab dem die Leute flüchten
const PER_TILE = 4; // Flüchtende pro Deko-Tile
const MAX_PER_PROP = 10;
const POOL = 120;
const LIFE = 2.6; // Sekunden bis eine Figur verschwunden ist
const FADE = 0.5; // letzte Sekunden: schrumpft weg
// Kleidung wie die Figuren in details/town.ts, damit sie zur Karte passen.
const CLOTHES = [0xd97757, 0x8fb8a3, 0xe2b04f, 0xb8a7ff, 0xf3ece2, 0x5b7fa3, 0xc0504d];

interface Runner { alive: boolean; x: number; z: number; vx: number; vz: number; age: number; phase: number; delay: number }
interface Spot { x0: number; z0: number; x1: number; z1: number; tiles: number }

export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private readonly runners: Runner[] = [];
  private readonly spots: Spot[];
  private readonly tmp = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private active = 0;

  constructor(map: MapDef) {
    // Körper + Kopf als eine kleine Figur, flat-shaded wie der Rest.
    const body = new THREE.CylinderGeometry(0.022, 0.028, 0.075, 7).translate(0, 0.0375, 0);
    const head = new THREE.IcosahedronGeometry(0.022, 0).translate(0, 0.095, 0);
    const geo = mergeTwo(body, head);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), POOL);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    for (let i = 0; i < POOL; i++) {
      this.runners.push({ alive: false, x: 0, z: 0, vx: 0, vz: 0, age: 0, phase: 0, delay: 0 });
      this.mesh.setColorAt(i, this.color.set(CLOTHES[i % CLOTHES.length]));
    }
    this.spots = (map.decor ?? [])
      .filter((d) => PEOPLE_PROPS.has(d.type))
      .map((d) => {
        const [w, h] = d.size ?? [1, 1];
        return { x0: d.at[0], z0: d.at[1], x1: d.at[0] + w, z1: d.at[1] + h, tiles: w * h };
      });
  }

  /** Rechenzentrum mit Grundfläche (c, r, w, h) wurde gebaut: Leute in der Nähe flüchten. */
  flee(c: number, r: number, w: number, h: number) {
    const cx = c + w / 2, cz = r + h / 2;
    for (const s of this.spots) {
      // Abstand Rechteck zu Rechteck (0 = berühren sich)
      const dx = Math.max(s.x0 - (c + w), c - s.x1, 0);
      const dz = Math.max(s.z0 - (r + h), r - s.z1, 0);
      if (Math.hypot(dx, dz) > NEAR) continue;
      const n = Math.min(MAX_PER_PROP, s.tiles * PER_TILE);
      for (let k = 0; k < n; k++) {
        const p = this.free();
        if (!p) return;
        // Start irgendwo am Rand der Deko, der dem Rechenzentrum zugewandt ist, eher näher dran
        p.x = THREE.MathUtils.clamp(cx, s.x0, s.x1) + (Math.random() - 0.5) * Math.min(1, s.x1 - s.x0);
        p.z = THREE.MathUtils.clamp(cz, s.z0, s.z1) + (Math.random() - 0.5) * Math.min(1, s.z1 - s.z0);
        // Weg vom Rechenzentrum, etwas gestreut
        const a = Math.atan2(p.z - cz, p.x - cx) + (Math.random() - 0.5) * 1.1;
        const speed = 1.1 + Math.random() * 0.8;
        p.vx = Math.cos(a) * speed;
        p.vz = Math.sin(a) * speed;
        p.age = 0;
        p.delay = Math.random() * 0.35; // nicht alle gleichzeitig loslaufen
        p.phase = Math.random() * Math.PI * 2;
        p.alive = true;
        this.active++;
      }
    }
  }

  private free() {
    for (const p of this.runners) if (!p.alive) return p;
    return null;
  }

  update(dt: number) {
    if (!this.active) {
      this.mesh.count = 0;
      return;
    }
    let n = 0;
    for (let i = 0; i < POOL; i++) {
      const p = this.runners[i];
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= LIFE + p.delay) {
        p.alive = false;
        this.active--;
        continue;
      }
      const t = p.age - p.delay;
      if (t > 0) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      }
      const run = t > 0 ? Math.abs(Math.sin(t * 16 + p.phase)) : 0; // Hüpfen beim Rennen
      const scale = Math.min(1, (LIFE - Math.max(0, t)) / FADE);
      this.tmp.position.set(p.x, 0.01 + run * 0.035, p.z);
      this.tmp.rotation.set(0, Math.atan2(p.vx, p.vz), t > 0 ? 0.25 : 0); // nach vorn gelehnt
      this.tmp.scale.setScalar(scale);
      this.tmp.updateMatrix();
      this.mesh.setMatrixAt(n, this.tmp.matrix);
      this.mesh.setColorAt(n, this.color.set(CLOTHES[i % CLOTHES.length]));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry) {
  const geo = new THREE.BufferGeometry();
  const pa = a.toNonIndexed(), pb = b.toNonIndexed();
  for (const name of ['position', 'normal'] as const) {
    const x = pa.getAttribute(name).array as Float32Array, y = pb.getAttribute(name).array as Float32Array;
    const out = new Float32Array(x.length + y.length);
    out.set(x);
    out.set(y, x.length);
    geo.setAttribute(name, new THREE.BufferAttribute(out, 3));
  }
  [a, b, pa, pb].forEach((g) => g.dispose());
  return geo;
}
