# Engine

| Datei | Aufgabe |
|---|---|
| `engine.ts` | Spiel-Logik ohne DOM/Three.js (in Vitest testbar) |
| `view.ts` | 3D-Darstellung mit Three.js: Platzhalter oder GLB-Modelle |
| `session.ts` | Eine Partie: Engine + View + Eingabe + Debug-HUD, meldet sich über `src/shared/events.ts` |
| `../main.ts` | Ein `WebGLRenderer`, ein Loop; startet/stoppt Partien auf `menu:start` / `menu:quit` |

Steuerung: Klick = Turm bauen, `1`–`9` oder Turm-Dock = Turm wählen, Leertaste oder Welle-Button = Welle starten. Das HUD liegt in `src/menu/hud.ts`.

**Einheiten:** 1 Tile = 1 Welteinheit. Tile `(c, r)` liegt bei `x = c + 0.5`, `z = r + 0.5`, der Boden ist `y = 0`. Reichweite in Tiles, Tempo in Tiles/Sekunde.

## Maps

Jede JSON-Datei in `src/shared/maps/` ist automatisch eine Map; die ID ist der Dateiname (`demo.json` → `demo`).

```jsonc
{
  "name": "Demo", "cols": 16, "rows": 10, "startCredits": 150, "lives": 20,
  "paths": [[[-1, 2], [4, 2], [4, 7], [16, 7]]],   // Pflicht: 1+ Pfade, Wegpunkte [Spalte, Zeile]
  "blocked": [[5, 5]],                              // optional: nicht bebaubar
  "model": "assets/maps/demo.glb",                  // optional: ersetzt die Platzhalter-Kacheln
  "towers": { "mythos": { "name": "Mythos", "damage": 60, "range": 6, "fireRate": 0.4, "effect": "none", "cost": 120 } },
  "waves": [{ "enemies": [{ "type": "ram8", "count": 8 }], "taunt": "…" }]  // optional; ohne = endlose Ersatzwellen
}
```

Welche Felder zum Pfad gehören, wird aus den Wegpunkten berechnet. Bei mehreren Pfaden werden die Gegner abwechselnd verteilt. Ein Karten-Modell muss so liegen, dass Tile `(c, r)` bei `(c + 0.5, 0, r + 0.5)` ist.

## Assets (3D)

Ohne Modelle wird mit Platzhaltern gespielt: Zylinder für Türme, Kugeln für Gegner, Kacheln für die Karte. Für echte Modelle ein `"model"` mit einem Pfad unter `public/assets/` setzen (z. B. `"assets/towers/opus.glb"`):

Es gelten die Vorgaben aus `docs/asset-plan.md` (Y-up, 1 Einheit = 1 Kachel, Pivot unten mittig, Blick nach +Z). Die Engine nutzt davon:

