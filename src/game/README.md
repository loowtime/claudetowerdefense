# Engine

| Datei | Aufgabe |
|---|---|
| `engine.ts` | Spiel-Logik ohne DOM/Three.js (in Vitest testbar) |
| `view.ts` | 3D-Darstellung mit Three.js: Platzhalter oder GLB-Modelle |
| `session.ts` | Eine Partie: Engine + View + Eingabe + Debug-HUD, meldet sich über `src/shared/events.ts` |
| `../main.ts` | Ein `WebGLRenderer`, ein Loop; startet/stoppt Partien auf `menu:start` / `menu:quit` |

Steuerung (vorläufig): Klick = Turm bauen, `1`–`9` = Turm wählen, Leertaste = Welle starten.

**Einheiten:** 1 Tile = 1 Welteinheit. Tile `(c, r)` liegt bei `x = c + 0.5`, `z = r + 0.5`, der Boden ist `y = 0`. Reichweite in Tiles, Tempo in Tiles/Sekunde.

## Maps

Jede JSON-Datei in `src/shared/maps/` ist automatisch eine Map; die ID ist der Dateiname (`demo.json` → `demo`).

```jsonc
{
  "name": "Demo", "cols": 16, "rows": 10, "startMoney": 150, "lives": 20,
  "paths": [[[-1, 2], [4, 2], [4, 7], [16, 7]]],   // Pflicht: 1+ Pfade, Wegpunkte [Spalte, Zeile]
  "blocked": [[5, 5]],                              // optional: nicht bebaubar
  "model": "assets/maps/demo.glb",                  // optional: ersetzt die Platzhalter-Kacheln
  "towers": { "mythos": { "name": "Mythos", "damage": 60, "range": 6, "fireRate": 0.4, "effect": "none", "cost": 120 } },
  "waves": [{ "enemies": [{ "type": "bug", "count": 8 }], "taunt": "…" }]   // optional; ohne = endlose Ersatzwellen
}
```

Welche Felder zum Pfad gehören, wird aus den Wegpunkten berechnet. Bei mehreren Pfaden werden die Gegner abwechselnd verteilt. Ein Karten-Modell muss so liegen, dass Tile `(c, r)` bei `(c + 0.5, 0, r + 0.5)` ist.

## Assets (3D)

Ohne Modelle wird mit Platzhaltern gespielt: Zylinder für Türme, Kugeln für Gegner, Kacheln für die Karte. Für echte Modelle ein `"model"` mit einem Pfad unter `public/assets/` setzen (z. B. `"assets/towers/opus.glb"`):

- Türme: in `src/shared/content.ts` (`TOWER_TYPES`) oder in der Map
- Gegner: in `ENEMY_TYPES`. Gegner werden per Instancing gezeichnet, deshalb wird nur das **erste Mesh** des GLB verwendet, ohne dessen Transform. Also bitte ein Mesh pro Gegner, Ursprung am Boden, Größe ca. 0.6.
- Turm-Modelle: Ursprung unten in der Mitte, ca. 1 × 1 Tile Grundfläche

GLB mit Draco-Kompression und KTX2-Texturen wird unterstützt; die Decoder liegen lokal (funktioniert auch ohne Internet).
Nur Pfade, die mit `assets/` beginnen, werden geladen, also keine fremden URLs.

## Inhalte

- Türme (`TOWER_TYPES`): `haiku` (schnell, billig), `sonnet` (verlangsamt), `opus` (Flächenschaden). Felder: `name, damage, range, fireRate, effect: "none"|"slow"|"splash", cost, model?`
- Gegner (`ENEMY_TYPES`): `bug`, `hallucination`, `injection`; pro Welle überschreibbar: `count`, `hp`, `speed`
- Schwierigkeit: `easy` / `normal` / `hard` skaliert die Gegner-Leben (×0.7 / ×1 / ×1.4)

Alles von außen (Map, Claude) läuft durch `sanitizeTower` / `sanitizeWave` und wird begrenzt.

## Events (Menü ↔ Spiel, `src/shared/events.ts`)

| Event | Daten | Richtung |
|---|---|---|
| `menu:start` | `{ mapId, difficulty }` | Menü → Spiel |
| `menu:quit` | – | Menü → Spiel (Partie beenden, Speicher freigeben) |
| `game:pause` / `game:resume` | – | Menü → Spiel |
| `game:waveStart` | `{ wave, taunt }` | Spiel → Menü |
| `game:over` | `{ won, wave }` | Spiel → Menü |

```ts
import { bus } from '../shared/events';
bus.emit('menu:start', { mapId: 'demo', difficulty: 'normal' });
const off = bus.on('game:over', ({ won, wave }) => { /* Sieg- oder Game-Over-Screen */ });
```

Kartenwahl und Tower-Übersicht im Menü können `MAPS` und `TOWER_TYPES` aus `src/shared/content.ts` lesen.

## Claude-Anbindung

```ts
new Game(map, { waveProvider: async (n, snapshot) => (await fetch('/next-wave', { method: 'POST', body: JSON.stringify(snapshot) })).json() });
game.addTowerType('freeze', claudeTowerJson);  // Turm per Sprache, wird begrenzt
```

`waveProvider` gibt eine Welle zurück oder `null` (= gewonnen). Wirft er einen Fehler, kommt eine Ersatzwelle. Während Claude antwortet, ist `game.phase === 'loading'`.
