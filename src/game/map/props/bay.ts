// Bucht-Props: Golden Gate Bridge (mit Nebelbank), Bay Bridge (mit Lichtern), Alcatraz, Segelboote, Leuchtturm.
// Low-Poly und flat-shaded (Team-Stil, CLAUDE.md). Brücken in ./bay/bridges.ts.
import * as THREE from 'three';
import { bayBridge, goldenGate } from './bay/bridges';
import { box, mat, PALETTE, type Prop, type PropBuilder, type PropContext } from './common';

const WATER_Y = -0.16; // Wasseroberfläche (mapScene.ts)

// Geteilte Geometrien (einmal pro Modul, nicht pro Prop).
const rockGeo = new THREE.IcosahedronGeometry(0.5, 0);
const bushGeo = new THREE.IcosahedronGeometry(0.06, 0);
const hullGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.24, -0.08);
  s.lineTo(0.08, -0.09);
  s.lineTo(0.27, 0);
  s.lineTo(0.08, 0.09);
  s.lineTo(-0.24, 0.08);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2);
})();
const triGeo = (pts: [number, number][]) => {
  const s = new THREE.Shape();
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  s.closePath();
  return new THREE.ShapeGeometry(s);
};
const mainSailGeo = triGeo([[0, 0.04], [0, 0.56], [-0.21, 0.05]]);
const jibGeo = triGeo([[0.02, 0.5], [0.02, 0.04], [0.24, 0.03]]);

// Segel sind dünne Flächen: beidseitig sichtbar. Ein Material pro Farbe.
const sailCache = new Map<number, THREE.MeshStandardMaterial>();
const sailMat = (color: number) => {
  let m = sailCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, side: THREE.DoubleSide });
    sailCache.set(color, m);
  }
  return m;
};
const SAIL_ACCENTS = [PALETTE.sonnet, PALETTE.haiku, PALETTE.opus, PALETTE.fable];

// Deterministisch pro Platz (gleiche Map = gleiches Aussehen).
const seed = (ctx: PropContext) => {
  const v = Math.sin(ctx.c * 91.7 + ctx.r * 47.3) * 43758.5453;
  return v - Math.floor(v);
};

// ---------- Alcatraz ----------

const alcatrazLamp = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });

function alcatraz(): Prop {
  const g = new THREE.Group();
  const rock = mat(0x8a7e70);
  const rockLight = mat(0x9d9080);
  const main = new THREE.Mesh(rockGeo, rock);
  main.scale.set(0.9, 0.42, 0.68);
  main.position.y = -0.17;
  main.rotation.y = 0.4;
  const small = new THREE.Mesh(rockGeo, rock);
  small.scale.set(0.36, 0.22, 0.3);
  small.position.set(0.33, -0.2, 0.22);
  g.add(main, small, box(0.56, 0.1, 0.34, rockLight, -0.02, -0.04, -0.02));

  // Zellenblock mit warm erleuchteter Fensterreihe
  const wall = mat(0xe6dccb);
  g.add(box(0.42, 0.15, 0.18, wall, 0, 0.06, -0.03));
  g.add(box(0.44, 0.025, 0.2, mat(0x7d7268), 0, 0.21, -0.03));
  g.add(box(0.43, 0.03, 0.185, mat(0x3a2e26, { emissive: 0xffb860, emissiveIntensity: 0.55 }), 0, 0.12, -0.03));
  g.add(box(0.12, 0.1, 0.1, wall, 0.17, 0.06, 0.1)); // Anbau
  // Kleiner Leuchtturm
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.32, 7), wall).translateX(-0.24).translateY(0.2).translateZ(0.06));
  g.add(box(0.05, 0.04, 0.05, alcatrazLamp, -0.24, 0.36, 0.06));
  // Etwas Grün
  const green = mat(0x6f8a55);
  for (const [x, z] of [[0.24, -0.12], [-0.1, 0.14], [0.05, 0.16]]) {
    const b = new THREE.Mesh(bushGeo, green);
    b.position.set(x, 0.07, z);
    g.add(b);
  }
  return {
    object: g,
    update(time) {
      const k = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.2)) ** 4;
      alcatrazLamp.color.setRGB(k, k * 0.88, k * 0.62);
    },
  };
}

// ---------- Segelboot ----------

