// Einstieg: ein WebGLRenderer und ein Render-Loop für das ganze Spiel; verbindet Menü und Spiel über den Event-Bus.
import * as THREE from 'three';
import { Game } from './game/engine';
import { dataCenter } from './game/map/props/desert/dataCenter';
import { GameSession } from './game/session';
import { createLoader, GameView, loadModel } from './game/view';
import { atLeast, preloadModels } from './menu/assets';
import { Hud } from './menu/hud';
import { renderTowerIcons, snapshot } from './menu/icons';
import { Menu } from './menu/menu';
import { MAPS, TOWER_TYPES } from './shared/content';
import { bus } from './shared/events';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // 1.5 statt 2: auf Retina fast gleich scharf, ~44 % weniger Pixel
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const loader = createLoader(renderer);
const load = (url: string) => loadModel(loader, url); // ein Modell-Cache für Ladebildschirm und Spiel
const ui = document.querySelector<HTMLElement>('#ui')!;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

let session: GameSession | null = null;
let last = 0;

/** Sekunden seit dem letzten Frame. Der erste rAF-Zeitstempel kann vor performance.now() liegen, daher nie negativ. */
function frameDt(now: number) {
  const dt = Math.min(Math.max(0, (now - last) / 1000), 0.1);
  last = now;
  return dt;
}

/*
 * Menü-Hintergrund = Live-Vorschau der echten Karte: gleiche Engine und Darstellung wie im Spiel,
 * mit ein paar fest gesetzten Türmen und Wellen, die von selbst starten. Läuft nur, solange keine Partie läuft.
 * In der Kartenwahl wechselt sie per 'menu:preview' auf die ausgewählte Karte.
 */
const PREVIEW_TOWERS = ['haiku', 'sonnet', 'opus', 'fable', 'sonnet', 'haiku', 'opus', 'fable', 'haiku', 'sonnet'];
const PREVIEW_DATACENTERS = 2;
const PREVIEW_WAVE_PAUSE = 1.5; // Sekunden zwischen den Wellen
let preview: { game: Game; view: GameView; wait: number } | null = null;
let previewMapId = MAPS.sanfrancisco ? 'sanfrancisco' : Object.keys(MAPS)[0];

function createPreview(mapId: string) {
  const game = new Game(MAPS[mapId]);
  game.credits = 1_000_000; // Vorschau-Türme kosten nichts
  // Türme gleichmäßig entlang des Pfads verteilen, Rechenzentren auf freie Felder abseits davon
  const nearPath: [number, number][] = [];
  const away: [number, number][] = [];
  for (let r = 0; r < game.rows; r++) {
    for (let c = 0; c < game.cols; c++) {
      if (game.canBuild(c, r, game.towerTypes.haiku)) nearPath.push([c, r]);
      else if (game.canBuild(c, r, game.towerTypes.datacenter)) away.push([c, r]);
    }
  }
  const step = Math.max(1, Math.floor(nearPath.length / PREVIEW_TOWERS.length));
  PREVIEW_TOWERS.forEach((type, i) => {
    const spot = nearPath[i * step];
    if (spot) game.placeTower(type, spot[0], spot[1]);
  });
  for (let i = 0; i < PREVIEW_DATACENTERS && away.length; i++) {
    const [c, r] = away[Math.floor(((i + 0.5) / PREVIEW_DATACENTERS) * away.length)];
    game.placeTower('datacenter', c, r);
  }
  const view = new GameView(renderer, game, loader);
  void game.startWave();
  return { game, view, wait: 0 };
}

function disposePreview() {
  preview?.view.dispose();
  preview = null;
}

function showPreview(mapId = previewMapId) {
  if (!MAPS[mapId]) return;
  if (preview && mapId === previewMapId) return startPreviewLoop();
  previewMapId = mapId;
  disposePreview();
  preview = createPreview(mapId);
  startPreviewLoop();
}

