// Low-Poly-Boden der Terrain-Maps: ein Mesh (1 Draw-Call), Farbe pro Dreieck, dunkle Diorama-Seiten.
import * as THREE from 'three';
import { PALETTE } from '../props/common';
import { type FieldSample, type TerrainField, hash, SHORE_H, WATER_Y } from './field';

export const SUB = 2; // Gitterpunkte pro Tile
const BASE = -1; // Unterkante des Dioramas
const STRATA = 0.12; // Farbiges Band oben an den Seitenwänden

const C = {
  ground: new THREE.Color(PALETTE.ground),
  groundWet: new THREE.Color(0x54443a),
  desert: new THREE.Color(PALETTE.desert),
  desertWet: new THREE.Color(0xa47a4c),
  beach: new THREE.Color(PALETTE.beach),
  beachWet: new THREE.Color(0xb39d76),
  seabedShallow: new THREE.Color(0x7f8f78),
  seabedDeep: new THREE.Color(0x1f3f4c),
  side: new THREE.Color(0x3a2e27),
  sideDeep: new THREE.Color(0x2a211c),
};

export interface Grid {
  nx: number; // Punkte in x
  nz: number;
  x: Float32Array;
  z: Float32Array;
  h: Float32Array;
}

/** Gitterpunkte (Tile-Mitten leicht verschoben für unregelmäßige Facetten) und ihre Höhen. */
export function sampleGrid(field: TerrainField): Grid {
  const nx = field.cols * SUB + 1;
  const nz = field.rows * SUB + 1;
  const x = new Float32Array(nx * nz);
  const z = new Float32Array(nx * nz);
  const h = new Float32Array(nx * nz);
  const s: FieldSample = { h: 0, zone: 'land', dDry: 0, dWater: 0 };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      // Nur Punkte im Tile-Inneren verschieben, Punkte auf Tile-Kanten bleiben auf der Kante (saubere Zonengrenzen).
      const jx = i % SUB !== 0 ? (hash(i, j, 1) - 0.5) * 0.24 : 0;
      const jz = j % SUB !== 0 ? (hash(i, j, 2) - 0.5) * 0.24 : 0;
      x[k] = i / SUB + jx;
      z[k] = j / SUB + jz;
      h[k] = field.sample(x[k], z[k], s).h;
    }
  }
  return { nx, nz, x, z, h };
}

const col = new THREE.Color();
function faceColor(field: TerrainField, cx: number, cz: number, ch: number, out: THREE.Color) {
  const zone = field.zone(Math.floor(cx), Math.floor(cz));
  const n = hash(cx * 3.1, cz * 2.7, 7) - 0.5;
  const wet = ch < WATER_Y + 0.035;
  switch (zone) {
    case 'ocean':
    case 'water': {
      const t = Math.min(1, Math.max(0, (ch - (SHORE_H - 0.4)) / 0.4));
      return out.copy(C.seabedDeep).lerp(C.seabedShallow, t * t).offsetHSL(0, 0, n * 0.03);
    }
    case 'beach':
      return out.copy(wet ? C.beachWet : C.beach).offsetHSL(0, 0, n * 0.05);
    case 'desert': {
      // Sandriffel: schräge helle/dunkle Bänder plus etwas Rauschen.
      const ripple = Math.sin((cx * 0.8 + cz * 0.45) * 3.4) * 0.045 + Math.sin((cx * 0.3 - cz * 0.9) * 1.3) * 0.02;
      return out.copy(wet ? C.desertWet : C.desert).offsetHSL(n * 0.01, 0, ripple + n * 0.03);
    }
    default:
      return out.copy(wet ? C.groundWet : C.ground).offsetHSL(n * 0.015, n * 0.04, n * 0.045);
  }
}

/** Boden + Seitenwände als ein nicht-indiziertes Mesh (Farbe pro Dreieck = Low-Poly-Facetten). */
export function buildGround(field: TerrainField, g: Grid): THREE.Mesh {
  const { nx, nz, x, z, h } = g;
  const quads = (nx - 1) * (nz - 1);
  const skirtSegs = 2 * (nx - 1) + 2 * (nz - 1);
  const vCount = quads * 6 + skirtSegs * 12;
  const pos = new Float32Array(vCount * 3);
  const cols = new Float32Array(vCount * 3);
  let v = 0;
  const push = (px: number, py: number, pz: number, c: THREE.Color) => {
    pos[v * 3] = px;
    pos[v * 3 + 1] = py;
    pos[v * 3 + 2] = pz;
    cols[v * 3] = c.r;
    cols[v * 3 + 1] = c.g;
    cols[v * 3 + 2] = c.b;
    v++;
  };
  const tri = (a: number, b: number, c: number) => {
    faceColor(field, (x[a] + x[b] + x[c]) / 3, (z[a] + z[b] + z[c]) / 3, (h[a] + h[b] + h[c]) / 3, col);
    for (const k of [a, b, c]) push(x[k], h[k], z[k], col);
  };

  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      // Diagonale zufällig wechseln, damit keine Rasterstreifen entstehen (Gegen-Uhrzeigersinn von oben).
      if (hash(i, j, 9) < 0.5) {
        tri(a, c, b);
        tri(b, c, d);
      } else {
        tri(a, c, d);
        tri(a, d, b);
      }
    }
  }

  // Seitenwände: oben ein dunkles Band in Zonenfarbe, darunter dunkle Erde.
  const wall = (k0: number, k1: number) => {
    const top = col.copy(faceColor(field, (x[k0] + x[k1]) / 2, (z[k0] + z[k1]) / 2, (h[k0] + h[k1]) / 2, col)).multiplyScalar(0.55);
    const s0 = h[k0] - STRATA;
    const s1 = h[k1] - STRATA;
    push(x[k0], h[k0], z[k0], top), push(x[k0], s0, z[k0], top), push(x[k1], h[k1], z[k1], top);
    push(x[k1], h[k1], z[k1], top), push(x[k0], s0, z[k0], top), push(x[k1], s1, z[k1], top);
    const lo = C.side;
    push(x[k0], s0, z[k0], lo), push(x[k0], BASE, z[k0], C.sideDeep), push(x[k1], s1, z[k1], lo);
    push(x[k1], s1, z[k1], lo), push(x[k0], BASE, z[k0], C.sideDeep), push(x[k1], BASE, z[k1], C.sideDeep);
  };
  // Umlaufsinn so, dass die Wände nach außen zeigen.
  for (let i = 0; i < nx - 1; i++) wall(i + 1, i); // Norden (z = 0)
  for (let i = 0; i < nx - 1; i++) wall((nz - 1) * nx + i, (nz - 1) * nx + i + 1); // Süden
  for (let j = 0; j < nz - 1; j++) wall(j * nx, (j + 1) * nx); // Westen (x = 0)
  for (let j = 0; j < nz - 1; j++) wall((j + 1) * nx + nx - 1, j * nx + nx - 1); // Osten

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  mesh.name = 'terrain';
  return mesh;
}
