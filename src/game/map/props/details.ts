// Kleine Details, die die Karte lebendig machen: Mini-Dörfer, Autos, Vögel, Menschen, Zäune, Schilder …
// Bausteine und Helfer in ./details/ (kit.ts = InstancedMesh-Batches, damit viele winzige Teile billig bleiben).
//
// Typen (Größe frei, wenn nicht anders angegeben):
//   Küste/Wasser: seagulls, pelicans, surfers, pier (w × 1, Land im Osten), beachLife
//   Stadt:        village, carLoop (ab 2 × 2 schön), coffeeShop (1 × 1), foodTruck (1 × 1), billboard (2 × 1)
//   Wüste:        pumpJack, tumbleweeds, roadSign (1 × 1), pylon (Leitung 2 Tiles in Drehrichtung), pylonEnd, windTurbines
import type { PropBuilder } from './common';
import { COAST_DETAILS } from './details/coast';
import { DESERT_DETAILS } from './details/desertDetails';
import { TOWN_DETAILS } from './details/town';

export const DETAIL_PROPS: Record<string, PropBuilder> = { ...COAST_DETAILS, ...TOWN_DETAILS, ...DESERT_DETAILS };
