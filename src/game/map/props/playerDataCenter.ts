// Look des Rechenzentrums, das der Spieler baut (Turm-Typ "datacenter", verdient API-Credits pro Welle).
// Wird von view.ts statt des Platzhalter-Zylinders benutzt.
//
// Kompakte Serverhalle (ca. 0,8 × 0,8 Tiles, ca. 0,8 hoch): helle Halle mit dunklen Rack-Fronten,
// darauf LED-Reihen (grün = Platten-Aktivität, bernstein = Status, Claude-Orange = Herzschlag),
// Kühlaggregat mit zwei drehenden Lüftern und ein leuchtendes ✳ auf dem Dach.
//
// Performance: alle Geometrien und Materialien werden einmal gebaut und von allen Instanzen geteilt
// (statische Teile zu einem Mesh pro Material verschmolzen). Die LEDs eines Rechenzentrums sind ein
// InstancedMesh; pro Frame werden nur geänderte LED-Farben geschrieben, keine Allokationen.
// Jede Instanz bekommt eigene Zufalls-Phasen, damit benachbarte Rechenzentren nicht synchron blinken.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, PALETTE, type Prop } from './common';

export interface PlayerDataCenterProp extends Prop {
  update: (time: number, dt: number) => void;
  /** Kurzes Aufleuchten (LED-Welle + Hüpfer), z. B. wenn am Wellenende Credits ausgezahlt werden. */
  pulse: () => void;
}

// ---------- Maße (1 Tile = 1 Einheit) ----------
const W = 0.76; // Breite Halle (x)
const D = 0.7; // Tiefe Halle (z), Front zeigt nach +z (zur Kamera)
const BASE = 0.05; // Sockelhöhe
const WALL_H = 0.44;
const ROOF_Y = BASE + WALL_H; // 0.49
const ROOF_T = 0.05;
const TOP = ROOF_Y + ROOF_T; // 0.54 = Dachfläche
const FAN_X = 0.14;
const FAN_Z = -0.15;
const FAN_Y = TOP + 0.128; // Höhe der Rotoren
const SIGN_Y = TOP + 0.18; // Mitte des ✳
const SIGN_Z = 0.2;

// ---------- LED-Farben ----------
const KIND_GREEN = 0;
const KIND_AMBER = 1;
const KIND_ORANGE = 2;
const ON_COLORS = [new THREE.Color(0x6dffb0), new THREE.Color(0xffc04a), new THREE.Color(0xff8f5e)];
const PULSE_COLOR = new THREE.Color(0xffd36b); // Gold wie Opus/Credits
const OFF_LEVEL = 0.1; // ausgeschaltete LED glimmt noch leicht (Gehäuse sichtbar)

const POP_TIME = 0.42;
const PULSE_TIME = 1.1;

// ---------- Geteilte Ressourcen (einmal gebaut) ----------
interface Shared {
  hull: { geo: THREE.BufferGeometry; mat: THREE.Material }[];
  ledGeo: THREE.BufferGeometry;
  ledMat: THREE.MeshBasicMaterial;
  rotorGeo: THREE.BufferGeometry;
  rotorMat: THREE.Material;
  signGeo: THREE.BufferGeometry;
  signMat: THREE.MeshBasicMaterial;
  /** LED-Plätze (lokal), gleiche Anordnung für alle Instanzen. */
  leds: { x: number; y: number; z: number; rotY: number; rack: number; u: number }[];
}
let shared: Shared | null = null;

function boxGeo(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
}
function cylGeo(r: number, h: number, seg: number, x: number, y: number, z: number) {
  return new THREE.CylinderGeometry(r, r, h, seg).translate(x, y + h / 2, z);
}
function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('playerDataCenter: mergeGeometries fehlgeschlagen');
  return g;
}

