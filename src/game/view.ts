// 3D-Darstellung mit Three.js. Ohne Assets: Platzhalter-Formen. Mit "model" (GLB) an Turm, Gegner oder Map: echte Modelle.
// Welt: Tile (c, r) liegt bei x = c + 0.5, z = r + 0.5; der Boden ist y = 0.
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { ENEMY_TYPES } from '../shared/content';
import { ClipPlayer } from './animator';
import type { Effect } from '../shared/types';
import type { Enemy, Game, Tower } from './engine';

const MAX_ENEMIES_PER_TYPE = 512;
const MAX_SHOTS = 256;
const COLORS = { bg: 0x14161c, ground: 0x2f5d3a, path: 0xc9b27c, blocked: 0x444444 };
// Modellfarben aus CLAUDE.md (gleich wie MODEL_COLORS im Menü): Platzhalter-Türme und Dart-Federn.
const TOWER_COLORS: Record<string, number> = { haiku: 0x8fb8a3, sonnet: 0xd97757, opus: 0xe2b04f, fable: 0xb8a7ff };
const DART_MODEL = 'assets/fx/dart.glb';
const DART_FROM = { forward: 0.35, height: 0.42 }; // Abwurfpunkt vor dem Clawd (vgl. socket_muzzle)
const DART_TO_HEIGHT = 0.3; // Höhe der Gegner
const DART_ARC = 0.25; // Höhe des Bogens in Tiles
const DART_SPIN = 18; // Drehung um die eigene Achse, rad/s
const EFFECT_COLORS: Record<Effect, number> = { none: 0xffffff, slow: 0x7fd4ff, splash: 0xe8873a };
const ENEMY_COLORS: Record<string, number> = { bug: 0xc0392b, hallucination: 0x9b59b6, injection: 0x5d6d7e };

export type Tile = { c: number; r: number };

// Ein Turm auf dem Feld: Objekt in der Szene, Animationen und Blickrichtung (Winkel um Y, 0 = Blick nach +Z).
interface TowerVisual {
  obj: THREE.Object3D;
  anim: ClipPlayer | null;
  facing: number;
  restFacing: number; // Richtung zum nächsten Pfadpunkt, wenn kein Gegner in Reichweite ist
  prevCooldown: number;
  nextLook: number;
}
const TURN_SPEED = 12; // je größer, desto schneller dreht sich ein Turm zum Ziel

// Ein Loader für das ganze Spiel; Decoder liegen lokal in public/ (kopiert bei npm install).
export function createLoader(renderer: THREE.WebGLRenderer) {
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(`${base}draco/`);
  const ktx2 = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);
}

