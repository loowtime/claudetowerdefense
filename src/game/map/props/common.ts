// Gemeinsame Bausteine für alle Map-Props: Typen, Low-Poly-Materialien (Team-Stil), Platzhalter.
import * as THREE from 'three';

export interface PropContext {
  type: string;
  c: number; // linke obere Tile
  r: number;
  w: number; // Größe in Tiles
  h: number;
  rot: number; // 0–3 (90°-Schritte)
  center: THREE.Vector3; // Mitte der Grundfläche, y = 0 (Boden)
}

export interface Prop {
  object: THREE.Object3D; // wird bei ctx.center abgesetzt und um ctx.rot gedreht
  update?: (time: number, dt: number) => void; // z. B. blinkende LEDs, Wellen, Nebel
}

export type PropBuilder = (ctx: PropContext) => Prop;

// Ein Material pro Farbe, flat-shaded laut Team-Stil (CLAUDE.md, "3D-Stil").
const cache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: number, opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number } = {}) {
  const k = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.roughness ?? ''}|${opts.metalness ?? ''}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: opts.roughness ?? 0.85, metalness: opts.metalness ?? 0, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1 });
    cache.set(k, m);
  }
  return m;
}

/** Box mit Unterkante auf y (praktisch für Gebäude). */
export function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y + h / 2, z);
  return m;
}

/** Platzhalter, bis ein Prop gebaut ist: farbiger Block in Größe der Grundfläche. */
export function placeholder(ctx: PropContext, color = 0x9a8f84, height = 0.5): Prop {
  const g = new THREE.Group();
  g.add(box(ctx.w * 0.8, height, ctx.h * 0.8, mat(color)));
  return { object: g };
}

// Team-Palette (CLAUDE.md) plus Map-Farben.
export const PALETTE = {
  ground: 0x6b5446,
  path: 0xe9dcc8,
  stone: 0x4a3c34,
  cream: 0xf3ece2,
  opus: 0xe2b04f,
  sonnet: 0xd97757,
  haiku: 0x8fb8a3,
  fable: 0xb8a7ff,
  pcb: 0x2f7a46,
  desert: 0xc9955e,
  beach: 0xd8c29a,
  water: 0x4e7f8f,
  ocean: 0x3f6e80,
  bridgeRed: 0xc0392b,
  steel: 0x9aa3ad,
};
