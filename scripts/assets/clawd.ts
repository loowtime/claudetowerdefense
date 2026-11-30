// Erzeugt das Basis-Clawd-Modell (public/assets/towers/clawd.glb) aus Code: Voxel-Look, ein Material, 7 Animations-Clips:
//   Loops: idle (Ruhe), alert (Gegner in Reichweite)
//   Einmalig: attack (Schuss), look (umschauen), place (gebaut), cheer (Welle geschafft), sad (Game Over)
// Ausführen: npm run assets:clawd
// Aufbau (Ursprung unten mittig, Blick nach +Z, 1 Tile = 1 Einheit):
//   clawd
//   ├─ leg_1 … leg_4
//   └─ body (Drehpunkt unten, wird für Wippen/Stauchen animiert)
//      ├─ torso, eye_L, eye_R, arm_L, arm_R
//      └─ socket_head, socket_back, socket_hand_R, socket_muzzle (leere Andockpunkte für Accessoires/Projektile)
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const OUT = 'public/assets/towers/clawd.glb';
const U = 0.08; // 1 Pixel des Sprites = 0.08 Einheiten → Clawd ist ca. 0.96 breit (mit Armen) und 0.64 hoch
const ORANGE = 0xd97757; // Claude-Orange, zugleich Modellfarbe von Sonnet (CLAUDE.md)
const BLACK = 0x1a1a1a;
const NINJA = 0x2a2420; // Stoff von Stirnband und Maske
const GOLD = 0xe2b04f; // Modellfarbe von Opus (CLAUDE.md)
const STEEL = 0x4a3c34; // Sockel-Farbe aus der Palette, hier für Rohr und Riemen
const LAVENDER = 0xb8a7ff; // Modellfarbe von Fable (CLAUDE.md)
const VIOLET = 0x6a5acd; // dunklere Maske und Umhang-Innenseite

// Ein Material für alles; die Farbe steckt in den Vertex-Farben.
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true });

// Quader von (x0, y0, z0) bis (x1, y1, z1) in Sprite-Pixeln, relativ zum Drehpunkt (px, py, pz) des Knotens.
function box(name: string, color: number, [x0, y0, z0, x1, y1, z1]: number[], pivot = [0, 0, 0]) {
  const geo = new THREE.BoxGeometry((x1 - x0) * U, (y1 - y0) * U, (z1 - z0) * U);
  geo.translate(((x0 + x1) / 2 - pivot[0]) * U, ((y0 + y1) / 2 - pivot[1]) * U, ((z0 + z1) / 2 - pivot[2]) * U);
  const c = new THREE.Color(color);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.position.set(pivot[0] * U, pivot[1] * U, pivot[2] * U);
  return mesh;
}

function socket(name: string, x: number, y: number, z: number) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x * U, y * U, z * U);
  return o;
}

const root = new THREE.Group();
root.name = 'clawd';

// Vier Stummelbeine (y 0–2), darüber der Körper.
[-3.5, -1.5, 1.5, 3.5].forEach((x, i) => root.add(box(`leg_${i + 1}`, ORANGE, [x - 0.5, 0, -1.5, x + 0.5, 2, 1.5])));

const BODY_Y = 2 * U;
const body = new THREE.Group();
body.name = 'body';
body.position.y = BODY_Y;
root.add(body);

body.add(
  box('torso', ORANGE, [-4.5, 0, -3, 4.5, 6, 3]),
  // Augen: Drehpunkt in der Augenmitte, damit Blinzeln (scale.y) um die Mitte staucht.
  box('eye_L', BLACK, [1.5, 3, 3, 2.5, 5, 3.25], [2, 4, 3.1]),
  box('eye_R', BLACK, [-2.5, 3, 3, -1.5, 5, 3.25], [-2, 4, 3.1]),
  // Arme: Drehpunkt an der Schulter. Clawd schaut nach +Z, also ist sein linker Arm bei +X.
  box('arm_L', ORANGE, [4.5, 2, -1, 6, 4, 1], [4.5, 3, 0]),
  box('arm_R', ORANGE, [-6, 2, -1, -4.5, 4, 1], [-4.5, 3, 0]),
  socket('socket_head', 0, 6, 0),
  socket('socket_back', 0, 4, -3),
  socket('socket_hand_R', -6, 3, 0),
  socket('socket_muzzle', 0, 4, 3.5),
);

