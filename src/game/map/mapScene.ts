// Map-Szene für Maps mit "terrain": Low-Poly-Gelände pro Zone, animiertes Wasser, Weg und Deko-Props.
// Wird von view.ts eingebunden; ersetzt dann die Platzhalter-Kacheln. Doku: ./README.md
// Bausteine in ./terrain/: field (Höhenfeld), ground (Boden + Diorama-Seiten), water (Wellen, Schaum), road (Weg).
// Tile (c, r) liegt bei x = c + 0.5, z = r + 0.5; bebaubarer Boden auf y ≈ 0, der Weg liegt immer sichtbar oben.
import * as THREE from 'three';
import type { MapDef } from '../../shared/types';
import { type Prop } from './props/common';
import { buildProp } from './props/index';
import { createField } from './terrain/field';
import { buildGround, sampleGrid } from './terrain/ground';
import { buildRoad } from './terrain/road';
import { buildWater } from './terrain/water';

export interface MapScene {
  group: THREE.Group;
  update(dt: number): void;
  dispose(): void;
}

export function createMapScene(map: MapDef, pathTiles: ReadonlySet<string>): MapScene {
  const group = new THREE.Group();
  group.name = 'map';

  // Gelände (1 Draw-Call), Wasser (1), Weg mit Bordsteinen, Steinen und Brückendeck (4).
  const field = createField(map, pathTiles);
  const grid = sampleGrid(field);
  const ground = buildGround(field, grid);
  const water = buildWater(field, grid);
  const road = buildRoad(field, pathTiles);
  group.add(ground, ...road.meshes, water.mesh);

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
      water.update(time);
      for (const p of props) p.update?.(time, dt);
    },
    dispose() {
      group.removeFromParent();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      water.mesh.geometry.dispose();
      (water.mesh.material as THREE.Material).dispose();
      road.dispose();
    },
  };
}
