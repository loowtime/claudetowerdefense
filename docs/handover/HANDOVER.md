# Übergabe: Spiel-HUD

Stand: 30.11.2026

## Ziel

Ein echtes HUD für die laufende Partie von Claude Tower Defense statt des Debug-Texts. Felix hat das Layout aus Mockups gewählt: oben große Zahlen in den Ecken, unten ein Turm-Dock.

## Stand

- **Fertig und abgenommen.** Felix hat alle 5 Screens abgenommen: Bauphase, Welle läuft, Taunt mit Map-Turm, Pause-Dialog, 390 px.
- **Branch:** `hud-spiel` ist gepusht, **PR #9** ist bereit zum Review. Gemergt ist noch nichts, Merge nur mit Felix' Freigabe.
- **Worktree:** `~/Projects/claudetowerdefense-hud`. `node_modules` ist dort nur ein Symlink auf das Hauptrepo und untracked, nicht committen.
- **Überschneidung:** PR #9 enthält Commit `41d3e85` (Ladebildschirm). Den enthält auch PR #8 (`altman-gegner`). Wer zuerst merged, für den anderen ist der Commit danach ein No-op.

## Entscheidungen

- **Layout:** Ecken oben aus Variante D, Dock unten aus Variante A. Die Varianten B (Seitenleiste), C (Kontextfenster/Terminal) und das Radialmenü aus D sind verworfen.
- **Ablage:** Das HUD liegt in `src/menu/` und spricht nur über den EventBus mit dem Spiel. Die Alternative, es in `game/` zu bauen, ist verworfen, weil `menu/` und `game/` sich nicht importieren.
- **Kein „Schneller“-Button:** Die Engine hat kein Spieltempo, deshalb zeigt der Button während der Welle nur „Welle läuft“.
- **Taunt** verschwindet nach 7 s.

## Dateien

- `src/menu/hud.ts:25`: die Klasse `Hud`. `build()` baut den DOM einmal pro Partie, danach setzt `update()` nur Texte und Klassen.
- `src/menu/hud.css`: Styles. Turmfarben über `--t-<id>`, unbekannte Türme bekommen Papierweiß.
- `src/shared/events.ts:5`: `GameState` sowie die neuen Events `game:state`, `menu:selectTower` und `menu:startWave`.
- `src/game/session.ts:78`: `syncState()` meldet nur Änderungen und legt dabei pro Frame nichts neu an. Das Debug-HUD ist entfernt.
- `src/game/engine.ts`: `finiteWaves` ist jetzt öffentlich (`Infinity` steht für endlos).
- `src/main.ts:22`: `frameDt()`. Fix: Ein negatives `dt` im ersten Frame hat `CatmullRomCurve3.getPointAt` im Menü-Diorama gecrasht.
- `index.html`: `#hud` vor `#ui`, `#ui` startet mit `data-screen="none"`. Fix: Beim Direktstart `?map=` hat das leere Overlay alle Klicks abgefangen.

## Verify

- `npm run build` ist grün. Es gibt nur die bekannte Warnung zur Chunk-Größe.
- `npm test`: 11/11 grün.
- Playwright (Headless Chromium mit SwiftShader) gegen `vite --port 5191`: Dock-Klick wählt den Turm, der Welle-Button startet die Welle, „Ballons übrig“ zählt, das HUD ist im Hauptmenü ausgeblendet, keine Fehler auf der Seite.

## Nächste Schritte

1. PR #9 reviewen lassen, nach Felix' OK mergen, danach `git worktree remove ../claudetowerdefense-hud`.
2. `src/game/view.ts` auf den Abend-Look aus `CLAUDE.md` umstellen (gehört dem Engine-Team). Das HUD ist darauf abgestimmt, das Spiel zeigt aber noch grüne Platzhalter-Kacheln.
3. Optional: Spieltempo in der Engine einbauen, dann im HUD aus „Welle läuft“ einen „Schneller“-Button machen.
4. Optional: Beim Bauen den Turm an der Maus mit Reichweitenring zeigen, wie im Mockup. Das gehört zu `view.setHover`.

## Offen

- Wer merged zuerst, PR #8 oder PR #9? Beide enthalten den Ladebildschirm-Commit.
