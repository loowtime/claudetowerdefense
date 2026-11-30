// 3D-Darstellung mit Three.js. Ohne Assets: Platzhalter-Formen. Mit "model" (GLB) an Turm, Gegner oder Map: echte Modelle.
// Welt: Tile (c, r) liegt bei x = c + 0.5, z = r + 0.5; der Boden ist y = 0. Konventionen: docs/asset-plan.md.
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ENEMY_TYPES } from '../shared/content';
import { AltmanView, RAM_STICKS } from './altman';
import { ClipPlayer } from './animator';
import { Effects } from './fx';
import type { Effect } from '../shared/types';
import type { Enemy, Game, Tower } from './engine';
import { SPLASH_RADIUS } from './engine';
import { createMapScene, type MapScene } from './map/mapScene';
import { Crowd } from './crowd';
import { dataCenter } from './map/props/desert/dataCenter';

const MAX_ENEMIES_PER_TYPE = 512;
const MAX_SHOTS = 256;
const COLORS = { bg: 0x14161c, ground: 0x2f5d3a, path: 0xc9b27c, blocked: 0x444444 };
// Modellfarben aus CLAUDE.md (Palette): Platzhalter-Türme und Geschosse.
const TOWER_COLORS: Record<string, number> = { haiku: 0x8fb8a3, sonnet: 0xd97757, opus: 0xe2b04f, fable: 0xb8a7ff, datacenter: 0x7f8c8d };
// Geschosse pro Turm-Typ (docs/asset-plan.md); alle anderen Türme werfen Darts.
// spin "roll": dreht sich um die Flugachse (Dart), "flat": liegt flach und kreiselt um Y (Shuriken).
// arc: Höhe des Flugbogens in Tiles. from: Abwurfpunkt relativ zum Turm [seitlich (+ = links vom Clawd), Höhe, nach vorn].
// scale: Größe des Modells (z. B. kleine Sternchen aus dem Shuriken-Modell).
type ProjectileKind = {
  model: string; spin: 'roll' | 'flat'; speed: number; arc: number; from: [number, number, number]; scale?: number;
  fallback: THREE.BufferGeometry;
};
// Türme, die schweben (Höhe in Tiles); das Spiel bewegt sie, damit es auch während Angriffs-Clips bleibt.
const HOVER: Record<string, number> = { fable: 0.16 };
const HAND: [number, number, number] = [0, 0.42, 0.35]; // vor dem Clawd (vgl. socket_muzzle)
const PROJECTILES: Record<string, ProjectileKind> = {
  dart: { model: 'assets/fx/dart.glb', spin: 'roll', speed: 18, arc: 0.25, from: HAND, fallback: new THREE.ConeGeometry(0.05, 0.4, 6).rotateX(Math.PI / 2) },
  shuriken: { model: 'assets/fx/shuriken.glb', spin: 'flat', speed: 25, arc: 0.15, from: HAND, fallback: new THREE.OctahedronGeometry(0.2, 0).scale(1, 0.15, 1) },
  // Bombe kommt aus der Mündung des Mörsers auf der rechten Schulter (Maße aus scripts/assets/clawd.ts) und fliegt hoch.
  bomb: { model: 'assets/fx/bomb.glb', spin: 'roll', speed: 7, arc: 0.9, from: [-0.47, 0.88, 0.05], fallback: new THREE.SphereGeometry(0.17, 16, 12) },
  // Fable: Salve aus kleinen, fast gerade fliegenden Sternchen (Shuriken-Modell, halb so groß), Abwurf auf Schwebehöhe.
  star: { model: 'assets/fx/shuriken.glb', spin: 'flat', speed: 30, arc: 0.06, from: [0, 0.42 + HOVER.fable, 0.4], scale: 0.5, fallback: new THREE.OctahedronGeometry(0.1, 0).scale(1, 0.15, 1) },
};
const PROJECTILE_OF: Record<string, string> = { sonnet: 'shuriken', opus: 'bomb', fable: 'star' };
const SHOT_TO_HEIGHT = 0.3; // Höhe der Gegner
const EFFECT_COLORS: Record<Effect, number> = { none: 0xffffff, slow: 0x7fd4ff, splash: 0xe8873a };
// Stufen-Farbe; multipliziert sich auch mit der Textur echter Modelle.
const ENEMY_COLORS: Record<string, number> = { ram8: 0xe74c3c, ram16: 0x3498db, ram64: 0x2ecc71, rack: 0xbdc3c7, stargate: 0x8e9eab };

