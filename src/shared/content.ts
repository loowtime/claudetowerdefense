// Spielinhalte, die auch das Menü braucht (Tower-Übersicht, Kartenwahl).
import { withTerrain } from './mapTerrain';
import type { EnemyDef, MapDef, TowerDef } from './types';

// Rollen laut docs/asset-plan.md: Haiku Einstieg, Sonnet schnell, Opus Fläche, Fable Endgame.
export const TOWER_TYPES: Record<string, TowerDef> = {
  haiku: { name: 'Haiku', damage: 1, range: 2.5, fireRate: 1.5, effect: 'none', cost: 40, model: 'assets/towers/clawd.glb' },
  sonnet: { name: 'Sonnet', damage: 1, range: 3, fireRate: 4, effect: 'none', cost: 90, model: 'assets/towers/clawd.glb' },
  opus: { name: 'Opus', damage: 2, range: 2.5, fireRate: 0.8, effect: 'splash', cost: 160, model: 'assets/towers/clawd.glb' },
  fable: { name: 'Fable', damage: 1, range: 5, fireRate: 12, effect: 'none', cost: 400, model: 'assets/towers/clawd.glb' },
  // Schießt nicht, verdient API-Credits pro überstandener Welle; amortisiert sich nach 4 Wellen.
  datacenter: { name: 'Rechenzentrum', damage: 0, range: 0.5, fireRate: 0.1, effect: 'none', cost: 120, income: 30, size: [2, 1] },
};

// Altman-Ballons mit RAM: platzt einer, fällt die nächstkleinere Stufe heraus.
// damage = Leben beim Durchkommen, inklusive aller Kinder.
export const ENEMY_TYPES: Record<string, EnemyDef> = {
  // spacing = Kopf + nachgezogene Riegel (RAM_GAP 0.75 in altman.ts) + etwas Luft, damit sich die Züge nicht überlappen
  ram8: { hp: 1, speed: 1.2, reward: 1, damage: 2, spacing: 1.9, children: { type: 'altman', count: 1 }, hide: ['ram_2', 'ram_3', 'ram_4'] },
  // Letzte Stufe: nur noch das Gesicht, ohne RAM (Darstellung: src/game/altman.ts)
  altman: { hp: 1, speed: 1.4, reward: 1, damage: 1, spacing: 1.1 },
  ram16: { hp: 1, speed: 1.5, reward: 1, damage: 3, spacing: 2.6, children: { type: 'ram8', count: 1 }, hide: ['ram_3', 'ram_4'] },
  ram64: { hp: 1, speed: 2, reward: 1, damage: 4, spacing: 3.4, children: { type: 'ram16', count: 1 } },
  rack: { hp: 10, speed: 1, reward: 2, damage: 9, spacing: 4.4, children: { type: 'ram64', count: 2 }, scale: 1.3 },
  stargate: { hp: 200, speed: 0.5, reward: 10, damage: 37, spacing: 8.5, children: { type: 'rack', count: 4 }, scale: 2.5 },
};

// Jede JSON-Datei in ./maps ist automatisch eine Map; die ID ist der Dateiname.
const files = import.meta.glob<MapDef>('./maps/*.json', { eager: true, import: 'default' });
export const MAPS: Record<string, MapDef> = Object.fromEntries(
  Object.entries(files).map(([path, map]) => [path.replace(/^.*\/|\.json$/g, ''), withTerrain(map)]),
);

/** Karte, die Menü-Vorschau und Kartenwahl beim Start zeigen. */
export const DEFAULT_MAP = MAPS.sanfrancisco ? 'sanfrancisco' : Object.keys(MAPS)[0];
