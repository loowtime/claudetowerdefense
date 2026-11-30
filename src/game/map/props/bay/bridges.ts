// Hängebrücken der Bucht: Golden Gate (mit Nebelbank) und Bay Bridge (mit "Bay Lights").
// Gebaut entlang der lokalen z-Achse; die Bay Bridge wird danach um 90° gedreht.
// Weg und Brückendeck (unter den Weg-Kacheln) zeichnet mapScene.ts – hier nur Türme, Seile, Geländer.
import * as THREE from 'three';
import { box, mat, PALETTE, type Prop, type PropContext } from '../common';

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const dummy = new THREE.Object3D();
const DECK_TOP = 0.06; // Oberkante Geländer-Träger (Weg liegt bei 0.04)
const LEG_X = 0.58; // Pylone stehen neben dem Weg (halbe Wegbreite 0.46)

interface SpanSpec {
  half: number; // halbe Brückenlänge
  tower: number; // |z| der Pylone
  top: number; // Höhe, an der die Hauptseile über die Pylone laufen
  sag: number; // tiefster Punkt der Hauptseile (Mitte)
  anchor: number; // Seilhöhe an den Enden
  hangerStep: number;
}

/** Seilverlauf auf einer Brückenseite als Punktliste (Seitenfeld – Hauptfeld – Seitenfeld). */
function cablePoints(s: SpanSpec): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const side = (z0: number, z1: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      // Vom Anker leicht durchhängend hoch zum Pylon.
      const z = THREE.MathUtils.lerp(z0, z1, k);
      const kk = Math.abs(z0) > Math.abs(z1) ? k : 1 - k; // 0 am Anker, 1 am Pylon
      pts.push(new THREE.Vector3(0, s.anchor + (s.top - s.anchor) * Math.pow(kk, 1.7), z));
    }
  };
  side(-s.half, -s.tower, 3);
  for (let i = 1; i < 10; i++) {
    const z = -s.tower + (2 * s.tower * i) / 10;
    pts.push(new THREE.Vector3(0, s.sag + (s.top - s.sag) * (z / s.tower) ** 2, z));
  }
  side(s.tower, s.half, 3);
  return pts;
}

/** Seilhöhe bei z (lineare Interpolation über die Seilpunkte). */
function cableY(pts: THREE.Vector3[], z: number) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (z <= b.z) return THREE.MathUtils.lerp(a.y, b.y, (z - a.z) / (b.z - a.z || 1));
  }
  return pts[pts.length - 1].y;
}

/**
 * Hauptseile, Hänger, Geländer und Träger beider Seiten in einem InstancedMesh (1 Draw-Call).
 * Gibt außerdem die Seilpunkte zurück (für Lichter).
 */
function rigging(s: SpanSpec, material: THREE.Material, cableThick: number) {
  const pts = cablePoints(s);
  const hangerZ: number[] = [];
  for (let z = -s.half + s.hangerStep; z < s.half - 0.05; z += s.hangerStep) {
    if (Math.abs(Math.abs(z) - s.tower) > 0.08) hangerZ.push(z);
  }
  const count = 2 * (pts.length - 1 + hangerZ.length);
  const im = new THREE.InstancedMesh(UNIT, material, count);
  let i = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const sx of [-LEG_X, LEG_X]) {
    for (let p = 1; p < pts.length; p++) {
      a.copy(pts[p - 1]).setX(sx);
      b.copy(pts[p]).setX(sx);
      dummy.position.addVectors(a, b).multiplyScalar(0.5);
      dummy.scale.set(cableThick, cableThick, a.distanceTo(b) + cableThick);
      dummy.lookAt(b);
      dummy.updateMatrix();
      im.setMatrixAt(i++, dummy.matrix);
    }
    dummy.rotation.set(0, 0, 0);
    for (const z of hangerZ) {
      const y1 = cableY(pts, z);
      const x = sx * 0.97; // Hänger laufen vom Seil zum Geländer
      dummy.position.set(x, (DECK_TOP + y1) / 2, z);
      dummy.scale.set(0.018, y1 - DECK_TOP, 0.018);
      dummy.updateMatrix();
      im.setMatrixAt(i++, dummy.matrix);
    }
  }
  im.count = i;
  im.computeBoundingSphere();
  return { mesh: im, pts };
}

/** Geländer und seitliche Träger entlang des Decks (lässt den Weg frei). */
function railings(g: THREE.Group, half: number, girder: THREE.Material, rail: THREE.Material) {
  for (const sx of [-0.55, 0.55]) {
    g.add(box(0.05, 0.2, half * 2, girder, sx, DECK_TOP - 0.2, 0));
    g.add(box(0.025, 0.025, half * 2, rail, sx, 0.15, 0));
    // Geländerpfosten
    for (let z = -half + 0.1; z <= half - 0.09; z += 0.2) g.add(box(0.02, 0.1, 0.02, rail, sx, DECK_TOP, z));
  }
}