export type Tile = { c: number; r: number };
type EnemyPart = { mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>; base: THREE.Matrix4 };

// Ein Turm auf dem Feld: Objekt in der Szene, Animationen und Blickrichtung (Winkel um Y, 0 = Blick nach +Z).
interface TowerVisual {
  obj: THREE.Object3D;
  anim: ClipPlayer | null;
  facing: number;
  restFacing: number; // Richtung zum nächsten Pfadpunkt, wenn kein Gegner in Reichweite ist
  nextLook: number;
}
// Freiraum am Bildrand in NDC (0..1): seitlich, oben (HUD-Ecken), unten (Turm-Dock)
const CAMERA_MARGIN = { x: 0, top: 0.02, bottom: 0.05 }; // Karte füllt fast den ganzen Bildschirm
const TURN_SPEED = 12; // je größer, desto schneller dreht sich ein Turm zum Ziel

// Ein Loader für das ganze Spiel; Decoder liegen lokal in public/ (kopiert bei npm install).
export function createLoader(renderer: THREE.WebGLRenderer) {
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(`${base}draco/`);
  const ktx2 = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);
}

// Geteilte GPU-Ressourcen (gecachte Modelle, modulweite Ersatzformen) gibt dispose() nicht frei,
// sonst lädt jede Vorschau, jedes Kartenfoto und jeder Spielstart sie neu auf die GPU (Ruckler).
const shared = new WeakSet<object>(Object.values(PROJECTILES).map((p) => p.fallback));
function markShared(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) shared.add(mesh.geometry);
    for (const m of [mesh.material ?? []].flat()) {
      shared.add(m);
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) shared.add(value);
    }
  });
}

