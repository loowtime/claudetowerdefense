// Gemeinsame Datentypen für Spiel, Menü und Claude-Anbindung.
// Einheiten: 1 Tile = 1 Welteinheit in Three.js. Reichweite in Tiles, Tempo in Tiles/Sekunde.

export type Difficulty = 'easy' | 'normal' | 'hard';
export type Effect = 'none' | 'slow' | 'splash';

export interface TowerDef {
  name: string;
  damage: number;
  range: number;
  fireRate: number; // Schüsse pro Sekunde
  effect: Effect;
  cost: number;
  income?: number; // API-Credits pro überstandener Welle (Rechenzentrum)
  model?: string; // z. B. "assets/towers/opus.glb"; ohne: Platzhalter
  size?: [number, number]; // Grundfläche in Tiles (Breite x Tiefe), Standard [1, 1]; c/r = linke obere Tile
}

export interface EnemyDef {
  hp: number;
  speed: number;
  reward: number;
  damage: number; // Leben, die ein durchgekommener Gegner kostet
  children?: { type: string; count: number }; // fällt beim Platzen heraus
  scale?: number;
  model?: string;
  hide?: string[];
  spacing?: number; // Mindestabstand in Tiles zum nächsten Gegner derselben Welle (z. B. für nachgezogene RAM-Riegel) // Knoten im Modell ausblenden, z. B. ["ram_2", "ram_3", "ram_4"]
}

export interface WaveDef {
  enemies: { type: string; count: number; hp?: number; speed?: number }[];
  taunt?: string;
}

export interface MapDef {
  name: string;
  cols: number;
  rows: number;
  startCredits?: number;
  lives?: number;
  paths: [number, number][][]; // Wegpunkte [Spalte, Zeile], dürfen außerhalb der Karte beginnen/enden
  blocked?: [number, number][];
  towers?: Record<string, TowerDef>; // zusätzliche Türme nur für diese Map
  waves?: WaveDef[]; // ohne: endlose Ersatzwellen bzw. Claude
  model?: string; // Karten-Modell; ersetzt die Platzhalter-Kacheln
  // Optional (Map-Gelände, siehe src/game/map/README.md):
  terrain?: string[]; // eine Zeichenkette pro Zeile, ein Zeichen pro Tile (Zonen-Legende in src/shared/mapTerrain.ts)
  decor?: DecorDef[]; // Deko-Objekte; ihre Tiles sind automatisch nicht bebaubar
}

export interface DecorDef {
  type: string; // z. B. "goldenGate", "dataCenter", "cactus" (Liste: src/game/map/props/)
  at: [number, number]; // linke obere Tile [Spalte, Zeile]
  size?: [number, number]; // Breite x Höhe in Tiles, Standard [1, 1]
  rot?: number; // Drehung in 90°-Schritten (0–3)
}
