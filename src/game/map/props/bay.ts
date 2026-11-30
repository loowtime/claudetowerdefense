// Bucht-Props: Golden Gate Bridge, Bay Bridge, Alcatraz, Segelboote, Leuchtturm (auch Nebel/Wellen-Effekte hier).
// PLATZHALTER: wird von der Session "bay props" durch echte Low-Poly-Modelle ersetzt.
import { type PropBuilder, PALETTE, placeholder } from './common';

export const BAY_PROPS: Record<string, PropBuilder> = {
  goldenGate: (ctx) => placeholder(ctx, PALETTE.bridgeRed, 0.9),
  bayBridge: (ctx) => placeholder(ctx, PALETTE.steel, 0.6),
  alcatraz: (ctx) => placeholder(ctx, 0x8a7e70, 0.4),
  sailboat: (ctx) => placeholder(ctx, 0xf3ece2, 0.4),
  lighthouse: (ctx) => placeholder(ctx, 0xf3ece2, 1),
};
