// Alle Map-Props nach Typ. Neue Props in der passenden Datei (desert/bay/city) eintragen.
import { BAY_PROPS } from './bay';
import { CITY_PROPS } from './city';
import { type PropBuilder, placeholder } from './common';
import { DESERT_PROPS } from './desert';
import { DETAIL_PROPS } from './details';

export const PROPS: Record<string, PropBuilder> = { ...DESERT_PROPS, ...BAY_PROPS, ...CITY_PROPS, ...DETAIL_PROPS };

export function buildProp(ctx: Parameters<PropBuilder>[0]) {
  const builder = PROPS[ctx.type];
  if (!builder) console.warn(`Unbekannter Deko-Typ "${ctx.type}" – Platzhalter`);
  return (builder ?? placeholder)(ctx);
}