// ---------- Accessoires ----------
// Jeder Turm-Typ bekommt ein Kind-Objekt acc_<turm-id>; das Spiel blendet alle anderen aus (siehe src/game/README.md).
// Sie hängen am Körper, damit sie Wippen, Springen und Stauchen mitmachen.

// Claude-Sternchen ✳ als vier gekreuzte Leisten in der XY-Ebene (zeigt nach vorn), Mitte bei (x, y, z) in Pixeln.
function star(name: string, color: number, x: number, y: number, z: number, size: number) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x * U, y * U, z * U);
  for (let i = 0; i < 4; i++) {
    const ray = box(`${name}_${i}`, color, [-size / 2, -0.15, 0, size / 2, 0.15, 0.2]);
    ray.rotation.z = (i * Math.PI) / 4;
    g.add(ray);
  }
  return g;
}

// Sonnet = Ninja: Stirnband mit wehenden Enden und ✳ vorn, Maske über der unteren Gesichtshälfte (Augen bleiben frei).
const sonnet = new THREE.Group();
sonnet.name = 'acc_sonnet';
sonnet.add(
  box('headband', NINJA, [-4.65, 5.05, -3.15, 4.65, 5.8, 3.15]),
  box('knot', NINJA, [-0.6, 4.9, -3.6, 0.6, 5.95, -3.15]),
  box('mask', NINJA, [-4.65, 0.8, 2.9, 4.65, 2.6, 3.2]),
  box('mask_L', NINJA, [4.5, 0.8, 0, 4.65, 2.6, 3.2]),
  box('mask_R', NINJA, [-4.65, 0.8, 0, -4.5, 2.6, 3.2]),
  star('emblem', ORANGE, 0, 5.42, 3.15, 1.7),
);
// Bandenden: Drehpunkt am Knoten, damit sie in "idle" wehen können.
for (const [name, side] of [['tail_L', 1], ['tail_R', -1]] as const) {
  const tail = box(name, NINJA, [0, -0.3, -2.6, 0.5, 0.3, 0], [0, 0, 0]);
  tail.position.set(side * 0.3 * U, 5.42 * U, -3.6 * U);
  tail.rotation.set(-0.5, side * 0.35, 0);
  sonnet.add(tail);
}
body.add(sonnet);

// Zylinder mit Radius r und Länge len (Pixel) entlang Y, Fuß im Ursprung des Knotens.
function cyl(name: string, color: number, r: number, len: number, segments = 7) {
  const geo = new THREE.CylinderGeometry(r * U, r * U, len * U, segments).translate(0, (len / 2) * U, 0);
  const c = new THREE.Color(color);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  return mesh;
}

