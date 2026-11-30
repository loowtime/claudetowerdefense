// Einstieg: ein WebGLRenderer und ein Render-Loop für das ganze Spiel; verbindet Menü und Spiel über den Event-Bus.
import * as THREE from 'three';
import { Game } from './game/engine';
import { createPlayerDataCenter } from './game/map/props/playerDataCenter';
import { GameSession } from './game/session';
import { createLoader, GameView } from './game/view';
import { atLeast, preloadModels, TOWER_MODEL_URL } from './menu/assets';
import { createDiorama } from './menu/background';
import { Hud } from './menu/hud';
import { renderTowerIcons, snapshot } from './menu/icons';
import { Menu } from './menu/menu';
import { MAPS, TOWER_TYPES } from './shared/content';
import { bus } from './shared/events';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const loader = createLoader(renderer);

let session: GameSession | null = null;
let last = 0;

/** Sekunden seit dem letzten Frame. Der erste rAF-Zeitstempel kann vor performance.now() liegen, daher nie negativ. */
function frameDt(now: number) {
  const dt = Math.min(Math.max(0, (now - last) / 1000), 0.1);
  last = now;
  return dt;
}

// Menü-Hintergrund: läuft nur, solange keine Partie läuft
const menuCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let diorama: ReturnType<typeof createDiorama> | null = null;
let orbit = 0.6;
let towerModel: Parameters<ReturnType<typeof createDiorama>['setTowerModel']>[0] | undefined;

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  menuCamera.aspect = innerWidth / innerHeight;
  // Auf breiten Screens die Szene nach rechts schieben, links steht das Menü
  if (innerWidth > 900) menuCamera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.16, 0, innerWidth, innerHeight);
  else menuCamera.clearViewOffset();
  menuCamera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function showMenuBackground() {
  if (!diorama) {
    diorama = createDiorama();
    if (towerModel) diorama.setTowerModel(towerModel);
  }
  last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = frameDt(now);
    if (!reduceMotion.matches) orbit += dt * 0.035;
    diorama!.update(dt);
    menuCamera.position.set(Math.cos(orbit) * 30, 15, Math.sin(orbit) * 30);
    menuCamera.lookAt(0, 0, 0);
    renderer.render(diorama!.scene, menuCamera);
  });
}

function stop() {
  renderer.setAnimationLoop(null);
  session?.dispose();
  session = null;
  renderer.clear();
}

bus.on('menu:start', ({ mapId, difficulty }) => {
  const map = MAPS[mapId];
  if (!map) return console.error(`Unbekannte Map "${mapId}". Vorhanden: ${Object.keys(MAPS).join(', ')}`);
  stop();
  diorama?.dispose(); // Menü-Szene freigeben, solange gespielt wird
  diorama = null;
  session = new GameSession(renderer, loader, map, difficulty);
  last = performance.now();
  renderer.setAnimationLoop((now) => {
    session?.frame(frameDt(now));
  });
});
bus.on('menu:quit', () => {
  stop();
  showMenuBackground();
});
bus.on('game:pause', () => { if (session) session.paused = true; });
bus.on('game:resume', () => { if (session) session.paused = false; });

const hud = new Hud(document.querySelector<HTMLElement>('#hud')!, bus);
const menu = new Menu(document.querySelector<HTMLElement>('#ui')!, bus);

// Geladene Modelle verteilen: Clawd in die Menü-Vorschau, Turmbilder in die HUD-Leiste
function useModels(models: Awaited<ReturnType<typeof preloadModels>>) {
  towerModel = models.get(TOWER_MODEL_URL);
  if (towerModel) diorama?.setTowerModel(towerModel);
  // Jeder Turm mit dem Modell, das view.ts beim Platzieren nutzt: GLB aus content.ts, beim Rechenzentrum ohne GLB
  // das eigene Modell aus src/game/map/props/playerDataCenter.ts. Türme ohne Modell behalten ihr Icon.
  const towers = Object.entries(TOWER_TYPES).flatMap(([id, t]) => {
    const gltf = t.model ? models.get(t.model) : undefined;
    if (gltf) return [{ id, scene: gltf.scene }];
    if (id === 'datacenter' && !t.model) {
      const dc = createPlayerDataCenter().object;
      dc.scale.setScalar(1); // startet für die Einbau-Animation winzig (0.001); fürs Foto in voller Größe
      return [{ id, scene: dc }];
    }
    return [];
  });
  if (towers.length) hud.setIcons(renderTowerIcons(renderer, towers));
}

// Fotos aller Karten für die Kartenwahl: dieselbe 3D-Ansicht wie beim Spielstart, einmal offscreen gerendert und wieder freigegeben.
function renderMapPhotos(): Record<string, string> {
  const photos: Record<string, string> = {};
  for (const [id, map] of Object.entries(MAPS)) {
    const view = new GameView(renderer, new Game(map), loader);
    // Eigene Foto-Kamera statt der Spielkamera (die lässt Platz fürs HUD und passt sich ans Fenster an):
    // gleicher Blickwinkel wie im Spiel, Abstand so, dass die Karte das 5:3-Bild füllt.
    const size = Math.max(map.cols, map.rows);
    view.camera.aspect = 5 / 3; // wie .map-preview in menu.css
    view.camera.updateProjectionMatrix();
    view.camera.position.set(map.cols / 2, size * 0.68, map.rows / 2 + size * 0.5);
    view.camera.lookAt(map.cols / 2, 0, map.rows / 2);
    photos[id] = snapshot(renderer, view.scene, view.camera, 600, 360);
    view.dispose();
  }
  return photos;
}

// Direktstart ohne Menü fürs Testen: ?map=<id>
const directMap = new URLSearchParams(location.search).get('map');
if (directMap) {
  bus.emit('menu:start', { mapId: directMap, difficulty: 'normal' });
  void preloadModels(() => {}).then(useModels); // nur für die Turmbilder; Spiel lädt seine Modelle selbst
} else {
  // Ladebildschirm: Modelle aus content.ts vorladen, danach Clawd in die Menü-Vorschau setzen
  showMenuBackground();
  menu.loading(0, 0);
  void atLeast(preloadModels((done, total) => menu.loading(done, total)), 1400).then((models) => {
    useModels(models);
    menu.ready();
    setTimeout(() => menu.setMapPhotos(renderMapPhotos()), 0); // erst nach dem ersten Menü-Bild, damit der Start nicht hängt
  });
}
