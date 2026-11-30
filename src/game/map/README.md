# Map-Gelände und Deko (Jannek)

Maps können optional **Gelände-Zonen** und **Deko-Objekte** haben. Beispiel: `src/shared/maps/sanfrancisco.json`
(Pazifik und Strand im Westen, Stadt mit Golden Gate, Bucht mit Bay Bridge, Wüste mit Stargate und Rechenzentren im Osten).

```jsonc
"terrain": ["OOObbgggwwwddd", ...],   // ein Zeichen pro Tile: O Ozean, w Bucht, b Strand, g Land, d Wüste
"decor": [{ "type": "goldenGate", "at": [8, 5], "size": [1, 3], "rot": 0 }]
```

- Wasser- und Deko-Tiles sind automatisch nicht bebaubar (`withTerrain` in `src/shared/mapTerrain.ts`). Der Weg darf über Wasser laufen (wird als Brücke gezeichnet).
- Maps ohne `terrain` sehen aus wie bisher.

| Datei | Aufgabe |
|---|---|
| `mapScene.ts` | Gelände, Weg, Brückendecks, Wasser, setzt die Props ab. Von `view.ts` eingebunden |
| `props/common.ts` | Typen (`PropContext`, `Prop`), `mat()` (flat-shaded, Team-Stil), `box()`, Palette |
| `props/desert.ts` | stargate, dataCenter, solarField, mesa, cactus |
| `props/bay.ts` | goldenGate, bayBridge, alcatraz, sailboat, lighthouse |
| `props/city.ts` | claudeHQ, hill, paintedLadies, pyramidTower, houses, cableCar, tree, palm |
| `props/details.ts` | kleine Details: Dörfer, Autos, Vögel, Menschen … |
| `props/desert/dataCenter.ts` | Serverhalle 2×1: Deko auf der Karte und Look des Rechenzentrums, das der Spieler baut |

**Ein Prop** ist eine Funktion `(ctx) => { object, update? }`. `object` wird mit der Mitte der Grundfläche auf
`ctx.center` (Boden y = 0) gesetzt und um `ctx.rot` × 90° gedreht. Größe 1 Tile = 1 Einheit, Grundfläche `ctx.w` × `ctx.h`.
`update(time, dt)` für Bewegung (LEDs, Wellen, Nebel). Neue Typen einfach im passenden Objekt eintragen und in der Map-JSON benutzen.

Stil: Low-Poly, `flatShading`, Farben aus `PALETTE`, Abendlicht (siehe `CLAUDE.md`, „3D-Stil“). Viele gleiche Teile als `InstancedMesh`.