// Opus = Sprengmeister: goldener Bauhelm mit Schirm und Kamm, Mörser-Rohr schräg auf dem Rücken mit Riemen.
const opus = new THREE.Group();
opus.name = 'acc_opus';
opus.add(
  box('helmet_brim', GOLD, [-4.8, 6, -3.6, 4.8, 6.45, 4.4]),
  box('helmet_dome', GOLD, [-3.8, 6.45, -2.8, 3.8, 8.2, 2.8]),
  box('helmet_ridge', GOLD, [-0.6, 8.2, -2.8, 0.6, 8.7, 2.8]),
  box('strap_L', STEEL, [4.5, 0.5, -3.1, 4.65, 6, -2.3]),
  box('strap_R', STEEL, [-4.65, 0.5, -3.1, -4.5, 6, -2.3]),
  box('strap_back', STEEL, [-4.65, 2.2, -3.25, 4.65, 3, -3]),
  box('cannon_mount', STEEL, [-6, 2.2, -4.2, -4.5, 3.4, -3]),
);
// Rohr: Drehpunkt hinten an der rechten Schulter, schräg nach oben und vorn; "attack" lässt es zurückstoßen.
const cannon = new THREE.Group();
cannon.name = 'cannon';
cannon.position.set(-5.9 * U, 3 * U, -3.6 * U); // rechte Schulter (Clawd schaut nach +Z)
cannon.rotation.x = THREE.MathUtils.degToRad(35); // kippt die Mündung Richtung +Z (nach vorn)
cannon.add(cyl('cannon_tube', STEEL, 1.3, 7), cyl('cannon_rim', GOLD, 1.6, 0.8));
cannon.children[1].position.y = 6.4 * U; // goldener Ring an der Mündung
opus.add(cannon);
body.add(opus);

// Fable = Superheld: lavendelfarbener Umhang (zwei Teile, damit er wehen kann), Domino-Maske um die Augen,
// goldenes ✳ auf der Brust. Das Schweben macht das Spiel (view.ts), damit es auch beim Angriff bleibt.
const fable = new THREE.Group();
fable.name = 'acc_fable';
fable.add(
  box('mask_band', VIOLET, [-4.65, 2.9, -3.15, 4.65, 5.1, 3.1]), // Band ums Gesicht, Augen stehen davor (z bis 3.25)
  box('collar', LAVENDER, [-4.7, 5.6, -3.4, 4.7, 6.2, -2.2]),
  star('chest', GOLD, 0, 1.6, 3.05, 2),
);
// Umhang: oberer Teil hängt an den Schultern hinten, unterer Teil hängt am oberen; beide drehen sich um X
// (positive Winkel = nach hinten wehen).
const capeTop = box('cape_top', LAVENDER, [-4.4, -3.2, -0.35, 4.4, 0, 0], [0, 0, 0]);
capeTop.position.set(0, 5.8 * U, -3.4 * U);
const capeBottom = box('cape_bottom', LAVENDER, [-4.6, -3.6, -0.35, 4.6, 0, 0], [0, 0, 0]);
capeBottom.position.set(0, -3.2 * U, 0);
capeBottom.add(box('cape_lining', VIOLET, [-4.4, -3.4, 0, 4.4, -0.2, 0.1]));
capeTop.add(capeBottom);
fable.add(capeTop);
body.add(fable);

// ---------- Animationen ----------
const rad = THREE.MathUtils.degToRad;
const q = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(x), rad(y), rad(z))).toArray();
const vec = (name: string, prop: 'position' | 'scale', times: number[], values: number[][]) =>
  new THREE.VectorKeyframeTrack(`${name}.${prop}`, times, values.flat());
const rot = (name: string, times: number[], eulers: number[][]) =>
  new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, eulers.flatMap(([x, y, z]) => q(x, y, z)));

// idle (2 s, Loop): leichtes Atmen, Arme wippen, einmal blinzeln.
const blink = vec('eye_L', 'scale', [0, 1.7, 1.78, 1.86, 2], [[1, 1, 1], [1, 1, 1], [1, 0.1, 1], [1, 1, 1], [1, 1, 1]]);
const idle = new THREE.AnimationClip('idle', 2, [
  vec('body', 'scale', [0, 1, 2], [[1, 1, 1], [1.03, 0.95, 1.03], [1, 1, 1]]),
  rot('arm_L', [0, 1, 2], [[0, 0, 0], [0, 0, 12], [0, 0, 0]]),
  rot('arm_R', [0, 1, 2], [[0, 0, 0], [0, 0, -12], [0, 0, 0]]),
  rot('tail_L', [0, 0.5, 1, 1.5, 2], [[-29, 20, 0], [-15, 32, 0], [-29, 20, 0], [-38, 10, 0], [-29, 20, 0]]),
  rot('tail_R', [0, 0.5, 1, 1.5, 2], [[-29, -20, 0], [-38, -10, 0], [-29, -20, 0], [-15, -32, 0], [-29, -20, 0]]),
  rot('cape_top', [0, 0.5, 1, 1.5, 2], [[5, 0, 0], [9, 0, 2], [6, 0, 0], [10, 0, -2], [5, 0, 0]]),
  rot('cape_bottom', [0, 0.5, 1, 1.5, 2], [[4, 0, 0], [12, 0, 0], [3, 0, 0], [14, 0, 0], [4, 0, 0]]),
  blink,
  vec('eye_R', 'scale', Array.from(blink.times), [[1, 1, 1], [1, 1, 1], [1, 0.1, 1], [1, 1, 1], [1, 1, 1]]),
]);

