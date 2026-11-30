// Map-Szene für Maps mit "terrain": Gelände pro Zone, Weg, Brückendecks über Wasser und Deko-Props.
// Wird von view.ts eingebunden; ersetzt dann die Platzhalter-Kacheln. Doku: ./README.md
import * as THREE from 'three';
import { type Zone, zoneAt } from '../../shared/mapTerrain';
import type { MapDef } from '../../shared/types';
import { mat, PALETTE, type Prop } from './props/common';
import { buildProp } from './props/index';

const ZONE_STYLE: Record<Zone, { color: number; top: number }> = {
  ocean: { color: PALETTE.ocean, top: -0.35 },
  water: { color: PALETTE.water, top: -0.3 },
  beach: { color: PALETTE.beach, top: -0.02 },
  land: { color: PALETTE.ground, top: 0 },
  desert: { color: PALETTE.desert, top: 0 },
};
const BASE = -1; // Unterkante aller Geländeblöcke (Diorama-Look)
const PATH_TOP = 0.04;

export interface MapScene {
  group: THREE.Group;
  update(dt: number): void;
  dispose(): void;
}

// Kleines deterministisches Rauschen pro Tile (gleiche Map = gleiches Aussehen).
const noise = (c: number, r: number, s = 0) => {
  const v = Math.sin(c * 127.1 + r * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

export function createMapScene(map: MapDef, pathTiles: ReadonlySet<string>): MapScene {
  const group = new THREE.Group();
  group.name = 'map';
  const { cols, rows } = map;

  // Gelände: ein InstancedMesh, Farbe pro Instanz (1 Draw-Call).
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const ground = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), cols * rows);
  const pathMesh = new THREE.InstancedMesh(unit, mat(PALETTE.path, { roughness: 0.95 }), pathTiles.size);
  const deck = new THREE.InstancedMesh(unit, mat(0x5a4a40), pathTiles.size);
  const o = new THREE.Object3D();
  const color = new THREE.Color();
  let pi = 0;
  let di = 0;
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      const zone = zoneAt(map, c, r);
      const style = ZONE_STYLE[zone];
      // Land und Wüste leicht uneben, aber nie über dem Weg.
      const top = style.top + (zone === 'land' || zone === 'desert' ? (noise(c, r) - 0.5) * 0.06 - 0.03 : 0);
      o.position.set(c + 0.5, (top + BASE) / 2, r + 0.5);
      o.scale.set(1, top - BASE, 1);
      o.updateMatrix();
      ground.setMatrixAt(i, o.matrix);
      ground.setColorAt(i, color.set(style.color).offsetHSL(0, 0, (noise(c, r, 1) - 0.5) * 0.04));

      if (!pathTiles.has(`${c},${r}`)) continue;
      const overWater = zone === 'ocean' || zone === 'water';
      // Weg: liegt immer sichtbar oben (Team-Stil); über Wasser auf einem Brückendeck.
      o.position.set(c + 0.5, PATH_TOP - 0.03, r + 0.5);
      o.scale.set(0.92, 0.06, 0.92);
      o.updateMatrix();
      pathMesh.setMatrixAt(pi++, o.matrix);
      if (overWater) {
        o.position.set(c + 0.5, -0.12, r + 0.5);
        o.scale.set(1, 0.18, 1);
        o.updateMatrix();
        deck.setMatrixAt(di++, o.matrix);
      }
    }
  }
  pathMesh.count = pi;
  deck.count = di;
  group.add(ground, pathMesh, deck);

  // Wasseroberfläche: halbtransparente Fläche über Ozean und Bucht, wiegt sich leicht.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(cols, rows).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x6fa3b3, transparent: true, opacity: 0.45, roughness: 0.3, flatShading: true }),
  );
  water.position.set(cols / 2, -0.16, rows / 2);
  group.add(water);

  // Deko-Props.
  const props: Prop[] = [];
  for (const d of map.decor ?? []) {
    const [w, h] = d.size ?? [1, 1];
    const center = new THREE.Vector3(d.at[0] + w / 2, 0, d.at[1] + h / 2);
    const prop = buildProp({ type: d.type, c: d.at[0], r: d.at[1], w, h, rot: d.rot ?? 0, center });
    prop.object.position.add(center);
    prop.object.rotation.y = ((d.rot ?? 0) * Math.PI) / 2;
    group.add(prop.object);
    props.push(prop);
  }

  let time = 0;
  return {
    group,
    update(dt) {
      time += dt;
      water.position.y = -0.16 + Math.sin(time * 0.8) * 0.015;
      for (const p of props) p.update?.(time, dt);
    },
    dispose() {
      group.removeFromParent();
    },
  };
}
