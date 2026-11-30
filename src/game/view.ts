// 3D-Darstellung mit Three.js. Ohne Assets: Platzhalter-Formen. Mit "model" (GLB) an Turm, Gegner oder Map: echte Modelle.
// Welt: Tile (c, r) liegt bei x = c + 0.5, z = r + 0.5; der Boden ist y = 0. Konventionen: docs/asset-plan.md.
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ENEMY_TYPES } from '../shared/content';
import type { Effect } from '../shared/types';
import type { Game, Tower } from './engine';
import { createMapScene, type MapScene } from './map/mapScene';
import { createPlayerDataCenter } from './map/props/playerDataCenter';

const MAX_ENEMIES_PER_TYPE = 512;
const MAX_SHOTS = 256;
const COLORS = { bg: 0x14161c, ground: 0x2f5d3a, path: 0xc9b27c, blocked: 0x444444 };
const TOWER_COLORS: Record<string, number> = { haiku: 0x9ebc6a, sonnet: 0x6a9bcc, opus: 0xd97757, fable: 0xf1c40f, datacenter: 0x7f8c8d };
const EFFECT_COLORS: Record<Effect, number> = { none: 0xffffff, slow: 0x7fd4ff, splash: 0xe8873a };
// Stufen-Farbe; multipliziert sich auch mit der Textur echter Modelle.
const ENEMY_COLORS: Record<string, number> = { ram8: 0xe74c3c, ram16: 0x3498db, ram64: 0x2ecc71, rack: 0xbdc3c7, stargate: 0x8e9eab };

export type Tile = { c: number; r: number };
type EnemyPart = { mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>; base: THREE.Matrix4 };
type TowerObject = { obj: THREE.Object3D; mixer?: THREE.AnimationMixer; idle?: THREE.AnimationAction; attack?: THREE.AnimationAction };

// Ein Loader für das ganze Spiel; Decoder liegen lokal in public/ (kopiert bei npm install).
export function createLoader(renderer: THREE.WebGLRenderer) {
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(`${base}draco/`);
  const ktx2 = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);
}