// Beide Augen bekommen dieselbe Bewegung; Positionen relativ zur Ruhelage.
const EYE_L = [2, 4, 3.1].map((v) => v * U);
const EYE_R = [-2, 4, 3.1].map((v) => v * U);
const eyes = (times: number[], scales: number[][], offsets?: number[][]) => [
  vec('eye_L', 'scale', times, scales),
  vec('eye_R', 'scale', times, scales),
  ...(offsets ? [
    vec('eye_L', 'position', times, offsets.map(([x, y]) => [EYE_L[0] + x * U, EYE_L[1] + y * U, EYE_L[2]])),
    vec('eye_R', 'position', times, offsets.map(([x, y]) => [EYE_R[0] + x * U, EYE_R[1] + y * U, EYE_R[2]])),
  ] : []),
];

// attack (0.35 s, einmalig): ausholen (zurück + stauchen), nach vorn schnellen, Arme nach vorn, zurück in Ruhe.
const T = [0, 0.08, 0.15, 0.35];
const attack = new THREE.AnimationClip('attack', 0.35, [
  vec('body', 'position', T, [[0, BODY_Y, 0], [0, BODY_Y, -0.06], [0, BODY_Y, 0.08], [0, BODY_Y, 0]]),
  vec('body', 'scale', T, [[1, 1, 1], [1.06, 0.9, 1.06], [0.95, 1.08, 0.95], [1, 1, 1]]),
  rot('arm_L', T, [[0, 0, 0], [0, 20, 0], [0, -40, 0], [0, 0, 0]]),
  rot('arm_R', T, [[0, 0, 0], [0, -20, 0], [0, 40, 0], [0, 0, 0]]),
  ...eyes(T, [[1, 1, 1], [1, 0.5, 1], [1, 1.1, 1], [1, 1, 1]]),
  // Opus: Rohr stößt beim Schuss zurück (bei anderen Türmen ausgeblendet, schadet dort nicht).
  rot('cannon', T, [[35, 0, 0], [30, 0, 0], [48, 0, 0], [35, 0, 0]]),
]);

// alert (0.6 s, Loop): Gegner in Reichweite – hibbeliges Hüpfen, Arme hoch, große Augen.
const A = [0, 0.15, 0.3, 0.45, 0.6];
const alert = new THREE.AnimationClip('alert', 0.6, [
  vec('body', 'position', A, [[0, BODY_Y, 0], [0, BODY_Y + 0.035, 0], [0, BODY_Y, 0], [0, BODY_Y + 0.035, 0], [0, BODY_Y, 0]]),
  vec('body', 'scale', A, [[1.04, 0.94, 1.04], [0.98, 1.04, 0.98], [1.04, 0.94, 1.04], [0.98, 1.04, 0.98], [1.04, 0.94, 1.04]]),
  rot('arm_L', A, [[0, 0, 25], [0, 0, 40], [0, 0, 25], [0, 0, 40], [0, 0, 25]]),
  rot('arm_R', A, [[0, 0, -25], [0, 0, -40], [0, 0, -25], [0, 0, -40], [0, 0, -25]]),
  ...eyes(A, [[1, 1.15, 1], [1, 1.15, 1], [1, 1.15, 1], [1, 1.15, 1], [1, 1.15, 1]]),
]);