// ---------- Golden Gate ----------

const GG_SPAN: SpanSpec = { half: 1.5, tower: 1.0, top: 2.62, sag: 0.32, anchor: 0.16, hangerStep: 0.15 };
const fogMat = new THREE.MeshStandardMaterial({
  color: 0xf6eee6,
  emissive: 0x3a302a,
  roughness: 1,
  flatShading: true,
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
});
const fogGeo = new THREE.IcosahedronGeometry(1, 1);
const blinkRed = new THREE.MeshBasicMaterial({ color: 0xff3020 });

/** Art-déco-Pylon: zwei gestufte Beine neben dem Weg, Querriegel hoch über den Gegnern. */
function ggTower(m: THREE.Material, pier: THREE.Material) {
  const t = new THREE.Group();
  t.add(box(1.5, 0.3, 0.42, pier, 0, -0.45, 0)); // Sockel im Wasser
  for (const sx of [-LEG_X, LEG_X]) {
    t.add(box(0.17, 1.35, 0.2, m, sx, -0.2, 0));
    t.add(box(0.14, 0.75, 0.17, m, sx, 1.15, 0));
    t.add(box(0.12, 0.72, 0.14, m, sx, 1.9, 0));
    t.add(box(0.15, 0.05, 0.17, m, sx, 2.62, 0)); // Seilsattel
  }
  t.add(box(1.3, 0.12, 0.12, m, 0, -0.32, 0)); // unter dem Deck
  t.add(box(1.2, 0.09, 0.1, m, 0, 1.86, 0));
  t.add(box(1.2, 0.09, 0.1, m, 0, 2.24, 0));
  t.add(box(1.24, 0.12, 0.12, m, 0, 2.5, 0));
  return t;
}

export function goldenGate(ctx: PropContext): Prop {
  const g = new THREE.Group();
  const red = mat(PALETTE.bridgeRed, { roughness: 0.7 });
  const pier = mat(0x8f8678);
  const len = ctx.h >= ctx.w ? ctx.h : ctx.w;
  const inner = new THREE.Group();
  if (ctx.w > ctx.h) inner.rotation.y = Math.PI / 2; // falls quer platziert
  g.add(inner);
  const span = { ...GG_SPAN, half: len / 2, tower: len / 2 - 0.5 };

  for (const z of [-span.tower, span.tower]) {
    const t = ggTower(red, pier);
    t.position.z = z;
    inner.add(t);
  }
  inner.add(rigging(span, red, 0.055).mesh);
  railings(inner, span.half, red, red);
  // Kleine Ankerblöcke an den Ufern
  for (const sz of [-1, 1]) for (const sx of [-LEG_X, LEG_X]) inner.add(box(0.2, 0.22, 0.16, pier, sx, -0.06, sz * (span.half - 0.08)));
  // Flugwarnlichter auf den Pylonen
  for (const z of [-span.tower, span.tower]) for (const sx of [-LEG_X, LEG_X]) inner.add(box(0.05, 0.05, 0.05, blinkRed, sx, 2.67, z));

  // Nebelbank: weiche Low-Poly-Wolken, die vom Pazifik (Westen) über das Wasser treiben.
  // Bleibt westlich und unterhalb der Brücke, damit die Gegner auf dem Deck sichtbar bleiben.
  const puffs = [
    // x, y, z, Skalierung x/y/z, Phase
    [-2.6, 0.12, -0.8, 0.75, 0.16, 0.5, 0.0],
    [-2.3, 0.16, 0.5, 0.85, 0.18, 0.55, 1.3],
    [-1.7, 0.1, -0.1, 0.7, 0.14, 0.45, 2.1],
    [-1.5, 0.2, 1.0, 0.6, 0.15, 0.4, 3.4],
    [-2.8, 0.24, 0.9, 0.6, 0.16, 0.4, 4.2],
    [-2.0, 0.3, -1.1, 0.55, 0.13, 0.35, 5.0],
    [-1.4, 0.75, -0.5, 0.5, 0.08, 0.3, 5.9], // dünne Schleier auf Pylon-Höhe
    [-1.3, 1.1, 0.6, 0.45, 0.07, 0.28, 0.7],
  ];
  const fog = new THREE.InstancedMesh(fogGeo, fogMat, puffs.length);
  fog.frustumCulled = false;
  fog.renderOrder = 2;
  inner.add(fog);
  let lastBlink = -1;

  return {
    object: g,
    update(time) {
      for (let i = 0; i < puffs.length; i++) {
        const [x, y, z, sx, sy, sz, ph] = puffs[i];
        const breathe = 1 + Math.sin(time * 0.35 + ph) * 0.1;
        // Langsames Hin-und-her-Treiben Richtung Brücke, nie über den Weg.
        dummy.position.set(Math.min(x + Math.sin(time * 0.06 + ph) * 0.45, -0.6 - sx * breathe), y + Math.sin(time * 0.25 + ph) * 0.04, z + Math.sin(time * 0.045 + ph * 2) * 0.2);
        dummy.rotation.set(0, time * 0.02 + ph, 0);
        dummy.scale.set(sx * breathe, sy, sz * breathe);
        dummy.updateMatrix();
        fog.setMatrixAt(i, dummy.matrix);
      }
      fog.instanceMatrix.needsUpdate = true;
      fogMat.opacity = 0.17 + Math.sin(time * 0.2) * 0.04;
      const on = Math.floor(time * 1.1) % 2;
      if (on !== lastBlink) {
        blinkRed.color.setHex(on ? 0xff3020 : 0x40100c);
        lastBlink = on;
      }
    },
  };
}