function buildShared(): Shared {
  const fz = D / 2; // Frontfläche
  const sx = W / 2; // Seitenflächen

  // Helle Halle mit Mittelstegen zwischen den Racks, helle Dachfläche (von oben gut lesbar).
  const cream = merge([
    boxGeo(W, WALL_H, D, 0, BASE, 0),
    boxGeo(W - 0.03, ROOF_T / 2, D - 0.03, 0, ROOF_Y + ROOF_T / 2, 0),
    boxGeo(0.016, 0.3, 0.03, -0.105, BASE + 0.06, fz + 0.01),
    boxGeo(0.016, 0.3, 0.03, 0.105, BASE + 0.06, fz + 0.01),
  ]);
  // Sockel, Dachrand (die helle Dachfläche liegt darauf), Eckpfeiler.
  const stoneParts = [boxGeo(0.88, BASE, 0.82, 0, 0, 0), boxGeo(W + 0.05, ROOF_T / 2, D + 0.05, 0, ROOF_Y, 0)];
  for (const [w, d, x, z] of [[W + 0.05, 0.025, 0, (D + 0.025) / 2], [W + 0.05, 0.025, 0, -(D + 0.025) / 2], [0.025, D + 0.05, (W + 0.025) / 2, 0], [0.025, D + 0.05, -(W + 0.025) / 2, 0]]) {
    stoneParts.push(boxGeo(w, ROOF_T / 2 + 0.012, d, x, ROOF_Y + ROOF_T / 2, z));
  }
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) stoneParts.push(boxGeo(0.055, WALL_H, 0.055, cx * sx, BASE, cz * fz));
  const stone = merge(stoneParts);
  // Dunkle Rack-Fronten (vorne + beide Seiten) und Lüfter-Schächte.
  const dark = merge([
    boxGeo(0.62, 0.3, 0.02, 0, BASE + 0.06, fz + 0.01),
    boxGeo(0.02, 0.22, 0.5, sx + 0.01, BASE + 0.1, 0),
    boxGeo(0.02, 0.22, 0.5, -sx - 0.01, BASE + 0.1, 0),
    cylGeo(0.092, 0.006, 8, -FAN_X, TOP + 0.12, FAN_Z),
    cylGeo(0.092, 0.006, 8, FAN_X, TOP + 0.12, FAN_Z),
  ]);
  // Kühlaggregat, Lüfterringe, Schild-Mast.
  const steel = merge([
    boxGeo(0.58, 0.09, 0.3, 0, TOP, FAN_Z),
    cylGeo(0.112, 0.03, 8, -FAN_X, TOP + 0.09, FAN_Z),
    cylGeo(0.112, 0.03, 8, FAN_X, TOP + 0.09, FAN_Z),
    boxGeo(0.022, SIGN_Y - TOP - 0.06, 0.022, 0, TOP, SIGN_Z),
    boxGeo(0.1, 0.02, 0.06, 0, TOP, SIGN_Z),
  ]);
  // Claude-Orange Zierband unter der Dachkante (vorne und seitlich).
  const accent = merge([
    boxGeo(W + 0.004, 0.026, 0.006, 0, ROOF_Y - 0.05, fz + 0.002),
    boxGeo(0.006, 0.026, D + 0.004, sx + 0.002, ROOF_Y - 0.05, 0),
    boxGeo(0.006, 0.026, D + 0.004, -sx - 0.002, ROOF_Y - 0.05, 0),
  ]);

  // Rotor: drei leicht angestellte Blätter + Nabe, um den Ursprung (wird pro Lüfter gedreht).
  const rotorParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.BoxGeometry(0.075, 0.006, 0.034).rotateX(0.45).translate(0.048, 0, 0).rotateY((i * Math.PI * 2) / 3);
    rotorParts.push(blade);
  }
  rotorParts.push(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 7));
  const rotorGeo = merge(rotorParts);

  // ✳: vier Balken im 45°-Raster, steht aufrecht und schaut nach +z.
  const signParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) signParts.push(new THREE.BoxGeometry(0.2, 0.04, 0.024).rotateZ((i * Math.PI) / 4));
  const signGeo = merge(signParts);

  // LED-Plätze: vorne 3 Racks × 3 Spalten × 4 Reihen, seitlich je 6 × 3.
  const leds: Shared['leds'] = [];
  const frontRows = [0.05, 0.11, 0.17, 0.23].map((dy) => BASE + 0.06 + dy);
  for (let rack = 0; rack < 3; rack++) {
    const rx = (rack - 1) * 0.21;
    for (const y of frontRows) for (const dx of [-0.06, 0, 0.06]) leds.push({ x: rx + dx, y, z: fz + 0.026, rotY: 0, rack, u: 0 });
  }
  const sideRows = [0.06, 0.12, 0.18].map((dy) => BASE + 0.1 + dy);
  for (const side of [1, -1]) {
    for (const y of sideRows) {
      for (let i = 0; i < 6; i++) {
        const z = -0.2 + i * 0.08;
        leds.push({ x: side * (sx + 0.026), y, z, rotY: Math.PI / 2, rack: side > 0 ? 3 : 4, u: 0 });
      }
    }
  }
  // u = Position der Auszahl-Welle: einmal um die Halle herum (links → vorne → rechts).
  for (const l of leds) l.u = l.rotY === 0 ? 0.3 + ((l.x + 0.3) / 0.6) * 0.4 : l.x < 0 ? ((l.z + 0.2) / 0.4) * 0.3 : 1 - ((l.z + 0.2) / 0.4) * 0.3;

  return {
    hull: [
      { geo: cream, mat: mat(PALETTE.cream) },
      { geo: stone, mat: mat(PALETTE.stone) },
      { geo: dark, mat: mat(0x231c19, { roughness: 0.6 }) },
      { geo: steel, mat: mat(PALETTE.steel, { metalness: 0.3, roughness: 0.55 }) },
      { geo: accent, mat: mat(PALETTE.sonnet) },
    ],
    ledGeo: new THREE.BoxGeometry(0.04, 0.022, 0.012),
    ledMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    rotorGeo,
    rotorMat: mat(PALETTE.cream),
    signGeo,
    signMat: new THREE.MeshBasicMaterial({ color: 0xff7f4d }),
    leds,
  };
}

