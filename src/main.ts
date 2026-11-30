// Einstieg: ein WebGLRenderer und ein Render-Loop für das ganze Spiel; verbindet Menü und Spiel über den Event-Bus.
import * as THREE from 'three';
import { GameSession } from './game/session';
import { createLoader } from './game/view';
import { MAPS } from './shared/content';
import { bus } from './shared/events';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
addEventListener('resize', () => renderer.setSize(innerWidth, innerHeight));
document.body.prepend(renderer.domElement);
const loader = createLoader(renderer);

let session: GameSession | null = null;
let last = 0;

function stop() {
  renderer.setAnimationLoop(null); // ohne Partie läuft kein Loop
  session?.dispose();
  session = null;
  renderer.clear();
}

bus.on('menu:start', ({ mapId, difficulty }) => {
  const map = MAPS[mapId];
  if (!map) return console.error(`Unbekannte Map "${mapId}". Vorhanden: ${Object.keys(MAPS).join(', ')}`);
  stop();
  session = new GameSession(renderer, loader, map, difficulty);
  last = performance.now();
  renderer.setAnimationLoop((now) => {
    session?.frame((now - last) / 1000);
    last = now;
  });
});
bus.on('menu:quit', stop);
bus.on('game:pause', () => { if (session) session.paused = true; });
bus.on('game:resume', () => { if (session) session.paused = false; });

// shortcut: Noch kein Menü, also direkt starten (?map=<id>). Entfernen, sobald das Menü 'menu:start' sendet.
bus.emit('menu:start', { mapId: new URLSearchParams(location.search).get('map') ?? 'demo', difficulty: 'normal' });
