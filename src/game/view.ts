// 3D-Darstellung mit Three.js. Ohne Assets: Platzhalter-Formen. Mit "model" (GLB) an Turm, Gegner oder Map: echte Modelle.
// Welt: Tile (c, r) liegt bei x = c + 0.5, z = r + 0.5; der Boden ist y = 0.
import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { ENEMY_TYPES } from '../shared/content';
import type { Effect } from '../shared/types';
import type { Game, Tower } from './engine';

const MAX_ENEMIES_PER_TYPE = 512;
const MAX_SHOTS = 256;
const COLORS = { bg: 0x14161c, ground: 0x2f5d3a, path: 0xc9b27c, blocked: 0x444444 };
const TOWER_COLORS: Record<string, number> = { haiku: 0x9ebc6a, sonnet: 0x6a9bcc, opus: 0xd97757 };
const EFFECT_COLORS: Record<Effect, number> = { none: 0xffffff, slow: 0x7fd4ff, splash: 0xe8873a };
const ENEMY_COLORS: Record<string, number> = { bug: 0xc0392b, hallucination: 0x9b59b6, injection: 0x5d6d7e };

export type Tile = { c: number; r: number };

// Ein Loader für das ganze Spiel; Decoder liegen lokal in public/ (kopiert bei npm install).
export function createLoader(renderer: THREE.WebGLRenderer) {
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(`${base}draco/`);
  const ktx2 = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);
}

const models = new Map<string, Promise<THREE.Group>>();
function loadModel(loader: GLTFLoader, url: string) {
  let model = models.get(url);
  if (!model) {
    model = loader.loadAsync(import.meta.env.BASE_URL + url.replace(/^\//, '')).then((gltf) => gltf.scene);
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
  private readonly towerObjects = new Map<number, THREE.Object3D>();
  private readonly enemyMeshes = new Map<string, THREE.InstancedMesh>();
  private readonly shots: THREE.LineSegments;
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
          this.scene.add(model.clone());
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
            model.traverse((o) => { if (!first && (o as THREE.Mesh).isMesh) first = o as THREE.Mesh; });
            if (first && !this.disposed) {
              mesh.geometry = first.geometry;
              mesh.material = first.material;
            }
          })
          .catch((err) => console.warn(`Gegner-Modell "${type}" nicht geladen:`, err));
      }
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

  render() {
    this.syncTowers();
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
      const placeholder = new THREE.Mesh(this.towerGeometry, this.towerMaterial(t));
      placeholder.position.set(t.x, 0, t.y);
      this.scene.add(placeholder);
      this.towerObjects.set(t.id, placeholder);
      if (!t.def.model) continue;
      loadModel(this.loader, t.def.model)
        .then((model) => {
          if (this.disposed) return;
          const obj = model.clone();
          obj.position.copy(placeholder.position);
          this.scene.remove(placeholder);
          this.scene.add(obj);
          this.towerObjects.set(t.id, obj);
        })
        .catch((err) => console.warn(`Turm-Modell "${t.def.name}" nicht geladen:`, err));
    }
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

  private syncShots() {
    const geo = this.shots.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    const n = Math.min(this.game.shots.length, MAX_SHOTS);
    for (let i = 0; i < n; i++) {
      const s = this.game.shots[i];
      pos.setXYZ(i * 2, s.from.x, 0.8, s.from.y);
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