// look (3 s, einmalig): schaut sich um – Augen und Körper erst nach links, dann nach rechts.
const L = [0, 0.4, 1.2, 1.6, 2.4, 3];
const look = new THREE.AnimationClip('look', 3, [
  rot('body', L, [[0, 0, 0], [0, 15, 0], [0, 15, 0], [0, -15, 0], [0, -15, 0], [0, 0, 0]]),
  ...eyes(L, L.map(() => [1, 1, 1]), [[0, 0], [0.8, 0.3], [0.8, 0.3], [-0.8, 0.3], [-0.8, 0.3], [0, 0]]),
]);

// place (0.5 s, einmalig): ploppt beim Bauen aus dem Boden, mit Überschwingen.
const P = [0, 0.2, 0.32, 0.5];
const place = new THREE.AnimationClip('place', 0.5, [
  vec('clawd', 'scale', P, [[0.01, 0.01, 0.01], [1.2, 0.8, 1.2], [0.9, 1.15, 0.9], [1, 1, 1]]),
  vec('clawd', 'position', P, [[0, 0, 0], [0, 0.1, 0], [0, 0.02, 0], [0, 0, 0]]),
]);

// cheer (1.2 s, einmalig): Welle geschafft – zwei Freudensprünge, Arme hoch, glückliche Augen (^^).
const C = [0, 0.1, 0.3, 0.45, 0.65, 0.85, 1.2];
const cheer = new THREE.AnimationClip('cheer', 1.2, [
  vec('clawd', 'position', C, [[0, 0, 0], [0, 0, 0], [0, 0.18, 0], [0, 0, 0], [0, 0.18, 0], [0, 0, 0], [0, 0, 0]]),
  vec('body', 'scale', C, [[1, 1, 1], [1.08, 0.88, 1.08], [0.95, 1.08, 0.95], [1.08, 0.88, 1.08], [0.95, 1.08, 0.95], [1.06, 0.9, 1.06], [1, 1, 1]]),
  rot('arm_L', C, [[0, 0, 0], [0, 0, 20], [0, 0, 75], [0, 0, 50], [0, 0, 75], [0, 0, 50], [0, 0, 0]]),
  rot('arm_R', C, [[0, 0, 0], [0, 0, -20], [0, 0, -75], [0, 0, -50], [0, 0, -75], [0, 0, -50], [0, 0, 0]]),
  ...eyes(C, [[1, 1, 1], [1, 0.35, 1], [1, 0.35, 1], [1, 0.35, 1], [1, 0.35, 1], [1, 0.35, 1], [1, 1, 1]]),
]);

// sad (1.5 s, einmalig, bleibt am Ende stehen): Game Over – sackt zusammen, schaut nach unten, Arme hängen.
const S = [0, 0.6, 1.5];
const sad = new THREE.AnimationClip('sad', 1.5, [
  vec('body', 'scale', S, [[1, 1, 1], [1.05, 0.86, 1.05], [1.04, 0.88, 1.04]]),
  rot('body', S, [[0, 0, 0], [10, 0, 0], [8, 0, 0]]),
  rot('arm_L', S, [[0, 0, 0], [0, 0, -30], [0, 0, -25]]),
  rot('arm_R', S, [[0, 0, 0], [0, 0, 30], [0, 0, 25]]),
  ...eyes(S, [[1, 1, 1], [1, 0.4, 1], [1, 0.45, 1]], [[0, 0], [0, -0.6], [0, -0.5]]),
]);

