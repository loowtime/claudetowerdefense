// Vorschau für die RAM-Gegner: npm run dev → http://localhost:5173/scripts/assets/altman.html
// Zeigt alle Stufen nebeneinander (64 GB → 16 GB → 8 GB → nur Gesicht). „Treffer“ lässt bei allen eine Stufe platzen.
// Zum Testen eines neuen Gesichts einfach public/assets/enemies/face_altman.png ersetzen und neu laden.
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
scene.add(new THREE.GridHelper(8, 8, 0x555555, 0x333333));

const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
camera.position.set(0, 2.2, 4.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);

const view = new AltmanView(scene);
const START = ['ram64', 'ram16', 'ram8', 'altman'];
let enemies: Enemy[] = [];
const reset = () => {
  enemies = START.map((type, i) => ({ id: i, type, x: (i - 1.5) * 1.3, y: 0, ...ENEMY_TYPES[type] }) as unknown as Enemy);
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
  view.sync(enemies, time, camera, dt);
  renderer.render(scene, camera);
});
