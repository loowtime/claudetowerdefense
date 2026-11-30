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

## Geplante Struktur

```
src/
  main.ts        Einstieg, verbindet Menü und Spiel
  game/          Gameplay: Karte, Tower, Gegner, Wellen
  menu/          Menü-Overlay (DOM), keine Abhängigkeit zu game/
  shared/        Gemeinsame Typen und Events (Schnittstelle Menü ↔ Spiel)
public/assets/   Modelle, Texturen, Sounds
```

Menü und Spiel kommunizieren nur über Events in `src/shared/` (`menu:start`, `game:pause`, `game:over` usw., siehe `src/shared/events.ts`). So können beide Teile parallel entstehen, ohne sich gegenseitig zu blockieren.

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
