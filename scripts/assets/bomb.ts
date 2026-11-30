// Erzeugt die Bombe von Opus (public/assets/fx/bomb.glb): runde, glatte Bombe mit Band und brennender Lunte.
// Ausführen: npm run assets:bomb
// Ein einziges Mesh (für InstancedMesh), Ursprung in der Mitte, ca. 0.35 Tiles Durchmesser, Lunte zeigt nach +Z (Flugrichtung).
// Band und Funke sind hell und werden per Instanz-Farbe in der Modellfarbe des Turms eingefärbt; die Kugel bleibt dunkel.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const OUT = 'public/assets/fx/bomb.glb';
const BODY = 0x3a3330;
const LIGHT = 0xf3ece2; // wird eingefärbt
const FUSE = 0x8a7a6a;

function paint(geo: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo; // alle Teile haben einen Index, das hält die Datei klein
}

// Bewusst rund (mehr Segmente, weiche Normalen), damit die Bombe im Flug nicht eckig wirkt.
const parts = [
  paint(new THREE.SphereGeometry(0.17, 20, 14), BODY),
  paint(new THREE.TorusGeometry(0.168, 0.018, 8, 28), LIGHT), // Band quer zur Flugrichtung
  paint(new THREE.CylinderGeometry(0.05, 0.06, 0.06, 16).rotateX(Math.PI / 2).translate(0, 0, 0.17), BODY), // Kappe
  paint(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8).rotateX(Math.PI / 2).translate(0, 0, 0.24), FUSE), // Lunte
  paint(new THREE.SphereGeometry(0.035, 10, 8).translate(0, 0, 0.29), LIGHT), // Funke
];

const geometry = mergeGeometries(parts);
const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 }));
mesh.name = 'bomb';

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
console.log(`${OUT}: ${(glb.byteLength / 1024).toFixed(1)} KB, ${(geometry.index?.count ?? 0) / 3} Dreiecke`);