function startPreviewLoop() {
  last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = frameDt(now);
    if (!preview) return;
    const { game } = preview;
    game.update(dt);
    if (game.phase === 'build' && (preview.wait += dt) > PREVIEW_WAVE_PAUSE) {
      preview.wait = 0;
      void game.startWave();
    }
    if (game.phase === 'over' || game.phase === 'won') {
      disposePreview();
      preview = createPreview(previewMapId); // von vorn
    }
    // Hinter dem fast deckenden Ladebildschirm nicht rendern, nur weiterrechnen
    if (ui.dataset.screen !== 'laden') preview?.view.render(dt);
  });
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  preview?.view.resize();
});

function stop() {
  renderer.setAnimationLoop(null);
  session?.dispose();
  session = null;
  renderer.clear();
}

bus.on('menu:preview', ({ mapId }) => {
  if (!session) showPreview(mapId);
});
bus.on('menu:start', ({ mapId, difficulty }) => {
  const map = MAPS[mapId];
  if (!map) return console.error(`Unbekannte Map "${mapId}". Vorhanden: ${Object.keys(MAPS).join(', ')}`);
  stop();
  disposePreview(); // Vorschau freigeben, solange gespielt wird
  session = new GameSession(renderer, loader, map, difficulty);
  last = performance.now();
  renderer.setAnimationLoop((now) => {
    session?.frame(frameDt(now));
  });
});
bus.on('menu:quit', () => {
  stop();
  showPreview();
});
bus.on('game:pause', () => { if (session) session.paused = true; });
bus.on('game:resume', () => { if (session) session.paused = false; });

const hud = new Hud(document.querySelector<HTMLElement>('#hud')!, bus);
const menu = new Menu(ui, bus);

// Geladene Modelle verteilen: Turmbilder in die HUD-Leiste
function useModels(models: Awaited<ReturnType<typeof preloadModels>>) {
  // Jeder Turm mit dem Modell, das view.ts beim Platzieren nutzt: GLB aus content.ts, beim Rechenzentrum ohne GLB
  // dieselbe 2×1-Serverhalle wie auf der Karte (src/game/map/props/desert/dataCenter.ts). Türme ohne Modell behalten ihr Icon.
  const towers = Object.entries(TOWER_TYPES).flatMap(([id, t]) => {
    const gltf = t.model ? models.get(t.model) : undefined;
    if (gltf) return [{ id, scene: gltf.scene }];
    if (id === 'datacenter' && !t.model) {
      const [w, h] = t.size ?? [2, 1];
      const dc = dataCenter({ type: 'dataCenter', c: 0, r: 0, w, h, rot: 0, center: new THREE.Vector3() });
      dc.update?.(1.3, 0); // LEDs fürs Foto einschalten
      return [{ id, scene: dc.object }];
    }
    return [];
  });
  if (towers.length) hud.setIcons(renderTowerIcons(renderer, towers));
}

// Fotos aller Karten für die Kartenwahl: dieselbe 3D-Ansicht wie beim Spielstart, einmal offscreen gerendert und wieder freigegeben.
// Eine Karte pro Frame, damit die laufende Vorschau nicht hängt.
async function renderMapPhotos(): Promise<Record<string, string>> {
  const photos: Record<string, string> = {};
  for (const [id, map] of Object.entries(MAPS)) {
    await nextFrame();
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
  void preloadModels(load, () => {}).then(useModels); // nur für die Turmbilder; Spiel lädt seine Modelle selbst
} else {
  // Ladebildschirm zuerst zeigen, die Karten-Vorschau erst einen Frame später aufbauen (sonst bleibt das Bild leer, bis sie steht)
  menu.loading(0, 0);
  void nextFrame().then(nextFrame).then(() => showPreview());
  void atLeast(preloadModels(load, (done, total) => menu.loading(done, total)), 1400)
    .then((models) => useModels(models))
    .catch((err) => console.warn('Turmbilder nicht erstellt:', err)) // Bonus, darf den Start nie blockieren
    .finally(() => {
      menu.ready();
      // Kartenfotos erst nach dem ersten Menü-Bild, eine Karte pro Frame
      void nextFrame().then(nextFrame).then(renderMapPhotos).then((photos) => menu.setMapPhotos(photos));
    });
}
