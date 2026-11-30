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
  model?: string; // z. B. "assets/towers/opus.glb"; ohne: Platzhalter
}

export interface EnemyDef {
  hp: number;
  speed: number;
  reward: number;
  damage: number; // Leben, die ein durchgekommener Gegner kostet
  model?: string;
}

export interface WaveDef {
  enemies: { type: string; count: number; hp?: number; speed?: number }[];
  taunt?: string;
}

export interface MapDef {
  name: string;
  cols: number;
  rows: number;
  startMoney?: number;
  lives?: number;
  paths: [number, number][][]; // Wegpunkte [Spalte, Zeile], dürfen außerhalb der Karte beginnen/enden
  blocked?: [number, number][];
  towers?: Record<string, TowerDef>; // zusätzliche Türme nur für diese Map
  waves?: WaveDef[]; // ohne: endlose Ersatzwellen bzw. Claude
  model?: string; // Karten-Modell; ersetzt die Platzhalter-Kacheln
}