const models = new Map<string, Promise<GLTF>>();
function loadModel(loader: GLTFLoader, url: string) {
  let model = models.get(url);
  if (!model) {
    model = loader.loadAsync(import.meta.env.BASE_URL + url.replace(/^\//, ''));
    model.catch((err) => console.warn('Modell nicht geladen:', url, err));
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
  private readonly towerObjects = new Map<number, TowerObject>();
  private readonly enemyParts = new Map<string, EnemyPart[]>();
  private readonly shots: THREE.LineSegments;
  private readonly hoverTile: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly rangeRing: THREE.Mesh;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmp = new THREE.Object3D();
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly unsubscribe: () => void;
  private readonly mapScene: MapScene | null = null;
  private readonly dataCenterUpdates: ((time: number, dt: number) => void)[] = [];
  private time = 0;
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
    for (const [type, def] of Object.entries(ENEMY_TYPES)) {
      const mesh = instanced(placeholder, new THREE.MeshStandardMaterial());
      this.enemyParts.set(type, [{ mesh, base: new THREE.Matrix4() }]);
      this.scene.add(mesh);
      if (def.model) loadModel(loader, def.model).then((gltf) => this.useEnemyModel(type, gltf, def.hide ?? []), () => {});
    }

    // Schüsse: ein Liniensegment-Puffer für alle.
    const shotGeometry = new THREE.BufferGeometry();
    shotGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SHOTS * 6), 3));
    shotGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_SHOTS * 6), 3));
    this.shots = new THREE.LineSegments(shotGeometry, new THREE.LineBasicMaterial({ vertexColors: true }));
    this.shots.frustumCulled = false;
    this.scene.add(this.shots);

    this.hoverTile = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45 }));
    this.rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.hoverTile.visible = this.rangeRing.visible = false;
    this.scene.add(this.hoverTile, this.rangeRing);

    // Turm dreht sich zum Ziel (Modelle schauen laut Asset-Plan nach +Z) und spielt "attack".
    this.unsubscribe = game.events.on('towerFired', ({ tower, target }) => {
      const t = this.towerObjects.get(tower.id);
      if (!t) return;
      t.obj.lookAt(target.x, t.obj.position.y, target.y);
      if (t.attack) {
        t.idle?.setEffectiveWeight(0);
        t.attack.reset().play();
      }
    });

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
    const ok = this.game.canBuild(tile.c, tile.r) && this.game.credits >= def.cost;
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

  // dt treibt nur die Animationen (0 = pausiert).
  render(dt: number) {
    this.syncTowers();
    for (const t of this.towerObjects.values()) t.mixer?.update(dt);
    this.mapScene?.update(dt);
    this.time += dt;
    for (const update of this.dataCenterUpdates) update(this.time, dt);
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

  private syncTowers() {
    for (const t of this.game.towers) {
      if (this.towerObjects.has(t.id)) continue;
      if (t.type === 'datacenter' && !t.def.model) {
        // Eigenes Rechenzentrum-Modell mit blinkenden LEDs (src/game/map/props/playerDataCenter.ts)
        const dc = createPlayerDataCenter();
        dc.object.position.set(t.x, 0, t.y);
        this.scene.add(dc.object);
        this.towerObjects.set(t.id, { obj: dc.object });
        if (dc.update) this.dataCenterUpdates.push(dc.update);
        continue;
      }
      const placeholder = new THREE.Mesh(this.towerGeometry, this.towerMaterial(t));
      placeholder.position.set(t.x, 0, t.y);
      this.scene.add(placeholder);
      this.towerObjects.set(t.id, { obj: placeholder });
      if (t.def.model) loadModel(this.loader, t.def.model).then((gltf) => this.useTowerModel(t, placeholder, gltf), () => {});
    }
  }

  private useTowerModel(t: Tower, placeholder: THREE.Object3D, gltf: GLTF) {
    if (this.disposed) return;
    const obj = cloneSkinned(gltf.scene); // .clone() würde die Knochen zwischen Türmen teilen
    // Ein GLB für alle Türme: nur das Accessoire dieses Typs zeigen (acc_sonnet, acc_opus, ...).
    obj.traverse((o) => { if (o.name.startsWith('acc_')) o.visible = o.name === `acc_${t.type}`; });
    obj.position.copy(placeholder.position);
    obj.quaternion.copy(placeholder.quaternion);
    this.scene.remove(placeholder);
    this.scene.add(obj);
    const entry: TowerObject = { obj };
    if (gltf.animations.length) {
      const mixer = new THREE.AnimationMixer(obj);
      const idle = THREE.AnimationClip.findByName(gltf.animations, 'idle');
      const attack = THREE.AnimationClip.findByName(gltf.animations, 'attack');
      entry.mixer = mixer;
      if (idle) entry.idle = mixer.clipAction(idle).play();
      if (attack) entry.attack = mixer.clipAction(attack).setLoop(THREE.LoopOnce, 1);
      mixer.addEventListener('finished', () => entry.idle?.setEffectiveWeight(1));
    }
    this.towerObjects.set(t.id, entry);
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

  private syncShots() {
    const geo = this.shots.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    const n = Math.min(this.game.shots.length, MAX_SHOTS);
    for (let i = 0; i < n; i++) {
      const s = this.game.shots[i];
      pos.setXYZ(i * 2, s.from.x, 0.7, s.from.y);
      pos.setXYZ(i * 2 + 1, s.x, 0.3, s.y);
      this.color.set(EFFECT_COLORS[s.effect]);
      col.setXYZ(i * 2, this.color.r, this.color.g, this.color.b);
      col.setXYZ(i * 2 + 1, this.color.r, this.color.g, this.color.b);
    }
    geo.setDrawRange(0, n * 2);
    pos.needsUpdate = col.needsUpdate = true;
  }

  // Gibt alle GPU-Ressourcen dieser Szene frei (beim Verlassen der Map).
  dispose() {
    this.disposed = true;
    this.unsubscribe();
    for (const t of this.towerObjects.values()) t.mixer?.stopAllAction();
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
