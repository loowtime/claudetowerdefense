// Vorschau für die RAM-Gegner: npm run dev → http://localhost:5173/scripts/assets/altman.html
// Alle Stufen (Rack mit rotem Shirt → 64 GB → 16 GB → 8 GB → nur Kopf) fliegen hintereinander über einen Rundkurs.
// „Treffer“ (Leertaste) lässt bei allen eine Stufe platzen. Gesicht ändern: FACE in src/game/altman.ts.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AltmanView } from '../../src/game/altman';
import type { Enemy } from '../../src/game/engine';
import { ENEMY_TYPES } from '../../src/shared/content';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14161c);
scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(3, 10, 4);
scene.add(sun);
scene.add(new THREE.GridHelper(12, 12, 0x555555, 0x333333));

// Rundkurs als Engine-Pfad (gleiches Format wie in engine.ts)
// 20 Runden hintereinander, damit die nachgezogenen Riegel nicht über den Pfadanfang springen
const pts = Array.from({ length: 801 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2;
  return { x: Math.cos(a) * 3.2, y: Math.sin(a) * 2 };
});
const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
const path = { pts, lens, total: lens.reduce((a, b) => a + b, 0) };
const ground = new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(0, 40).map((p) => new THREE.Vector3(p.x, 0, p.y)), true), 80, 0.35, 4, true),
  new THREE.MeshLambertMaterial({ color: 0xc9b27c }),
);
ground.scale.y = 0.1;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
camera.position.set(0, 4.5, 6.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.5, 0);

const view = new AltmanView(scene);
const START = ['rack', 'ram64', 'ram16', 'ram8', 'altman'];
let enemies: Enemy[] = [];
const reset = () => {
  enemies = START.map((type, i) => ({ id: i, type, ...ENEMY_TYPES[type], path, d: 40 - i * 4.4, x: 0, y: 0 }) as unknown as Enemy);
  info();
};
const info = () => (document.querySelector('#info')!.textContent = enemies.map((e) => e.type).join('  ') || 'alle geplatzt');

function hit() {
  enemies = enemies.flatMap((e) => {
    view.pop(e);
    const kid = e.children?.type;
    return kid ? [{ ...e, ...ENEMY_TYPES[kid], type: kid, children: ENEMY_TYPES[kid].children } as Enemy] : [];
  });
  info();
}
document.querySelector('#hit')!.addEventListener('click', hit);
document.querySelector('#reset')!.addEventListener('click', reset);
addEventListener('keydown', (e) => {
  if (e.code === 'Space') (e.preventDefault(), hit());
});
reset();

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
let time = 0;
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  time += dt;
  controls.update();
  for (const e of enemies) {
    e.d = (e.d + dt * 0.9) % path.total;
    let d = e.d;
    let i = 0;
    while (i < lens.length - 1 && d > lens[i]) d -= lens[i++];
    const t = d / lens[i];
    e.x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
    e.y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
  }
  view.sync(enemies, time, camera, dt);
  renderer.render(scene, camera);
});
