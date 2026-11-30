// Vorschau für ein GLB mit Animationen: npm run dev → http://localhost:5173/scripts/assets/viewer.html?model=assets/towers/clawd.glb&tower=sonnet
// Gleiches Licht wie im Spiel (view.ts), drehbar mit der Maus. Knöpfe: idle/alert als Loop, alle anderen Clips einmalig.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ClipPlayer } from '../../src/game/animator';

const params = new URLSearchParams(location.search);
const url = params.get('model') ?? 'assets/towers/clawd.glb';
const tower = params.get('tower') ?? 'haiku'; // zeigt nur acc_<tower>, wie im Spiel
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14161c);
scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(3, 10, 4);
scene.add(sun);
const tile = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.2, 0.96), new THREE.MeshStandardMaterial({ color: 0x2f5d3a }));
tile.position.y = -0.1;
scene.add(tile, new THREE.GridHelper(3, 3, 0x555555, 0x333333));

const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
camera.position.set(1.1, 1.0, 1.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.32, 0);

const gltf = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + url);
gltf.scene.traverse((o) => { if (o.name.startsWith('acc_')) o.visible = o.name === `acc_${tower}`; });
scene.add(gltf.scene);
let tris = 0;
gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) tris += ((o as THREE.Mesh).geometry.index?.count ?? 0) / 3; });
document.getElementById('info')!.textContent = `${url} · ${tris} Dreiecke`;

// Loops (idle, alert) werden zum Grundzustand, alle anderen Clips laufen einmal darüber – wie im Spiel.
const LOOPS = ['idle', 'alert'];
const anim = new ClipPlayer(gltf.scene, gltf.animations);
anim.loop('idle');
for (const clip of gltf.animations) {
  const btn = document.createElement('button');
  btn.textContent = clip.name;
  btn.onclick = () => (LOOPS.includes(clip.name) ? anim.loop(clip.name) : anim.play(clip.name));
  document.getElementById('clips')!.append(btn);
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const w = innerWidth, h = innerHeight;
  if (renderer.domElement.width !== w * devicePixelRatio) {
    renderer.setPixelRatio(devicePixelRatio);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  anim.update(clock.getDelta());
  controls.update();
  renderer.render(scene, camera);
});