- **Türme** (`model` in `TOWER_TYPES` oder in der Map): Alle Türme dürfen dasselbe GLB nutzen (`assets/towers/clawd.glb`). Sichtbar ist nur das Kind-Objekt `acc_<turm-id>` (z. B. `acc_sonnet`); alle anderen `acc_*` werden ausgeblendet. Die Clips `idle` (Schleife) und `attack` (bei jedem Schuss) werden automatisch abgespielt. Der Turm dreht sich zum Ziel. Türme mit Rig werden per `SkeletonUtils.clone()` kopiert. Gibt es `attack_<turm-id>` (z. B. `attack_opus`), läuft beim Schuss dieser Clip statt `attack`. Weitere Clips laufen, wenn vorhanden: `alert` (Gegner in Reichweite), `look` (ab und zu), `place` (beim Bauen), `cheer` (Welle geschafft), `sad` (Game Over). Ohne Ziel schaut der Turm zum Pfad.
- **Geschosse** fliegen als echte Projektile (Schaden erst beim Ankommen). Welcher Turm was wirft, steht in `PROJECTILE_OF` in `view.ts` (`sonnet` → `assets/fx/shuriken.glb`, `opus` → `assets/fx/bomb.glb`, `fable` → kleine Sternchen aus `shuriken.glb`, sonst `assets/fx/dart.glb`). Schwebende Türme stehen in `HOVER` in `view.ts` (z. B. `fable`). Kommt ein Geschoss an, sendet die Engine `shotHit { tower, x, y, effect }`; bei Flächenschaden zeigt die Ansicht dort eine Explosion (Partikel in `fx.ts`: Blitz, Feuerbälle, Druckwelle, Funken, Rauch). Ein Geschoss ist ein einziges Mesh (InstancedMesh), Spitze nach +Z; eingefärbt wird es in der Modellfarbe des Turms.
- **Rechenzentrum und Dörfer:** `assets/towers/datacenter.glb` wummert in `idle`; `view.ts` schickt im gleichen Takt Schallwellen bis `LOUD_RADIUS` los. `village.ts` setzt Dörfer auf Felder abseits des Pfads und lässt ihre Bewohner beim Bau eines lauten Gebäudes (`isLoud`: kein Schaden, aber `income`) fliehen.
- Turm-Modelle und Geschosse werden per Skript erzeugt: `npm run assets:clawd`, `assets:dart`, `assets:shuriken`, `assets:bomb`, `assets:datacenter`. Vorschau mit allen Clips: `npm run dev`, dann `/scripts/assets/viewer.html?tower=sonnet`.
- **Gegner** (`model` in `ENEMY_TYPES`): Alle Stufen dürfen dasselbe GLB nutzen. Über `hide` werden Teile ausgeblendet; bei `ram8` z. B. `ram_2` bis `ram_4`. Jedes Mesh im Modell wird per Instancing gezeichnet, Modelle aus mehreren Teilen gehen also. Ohne Rig. Die Stufenfarbe wird mit dem Material multipliziert.
- **Karte** (`model` in der Map): wird so eingesetzt, wie es exportiert wurde.

GLB mit Draco-Kompression und KTX2-Texturen wird unterstützt; die Decoder liegen lokal (funktioniert auch ohne Internet).
Nur Pfade, die mit `assets/` beginnen, werden geladen, also keine fremden URLs.

## Inhalte

- **Währung: API-Credits** (`game.credits`, Start mit `startCredits` aus der Map). Verdient werden sie vor allem über **Rechenzentren**: Die bauen sich wie ein Turm, schießen nicht und zahlen am Ende jeder überstandenen Welle ihr `income` aus (`waveEnd` liefert `{ number, income }`). Platzende Ballons geben zusätzlich ein paar Credits (`reward`).
- Türme (`TOWER_TYPES`): `haiku` (Einstieg), `sonnet` (schnell), `opus` (Flächenschaden), `fable` (Endgame, Dauerfeuer, große Reichweite), `datacenter` (Rechenzentrum, Credits). Felder: `name, damage, range, fireRate, effect: "none"|"slow"|"splash", cost, income?, model?`. Mit `damage: 0` schießt ein Turm nicht.
- Gegner (`ENEMY_TYPES`): `ram8` → `ram16` → `ram64` → `rack` → `stargate`. Beim Platzen fallen die `children` heraus (z. B. Rack → 2× 64 GB). `damage` = Leben beim Durchkommen, inklusive aller Kinder. Pro Welle überschreibbar: `count`, `hp`, `speed`
- Schwierigkeit: `easy` / `normal` / `hard` skaliert die Gegner-Leben (×0.7 / ×1 / ×1.4)

Alles von außen (Map, Claude) läuft durch `sanitizeTower` / `sanitizeWave` und wird begrenzt.

## Events (Menü ↔ Spiel, `src/shared/events.ts`)

| Event | Daten | Richtung |
|---|---|---|
| `menu:start` | `{ mapId, difficulty }` | Menü → Spiel |
| `menu:quit` | – | Menü → Spiel (Partie beenden, Speicher freigeben) |
| `game:pause` / `game:resume` | – | Menü → Spiel |
| `game:waveStart` | `{ wave, taunt }` | Spiel → Menü |
| `game:over` | `{ won, wave, creditsEarned, creditsSpent }` | Spiel → Menü |
| `game:state` | `{ lives, credits, wave, waves, phase, enemiesLeft, selected, towers }` | Spiel → Menü (HUD, nur bei Änderung) |
| `menu:selectTower` | `{ id }` | Menü → Spiel (Klick im Turm-Dock) |
| `menu:startWave` | – | Menü → Spiel (Welle-Button, wie Leertaste) |
| `game:credits` | `{ credits }` (bei jeder Änderung, auch beim Start) | Spiel → Menü |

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
