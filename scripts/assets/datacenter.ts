// Erzeugt das Rechenzentrum (public/assets/towers/datacenter.glb): Voxel-Servergebäude, das laut ist.
// Ausführen: npm run assets:datacenter
// Aufbau (Ursprung unten mittig, Front mit den Server-Racks nach +Z, ca. 0.9 × 0.75 Tiles):
//   datacenter
//   ├─ base (Sockel)
//   └─ building (Drehpunkt unten, staucht sich im Takt)
//      ├─ walls, roof_trim, rack_1..3, led_0..14, logo (✳)
//      ├─ fan_L, fan_R (drehen sich)
//      └─ speaker_L, speaker_R (wummern im Takt)
// Clips: idle (0.8 s, Loop: Lüfter, LEDs, Lautsprecher-Wummern) und place (0.5 s: kracht von oben auf den Boden).
// Das Spiel schickt im gleichen Takt Schallwellen los (view.ts, WAVE_PERIOD = Länge von idle).
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const OUT = 'public/assets/towers/datacenter.glb';
const U = 0.08; // gleiche Pixelgröße wie der Clawd
const BEAT = 0.8; // Sekunden pro Wummern

const SOCKEL = 0x4a3c34; // Palette (CLAUDE.md)
const WALL = 0x5b6270;
const DARK = 0x2b2f38;
const TRIM = 0xf3ece2;
const ORANGE = 0xd97757;
const FAN = 0xb8bec8;

const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true }); // LEDs leuchten unabhängig vom Licht

function paint(geo: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

// Quader in Pixeln; pivot = Drehpunkt des Knotens (für Skalieren/Drehen um diesen Punkt).
function box(name: string, color: number, [x0, y0, z0, x1, y1, z1]: number[], pivot = [0, 0, 0], mat: THREE.Material = solid) {
  const geo = paint(new THREE.BoxGeometry((x1 - x0) * U, (y1 - y0) * U, (z1 - z0) * U), color);
  geo.translate(((x0 + x1) / 2 - pivot[0]) * U, ((y0 + y1) / 2 - pivot[1]) * U, ((z0 + z1) / 2 - pivot[2]) * U);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.set(pivot[0] * U, pivot[1] * U, pivot[2] * U);
  return mesh;
}

function group(name: string, x: number, y: number, z: number, ...children: THREE.Object3D[]) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x * U, y * U, z * U);
  if (children.length) g.add(...children);
  return g;
}

const root = new THREE.Group();
root.name = 'datacenter';
root.add(box('base', SOCKEL, [-5.6, 0, -5, 5.6, 0.6, 5]));

const BUILDING_Y = 0.6;
const building = group('building', 0, BUILDING_Y, 0);
root.add(building);
const b = (name: string, color: number, [x0, y0, z0, x1, y1, z1]: number[], mat?: THREE.Material) =>
  box(name, color, [x0, y0 - BUILDING_Y, z0, x1, y1 - BUILDING_Y, z1], [0, 0, 0], mat);

building.add(
  b('walls', WALL, [-5, 0.6, -4.2, 5, 6.6, 4.2]),
  b('roof_trim', TRIM, [-5.2, 6.6, -4.4, 5.2, 7, 4.4]),
);

// Drei Server-Racks vorn, je fünf LEDs (grün, blau, gelb im Wechsel).
const LED_COLORS = [0x6cff9a, 0x7fd4ff, 0xffc04a];
const leds: THREE.Mesh[] = [];
[1.4, 2.9, 4.4].forEach((y, row) => {
  building.add(b(`rack_${row + 1}`, DARK, [-4.2, y, 4.2, 4.2, y + 1.1, 4.35]));
  [-3.2, -1.6, 0, 1.6, 3.2].forEach((x, i) => {
    const ly = y + 0.55 - BUILDING_Y; // LED-Mitte relativ zum Gebäude
    const led = box(`led_${leds.length}`, LED_COLORS[(row + i) % 3], [x - 0.35, ly - 0.2, 4.35, x + 0.35, ly + 0.2, 4.5], [x, ly, 4.42], glow);
    leds.push(led);
    building.add(led);
  });
});

// Claude-Sternchen ✳ über den Racks: das ist das Rechenzentrum des Spielers.
const logo = group('logo', 0, 6 - BUILDING_Y, 4.3);
for (let i = 0; i < 4; i++) {
  const ray = box(`logo_${i}`, ORANGE, [-0.8, -0.13, 0, 0.8, 0.13, 0.2]);
  ray.rotation.z = (i * Math.PI) / 4;
  logo.add(ray);
}
building.add(logo);

// Zwei Lüfter auf dem Dach (Gehäuse fest, Rotor dreht sich um Y).
for (const [name, x] of [['fan_L', 2.4], ['fan_R', -2.4]] as const) {
  const housing = new THREE.Mesh(paint(new THREE.CylinderGeometry(1.7 * U, 1.7 * U, 0.6 * U, 10), DARK), solid);
  housing.name = `${name}_housing`;
  housing.position.set(x * U, (7.3 - BUILDING_Y) * U, -1.6 * U);
  const rotor = group(name, x, 7.7 - BUILDING_Y, -1.6,
    box(`${name}_blade_a`, FAN, [-1.5, -0.08, -0.25, 1.5, 0.08, 0.25]),
    box(`${name}_blade_b`, FAN, [-0.25, -0.08, -1.5, 0.25, 0.08, 1.5]),
  );
  building.add(housing, rotor);
}

