// Wüsten-Props: Stargate-Baustelle (Spawn), Rechenzentren (blinken), Solarfeld, Tafelberge, Kakteen.
// PLATZHALTER: wird von der Session "desert props" durch echte Low-Poly-Modelle ersetzt.
import { type PropBuilder, PALETTE, placeholder } from './common';

export const DESERT_PROPS: Record<string, PropBuilder> = {
  stargate: (ctx) => placeholder(ctx, 0x3a3a40, 1.2),
  dataCenter: (ctx) => placeholder(ctx, 0x55606e, 0.7),
  solarField: (ctx) => placeholder(ctx, 0x3d4b66, 0.15),
  mesa: (ctx) => placeholder(ctx, 0xb5643c, 0.9),
  cactus: (ctx) => placeholder(ctx, 0x4e7a3a, 0.6),
};

void PALETTE;
