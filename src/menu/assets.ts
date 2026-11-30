// Lädt beim Start alle 3D-Modelle, die in content.ts eingetragen sind, damit der Ladebildschirm
// einen echten Fortschritt zeigt und das Spiel danach aus dem Browser-Cache startet.
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ENEMY_TYPES, MAPS, PROJECTILE_MODELS, TOWER_TYPES } from '../shared/content';

export const TOWER_MODEL_URL = 'assets/towers/clawd.glb';

/** Alle Modellpfade aus content.ts (Türme, Gegner, Geschosse) und den Maps, ohne Doppelte. */
export function modelUrls(): string[] {
  const urls = [
    ...Object.values(TOWER_TYPES).map((t) => t.model),
    ...Object.values(ENEMY_TYPES).map((e) => e.model),
    ...Object.values(MAPS).map((m) => m.model),
    ...Object.values(PROJECTILE_MODELS),
  ].filter((u): u is string => !!u && u.startsWith('assets/'));
  return [...new Set(urls)];
}

export async function preloadModels(onProgress: (done: number, total: number) => void): Promise<Map<string, GLTF>> {
  const base = import.meta.env.BASE_URL;
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${base}draco/`));
  const urls = modelUrls();
  const loaded = new Map<string, GLTF>();
  let done = 0;
  onProgress(0, urls.length);
  await Promise.all(
    urls.map(async (url) => {
      try {
        loaded.set(url, await loader.loadAsync(base + url));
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