// ---------- Bay Bridge ----------

const BAY_SPAN: SpanSpec = { half: 2, tower: 1.0, top: 1.72, sag: 0.3, anchor: 0.18, hangerStep: 0.16 };
const bayLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

/** Stahlpylon mit X-Verstrebung über und unter dem Deck. */
function bayTower(m: THREE.Material, dark: THREE.Material, pier: THREE.Material) {
  const t = new THREE.Group();
  t.add(box(1.4, 0.28, 0.34, pier, 0, -0.45, 0));
  for (const sx of [-LEG_X, LEG_X]) {
    t.add(box(0.1, 1.95, 0.14, m, sx, -0.2, 0));
    t.add(box(0.13, 0.04, 0.17, m, sx, 1.73, 0));
  }
  t.add(box(1.24, 0.1, 0.1, m, 0, 1.62, 0));
  // X-Kreuz unter dem Deck (über dem Wasser sichtbar) und oben zwischen den Beinen
  const brace = (y0: number, y1: number) => {
    const dx = LEG_X * 2;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(UNIT, dark);
      b.position.set(0, (y0 + y1) / 2, 0);
      b.scale.set(len, 0.04, 0.05);
      b.rotation.z = s * Math.atan2(dy, dx);
      t.add(b);
    }
  };
  brace(-0.42, -0.1);
  brace(1.3, 1.6);
  return t;
}

export function bayBridge(ctx: PropContext): Prop {
  const g = new THREE.Group();
  const steel = mat(PALETTE.steel, { roughness: 0.55, metalness: 0.3 });
  const dark = mat(0x6f7882, { roughness: 0.6, metalness: 0.3 });
  const pier = mat(0x8f8678);
  const len = ctx.w >= ctx.h ? ctx.w : ctx.h;
  const inner = new THREE.Group();
  if (ctx.w >= ctx.h) inner.rotation.y = Math.PI / 2; // Länge entlang x
  g.add(inner);
  const span: SpanSpec = { ...BAY_SPAN, half: len / 2, tower: Math.max(0.6, len / 2 - 1) };

  for (const z of [-span.tower, span.tower]) {
    const t = bayTower(steel, dark, pier);
    t.position.z = z;
    inner.add(t);
  }
  const { mesh, pts } = rigging(span, steel, 0.035);
  inner.add(mesh);
  railings(inner, span.half, dark, steel);

  // "Bay Lights": LED-Punkte entlang der Seile, über die ein Lichtwellen-Muster läuft.
  const lights = new THREE.InstancedMesh(UNIT, bayLightMat, pts.length * 2);
  lights.frustumCulled = false;
  let i = 0;
  for (const sx of [-LEG_X, LEG_X]) {
    for (const p of pts) {
      dummy.position.set(sx, p.y + 0.03, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.04);
      dummy.updateMatrix();
      lights.setMatrixAt(i++, dummy.matrix);
    }
  }
  const c = new THREE.Color();
  const warm = new THREE.Color(0xfff1d6);
  for (let k = 0; k < i; k++) lights.setColorAt(k, warm);
  inner.add(lights);

  return {
    object: g,
    update(time) {
      for (let k = 0; k < i; k++) {
        const p = pts[k % pts.length];
        const side = k < pts.length ? 0 : 1.7;
        const w = Math.max(0, Math.sin(p.z * 2.4 - time * 1.6 + side));
        const v = 0.45 + 0.9 * w ** 6;
        lights.setColorAt(k, c.copy(warm).multiplyScalar(v));
      }
      if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
    },
  };
}
