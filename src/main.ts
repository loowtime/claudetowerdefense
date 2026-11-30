// Einstieg: ein WebGLRenderer und ein Render-Loop für das ganze Spiel; verbindet Menü und Spiel über den Event-Bus.
import * as THREE from 'three';
import { GameSession } from './game/session';
import { createLoader } from './game/view';
import { atLeast, preloadModels, TOWER_MODEL_URL } from './menu/assets';
import { createDiorama } from './menu/background';
import { Hud } from './menu/hud';
import { Menu } from './menu/menu';
import { MAPS } from './shared/content';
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

new Hud(document.querySelector<HTMLElement>('#hud')!, bus);
const menu = new Menu(document.querySelector<HTMLElement>('#ui')!, bus);

// Direktstart ohne Menü fürs Testen: ?map=<id>
const directMap = new URLSearchParams(location.search).get('map');
if (directMap) {
  bus.emit('menu:start', { mapId: directMap, difficulty: 'normal' });
} else {
  // Ladebildschirm: Modelle aus content.ts vorladen, danach Clawd in die Menü-Vorschau setzen
  showMenuBackground();
  menu.loading(0, 0);
  void atLeast(preloadModels((done, total) => menu.loading(done, total)), 1400).then((models) => {
    towerModel = models.get(TOWER_MODEL_URL);
    if (towerModel) diorama?.setTowerModel(towerModel);
    menu.ready();
  });
}
