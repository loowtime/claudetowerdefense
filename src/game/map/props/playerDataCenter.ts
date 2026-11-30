// Look des Rechenzentrums, das der Spieler baut (Turm-Typ "datacenter", verdient API-Credits pro Welle).
// Wird von view.ts statt des Platzhalter-Zylinders benutzt. Soll blinken: mehr Rechenzentren = mehr Blinken.
// PLATZHALTER: wird von der Session "player data center" ersetzt.
import { box, mat, type Prop } from './common';
import * as THREE from 'three';

export function createPlayerDataCenter(): Prop {
  const g = new THREE.Group();
  g.add(box(0.8, 0.5, 0.8, mat(0x55606e)));
  const led = box(0.1, 0.06, 0.02, mat(0x5ef2a8, { emissive: 0x5ef2a8, emissiveIntensity: 1 }), 0, 0.3, 0.41);
  g.add(led);
  return { object: g, update: (time) => (led.visible = Math.sin(time * 6) > 0) };
}