/** Schneller Integer-Hash → [0, 1). Deterministisch, ohne Allokation. */
function hash(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b | 0, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function easeOutBack(p: number) {
  const c1 = 1.9;
  const q = p - 1;
  return 1 + (c1 + 1) * q * q * q + c1 * q * q;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3(1, 1, 1);
const tmpColor = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export function createPlayerDataCenter(): PlayerDataCenterProp {
  shared ??= buildShared();
  const s = shared;
  const g = new THREE.Group();
  g.name = 'playerDataCenter';
  for (const part of s.hull) g.add(new THREE.Mesh(part.geo, part.mat));

  // Lüfter
  const rotors = [-FAN_X, FAN_X].map((x) => {
    const r = new THREE.Mesh(s.rotorGeo, s.rotorMat);
    r.position.set(x, FAN_Y, FAN_Z);
    g.add(r);
    return r;
  });

  // ✳-Schild
  const sign = new THREE.Mesh(s.signGeo, s.signMat);
  sign.position.set(0, SIGN_Y, SIGN_Z);
  g.add(sign);

  // LEDs als InstancedMesh, Verhalten pro LED zufällig, aber pro Instanz fest.
  const n = s.leds.length;
  const ledMesh = new THREE.InstancedMesh(s.ledGeo, s.ledMat, n);
  const kind = new Uint8Array(n);
  const rate = new Float32Array(n);
  const phase = new Float32Array(n);
  const last = new Float32Array(n).fill(-1);
  const seed = (Math.random() * 0x7fffffff) | 0;
  for (let i = 0; i < n; i++) {
    const l = s.leds[i];
    tmpPos.set(l.x, l.y, l.z);
    tmpQuat.setFromAxisAngle(UP, l.rotY);
    ledMesh.setMatrixAt(i, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale));
    const roll = Math.random();
    kind[i] = roll < 0.62 ? KIND_GREEN : roll < 0.8 ? KIND_AMBER : KIND_ORANGE;
    rate[i] = kind[i] === KIND_GREEN ? 2.5 + Math.random() * 4 : kind[i] === KIND_AMBER ? 0.9 + Math.random() * 1.1 : 0.25 + Math.random() * 0.35;
    phase[i] = Math.random() * 100;
    ledMesh.setColorAt(i, tmpColor.copy(ON_COLORS[kind[i]]).multiplyScalar(OFF_LEVEL));
  }
  ledMesh.instanceMatrix.needsUpdate = true;
  g.add(ledMesh);

  // Pro Instanz: Last je Rack (langsam schwankend), Lüfter-Tempo, Schild-Wiegen.
  const rackPhase = [0, 1, 2, 3, 4].map(() => Math.random() * Math.PI * 2);
  const rackSpeed = [0, 1, 2, 3, 4].map(() => 0.25 + Math.random() * 0.25);
  const rackLoad = new Float32Array(5);
  const fanSpeed = [9 + Math.random() * 3, -(8 + Math.random() * 3)];
  const fanPhase = [Math.random() * 6, Math.random() * 6];
  const swayPhase = Math.random() * Math.PI * 2;

  let popStart = -1;
  let pulseStart = -1;
  let pulseRequested = false;
  let scaled = true; // Scale ≠ 1 gesetzt (Pop oder Puls läuft)
  g.scale.setScalar(0.001);

  function update(time: number) {
    if (popStart < 0) popStart = time;
    if (pulseRequested) {
      pulseRequested = false;
      pulseStart = time;
    }

    // Pop beim Erscheinen + Hüpfer beim Puls
    const popP = (time - popStart) / POP_TIME;
    const pulseP = pulseStart < 0 ? 1 : (time - pulseStart) / PULSE_TIME;
    if (popP < 1 || pulseP < 1) {
      const pop = popP < 1 ? Math.max(0.001, easeOutBack(popP)) : 1;
      const bump = pulseP < 1 ? 1 + 0.07 * Math.sin(Math.PI * Math.min(1, pulseP * 2.2)) : 1;
      g.scale.set(pop * bump, pop * bump * (pulseP < 1 ? 1 + 0.03 * Math.sin(Math.PI * pulseP) : 1), pop * bump);
      scaled = true;
    } else if (scaled) {
      g.scale.setScalar(1);
      scaled = false;
    }

    // Lüfter + Schild
    rotors[0].rotation.y = fanPhase[0] + time * fanSpeed[0];
    rotors[1].rotation.y = fanPhase[1] + time * fanSpeed[1];
    sign.rotation.y = 0.35 * Math.sin(time * 0.8 + swayPhase);
    const signScale = 1 + 0.05 * Math.sin(time * 1.7 + swayPhase) + (pulseP < 1 ? 0.35 * Math.sin(Math.PI * pulseP) : 0);
    sign.scale.setScalar(signScale);

    // Last je Rack: 0 = ruhig (LEDs meist an), 1 = viel los (LEDs flackern stärker).
    for (let r = 0; r < 5; r++) {
      const v = 0.5 + 0.5 * Math.sin(time * rackSpeed[r] + rackPhase[r]);
      rackLoad[r] = v * v;
    }

    let changed = false;
    for (let i = 0; i < n; i++) {
      let b: number;
      const k = kind[i];
      if (k === KIND_GREEN) {
        const step = Math.floor(time * rate[i] + phase[i]);
        b = hash(seed + i, step) < 0.1 + 0.42 * rackLoad[s.leds[i].rack] ? 0 : 1;
      } else if (k === KIND_AMBER) {
        const step = Math.floor(time * rate[i] + phase[i]);
        b = hash(seed + i * 7 + 3, step) < 0.22 ? 1 : 0;
      } else {
        const w = 0.5 + 0.5 * Math.sin((time * rate[i] + phase[i]) * Math.PI * 2);
        b = 0.12 + 0.88 * w * w;
      }

      // Auszahl-Welle läuft einmal um die Halle.
      let flash = 0;
      if (pulseP < 1) {
        const d = Math.abs(pulseP * 1.5 - 0.25 - s.leds[i].u);
        if (d < 0.24) flash = 1 - d / 0.24;
      }

      const q = Math.round(b * 16) / 16 + Math.round(flash * 16) * 2; // eindeutiger Schlüssel für "geändert?"
      if (q === last[i]) continue;
      last[i] = q;
      tmpColor.copy(ON_COLORS[k]).multiplyScalar(OFF_LEVEL + (1 - OFF_LEVEL) * b);
      if (flash > 0) tmpColor.lerp(PULSE_COLOR, flash);
      ledMesh.setColorAt(i, tmpColor);
      changed = true;
    }
    if (changed && ledMesh.instanceColor) ledMesh.instanceColor.needsUpdate = true;
  }

  return {
    object: g,
    update,
    pulse: () => {
      pulseRequested = true;
    },
  };
}
