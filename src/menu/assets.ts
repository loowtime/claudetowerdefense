// Lädt beim Start alle 3D-Modelle, die in content.ts eingetragen sind, damit der Ladebildschirm
// einen echten Fortschritt zeigt. load kommt aus main.ts (Modell-Cache des Spiels), so wird jedes Modell nur einmal geladen und geparst.
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { ENEMY_TYPES, MAPS, TOWER_TYPES } from '../shared/content';

/** Alle Modellpfade aus content.ts und den Maps, ohne Doppelte. */
export function modelUrls(): string[] {
  const urls = [
    ...Object.values(TOWER_TYPES).map((t) => t.model),
    ...Object.values(ENEMY_TYPES).map((e) => e.model),
    ...Object.values(MAPS).map((m) => m.model),
  ].filter((u): u is string => !!u && u.startsWith('assets/'));
  return [...new Set(urls)];
}

export async function preloadModels(
  load: (url: string) => Promise<GLTF>,
  onProgress: (done: number, total: number) => void,
): Promise<Map<string, GLTF>> {
  const urls = modelUrls();
  const loaded = new Map<string, GLTF>();
  let done = 0;
  onProgress(0, urls.length);
  await Promise.all(
    urls.map(async (url) => {
      try {
        loaded.set(url, await load(url));
      } catch (err) {
        console.warn(`Modell konnte nicht geladen werden: ${url}`, err); // Platzhalter bleiben stehen
      }
      onProgress(++done, urls.length);
    }),
  );
  return loaded;
}

/** Wartet mindestens `ms`, damit der Ladebildschirm nicht nur aufblitzt. */
export const atLeast = <T>(p: Promise<T>, ms: number) =>
  Promise.all([p, new Promise((r) => setTimeout(r, ms))]).then(([v]) => v);

export type { GLTF };