// Zwei Lautsprecher vorn auf dem Dach, nach außen und vorn gerichtet; sie pumpen im Takt.
for (const [name, x, turn] of [['speaker_L', 3.4, 0.5], ['speaker_R', -3.4, -0.5]] as const) {
  const cone = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.9 * U, 0.4 * U, 0.5 * U, 12).rotateX(Math.PI / 2).translate(0, 0, 0.85 * U), TRIM), solid);
  cone.name = `${name}_cone`;
  const speaker = group(name, x, 8 - BUILDING_Y, 2.4, box(`${name}_cab`, DARK, [-1, -1, -0.6, 1, 1, 0.6]), cone);
  speaker.rotation.y = turn;
  building.add(speaker);
}

// ---------- Animationen ----------
const deg = THREE.MathUtils.degToRad;
const quat = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(x), deg(y), deg(z))).toArray();
const vec = (name: string, prop: 'position' | 'scale', times: number[], values: number[][], step = false) =>
  new THREE.VectorKeyframeTrack(`${name}.${prop}`, times, values.flat(), step ? THREE.InterpolateDiscrete : undefined);
const rot = (name: string, times: number[], eulers: number[][]) =>
  new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, eulers.flatMap(([x, y, z]) => quat(x, y, z)));

// Lüfter: zwei volle Umdrehungen pro Takt (in Vierteln, damit die Interpolation den kurzen Weg nimmt).
const spin = (name: string, dir: number) => {
  const steps = 8;
  const times = Array.from({ length: steps + 1 }, (_, i) => (BEAT * i) / steps);
  return rot(name, times, times.map((_, i) => [0, dir * i * 90, 0]));
};
// Wummern: kurzer Stoß am Anfang des Takts, dann Ausschwingen.
const PUMP = [0, 0.06, 0.2, BEAT];
const speakerYaw = { speaker_L: 28.6, speaker_R: -28.6 } as const; // Grad, wie speaker.rotation.y oben (±0.5 rad)
const idle = new THREE.AnimationClip('idle', BEAT, [
  spin('fan_L', 1),
  spin('fan_R', -1),
  ...(['speaker_L', 'speaker_R'] as const).map((n) => vec(n, 'scale', PUMP, [[1, 1, 1], [1.3, 1.3, 1.3], [0.95, 0.95, 0.95], [1, 1, 1]])),
  ...(['speaker_L', 'speaker_R'] as const).map((n) =>
    rot(n, PUMP, [[0, speakerYaw[n], 0], [-6, speakerYaw[n], 0], [2, speakerYaw[n], 0], [0, speakerYaw[n], 0]])),
  vec('building', 'scale', PUMP, [[1, 1, 1], [1.03, 0.95, 1.03], [0.99, 1.01, 0.99], [1, 1, 1]]),
  // LEDs blinken versetzt (Stufen statt Übergang, wie echte Status-LEDs).
  ...leds.map((led, i) => {
    const phase = (i * 3) % 4;
    const times = [0, 0.2, 0.4, 0.6];
    const on = [1, 1, 1], off = [1, 0.15, 1];
    return vec(led.name, 'scale', times, times.map((_, k) => ((k + phase) % 4 === 0 ? off : on)), true);
  }),
]);

// place: kracht von oben herunter, staucht beim Aufprall und federt nach.
const P = [0, 0.22, 0.3, 0.42, 0.5];
const place = new THREE.AnimationClip('place', 0.5, [
  vec('datacenter', 'position', P, [[0, 0.8, 0], [0, 0, 0], [0, 0, 0], [0, 0.03, 0], [0, 0, 0]]),
  vec('datacenter', 'scale', P, [[0.9, 1.1, 0.9], [0.9, 1.1, 0.9], [1.15, 0.8, 1.15], [0.97, 1.04, 0.97], [1, 1, 1]]),
]);

// ---------- Export ----------
// GLTFExporter nutzt FileReader aus dem Browser; in Node reicht dieser kleine Ersatz.
(globalThis as any).FileReader = class {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); });
  }
};

const scene = new THREE.Scene();
scene.add(root);
const glb = (await new GLTFExporter().parseAsync(scene, { binary: true, animations: [idle, place] })) as ArrayBuffer;
mkdirSync('public/assets/towers', { recursive: true });
writeFileSync(OUT, Buffer.from(glb));
let tris = 0;
root.traverse((o) => { if ((o as THREE.Mesh).isMesh) tris += ((o as THREE.Mesh).geometry.index?.count ?? 0) / 3; });
console.log(`${OUT}: ${(glb.byteLength / 1024).toFixed(1)} KB, ${tris} Dreiecke, Clips: idle, place`);
