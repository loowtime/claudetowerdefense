// RAM-Gegner im Pixel-Look: ein Gesicht als Billboard mit „Brainrot“-Kiefer (klappt abwechselnd links/rechts auf),
// dahinter 0–3 RAM-Riegel. Platzt eine Stufe, zerbricht ein Riegel in Pixel-Splitter; platzt das nackte Gesicht, gibt es Konfetti.
//
// Gesicht austauschen: Bild nach public/assets/enemies/face_altman.png legen (64×64 px, transparenter Hintergrund,
// Gesicht füllt das Bild). Liegt die Mundlinie woanders, MOUTH_LINE anpassen. Ohne Bild: neutrales Platzhalter-Gesicht.
// Vorschau: npm run dev → http://localhost:5173/scripts/assets/altman.html
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Enemy } from './engine';

export const FACE_URL = 'assets/enemies/face_altman.png';
/** Höhe der Mundlinie im Bild, von unten gemessen (0 = unten, 1 = oben). */
export const MOUTH_LINE = 0.3;
/** RAM-Riegel pro Gegnertyp. Nur diese Typen zeichnet AltmanView, alle anderen weiter view.ts. */
export const RAM_STICKS: Record<string, number> = { ram64: 3, ram16: 2, ram8: 1, altman: 0 };

const MAX = 512; // Gegner gleichzeitig
const MAX_PARTICLES = 800;
const FACE = 0.7; // Kantenlänge des Gesichts in Tiles
const HOVER = 0.75; // Flughöhe über dem Boden
const HINGE = -FACE / 2 + FACE * MOUTH_LINE; // Kiefergelenk relativ zur Gesichtsmitte
const GRAVITY = 6;

/** Neutrales, frei erfundenes Platzhalter-Gesicht (kein reales Vorbild), 64×64 Pixel. */
function placeholderFace(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const px = (color: string, x: number, y: number, w = 1, h = 1) => ((g.fillStyle = color), g.fillRect(x, y, w, h));
  // Kopf (gestuftes Oval), Haare, Augen, Brauen, Nase, Mund
  const rows: [number, number][] = [];
  for (let y = 8; y < 60; y++) {
    const t = (y - 34) / 26;
    const half = Math.round(22 * Math.sqrt(Math.max(0, 1 - t * t)) * (y > 40 ? 1 - (y - 40) / 60 : 1));
    rows.push([y, half]);
  }
  for (const [y, half] of rows) px('#e8b896', 32 - half, y, half * 2, 1);
  for (const [y, half] of rows) if (y > 44) px('#d39c7c', 32 - half, y, 2, 1), px('#d39c7c', 30 + half, y, 2, 1);
  px('#3b2a22', 12, 6, 40, 8);
  px('#3b2a22', 10, 10, 6, 12);
  px('#3b2a22', 48, 10, 6, 12);
  px('#4a362c', 16, 4, 32, 4);
  px('#3b2a22', 20, 22, 9, 2), px('#3b2a22', 35, 22, 9, 2);
  px('#ffffff', 21, 26, 7, 5), px('#ffffff', 36, 26, 7, 5);
  px('#2a4d6e', 24, 27, 3, 3), px('#2a4d6e', 39, 27, 3, 3);
  px('#111111', 25, 28, 1, 1), px('#111111', 40, 28, 1, 1);
  px('#c98f70', 31, 31, 3, 8), px('#b37a5e', 30, 38, 5, 2);
  const mouthY = Math.round(64 * (1 - MOUTH_LINE));
  px('#8a4a3a', 25, mouthY - 1, 14, 2);
  const tex = new THREE.CanvasTexture(c);
  return pixelTexture(tex);
}

function pixelTexture(tex: THREE.Texture) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Ebene mit nur einem Ausschnitt [v0, v1] des Bildes, nach unten (dir=-1) oder oben (dir=1) vom Ursprung aus. */
function facePart(v0: number, v1: number, dir: 1 | -1) {
  const h = FACE * (v1 - v0);
  const geo = new THREE.PlaneGeometry(FACE, h);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  return geo.translate(0, (dir * h) / 2, 0);
}

function colorBox(w: number, h: number, d: number, y: number, color: number) {
  const geo = new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.count = 0;
  m.frustumCulled = false; // Instanzen liegen weit weg vom Ursprung der Geometrie
  return m;
}

const RAM_COLORS = [0x2f7a46, 0x3d9a5a, 0xe2b04f];
const FACE_COLORS = [0xe8b896, 0x3b2a22, 0xffffff, 0x2f7a46, 0xe2b04f, 0xd97757];

export class AltmanView {
  private readonly faceMaterial: THREE.MeshBasicMaterial;
  private readonly upper: THREE.InstancedMesh;
  private readonly jaw: THREE.InstancedMesh;
  private readonly mouth: THREE.InstancedMesh;
  private readonly ram: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private readonly meshes: THREE.InstancedMesh[];
  private readonly p = { pos: new Float32Array(MAX_PARTICLES * 3), vel: new Float32Array(MAX_PARTICLES * 3), life: new Float32Array(MAX_PARTICLES), next: 0 };
  private readonly color = new THREE.Color();
  private readonly base = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly out = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly scl = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  private disposed = false;