const models = new Map<string, Promise<GLTF>>();
/** Lädt jedes Modell genau einmal pro App; auch der Ladebildschirm nutzt diesen Cache. */
export function loadModel(loader: GLTFLoader, url: string) {
  let model = models.get(url);
  if (!model) {
    model = loader.loadAsync(import.meta.env.BASE_URL + url.replace(/^\//, ''));
    model.then((gltf) => markShared(gltf.scene), (err) => console.warn('Modell nicht geladen:', url, err));
    models.set(url, model);
  }
  return model;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) {
  const mesh = new THREE.InstancedMesh(geometry, material, MAX_ENEMIES_PER_TYPE);
  mesh.count = 0;
  mesh.frustumCulled = false; // Instanzen bewegen sich, die Bounding-Sphere wäre veraltet
  mesh.setColorAt(0, new THREE.Color(0xffffff));
  return mesh;
}

export class GameView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly game: Game;
  private readonly loader: GLTFLoader;
  private readonly ground: THREE.InstancedMesh;
  private readonly towerGeometry = new THREE.CylinderGeometry(0.3, 0.38, 0.8, 16).translate(0, 0.4, 0);
  private readonly towerMaterials = new Map<string, THREE.Material>();
  private readonly towerObjects = new Map<number, TowerVisual>();
  private readonly offEvents: (() => void)[] = [];
  private clock = 0;
  private readonly enemyParts = new Map<string, EnemyPart[]>();
  private readonly projectiles = new Map<string, THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>>();
  private readonly shotTmp = new THREE.Object3D();
  private readonly fx: Effects;
  private readonly altman: AltmanView; // RAM-Gegner im Pixel-Look (src/game/altman.ts)
  private readonly hoverTile: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly rangeRing: THREE.Mesh;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmp = new THREE.Object3D();
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly mapScene: MapScene | null = null; // Gelände-Maps (src/game/map/)
  private readonly dataCenterUpdates: ((time: number, dt: number) => void)[] = []; // blinkende Rechenzentren
  private readonly crowd: Crowd; // Menschen, die vor neuen Rechenzentren flüchten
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

    // Kamera-Position setzt resize(): Karte füllt das Bild bei jedem Seitenverhältnis.
    const size = Math.max(cols, rows); // für Nebel-Distanzen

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
    // Maps mit "terrain" (z. B. sanfrancisco): Gelände, Weg und Deko aus src/game/map/, Abendstimmung laut CLAUDE.md.
    if (game.map.terrain) {
      this.mapScene = createMapScene(game.map, game.pathTiles);
      this.scene.add(this.mapScene.group);
      this.ground.visible = false;
      this.scene.background = new THREE.Color(0x241b17);
      this.scene.fog = new THREE.Fog(0x241b17, size * 1.6, size * 3.2);
      this.scene.children.filter((c) => (c as THREE.Light).isLight).forEach((l) => this.scene.remove(l));
      this.scene.add(new THREE.HemisphereLight(0xffd9b8, 0x2a1f1a, 1.6));
      const evening = new THREE.DirectionalLight(0xffb98a, 2.4);
      evening.position.set(-cols * 0.4, 18, -rows * 0.3);
      evening.target.position.set(cols / 2, 0, rows / 2);
      this.scene.add(evening, evening.target);
    }
    if (game.map.model) {
      loadModel(loader, game.map.model).then((gltf) => {
        if (this.disposed) return;
        this.scene.add(cloneSkinned(gltf.scene));
        this.ground.visible = false;
      }, () => {});
    }

    // Gegner: pro Typ und Modell-Teil ein InstancedMesh (Pool fester Größe, kein Neuanlegen pro Gegner).
    const placeholder = new THREE.SphereGeometry(0.3, 16, 12).translate(0, 0.3, 0);
    this.altman = new AltmanView(this.scene);
    for (const [type, def] of Object.entries(ENEMY_TYPES)) {
      if (type in RAM_STICKS) continue; // zeichnet AltmanView
      const mesh = instanced(placeholder, new THREE.MeshStandardMaterial());
      this.enemyParts.set(type, [{ mesh, base: new THREE.Matrix4() }]);
      this.scene.add(mesh);
      if (def.model) loadModel(loader, def.model).then((gltf) => this.useEnemyModel(type, gltf, def.hide ?? []), () => {});
    }

    // Explosionen und Mündungsrauch (Partikel-Pools, siehe fx.ts).
    this.fx = new Effects(this.scene);

    // Geschosse: pro Sorte ein InstancedMesh (Pool fester Größe). Bis das Modell geladen ist, eine schlichte Ersatzform.
    this.shotTmp.rotation.order = 'YXZ'; // erst Drehen um die eigene Achse, dann Neigen, dann Richtung
    for (const [name, kind] of Object.entries(PROJECTILES)) {
      const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(
        kind.fallback, new THREE.MeshStandardMaterial({ flatShading: true }), MAX_SHOTS,
      );
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.color.set(0xffffff));
      this.projectiles.set(name, mesh);
      this.scene.add(mesh);
      loadModel(loader, kind.model).then((gltf) => {
        let first: THREE.Mesh | undefined;
        gltf.scene.traverse((o) => { if (!first && (o as THREE.Mesh).isMesh) first = o as THREE.Mesh; });
        if (first && !this.disposed) {
          mesh.geometry = first.geometry; // Ersatzform nicht freigeben: sie ist modulweit geteilt
          (mesh.material as THREE.Material).dispose(); // Start-Material wird ersetzt
          mesh.material = first.material;
        }
      }, () => {});
    }

    this.hoverTile = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45 }));
    this.rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.hoverTile.visible = this.rangeRing.visible = false;
    this.scene.add(this.hoverTile, this.rangeRing);
    this.crowd = new Crowd(game.map);
    this.scene.add(this.crowd.mesh);

    // Türme reagieren auf den Spielverlauf; "attack" bei jedem Schuss (Drehen zum Ziel macht syncTowers weich).
    const all = (name: string, opts?: { hold?: boolean }) => { for (const v of this.towerObjects.values()) v.anim?.play(name, opts); };
    this.offEvents.push(
      game.events.on('enemyKilled', (e) => this.altman.pop(e)),
      game.events.on('towerFired', ({ tower }) => {
        const v = this.towerObjects.get(tower.id);
        // Eigener Clip pro Turm (z. B. attack_opus), sonst der allgemeine, bei hoher Feuerrate schneller.
        const own = `attack_${tower.type}`;
        if (v?.anim?.has(own)) v.anim.play(own);
        else v?.anim?.play('attack', { timeScale: Math.max(1, 0.35 * tower.def.fireRate) });
        // Mörser: Blitz und Rauch an der Mündung.
        if (PROJECTILE_OF[tower.type] === 'bomb') {
          const [side, height, fwd] = PROJECTILES.bomb.from;
          const f = v?.facing ?? 0;
          this.fx.muzzle(tower.x + side * Math.cos(f) + fwd * Math.sin(f), height, tower.y - side * Math.sin(f) + fwd * Math.cos(f), Math.sin(f), Math.cos(f));
        }
      }),
      game.events.on('shotHit', ({ tower, x, y, effect }) => {
        if (effect === 'splash') this.fx.explosion(x, y, SPLASH_RADIUS);
        else if (PROJECTILE_OF[tower.type] === 'star') this.fx.sparkle(x, y);
      }),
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
    const ok = this.game.canBuild(tile.c, tile.r, def) && this.game.credits >= def.cost;
    this.hoverTile.material.color.set(ok ? 0x2ecc71 : 0xe74c3c);
    const [w, h] = def.size ?? [1, 1]; // mehrteilige Türme (Rechenzentrum 2×1): ganze Grundfläche markieren
    this.hoverTile.scale.set(w, 1, h);
    this.hoverTile.position.set(tile.c + w / 2, 0.03, tile.r + h / 2);
    this.rangeRing.position.set(tile.c + w / 2, 0.05, tile.r + h / 2);
    this.rangeRing.scale.setScalar(def.range);
  }

  resize() {
    const w = this.renderer.domElement.clientWidth || innerWidth;
    const h = this.renderer.domElement.clientHeight || innerHeight;
    if (!w || !h) return; // minimiertes Fenster: Kamera behalten statt aspect NaN/Infinity
    this.fitCamera(w / h);
  }

  // Kamera so nah wie möglich, ohne dass eine Kartenecke aus dem Bild fällt (Blickwinkel bleibt gleich).
  // CAMERA_MARGIN lässt Platz für HUD oben und Turm-Dock unten. Auch für die Kartenfotos im Menü (main.ts).
  fitCamera(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const { cols, rows } = this.game;
    const center = new THREE.Vector3(cols / 2, 0, rows / 2);
    const dir = new THREE.Vector3(0, 1.1, 0.8).normalize();
    const corners = [[0, 0], [cols, 0], [0, rows], [cols, rows]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const p = new THREE.Vector3();
    const fits = (d: number) => {
      this.camera.position.copy(center).addScaledVector(dir, d);
      this.camera.lookAt(center);
      this.camera.updateMatrixWorld();
      return corners.every((c) => {
        p.copy(c).project(this.camera);
        return Math.abs(p.x) <= 1 - CAMERA_MARGIN.x && p.y <= 1 - CAMERA_MARGIN.top && p.y >= -1 + CAMERA_MARGIN.bottom;
      });
    };
    let near = 1;
    let far = Math.max(cols, rows) * 4;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      if (fits(mid)) far = mid;
      else near = mid;
    }
    fits(far);
  }

  // dt in Sekunden; 0 = Animationen stehen (z. B. Pause).
  render(dt = 0) {
    this.clock += dt;
    this.syncTowers(dt);
    this.mapScene?.update(dt);
    for (const update of this.dataCenterUpdates) update(this.clock, dt);
    this.crowd.update(dt);
    this.syncEnemies();
    this.altman.sync(this.game.enemies, this.clock, this.camera, dt);
    this.syncShots();
    this.fx.update(dt);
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
      const hover = HOVER[t.type];
      if (hover) v.obj.position.y = hover + Math.sin(this.clock * 2.2 + t.id) * 0.035;
      if (!v.anim) continue;
      v.anim.loop(target && this.game.phase === 'wave' ? 'alert' : 'idle');
      if (!target && !v.anim.busy && this.clock > v.nextLook) {
        v.anim.play('look');
        v.nextLook = this.clock + 5 + Math.random() * 6;
      }
      v.anim.update(dt);
    }
  }

  private addTower(t: Tower): TowerVisual {
    if (t.type === 'datacenter' && !t.def.model) {
      // Dieselbe 2×1-Serverhalle wie auf der Karte (src/game/map/props/desert/dataCenter.ts); dreht sich nicht.
      const [w, h] = t.def.size ?? [2, 1];
      const center = new THREE.Vector3(t.x, 0, t.y);
      const dc = dataCenter({ type: 'dataCenter', c: t.c, r: t.r, w, h, rot: 0, center });
      dc.object.position.copy(center);
      dc.object.scale.setScalar(0.01);
      this.scene.add(dc.object);
      // Kurzes Aufploppen beim Bauen, danach LEDs und Lüfter wie auf der Karte.
      let grow = 0;
      this.dataCenterUpdates.push((time, dt) => {
        if (grow < 1) {
          grow = Math.min(1, grow + dt / 0.35);
          const s = 1 + 0.12 * Math.sin(grow * Math.PI) ; // leichter Überschwinger
          dc.object.scale.set(grow * s, Math.min(1, grow * 1.4) * s, grow * s);
        }
        dc.update?.(time, dt);
      });
      this.crowd.flee(t.c, t.r, w, h);
      const fixed: TowerVisual = { obj: new THREE.Object3D(), anim: null, facing: 0, restFacing: 0, nextLook: Infinity };
      this.towerObjects.set(t.id, fixed);
      return fixed;
    }
    const placeholder = new THREE.Mesh(this.towerGeometry, this.towerMaterial(t));
    placeholder.position.set(t.x, 0, t.y);
    const facing = this.facePath(t);
    const v: TowerVisual = { obj: placeholder, anim: null, facing, restFacing: facing, nextLook: this.clock + 2 + Math.random() * 6 };
    this.scene.add(placeholder);
    this.towerObjects.set(t.id, v);
    if (t.def.model) {
      loadModel(this.loader, t.def.model)
        .then((gltf) => {
          if (this.disposed) return;
          const obj = cloneSkinned(gltf.scene); // .clone() würde die Knochen zwischen Türmen teilen
          // Ein GLB kann mehrere Türme enthalten: nur das Accessoire dieses Typs zeigen (acc_sonnet, acc_opus, ...).
          obj.traverse((o) => { if (o.name.startsWith('acc_')) o.visible = o.name === `acc_${t.type}`; });
          obj.position.copy(placeholder.position);
          obj.rotation.y = v.facing;
          this.scene.remove(placeholder);
          this.scene.add(obj);
          v.obj = obj;
          if (gltf.animations.length) {
            v.anim = new ClipPlayer(obj, gltf.animations);
            v.anim.loop('idle');
            v.anim.play('place');
          }
        }, () => {});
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

  // Jedes sichtbare Mesh des Modells wird ein eigenes InstancedMesh; "hide" blendet Teile (z. B. RAM-Riegel) aus.
  private useEnemyModel(type: string, gltf: GLTF, hide: string[]) {
    if (this.disposed) return;
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const parts: EnemyPart[] = [];
    root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      let hidden = hide.includes(o.name);
      o.traverseAncestors((a) => { if (hide.includes(a.name)) hidden = true; });
      if (hidden) return;
      const m = o as THREE.Mesh;
      parts.push({ mesh: instanced(m.geometry, m.material), base: m.matrixWorld.clone() });
    });
    if (!parts.length) return;
    for (const p of this.enemyParts.get(type) ?? []) {
      this.scene.remove(p.mesh);
      p.mesh.dispose();
    }
    this.enemyParts.set(type, parts);
    for (const p of parts) this.scene.add(p.mesh);
  }

  private syncEnemies() {
    for (const parts of this.enemyParts.values()) for (const p of parts) p.mesh.count = 0;
    for (const e of this.game.enemies) {
      const parts = this.enemyParts.get(e.type);
      if (!parts) continue;
      // Ballons schweben leicht; Phase pro Gegner verschieden.
      this.tmp.position.set(e.x, 0.05 + Math.sin(this.game.time * 3 + e.id) * 0.05, e.y);
      this.tmp.scale.setScalar(e.scale ?? 1);
      this.tmp.updateMatrix();
      // Mehrfach-Treffer-Gegner werden dunkler, verlangsamte bekommen einen Blaustich.
      const k = 0.35 + 0.65 * Math.max(0, e.hp / e.maxHp);
      this.color.set(ENEMY_COLORS[e.type] ?? 0xffffff).multiplyScalar(k);
      if (e.slowUntil > this.game.time) this.color.b = 1;
      for (const p of parts) {
        if (p.mesh.count >= MAX_ENEMIES_PER_TYPE) continue;
        const i = p.mesh.count++;
        p.mesh.setMatrixAt(i, this.matrix.multiplyMatrices(this.tmp.matrix, p.base));
        p.mesh.setColorAt(i, this.color);
      }
    }
    for (const parts of this.enemyParts.values()) {
      for (const { mesh } of parts) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  // Geschosse fliegen vom Clawd zum Gegner: Position aus der Engine, dazu Bogen, Neigung und Drehung.
  private syncShots() {
    for (const mesh of this.projectiles.values()) mesh.count = 0;
    const o = this.shotTmp;
    for (const s of this.game.shots) {
      const name = PROJECTILE_OF[s.from.type] ?? 'dart';
      const kind = PROJECTILES[name];
      const mesh = this.projectiles.get(name)!;
      if (mesh.count >= MAX_SHOTS) continue;
      const i = mesh.count++;
      const left = Math.hypot(s.tx - s.x, s.ty - s.y);
      const total = s.flown + left || 1;
      const p = s.flown / total;
      // Abwurfpunkt (relativ zum Turm, gedreht mit seiner Blickrichtung); der Versatz schrumpft bis zum Ziel auf 0.
      const f = this.towerObjects.get(s.from.id)?.facing ?? 0;
      const [side, height, fwd] = kind.from;
      const k = 1 - p;
      o.position.set(s.x + (side * Math.cos(f) + fwd * Math.sin(f)) * k, 0, s.y + (-side * Math.sin(f) + fwd * Math.cos(f)) * k);
      o.position.y = height + (SHOT_TO_HEIGHT - height) * p + kind.arc * Math.sin(Math.PI * p);
      const spin = this.clock * kind.speed + i;
      if (kind.spin === 'flat') {
        o.rotation.set(0, spin, 0);
      } else {
        const slope = ((SHOT_TO_HEIGHT - height) + kind.arc * Math.PI * Math.cos(Math.PI * p)) / total;
        o.rotation.set(-Math.atan(slope), Math.atan2(s.tx - s.x, s.ty - s.y), spin);
      }
      o.scale.setScalar(kind.scale ?? 1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, this.color.set(TOWER_COLORS[s.from.type] ?? EFFECT_COLORS[s.effect]));
    }
    for (const mesh of this.projectiles.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  // Gibt alle GPU-Ressourcen dieser Szene frei (beim Verlassen der Map).
  dispose() {
    this.disposed = true;
    this.towerGeometry.dispose(); // Platzhalter: nach dem Laden des GLB nicht mehr in der Szene
    for (const m of this.towerMaterials.values()) m.dispose();
    this.altman.dispose();
    this.crowd.dispose();
    for (const off of this.offEvents) off();
    for (const v of this.towerObjects.values()) v.anim?.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !shared.has(mesh.geometry)) mesh.geometry.dispose();
      for (const m of [mesh.material ?? []].flat()) {
        if (shared.has(m)) continue;
        for (const value of Object.values(m)) if (value instanceof THREE.Texture && !shared.has(value)) value.dispose();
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
