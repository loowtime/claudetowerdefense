// Stadt-Props: Claude-HQ (Ziel), Hügel, Painted Ladies, Pyramiden-Hochhaus, Häuser, Cable Car, Bäume, Palmen.
// PLATZHALTER: wird von der Session "city props" durch echte Low-Poly-Modelle ersetzt.
import { type PropBuilder, PALETTE, placeholder } from './common';

export const CITY_PROPS: Record<string, PropBuilder> = {
  claudeHQ: (ctx) => placeholder(ctx, PALETTE.sonnet, 1),
  hill: (ctx) => placeholder(ctx, 0x6e7f4a, 0.6),
  paintedLadies: (ctx) => placeholder(ctx, 0xe9b8a0, 0.8),
  pyramidTower: (ctx) => placeholder(ctx, 0xbfb3a3, 1.6),
  houses: (ctx) => placeholder(ctx, 0xb8c9d9, 0.6),
  cableCar: (ctx) => placeholder(ctx, 0xc0392b, 0.4),
  tree: (ctx) => placeholder(ctx, 0x5d7a3e, 0.7),
  palm: (ctx) => placeholder(ctx, 0x7a9a4e, 0.9),
};
