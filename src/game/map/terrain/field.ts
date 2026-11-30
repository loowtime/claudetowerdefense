// Höhenfeld der Terrain-Maps: eine stetige Funktion height(x, z) aus Zonen, Weg und Deko.
// Wird einmal beim Aufbau abgetastet (Boden, Wasser, Steine) – nie pro Frame.
import { type Zone, zoneAt, WATER_ZONES } from '../../../shared/mapTerrain';
import type { MapDef } from '../../../shared/types';

export const WATER_Y = -0.14; // Ruhige Wasseroberfläche
export const SHORE_H = -0.26; // Höhe genau an der Uferlinie (unter Wasser)
export const FLAT = -0.01; // Land unter dem Weg und unter Deko
export const MAX_GROUND = 0.03; // Nie höher als der Weg (Oberkante 0.04)
const BEACH_TOP = -0.03;
const REACH = 3; // Suchradius in Tiles für Abstände

export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Deterministisches Rauschen 0..1 (gleiche Map = gleiches Aussehen). */
export const hash = (x: number, z: number, s = 0) => {
  const v = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Weiches Rauschen -1..1 aus ein paar Sinus-Wellen (für sanfte Hügel). */
const soft = (x: number, z: number) =>
  0.55 * Math.sin(x * 0.83 + z * 0.37) * Math.cos(z * 0.71 - x * 0.29) + 0.3 * Math.sin(x * 1.9 - z * 1.3 + 1.7) + 0.15 * Math.sin(z * 2.7 + x * 0.4);

export interface FieldSample {
  h: number;
  zone: Zone; // Zone der Tile unter dem Punkt
  dDry: number; // Abstand zum nächsten Nicht-Wasser-Tile (0 an Land)
  dWater: number; // Abstand zum nächsten Wasser-Tile (0 im Wasser)
}

export interface TerrainField {
  cols: number;
  rows: number;
  zone(c: number, r: number): Zone; // außerhalb der Map: Randzone
  isWater(c: number, r: number): boolean;
  isPath(c: number, r: number): boolean;
  isDecor(c: number, r: number): boolean;
  sample(x: number, z: number, out: FieldSample): FieldSample;
  height(x: number, z: number): number;
}

const rectDist = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) => {
  const dx = Math.max(x0 - x, 0, x - x1);
  const dz = Math.max(z0 - z, 0, z - z1);
  return Math.sqrt(dx * dx + dz * dz);
};

export function createField(map: MapDef, pathTiles: ReadonlySet<string>): TerrainField {
  const { cols, rows } = map;
  const clampC = (c: number) => Math.min(cols - 1, Math.max(0, c));
  const clampR = (r: number) => Math.min(rows - 1, Math.max(0, r));
  const zones: Zone[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) zones.push(zoneAt(map, c, r));
  const zone = (c: number, r: number) => zones[clampR(r) * cols + clampC(c)];
  const isWater = (c: number, r: number) => WATER_ZONES.has(zone(c, r));
  const isPath = (c: number, r: number) => pathTiles.has(`${clampC(c)},${clampR(r)}`);

  // Deko an Land: darunter wird eingeebnet (Props stehen auf y = 0). Leicht eingerückte Rechtecke.
  const decorGrid = new Uint8Array(cols * rows);
  const anchors: [number, number, number, number][] = [];
  for (const d of map.decor ?? []) {
    const [w, h] = d.size ?? [1, 1];
    for (let r = d.at[1]; r < d.at[1] + h; r++) for (let c = d.at[0]; c < d.at[0] + w; c++) if (c >= 0 && r >= 0 && c < cols && r < rows) decorGrid[r * cols + c] = 1;
    if (isWater(d.at[0], d.at[1])) continue;
    const inset = Math.min(w, h) > 1 ? 0.2 : 0.3;
    anchors.push([d.at[0] + inset, d.at[1] + inset, d.at[0] + w - inset, d.at[1] + h - inset]);
  }
  const isDecor = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows && decorGrid[r * cols + c] === 1;

  function sample(x: number, z: number, out: FieldSample): FieldSample {
    const tc = Math.floor(x);
    const tr = Math.floor(z);
    let dWater = REACH + 1, dDry = REACH + 1, dBeach = REACH + 1, dPath = REACH + 1, dRoad = REACH + 1;
    for (let r = tr - REACH; r <= tr + REACH; r++) {
      for (let c = tc - REACH; c <= tc + REACH; c++) {
        const d = rectDist(x, z, c, r, c + 1, r + 1);
        if (d > REACH) continue;
        const z0 = zone(c, r);
        const water = WATER_ZONES.has(z0);
        if (water) dWater = Math.min(dWater, d);
        else dDry = Math.min(dDry, d);
        if (z0 === 'beach') dBeach = Math.min(dBeach, d);
        if (isPath(c, r)) {
          dPath = Math.min(dPath, d);
          if (!water) dRoad = Math.min(dRoad, d);
        }
      }
    }
    let dAnchor = REACH + 1;
    for (const a of anchors) dAnchor = Math.min(dAnchor, rectDist(x, z, a[0], a[1], a[2], a[3]));

    const zn = zone(tc, tr);
    let h: number;
    if (dDry > 0) {
      // Meeresboden: am Ufer flach, nach draußen tiefer (Ozean tiefer als die Bucht).
      const deep = zn === 'ocean' ? 0.42 : 0.3;
      h = SHORE_H - deep * smoothstep(0, 2.2, dDry) - (hash(x, z, 3) - 0.5) * 0.04;
    } else {
      // Ufer: Strand läuft lang und flach aus, Land/Wüste fällt auf einer halben Tile ab.
      const beachy = 1 - smoothstep(0, 1, dBeach);
      const width = lerp(0.55, 1.5, beachy) * (0.8 + 0.4 * hash(Math.round(x * 2), Math.round(z * 2), 5));
      const t = Math.min(1, dWater / width);
      h = lerp(SHORE_H, lerp(FLAT, BEACH_TOP, beachy), 1 - (1 - t) * (1 - t));
      // Sanftes Relief abseits von Weg und Ufer, auf dem Strand nur kleine Dünen.
      const away = smoothstep(0.25, 2, dPath) * smoothstep(0.2, 1, dWater);
      h += soft(x, z) * 0.045 * away * (1 - beachy) + (soft(z * 1.7, x * 1.7) * 0.012) * away * beachy;
      // Unter Weg und Deko eben (Weg liegt immer sichtbar oben, Props stehen auf dem Boden).
      const flat = Math.max(1 - smoothstep(0, 0.02, dRoad), 1 - smoothstep(0, 0.35, dAnchor));
      h = Math.min(lerp(h, FLAT, flat), MAX_GROUND);
    }
    out.h = h;
    out.zone = zn;
    out.dDry = dDry;
    out.dWater = dWater;
    return out;
  }

  const tmp: FieldSample = { h: 0, zone: 'land', dDry: 0, dWater: 0 };
  return {
    cols,
    rows,
    zone,
    isWater,
    isPath,
    isDecor,
    sample,
    height: (x, z) => sample(x, z, tmp).h,
  };
}
