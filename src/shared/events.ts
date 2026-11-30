// Schnittstelle Menü <-> Spiel. Menü und Spiel kennen sich nicht, nur diese Events.
import type { Difficulty } from './types';

/** Alles, was das Spiel-HUD anzeigt. Kommt per game:state, nur wenn sich etwas ändert. */
export interface GameState {
  lives: number;
  credits: number;
  wave: number;
  waves: number | null; // null = endlos (Ersatzwellen bzw. Claude)
  phase: 'build' | 'loading' | 'wave' | 'over' | 'won';
  enemiesLeft: number; // Ballons auf der Karte + noch nicht gestartete
  selected: string; // gewählter Turm-Typ
  towers: { id: string; name: string; cost: number }[];
}

export type AppEvents = {
  'menu:start': { mapId: string; difficulty: Difficulty };
  'menu:quit': void; // zurück ins Hauptmenü, Spiel wird beendet
  'menu:preview': { mapId: string }; // Kartenwahl: Hintergrund-Vorschau auf diese Karte wechseln
  'game:pause': void;
  'game:resume': void;
  'game:waveStart': { wave: number; taunt: string };
  // creditsEarned/creditsSpent: API-Credits dieser Partie, z. B. für Shop-Belohnung und Erfolge im Menü.
  'game:over': { won: boolean; wave: number; creditsEarned: number; creditsSpent: number };
  'game:state': GameState; // Spiel-HUD (src/menu/hud.ts)
  'menu:selectTower': { id: string }; // Klick im Turm-Dock
  'menu:startWave': void; // Welle-Button im HUD (wie Leertaste)
  'menu:speed': { speed: number }; // Spieltempo aus dem HUD (1 = normal, 2 = doppelt); neue Partie startet mit 1
};

type Args<T> = T extends void ? [] : [T];

export class EventBus<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: ((data: E[K]) => void)[] } = {};

  // Gibt eine Funktion zum Abmelden zurück.
  on<K extends keyof E>(event: K, fn: (data: E[K]) => void): () => void {
    (this.handlers[event] ??= []).push(fn);
    return () => {
      this.handlers[event] = this.handlers[event]?.filter((h) => h !== fn);
    };
  }

  emit<K extends keyof E>(event: K, ...args: Args<E[K]>): void {
    for (const fn of this.handlers[event] ?? []) fn(args[0] as E[K]);
  }
}

export const bus = new EventBus<AppEvents>();
