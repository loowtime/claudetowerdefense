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
  { id: 'fable-cape', model: 'fable', name: 'Star Cloak', price: 2000, colors: ['#B8A7FF', '#F3ECE2'] },
  { id: 'fable-ink', model: 'fable', name: 'Inkwell', price: 1600, colors: ['#5B46C9', '#B8A7FF'] },
  { id: 'opus-gold', model: 'opus', name: 'Gold Frame', price: 1200, colors: ['#E2B04F', '#FFF1C9'] },
  { id: 'opus-night', model: 'opus', name: 'Night Shift', price: 900, colors: ['#3B3270', '#E2B04F'] },
  { id: 'sonnet-clay', model: 'sonnet', name: 'Clay Jug', price: 600, colors: ['#D97757', '#F3ECE2'] },
  { id: 'sonnet-dusk', model: 'sonnet', name: 'Sunset', price: 750, colors: ['#C2453A', '#F2A65A'] },
  { id: 'haiku-dew', model: 'haiku', name: 'Morning Dew', price: 300, colors: ['#8FB8A3', '#E6F2EC'] },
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
  { name: 'First Wave', text: 'Survive your first wave.', progress: 1 },
  { name: 'Context Saved', text: 'Win a round on any map.', progress: 1 },
  { name: 'Haiku Master', text: 'Win using only Haiku towers.', progress: 1 },
  { name: 'Zero Leaks', text: 'Win without losing a single life.', progress: 0.4 },
  { name: 'Seen Through', text: 'Pop 50 camouflaged balloons.', progress: 0.62 },
  { name: 'Pop Concert', text: 'Pop 100 balloons in a single round.', progress: 0.81 },
  { name: 'Memory Freed', text: 'Bring down 1,000 RAM sticks.', progress: 0.47 },
  { name: 'Context Window Full', text: 'Build 30 towers on one map.', progress: 0.2 },
  { name: 'Credit Saver', text: 'Win spending fewer than 1,000 credits.', progress: 0 },
  { name: 'Pure Opus', text: 'Win using only Opus towers.', progress: 0 },
  { name: 'Perfect Prompt', text: 'Win every map once.', progress: 0.33 },
  { name: 'Stargate Stopped', text: 'Defeat the boss on any map.', progress: 0.5 },
];
