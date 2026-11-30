// Weg als saubere Straße: durchgehende Fahrbahn, niedrige Bordsteine an offenen Seiten,
// kleine Steine am Wegrand, Brückendeck über Wasser. Alles InstancedMesh (4 Draw-Calls).
import * as THREE from 'three';
import { mat, PALETTE } from '../props/common';
import { type TerrainField, hash } from './field';

export const PATH_TOP = 0.04;
const SLAB = 0.06;
const CURB_W = 0.07;
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export interface Road {
  meshes: THREE.Object3D[];
  dispose(): void;
}

export function buildRoad(field: TerrainField, pathTiles: ReadonlySet<string>): Road {
  // Nur Tiles auf der Karte (der Weg kommt von außen, endet aber sauber an der Diorama-Kante).
  const tiles: [number, number][] = [];
  for (const k of pathTiles) {
    const [c, r] = k.split(',').map(Number);
    if (c >= 0 && r >= 0 && c < field.cols && r < field.rows) tiles.push([c, r]);
  }
  const inMap = (c: number, r: number) => c >= 0 && r >= 0 && c < field.cols && r < field.rows;
  // Außerhalb der Karte gilt die Nachbarseite als Weg (kein Bordstein am Kartenrand, wo der Weg hereinkommt).
  const pathAt = (c: number, r: number) => !inMap(c, r) || pathTiles.has(`${c},${r}`);

  const unit = new THREE.BoxGeometry(1, 1, 1);
  const stoneGeo = new THREE.IcosahedronGeometry(0.07, 0);
  const curbMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 });

  const slab = new THREE.InstancedMesh(unit, mat(PALETTE.path, { roughness: 0.95 }), Math.max(1, tiles.length));
  const deck = new THREE.InstancedMesh(unit, mat(0x5a4a40), Math.max(1, tiles.length));
  const curbs = new THREE.InstancedMesh(unit, curbMat, Math.max(1, tiles.length * 4));
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, Math.max(1, tiles.length * 8));
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  const curbLand = new THREE.Color(0xa8947a);
  const curbBridge = new THREE.Color(0x8c7a6a);
  const stoneColors = [0x8a7a6c, 0x6f6157, 0xa39280, 0x5e5249].map((c) => new THREE.Color(c));
  let si = 0, di = 0, ci = 0, sti = 0;

  for (const [c, r] of tiles) {
    const x = c + 0.5;
    const z = r + 0.5;
    const overWater = field.isWater(c, r);
    // Fahrbahn: volle Tile-Breite, damit der Weg als ein Band ohne Fugen wirkt.
    o.position.set(x, PATH_TOP - SLAB / 2, z);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, SLAB, 1);
    o.updateMatrix();
    slab.setMatrixAt(si++, o.matrix);
    if (overWater) {
      o.position.set(x, -0.12, z);
      o.scale.set(1, 0.18, 1);
      o.updateMatrix();
      deck.setMatrixAt(di++, o.matrix);
    }

    for (const [dc, dr] of SIDES) {
      if (pathAt(c + dc, r + dr)) continue;
      // Bordstein (über Wasser etwas höher, wie ein Geländer).
      const hgt = overWater ? 0.09 : 0.045;
      const along = dc === 0;
      o.rotation.set(0, 0, 0);
      o.position.set(x + dc * (0.5 - CURB_W / 2), PATH_TOP + hgt / 2, z + dr * (0.5 - CURB_W / 2));
      o.scale.set(along ? 1 : CURB_W, hgt, along ? CURB_W : 1);
      o.updateMatrix();
      curbs.setMatrixAt(ci, o.matrix);
      curbs.setColorAt(ci++, color.copy(overWater ? curbBridge : curbLand).offsetHSL(0, 0, (hash(c, r, dc + dr * 3) - 0.5) * 0.04));

      // Kleine Steine am Wegrand, nur an Land und nicht auf Deko-Tiles.
      const nc = c + dc;
      const nr = r + dr;
      if (overWater || !inMap(nc, nr) || field.isWater(nc, nr) || field.isDecor(nc, nr)) continue;
      for (let s = 0; s < 2; s++) {
        const seed = hash(c * 4 + dc, r * 4 + dr, s);
        if (seed > 0.6) continue;
        const t = (s + 0.2 + hash(c, r, s + 11) * 0.6) / 2 - 0.5; // Position entlang der Kante
        const out = 0.55 + hash(c, r, s + 21) * 0.1; // Abstand von der Tile-Mitte
        const px = x + dc * out + (along ? t : 0);
        const pz = z + dr * out + (along ? 0 : t);
        const scale = 0.7 + hash(c, r, s + 31) * 0.7;
        o.position.set(px, field.height(px, pz) + 0.02 * scale, pz);
        o.rotation.set(seed * 6, hash(c, r, s + 41) * 6, 0);
        o.scale.set(scale, scale * 0.7, scale);
        o.updateMatrix();
        stones.setMatrixAt(sti, o.matrix);
        stones.setColorAt(sti++, stoneColors[Math.floor(hash(c, r, s + 51) * stoneColors.length)]);
      }
    }
  }
  slab.count = si;
  deck.count = di;
  curbs.count = ci;
  stones.count = sti;
  for (const m of [slab, deck, curbs, stones]) m.computeBoundingSphere();

  return {
    meshes: [slab, deck, curbs, stones],
    dispose() {
      unit.dispose();
      stoneGeo.dispose();
      curbMat.dispose();
      stoneMat.dispose();
      for (const m of [slab, deck, curbs, stones]) m.dispose();
    },
  };
}
