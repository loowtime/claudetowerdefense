// Nur Menü-Inhalte (Schaustücke). Echte Spielinhalte wie Karten kommen aus src/shared/content.ts.

export type TowerModel = 'haiku' | 'sonnet' | 'opus' | 'fable';

/** Schwierigkeit gibt es im Menü bewusst nicht (Modellnamen gehören den Towern). */
export const DEFAULT_DIFFICULTY = 'normal' as const;

export const MODEL_NAMES: Record<TowerModel, string> = { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' };

export interface Skin {
  id: string;
  model: TowerModel;
  name: string;
  price: number;
  colors: [string, string];
}

export const SKINS: Skin[] = [
  { id: 'fable-cape', model: 'fable', name: 'Sternenumhang', price: 2000, colors: ['#B8A7FF', '#F3ECE2'] },
  { id: 'fable-ink', model: 'fable', name: 'Tintenfass', price: 1600, colors: ['#5B46C9', '#B8A7FF'] },
  { id: 'opus-gold', model: 'opus', name: 'Goldrahmen', price: 1200, colors: ['#E2B04F', '#FFF1C9'] },
  { id: 'opus-night', model: 'opus', name: 'Nachtschicht', price: 900, colors: ['#3B3270', '#E2B04F'] },
  { id: 'sonnet-clay', model: 'sonnet', name: 'Tonkrug', price: 600, colors: ['#D97757', '#F3ECE2'] },
  { id: 'sonnet-dusk', model: 'sonnet', name: 'Abendrot', price: 750, colors: ['#C2453A', '#F2A65A'] },
  { id: 'haiku-dew', model: 'haiku', name: 'Morgentau', price: 300, colors: ['#8FB8A3', '#E6F2EC'] },
  { id: 'haiku-paper', model: 'haiku', name: 'Origami', price: 450, colors: ['#F3ECE2', '#8FB8A3'] },
];

export const START_CREDITS = 2400;

export interface Achievement {
  name: string;
  text: string;
  /** 1 = freigeschaltet, sonst Fortschritt 0..1 */
  progress: number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { name: 'Erste Welle', text: 'Überstehe deine erste Welle.', progress: 1 },
  { name: 'Kontext gerettet', text: 'Gewinne eine Runde auf Kontextfenster.', progress: 1 },
  { name: 'Haiku-Meister', text: 'Gewinne nur mit Haiku-Towern.', progress: 1 },
  { name: 'Kein einziges Leck', text: 'Gewinne ohne ein Leben zu verlieren.', progress: 0.4 },
  { name: 'Durchschaut', text: 'Lass 50 getarnte Ballons platzen.', progress: 0.62 },
  { name: 'Platzkonzert', text: 'Lass 100 Ballons in einer Runde platzen.', progress: 0.81 },
  { name: 'Speicher befreit', text: 'Hol 1.000 RAM-Riegel vom Himmel.', progress: 0.47 },
  { name: 'Kontextfenster voll', text: 'Baue 30 Tower auf einer Karte.', progress: 0.2 },
  { name: 'Credit-Sparer', text: 'Gewinne mit weniger als 1.000 ausgegebenen Credits.', progress: 0 },
  { name: 'Opus pur', text: 'Gewinne nur mit Opus-Towern.', progress: 0 },
  { name: 'Prompt perfekt', text: 'Gewinne jede Karte einmal.', progress: 0.33 },
  { name: 'Stargate gestoppt', text: 'Besiege den Boss auf einer beliebigen Karte.', progress: 0.5 },
];