  constructor(private readonly scene: THREE.Scene, baseUrl = import.meta.env.BASE_URL) {
    this.faceMaterial = new THREE.MeshBasicMaterial({ map: placeholderFace(), alphaTest: 0.5 });
    this.upper = instanced(facePart(MOUTH_LINE, 1, 1), this.faceMaterial, MAX);
    this.jaw = instanced(facePart(0, MOUTH_LINE, -1), this.faceMaterial, MAX);
    this.mouth = instanced(
      new THREE.PlaneGeometry(FACE * 0.32, FACE * 0.14).translate(0, -FACE * 0.07, -0.01),
      new THREE.MeshBasicMaterial({ color: 0x2a0d0d }),
      MAX,
    );
    const stick = mergeGeometries([colorBox(0.1, 0.34, 0.03, 0, 0x2f7a46), colorBox(0.1, 0.05, 0.036, -0.16, 0xe2b04f), colorBox(0.07, 0.08, 0.04, 0.05, 0x1d1d1d)]);
    this.ram = instanced(stick, new THREE.MeshLambertMaterial({ vertexColors: true }), MAX * 3);
    this.bits = instanced(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshBasicMaterial(), MAX_PARTICLES);
    this.bits.count = MAX_PARTICLES;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.bits.setMatrixAt(i, this.hidden);
      this.bits.setColorAt(i, this.color.set(0xffffff));
    }
    this.meshes = [this.upper, this.jaw, this.mouth, this.ram, this.bits];
    scene.add(...this.meshes);

    // Echtes Gesicht laden, falls vorhanden; sonst bleibt der Platzhalter.
    new THREE.TextureLoader().load(baseUrl + FACE_URL, (tex) => {
      if (this.disposed) return tex.dispose();
      this.faceMaterial.map?.dispose();
      this.faceMaterial.map = pixelTexture(tex);
      this.faceMaterial.needsUpdate = true;
    }, undefined, () => {});
  }

  /** Zeichnet alle RAM-Gegner. time in Sekunden, dt für Partikel (0 = Pause). */
  sync(enemies: readonly Enemy[], time: number, camera: THREE.Camera, dt: number) {
    this.upper.count = this.jaw.count = this.mouth.count = this.ram.count = 0;
    for (const e of enemies) {
      const sticks = RAM_STICKS[e.type];
      if (sticks === undefined || this.upper.count >= MAX) continue;
      const i = this.upper.count++;
      this.jaw.count++;
      this.mouth.count++;
      const s = e.scale ?? 1;
      this.pos.set(e.x, HOVER * s + Math.sin(time * 3 + e.id) * 0.06, e.y);
      this.base.compose(this.pos, camera.quaternion, this.scl.setScalar(s));
      this.upper.setMatrixAt(i, this.base);
      this.mouth.setMatrixAt(i, this.out.multiplyMatrices(this.base, this.local.makeTranslation(0, HINGE, 0)));

      // Brainrot-Kiefer: klappt auf, abwechselnd nach links und rechts verzogen
      const open = Math.max(0, Math.sin(time * 9 + e.id * 1.7));
      const side = Math.sin(time * 4.5 + e.id) > 0 ? 1 : -1;
      this.local.compose(
        this.pos.set(side * open * 0.05, HINGE - open * 0.11, 0),
        this.quat.setFromEuler(this.euler.set(0, 0, side * open * 0.32)),
        this.scl.setScalar(1),
      );
      this.jaw.setMatrixAt(i, this.out.multiplyMatrices(this.base, this.local));

      // RAM-Riegel als Fächer hinter dem Kopf, schwingen leicht nach
      for (let k = 0; k < sticks; k++) {
        const a = (k - (sticks - 1) / 2) * 0.75 + Math.sin(time * 4 + e.id + k) * 0.08;
        this.local.compose(
          this.pos.set(Math.sin(a) * FACE * 0.62, Math.cos(a) * FACE * 0.62 - 0.02, -0.04),
          this.quat.setFromEuler(this.euler.set(0, 0, -a)),
          this.scl.setScalar(1),
        );
        this.ram.setMatrixAt(this.ram.count++, this.out.multiplyMatrices(this.base, this.local));
      }
    }
    this.updateParticles(dt);
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  /** Aufrufen, wenn die Engine einen Gegner platzen lässt (Event enemyKilled). */
  pop(e: Enemy) {
    const sticks = RAM_STICKS[e.type];
    if (sticks === undefined) return;
    const s = e.scale ?? 1;
    const y = HOVER * s;
    if (sticks > 0) this.burst(e.x, y + FACE * 0.6 * s, e.y, 14, RAM_COLORS, 2.2); // ein Riegel zerbricht
    else this.burst(e.x, y, e.y, 40, FACE_COLORS, 3.2); // nur noch Gesicht: platzt komplett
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
    this.disposed = true;
    for (const m of this.meshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
    this.faceMaterial.map?.dispose();
    this.faceMaterial.dispose();
  }
}