function sailboat(ctx: PropContext): Prop {
  const s = seed(ctx);
  const g = new THREE.Group(); // Kreisbahn
  const boat = new THREE.Group(); // Kurs
  const heel = new THREE.Group(); // Schaukeln
  g.add(boat);
  boat.add(heel);
  const hull = new THREE.Mesh(hullGeo, mat(PALETTE.cream));
  hull.position.y = WATER_Y - 0.035;
  heel.add(hull, box(0.26, 0.015, 0.11, mat(0x8a6a50), -0.04, WATER_Y + 0.035, 0));
  heel.add(box(0.016, 0.6, 0.016, mat(0x5a4a40), 0.03, WATER_Y + 0.03, 0)); // Mast
  heel.add(box(0.22, 0.014, 0.014, mat(0x5a4a40), -0.08, WATER_Y + 0.08, 0)); // Baum
  const main = new THREE.Mesh(mainSailGeo, sailMat(PALETTE.cream));
  main.position.set(0.03, WATER_Y + 0.04, 0);
  main.rotation.y = 0.25; // vom Wind leicht ausgestellt
  const jib = new THREE.Mesh(jibGeo, sailMat(SAIL_ACCENTS[Math.floor(s * SAIL_ACCENTS.length)]));
  jib.position.set(0.03, WATER_Y + 0.04, 0);
  jib.rotation.y = 0.2;
  heel.add(main, jib);
  boat.scale.setScalar(1.05);

  const R = 0.2;
  const speed = (0.12 + s * 0.06) * (s > 0.5 ? 1 : -1);
  const phase = s * Math.PI * 2;
  return {
    object: g,
    update(time) {
      const a = time * speed + phase;
      boat.position.set(Math.cos(a) * R, Math.sin(time * 1.3 + phase) * 0.012, Math.sin(a) * R);
      // Bug zeigt in Fahrtrichtung (Tangente der Kreisbahn).
      boat.rotation.y = speed > 0 ? -a - Math.PI / 2 : -a + Math.PI / 2;
      heel.rotation.x = (speed > 0 ? 0.1 : -0.1) + Math.sin(time * 1.1 + phase) * 0.06;
      heel.rotation.z = Math.sin(time * 1.6 + phase) * 0.04;
    },
  };
}

// ---------- Leuchtturm ----------

const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc870, emissiveIntensity: 1.6, flatShading: true });
const beamGeo = new THREE.ConeGeometry(0.28, 2.8, 8, 1, true).rotateZ(Math.PI / 2).translate(1.4, 0, 0);
const beamMat = new THREE.MeshBasicMaterial({
  color: 0xffdca0,
  transparent: true,
  opacity: 0.16,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});

function lighthouse(): Prop {
  const g = new THREE.Group();
  const cream = mat(PALETTE.cream);
  const red = mat(0xb5432f);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.1, 7), mat(0x7a6c60)).translateY(0.03));
  // Turm aus vier Abschnitten, abwechselnd weiß und rot, leicht verjüngt.
  const H = 0.84;
  const r = (y: number) => 0.16 - (y / H) * 0.05;
  for (let i = 0; i < 4; i++) {
    const y0 = 0.08 + (i * H) / 4;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r(((i + 1) * H) / 4), r((i * H) / 4), H / 4, 7), i % 2 ? red : cream);
    seg.position.y = y0 + H / 8;
    g.add(seg);
  }
  const top = 0.08 + H;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.03, 7), mat(0x3a302a)).translateY(top + 0.015));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.13, 7), lampMat).translateY(top + 0.095));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.11, 7), red).translateY(top + 0.215));

  // Zwei gegenläufige Lichtkegel drehen sich um die Laterne.
  const pivot = new THREE.Group();
  pivot.position.y = top + 0.095;
  for (const a of [0, Math.PI]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.set(0, a, -0.06); // leicht nach unten geneigt
    beam.renderOrder = 3;
    beam.frustumCulled = false;
    pivot.add(beam);
  }
  g.add(pivot);
  return {
    object: g,
    update(time, dt) {
      pivot.rotation.y += dt * 0.9;
      lampMat.emissiveIntensity = 1.4 + Math.sin(time * 1.8) * 0.3;
    },
  };
}

export const BAY_PROPS: Record<string, PropBuilder> = {
  goldenGate,
  bayBridge,
  alcatraz,
  sailboat,
  lighthouse,
};