type Model = { scene: THREE.Group; animations: THREE.AnimationClip[] };
const models = new Map<string, Promise<Model>>();
function loadModel(loader: GLTFLoader, url: string) {
  let model = models.get(url);
  if (!model) {
    model = loader.loadAsync(import.meta.env.BASE_URL + url.replace(/^\//, '')).then(({ scene, animations }) => ({ scene, animations }));
    models.set(url, model);
  }
  return model;
}

export class GameView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly game: Game;
  private readonly loader: GLTFLoader;
  private readonly ground: THREE.InstancedMesh;
  private readonly towerGeometry = new THREE.CylinderGeometry(0.3, 0.38, 0.9, 16).translate(0, 0.45, 0);
  private readonly towerMaterials = new Map<string, THREE.Material>();
  private readonly towerObjects = new Map<number, TowerVisual>();
  private readonly offEvents: (() => void)[] = [];
  private clock = 0;
  private readonly enemyMeshes = new Map<string, THREE.InstancedMesh>();
  private readonly darts: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
  private readonly dartTmp = new THREE.Object3D();
  private readonly hoverTile: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly rangeRing: THREE.Mesh;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmp = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, game: Game, loader: GLTFLoader) {
    this.renderer = renderer;
    this.game = game;
    this.loader = loader;
    const { cols, rows } = game;

    this.scene.background = new THREE.Color(COLORS.bg);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(cols * 0.3, 20, rows * 0.2);
    this.scene.add(sun);

    const size = Math.max(cols, rows);
    this.camera.position.set(cols / 2, size * 1.1, rows / 2 + size * 0.8);
    this.camera.lookAt(cols / 2, 0, rows / 2);

    // Alle Kacheln in einem Draw-Call.
    this.ground = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.2, 0.96), new THREE.MeshStandardMaterial(), cols * rows);
    for (let r = 0, i = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++, i++) {
        const k = `${c},${r}`;
        this.tmp.position.set(c + 0.5, -0.1, r + 0.5);
        this.tmp.updateMatrix();
        this.ground.setMatrixAt(i, this.tmp.matrix);
        this.ground.setColorAt(i, this.color.set(game.pathTiles.has(k) ? COLORS.path : game.blocked.has(k) ? COLORS.blocked : COLORS.ground));
      }
    }
    this.scene.add(this.ground);
    if (game.map.model) {
      loadModel(loader, game.map.model)
        .then((model) => {
          if (this.disposed) return;
          this.scene.add(model.scene.clone());
          this.ground.visible = false;
        })
        .catch((err) => console.warn('Map-Modell nicht geladen:', err));
    }

    // Gegner: ein InstancedMesh pro Typ (Pool fester Größe, kein Neuanlegen pro Gegner).
    for (const [type, def] of Object.entries(ENEMY_TYPES)) {
      const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(
        new THREE.SphereGeometry(0.3, 16, 12),
        new THREE.MeshStandardMaterial({ color: ENEMY_COLORS[type] ?? 0xc0392b }),
        MAX_ENEMIES_PER_TYPE,
      );
      mesh.count = 0;
      mesh.frustumCulled = false; // Instanzen bewegen sich, die Bounding-Sphere wäre veraltet
      mesh.setColorAt(0, this.color.set(0xffffff));
      this.enemyMeshes.set(type, mesh);
      this.scene.add(mesh);
      if (def.model) {
        loadModel(loader, def.model)
          .then((model) => {
            // shortcut: nimmt nur das erste Mesh des GLB (ohne dessen Transform); bei mehrteiligen Gegner-Modellen erweitern.
            let first: THREE.Mesh | undefined;
            model.scene.traverse((o) => { if (!first && (o as THREE.Mesh).isMesh) first = o as THREE.Mesh; });
            if (first && !this.disposed) {
              mesh.geometry = first.geometry;
              mesh.material = first.material;
            }
          })
          .catch((err) => console.warn(`Gegner-Modell "${type}" nicht geladen:`, err));
      }
    }

    // Darts: ein InstancedMesh für alle (Pool fester Größe). Bis das Modell geladen ist, ein schlichter Kegel.
    this.darts = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(
      new THREE.ConeGeometry(0.05, 0.4, 6).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ flatShading: true }),
      MAX_SHOTS,
    );
    this.darts.count = 0;
    this.darts.frustumCulled = false;
    this.darts.setColorAt(0, this.color.set(0xffffff));
    this.dartTmp.rotation.order = 'YXZ'; // erst Drehen um die Achse, dann Neigen, dann Richtung
    this.scene.add(this.darts);
    loadModel(loader, DART_MODEL)
      .then((model) => {
        let first: THREE.Mesh | undefined;
        model.scene.traverse((o) => { if (!first && (o as THREE.Mesh).isMesh) first = o as THREE.Mesh; });
        if (first && !this.disposed) {
          this.darts.geometry.dispose();
          this.darts.geometry = first.geometry;
          this.darts.material = first.material;
        }
      })
      .catch((err) => console.warn('Dart-Modell nicht geladen:', err));

    this.hoverTile = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45 }));
    this.rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.hoverTile.visible = this.rangeRing.visible = false;
    this.scene.add(this.hoverTile, this.rangeRing);

    // Türme reagieren auf den Spielverlauf.
    const all = (name: string, opts?: { hold?: boolean }) => { for (const v of this.towerObjects.values()) v.anim?.play(name, opts); };
    this.offEvents.push(
      game.events.on('waveEnd', () => all('cheer')),
      game.events.on('victory', () => all('cheer')),
      game.events.on('gameOver', () => all('sad', { hold: true })),
    );

    this.resize();
  }

  // Bildschirmkoordinate -> Tile (oder null).
  pick(clientX: number, clientY: number): Tile | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const p = this.raycaster.ray.intersectPlane(this.groundPlane, this.hit);
    return p ? { c: Math.floor(p.x), r: Math.floor(p.z) } : null;
  }

  setHover(tile: Tile | null, towerType: string) {
    const def = this.game.towerTypes[towerType];
    const show = !!tile && !!def && tile.c >= 0 && tile.r >= 0 && tile.c < this.game.cols && tile.r < this.game.rows;
    this.hoverTile.visible = this.rangeRing.visible = show;
    if (!show) return;
    const ok = this.game.canBuild(tile.c, tile.r) && this.game.money >= def.cost;
    this.hoverTile.material.color.set(ok ? 0x2ecc71 : 0xe74c3c);
    this.hoverTile.position.set(tile.c + 0.5, 0.03, tile.r + 0.5);
    this.rangeRing.position.set(tile.c + 0.5, 0.05, tile.r + 0.5);
    this.rangeRing.scale.setScalar(def.range);
  }

  resize() {
    const w = this.renderer.domElement.clientWidth || innerWidth;
    const h = this.renderer.domElement.clientHeight || innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // dt in Sekunden; 0 = Animationen stehen (z. B. Pause).
  render(dt = 0) {
    this.clock += dt;
    this.syncTowers(dt);
    this.syncEnemies();
    this.syncShots();
    this.renderer.render(this.scene, this.camera);
  }

  private towerMaterial(t: Tower) {
    let m = this.towerMaterials.get(t.type);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: TOWER_COLORS[t.type] ?? EFFECT_COLORS[t.def.effect] });
      this.towerMaterials.set(t.type, m);
    }
    return m;
  }

  private syncTowers(dt: number) {
    const turn = 1 - Math.exp(-TURN_SPEED * dt);
    for (const t of this.game.towers) {
      let v = this.towerObjects.get(t.id);
      if (!v) v = this.addTower(t);
      // Blick zum Gegner, den der Turm gerade beschießt (gleiche Wahl wie in der Engine), sonst zum Pfad.
      const target = this.targetOf(t);
      const goal = target ? Math.atan2(target.x - t.x, target.y - t.y) : v.restFacing;
      v.facing += wrapAngle(goal - v.facing) * (dt > 0 ? turn : 0);
      v.obj.rotation.y = v.facing;
      if (!v.anim) continue;
      // Die Engine setzt cooldown beim Schuss wieder hoch: daran erkennen wir den Schuss.
      if (t.cooldown > v.prevCooldown + 1e-6) v.anim.play('attack', { timeScale: Math.max(1, 0.35 * t.def.fireRate) });
      v.prevCooldown = t.cooldown;
      v.anim.loop(target && this.game.phase === 'wave' ? 'alert' : 'idle');
      if (!target && !v.anim.busy && this.clock > v.nextLook) {
        v.anim.play('look');
        v.nextLook = this.clock + 5 + Math.random() * 6;
      }
      v.anim.update(dt);
    }
  }

  private addTower(t: Tower): TowerVisual {
    const placeholder = new THREE.Mesh(this.towerGeometry, this.towerMaterial(t));
    placeholder.position.set(t.x, 0, t.y);
    const facing = this.facePath(t);
    const v: TowerVisual = { obj: placeholder, anim: null, facing, restFacing: facing, prevCooldown: t.cooldown, nextLook: this.clock + 2 + Math.random() * 6 };
    this.scene.add(placeholder);
    this.towerObjects.set(t.id, v);
    if (t.def.model) {
      loadModel(this.loader, t.def.model)
        .then((model) => {
          if (this.disposed) return;
          const obj = model.scene.clone();
          obj.position.copy(placeholder.position);
          obj.rotation.y = v.facing;
          this.scene.remove(placeholder);
          this.scene.add(obj);
          v.obj = obj;
          if (model.animations.length) {
            v.anim = new ClipPlayer(obj, model.animations);
            v.anim.loop('idle');
            v.anim.play('place');
          }
        })
        .catch((err) => console.warn(`Turm-Modell "${t.def.name}" nicht geladen:`, err));
    }
    return v;
  }

  // Winkel zum nächstgelegenen Punkt auf irgendeinem Pfad.
  private facePath(t: Tower) {
    let best = Infinity, bx = t.x, by = t.y + 1;
    for (const p of this.game.paths) {
      for (let i = 1; i < p.pts.length; i++) {
        const a = p.pts[i - 1], b = p.pts[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const k = Math.max(0, Math.min(1, ((t.x - a.x) * dx + (t.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const x = a.x + dx * k, y = a.y + dy * k;
        const d = (x - t.x) ** 2 + (y - t.y) ** 2;
        if (d < best) [best, bx, by] = [d, x, y];
      }
    }
    return Math.atan2(bx - t.x, by - t.y);
  }

  private targetOf(t: Tower): Enemy | null {
    let target: Enemy | null = null;
    for (const e of this.game.enemies) {
      if (e.hp > 0 && !e.leaked && Math.hypot(e.x - t.x, e.y - t.y) <= t.def.range && (!target || e.d > target.d)) target = e;
    }
    return target;
  }

  private syncEnemies() {
    for (const mesh of this.enemyMeshes.values()) mesh.count = 0;
    for (const e of this.game.enemies) {
      const mesh = this.enemyMeshes.get(e.type);
      if (!mesh || mesh.count >= MAX_ENEMIES_PER_TYPE) continue;
      const i = mesh.count++;
      this.tmp.position.set(e.x, 0.3, e.y);
      this.tmp.updateMatrix();
      mesh.setMatrixAt(i, this.tmp.matrix);
      // Gegner werden dunkler, je weniger Leben sie haben; verlangsamte bekommen einen Blaustich.
      const k = 0.35 + 0.65 * Math.max(0, e.hp / e.maxHp);
      this.color.setRGB(k, k, e.slowUntil > this.game.time ? 1 : k);
      mesh.setColorAt(i, this.color);
    }
    for (const mesh of this.enemyMeshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  // Darts fliegen vom Clawd zum Gegner: Position aus der Engine, dazu Bogen, Neigung und Drall.
  private syncShots() {
    const shots = this.game.shots;
    const n = Math.min(shots.length, MAX_SHOTS);
    const o = this.dartTmp;
    for (let i = 0; i < n; i++) {
      const s = shots[i];
      const left = Math.hypot(s.tx - s.x, s.ty - s.y);
      const total = s.flown + left || 1;
      const p = s.flown / total;
      // Abwurfpunkt liegt vor dem Turm in Blickrichtung; der Versatz schrumpft bis zum Ziel auf 0.
      const facing = this.towerObjects.get(s.from.id)?.facing ?? 0;
      const off = DART_FROM.forward * (1 - p);
      o.position.set(s.x + Math.sin(facing) * off, 0, s.y + Math.cos(facing) * off);
      o.position.y = DART_FROM.height + (DART_TO_HEIGHT - DART_FROM.height) * p + DART_ARC * Math.sin(Math.PI * p);
      const slope = ((DART_TO_HEIGHT - DART_FROM.height) + DART_ARC * Math.PI * Math.cos(Math.PI * p)) / total;
      o.rotation.set(-Math.atan(slope), Math.atan2(s.tx - s.x, s.ty - s.y), this.clock * DART_SPIN + i);
      o.updateMatrix();
      this.darts.setMatrixAt(i, o.matrix);
      this.darts.setColorAt(i, this.color.set(TOWER_COLORS[s.from.type] ?? EFFECT_COLORS[s.effect]));
    }
    this.darts.count = n;
    this.darts.instanceMatrix.needsUpdate = true;
    if (this.darts.instanceColor) this.darts.instanceColor.needsUpdate = true;
  }

  // Gibt alle GPU-Ressourcen dieser Szene frei (beim Verlassen der Map).
  dispose() {
    this.disposed = true;
    for (const off of this.offEvents) off();
    for (const v of this.towerObjects.values()) v.anim?.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const m of [mesh.material ?? []].flat()) {
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
        m.dispose();
      }
    });
    this.scene.clear();
  }
}

// Winkel auf -π..π bringen, damit sich Türme immer den kurzen Weg herum drehen.
function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
