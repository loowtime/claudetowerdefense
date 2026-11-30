// Wüsten-Props: Stargate-Baustelle (Spawn), Rechenzentren (blinken), Solarfeld, Tafelberge, Kakteen.
// Die Modelle stehen in ./desert/ (je Prop eine Datei, Helfer in util.ts).
import type { PropBuilder } from './common';
import { dataCenter } from './desert/dataCenter';
import { cactus, mesa } from './desert/nature';
import { solarField } from './desert/solarField';
import { stargate } from './desert/stargate';

export const DESERT_PROPS: Record<string, PropBuilder> = {
  stargate,
  dataCenter,
  solarField,
  mesa,
  cactus,
};
