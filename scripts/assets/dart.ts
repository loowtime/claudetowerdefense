// Erzeugt den Dart (public/assets/fx/dart.glb): ein einziges Mesh, damit die Engine ihn per InstancedMesh zeichnen kann.
// Ausführen: npm run assets:dart
// Spitze zeigt nach +Z, Ursprung in der Mitte, ca. 0.45 Tiles lang (groß genug für die Spielkamera).
// Schaft und Federn sind hell und werden im Spiel per Instanz-Farbe in der Modellfarbe des Turms eingefärbt;
// die Spitze bleibt dunkel.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const OUT = 'public/assets/fx/dart.glb';
const WHITE = 0xf3ece2; // Säulen-Farbe aus der Palette (CLAUDE.md), wird eingefärbt
const TIP = 0x2a2420;

function paint(geo: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

// Zylinder/Kegel liegen in Three.js entlang Y; um X drehen legt sie auf Z.
const alongZ = (geo: THREE.BufferGeometry) => geo.rotateX(Math.PI / 2);

const shaft = paint(alongZ(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6)), WHITE);
const tip = paint(alongZ(new THREE.ConeGeometry(0.06, 0.14, 6)).translate(0, 0, 0.23), TIP);
const finA = paint(new THREE.BoxGeometry(0.18, 0.012, 0.12).translate(0, 0, -0.14), WHITE);
const finB = paint(new THREE.BoxGeometry(0.012, 0.18, 0.12).translate(0, 0, -0.14), WHITE);

const geometry = mergeGeometries([shaft, tip, finA, finB]);
const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }));
mesh.name = 'dart';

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