// attack_opus (0.8 s, einmalig): Abschuss aus dem Mörser. Das Spiel nimmt attack_<turm-id>, wenn es den Clip gibt.
// Sofort Rückstoß (Rohr kippt hoch und rutscht zurück, Clawd lehnt sich nach hinten und kneift die Augen zu),
// danach Nachladen (Rohr senkt sich, Clawd federt nach vorn) und zurück in die Ruhe.
const CANNON = [-5.9 * U, 3 * U, -3.6 * U];
const K = [0, 0.06, 0.2, 0.45, 0.65, 0.8];
const attackOpus = new THREE.AnimationClip('attack_opus', 0.8, [
  rot('cannon', K, [[35, 0, 0], [18, 0, 0], [28, 0, 0], [44, 0, 0], [38, 0, 0], [35, 0, 0]]),
  vec('cannon', 'position', K, [CANNON, [CANNON[0], CANNON[1] - 0.04, CANNON[2] - 0.05], [CANNON[0], CANNON[1] - 0.015, CANNON[2] - 0.02], CANNON, CANNON, CANNON]),
  rot('body', K, [[0, 0, 0], [-12, 0, 0], [-5, 0, 0], [4, 0, 0], [0, 0, 0], [0, 0, 0]]),
  vec('body', 'position', K, [[0, BODY_Y, 0], [0, BODY_Y, -0.06], [0, BODY_Y, -0.025], [0, BODY_Y, 0.01], [0, BODY_Y, 0], [0, BODY_Y, 0]]),
  vec('body', 'scale', K, [[1, 1, 1], [1.08, 0.88, 1.08], [0.96, 1.06, 0.96], [1.03, 0.95, 1.03], [1, 1, 1], [1, 1, 1]]),
  rot('arm_R', K, [[0, 0, -40], [0, 0, -65], [0, 0, -50], [0, 0, -55], [0, 0, -40], [0, 0, 0]]),
  rot('arm_L', K, [[0, 0, 0], [0, -30, 20], [0, -15, 10], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  ...eyes(K, [[1, 1, 1], [1, 0.3, 1], [1, 0.6, 1], [1, 1.15, 1], [1, 1, 1], [1, 1, 1]]),
]);

// attack_fable (0.25 s, einmalig): Superhelden-Stoß – beide Arme nach vorn, Umhang fliegt nach hinten.
// Fable schießt sehr schnell; der Clip startet bei jedem Schuss neu und wirkt dann wie Dauerfeuer.
const F = [0, 0.06, 0.25];
const attackFable = new THREE.AnimationClip('attack_fable', 0.25, [
  rot('arm_L', F, [[0, -50, 10], [0, -75, 15], [0, -50, 10]]),
  rot('arm_R', F, [[0, 50, -10], [0, 75, -15], [0, 50, -10]]),
  vec('body', 'position', F, [[0, BODY_Y, 0.01], [0, BODY_Y, 0.04], [0, BODY_Y, 0.01]]),
  rot('cape_top', F, [[18, 0, 0], [26, 0, 0], [18, 0, 0]]),
  rot('cape_bottom', F, [[14, 0, 0], [22, 0, 0], [14, 0, 0]]),
  ...eyes(F, [[1, 0.7, 1], [1, 0.6, 1], [1, 0.7, 1]]),
]);

const CLIPS = [idle, alert, attack, attackOpus, attackFable, look, place, cheer, sad];

// ---------- Export ----------
// GLTFExporter nutzt FileReader aus dem Browser; in Node reicht dieser kleine Ersatz.
class NodeFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); });
  }
}
(globalThis as any).FileReader = NodeFileReader;

const scene = new THREE.Scene();
scene.add(root);
const glb = (await new GLTFExporter().parseAsync(scene, { binary: true, animations: CLIPS })) as ArrayBuffer;
mkdirSync('public/assets/towers', { recursive: true });
writeFileSync(OUT, Buffer.from(glb));

let tris = 0;
root.traverse((o) => { if ((o as THREE.Mesh).isMesh) tris += ((o as THREE.Mesh).geometry.index?.count ?? 0) / 3; });
console.log(`${OUT}: ${(glb.byteLength / 1024).toFixed(1)} KB, ${tris} Dreiecke, Clips: ${CLIPS.map((c) => c.name).join(', ')}`);
