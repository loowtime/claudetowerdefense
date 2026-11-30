// Map-Gelände: Zonen pro Tile und Deko. Rein (ohne Three.js), damit Engine, Menü und Tests es nutzen können.
import type { MapDef } from './types';

// Zonen-Legende für MapDef.terrain (ein Zeichen pro Tile).
export const ZONES = {
  O: 'ocean', // Pazifik
  w: 'water', // Bucht, Golden-Gate-Meerenge
  b: 'beach',
  g: 'land', // Stadt, Hügel
  d: 'desert',
} as const;
export type Zone = (typeof ZONES)[keyof typeof ZONES];

export const WATER_ZONES: ReadonlySet<Zone> = new Set(['ocean', 'water']);

export function zoneAt(map: MapDef, c: number, r: number): Zone {
  const ch = map.terrain?.[r]?.[c] as keyof typeof ZONES | undefined;
  return (ch && ZONES[ch]) || 'land';
}

/** Alle Tiles, die ein Deko-Objekt belegt. */
export function decorTiles(d: NonNullable<MapDef['decor']>[number]): [number, number][] {
  const [w, h] = d.size ?? [1, 1];
  const out: [number, number][] = [];
  for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) out.push([d.at[0] + dc, d.at[1] + dr]);
  return out;
}

/** Wasser- und Deko-Tiles zusätzlich als "blocked" eintragen (nicht bebaubar). Ohne terrain/decor: Map unverändert. */
export function withTerrain(map: MapDef): MapDef {
  if (!map.terrain && !map.decor) return map;
  const blocked = new Map<string, [number, number]>();
  for (const t of map.blocked ?? []) blocked.set(t.join(), t);
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) if (WATER_ZONES.has(zoneAt(map, c, r))) blocked.set(`${c},${r}`, [c, r]);
  }
  for (const d of map.decor ?? []) for (const t of decorTiles(d)) blocked.set(t.join(), t);
  return { ...map, blocked: [...blocked.values()] };
}
