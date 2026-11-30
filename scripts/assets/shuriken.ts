// Erzeugt das Shuriken von Sonnet (public/assets/fx/shuriken.glb): das Claude-Sternchen ✳ als Wurfstern.
// Ausführen: npm run assets:shuriken
// Ein einziges Mesh (für InstancedMesh), liegt flach in der XZ-Ebene und dreht sich im Spiel um Y.
// Die Zacken sind hell und werden per Instanz-Farbe in der Modellfarbe des Turms eingefärbt; die Mitte bleibt dunkel.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const OUT = 'public/assets/fx/shuriken.glb';
const LIGHT = 0xf3ece2; // wird eingefärbt
const HUB = 0x2a2420;

function paint(geo: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

// Vier Leisten mit spitzen Enden (Oktaeder, flach gedrückt) ergeben acht Zacken, ca. 0.55 Tiles Durchmesser.
const blades = Array.from({ length: 4 }, (_, i) =>
  paint(new THREE.OctahedronGeometry(0.5, 0).scale(0.56, 0.05, 0.11).rotateY((i * Math.PI) / 4), LIGHT),
);
const hub = paint(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), HUB);

// Oktaeder sind schon ohne Index; mergeGeometries braucht alle gleich, also den Zylinder angleichen.
const geometry = mergeGeometries([...blades, hub.toNonIndexed()]);
const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, flatShading: true }));
mesh.name = 'shuriken';

// GLTFExporter nutzt FileReader aus dem Browser; in Node reicht dieser kleine Ersatz.
(globalThis as any).FileReader = class {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); });
  }
};

const scene = new THREE.Scene();
scene.add(mesh);
const glb = (await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer;
mkdirSync('public/assets/fx', { recursive: true });
writeFileSync(OUT, Buffer.from(glb));
console.log(`${OUT}: ${(glb.byteLength / 1024).toFixed(1)} KB, ${geometry.attributes.position.count / 3} Dreiecke`);
