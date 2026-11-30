# Claude Tower Defense

Ein Tower-Defense-Spiel im Browser mit Claude-Thema: Die Tower sind Claude-Modelle (Haiku, Sonnet, Opus, Fable) und verteidigen gegen Wellen von Gegnern. Eigenes Spiel mit eigenem Design, keine Kopie eines bestehenden Titels.

## Stack

| Bereich | Entscheidung | Status |
|---|---|---|
| 3D-Rendering | [Three.js](https://threejs.org) | ✅ festgelegt |
| Sprache | TypeScript | ✅ aufgesetzt |
| Build/Dev-Server | Vite | ✅ aufgesetzt |
| 3D-Assets | glTF/GLB (Draco-komprimiert), Texturen als KTX2/WebP | 💬 Vorschlag |
| Menü/UI | HTML/CSS-Overlay über dem Three.js-Canvas | ✅ gebaut |

Vorschläge bitte im Team bestätigen oder ändern und hier den Status anpassen.

## Zuständigkeiten

| Bereich | Wer |
|---|---|
| Menü (Hauptmenü, Kartenwahl, Shop, Erfolge, Einstellungen, Pause, Sieg/Game Over) | Felix (@Felix-Hempel) |
| 3D-Assets | Jan-Lennart (@jan-lennartbaehre-art) |
| Gameplay / Engine | offen |

## Struktur

```
src/
  main.ts        Einstieg: ein Renderer, ein Loop; Menü-Vorschau oder laufende Partie
  game/          Engine (engine.ts), 3D-Ansicht (view.ts), Partie (session.ts), RAM-Gegner (altman.ts), Karten (map/)
  menu/          Menü-Overlay (DOM), keine Abhängigkeit zu game/
  shared/        Gemeinsame Typen und Events (Schnittstelle Menü ↔ Spiel)
public/assets/   Modelle, Texturen, Sounds
```

Menü und Spiel kommunizieren nur über Events in `src/shared/` (`menu:start`, `game:pause`, `game:over` usw., siehe `src/shared/events.ts`). So können beide Teile parallel entstehen, ohne sich gegenseitig zu blockieren.

## Stand der Engine: daran bitte anpassen

Details und Beispiele: [`src/game/README.md`](src/game/README.md). Alle Inhalte stehen in `src/shared/content.ts`.

**Währung: API-Credits**
- Gezahlt wird mit Credits (`game.credits`, Startwert `startCredits` in der Map).
- Verdient werden sie vor allem mit **Rechenzentren** (`datacenter`, 120 Credits): Die schießen nicht und zahlen nach jeder überstandenen Welle 30 Credits aus. Platzende Ballons geben zusätzlich ein paar Credits.
- **Credits sind nicht die Shop-Tokens aus dem Menü.** Credits gelten nur in einer Partie. Nach dem Spiel meldet `game:over` mit `creditsEarned` und `creditsSpent`, wie viel verdient und ausgegeben wurde. Daraus kann das Menü Tokens für den Shop vergeben und Erfolge wie „Credit-Sparer“ prüfen. Den aktuellen Kontostand fürs HUD liefert `game:state`.

**Türme** (IDs für Menü und Assets)

| ID | Name | Rolle | Kosten |
|---|---|---|---|
| `haiku` | Haiku | Einstieg, Einzelschuss | 40 |
| `sonnet` | Sonnet | schnell | 90 |
| `opus` | Opus | Flächenschaden | 160 |
| `fable` | Fable | Endgame: Dauerfeuer, große Reichweite | 400 |
| `datacenter` | Rechenzentrum | verdient Credits, schießt nicht | 120 |

**Gegner** (IDs): `altman` → `ram8` → `ram16` → `ram64` → `rack` → `stargate`. Alle sind Sam-Altman-Geister mit 0–3 RAM-Riegeln (`src/game/altman.ts`); Rack und Stargate tragen ein rotes Shirt und schwarzen RAM. Platzt ein Gegner, fällt die nächstkleinere Stufe heraus (Rack → 2× 64 GB, Stargate → 4× Rack).

**Events für das Menü** (`src/shared/events.ts`)

| Event | Daten | Richtung |
|---|---|---|
| `menu:start` | `{ mapId, difficulty }` (immer `normal`) | Menü → Spiel |
| `menu:quit` | – | Menü → Spiel |
| `menu:preview` | `{ mapId }`: Kartenwahl, Hintergrund zeigt diese Karte | Menü → Vorschau (main.ts) |
| `game:pause` / `game:resume` | – | Menü → Spiel |
| `game:waveStart` | `{ wave, taunt }` | Spiel → Menü |
| `game:over` | `{ won, wave, creditsEarned, creditsSpent }` | Spiel → Menü |
| `game:state` | `{ lives, credits, wave, waves, phase, enemiesLeft, selected, towers }` | Spiel → Menü (HUD, nur bei Änderung) |
| `menu:selectTower` | `{ id }` | Menü → Spiel (Klick im Turm-Dock) |
| `menu:startWave` | – | Menü → Spiel (Welle-Button) |
| `menu:speed` | `{ speed }` (1 oder 2, Tempo-Knopf bzw. Taste F) | Menü → Spiel |

Kartenwahl und Tower-Übersicht lesen `MAPS` und `TOWER_TYPES` aus `src/shared/content.ts`. Das Menü sendet `menu:start` (immer `difficulty: 'normal'`). Direkt ins Spiel ohne Menü: `?map=<id>`.

**Was die Engine von den 3D-Assets erwartet** (passend zu `docs/asset-plan.md`)
- Modell eintragen: `model: 'assets/…glb'` am Turm oder Gegner in `content.ts`. Nur Pfade unter `public/assets/` werden geladen. Ohne Modell gibt es Platzhalter.
- Türme: Alle dürfen `assets/towers/clawd.glb` nutzen. Sichtbar ist nur `acc_<turm-id>`, die anderen `acc_*` werden ausgeblendet. `idle` läuft in Schleife, `attack` bei jedem Schuss, und der Turm dreht sich mit +Z zum Ziel.
- Gegner: Ein GLB für alle RAM-Stufen. Über `hide` werden Teile ausgeblendet (`ram8` blendet `ram_2` bis `ram_4` aus). Mehrteilige Modelle gehen, ohne Rig. Die Stufenfarbe wird mit dem Material multipliziert.
- Rechenzentrum: Ein Modell fehlt noch. Wenn es fertig ist, reicht `model` beim `datacenter`.

## Performance-Regeln

- Ziel: stabile 60 FPS auf einem durchschnittlichen Laptop.
- Ein einziger `WebGLRenderer` und ein Render-Loop für das ganze Spiel.
- Ein ausgeblendetes Menü kostet nichts (kein eigener Render-Pass, keine Timer).
- Wiederkehrende Objekte (Gegner, Projektile) per Instancing oder Object-Pool statt ständigem Neuanlegen.
- Nicht mehr benutzte Geometrien, Materialien und Texturen mit `dispose()` freigeben.

## Git-Workflow

- Nie direkt auf `main` pushen: Feature-Branch → Pull Request → Review → Merge.
- Ein Branch pro Feature, z. B. `menu-hauptmenue` oder `assets-tower-opus`.
- Commits nach Conventional Commits: `feat(menu): …`, `fix(game): …`, `chore: …`.
- Vor dem Arbeiten `git pull`, weil mehrere Leute gleichzeitig committen.

## Lokal starten

```bash
npm install     # kopiert auch die Draco-/KTX2-Decoder nach public/
npm run dev     # http://localhost:5173 (Menü); direkt ins Spiel: ?map=demo
npm test        # Engine-Tests (Vitest)
npm run build   # Typecheck + Produktions-Build nach dist/
```

Engine-Doku (Map-Format, Assets, API für Menü und Claude-Anbindung): [`src/game/README.md`](src/game/README.md)

Regeln für Claude-Sessions und der 3D-Stil: [`CLAUDE.md`](CLAUDE.md)
