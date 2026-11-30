// Spielinhalte, die auch das Menü braucht (Tower-Übersicht, Kartenwahl).
import type { EnemyDef, MapDef, TowerDef } from './types';

export const TOWER_TYPES: Record<string, TowerDef> = {
  haiku: { name: 'Haiku', damage: 6, range: 2.5, fireRate: 4, effect: 'none', cost: 40, model: 'assets/towers/clawd.glb' },
  sonnet: { name: 'Sonnet', damage: 12, range: 3, fireRate: 1.5, effect: 'slow', cost: 80 },
  opus: { name: 'Opus', damage: 45, range: 3.5, fireRate: 0.6, effect: 'splash', cost: 150 },
};

export const ENEMY_TYPES: Record<string, EnemyDef> = {
  bug: { hp: 30, speed: 1.5, reward: 5, damage: 1 },
  hallucination: { hp: 15, speed: 2.5, reward: 4, damage: 1 },
  injection: { hp: 120, speed: 0.8, reward: 15, damage: 3 },
};

// Jede JSON-Datei in ./maps ist automatisch eine Map; die ID ist der Dateiname.
const files = import.meta.glob<MapDef>('./maps/*.json', { eager: true, import: 'default' });
export const MAPS: Record<string, MapDef> = Object.fromEntries(
  Object.entries(files).map(([path, map]) => [path.replace(/^.*\/|\.json$/g, ''), map]),
);
