# CLAUDE.md – Claude Tower Defense

Diese Datei lesen alle Claude-Sessions, die in diesem Repo arbeiten. Bitte vor dem ersten Commit lesen.

## Worum es geht

Tower-Defense im Browser mit Claude-Thema. Die **Tower** sind Claude-Modelle (**Haiku, Sonnet, Opus, Fable**), die Gegner sind **Ballons mit RAM-Riegeln**. Was genau welche Modelle, Projektile und Gegner sind, steht im **[Asset-Plan](docs/asset-plan.md)**; der ist maßgeblich. Es gibt keine Schwierigkeitsstufen mit Modellnamen, die Modellnamen gehören nur den Towern.

Ziel ist eine 3-Minuten-Bühnendemo: Wirkung und flüssige 60 FPS gehen vor Vollständigkeit.

## Stack

Three.js, TypeScript, Vite, Vitest. `npm install`, dann `npm run dev`. Vor jedem Commit müssen `npm run build` (inkl. `tsc`) und `npm test` grün sein.

## Struktur und Schnittstelle

```
src/main.ts              Ein Renderer, ein Loop: Menü-Hintergrund ODER laufende Partie
src/menu/                Menü-Overlay (HTML/CSS über dem Canvas) – Zuständig: Felix
src/main.ts (Vorschau)   Menü-Hintergrund = Live-Vorschau der echten Karte (gleiche Engine/Darstellung wie im Spiel)
src/game/                Engine, 3D-Ansicht, Partie – Doku: src/game/README.md
src/shared/events.ts     EINZIGE Schnittstelle Menü ↔ Spiel (EventBus)
src/shared/content.ts    Tower, Gegner, Maps – liest auch das Menü (Kartenwahl)
```

- `menu/` und `game/` importieren sich nie gegenseitig, nur über `shared/`.
- Das Menü sendet `menu:start { mapId, difficulty: 'normal' }` (keine Schwierigkeitswahl im Menü), `menu:quit`, `menu:preview { mapId }` (Kartenwahl: Hintergrund zeigt die gewählte Karte), `game:pause`, `game:resume`. Escape im Spiel gehört dem Menü (öffnet die Pause), bitte im Spiel nicht belegen.
- Das Spiel sendet `game:over { won, wave, creditsEarned, creditsSpent }`, `game:waveStart` und `game:state` (HUD). Das HUD (`src/menu/hud.ts`) sendet `menu:selectTower` und `menu:startWave`.
- Neue Maps: einfach JSON in `src/shared/maps/` ablegen, sie erscheinen automatisch in der Kartenwahl (Vorschau wird aus den Wegpunkten gezeichnet).
- Events ergänzen ist okay, bestehende nicht umbenennen, ohne Felix zu fragen.

## 3D-Stil (Referenz: die Karten in `src/game/map/`)

Welche Modelle es gibt und wie sie exportiert werden, regelt `docs/asset-plan.md`. Diese Datei regelt die **Stimmung der Szene**, damit Menü-Vorschau und Spiel gleich aussehen. Gilt für `src/game/view.ts` (Platzhalter) und für Licht, Boden und Weg rund um die echten Modelle:

- **Low-Poly, flat-shaded.** `MeshStandardMaterial` mit `flatShading: true`, wenige Segmente (Zylinder 7 Seiten, Icosaeder Detail 0). Keine Texturen nötig, Farbe kommt aus dem Material.
- **Abendstimmung.** Hintergrund und Nebel `#241B17`, Hemisphere-Licht `#FFD9B8`/`#2A1F1A`, warmes Sonnenlicht `#FFB98A` von links oben.
- **Palette:**
  | Rolle | Farbe |
  |---|---|
  | Gelände | `#6B5446` |
  | Weg | `#E9DCC8` |
  | Tower-Sockel / Säule | `#4A3C34` / `#F3ECE2` |
  | Opus | `#E2B04F` (Gold) |
  | Sonnet | `#D97757` (Ton) |
  | Haiku | `#8FB8A3` (Salbei) |
  | Fable | `#B8A7FF` (Lavendel) |
  | RAM-Riegel | Platine `#2F7A46`, Kontakte `#E2B04F` metallisch |
- **Modellfarben** für Farbakzente der Clawd-Varianten, Turm-Icons und Effekte nutzen, damit Menü und Spiel dieselbe Sprache sprechen.
- **Weg** liegt immer sichtbar oben, nie im Gelände versunken. Hügel und Deko nur abseits des Wegs bzw. außerhalb der bebaubaren Fläche.
- **Bewegung:** Geschosse fliegen in einem leichten Bogen und drehen sich, Gegner schweben und wackeln leicht. Treffer = kurzer Scale-Pulse am Gegner.

## Performance-Regeln

- Ein `WebGLRenderer`, ein `setAnimationLoop` (in `main.ts`). Keine zweiten Loops.
- Viele gleiche Objekte (Ballons, RAM-Anbauten, Geschosse, Partikel) als **`InstancedMesh` mit Objekt-Pool**, nie pro Schuss `new Mesh()`. Bei bewegten Instanzen `frustumCulled = false`.
- Pro Frame keine Allokationen (`new Vector3()` usw. außerhalb des Loops anlegen und wiederverwenden).
- Ohne laufende Partie läuft nur der Menü-Hintergrund; beim Spielstart wird er per `dispose()` freigegeben.
- Geometrien/Materialien, die nicht mehr gebraucht werden, mit `dispose()` freigeben.
- Pixel-Ratio maximal 1,5 (Retina fast gleich scharf, deutlich weniger GPU-Last). Kein `backdrop-filter` über dem laufenden Canvas.
- Modelle nur über `loadModel` aus `view.ts` laden (ein Cache); geteilte Modell-Ressourcen gibt `GameView.dispose()` nicht frei.

## Git

- Vor dem Arbeiten `git pull`, mehrere Leute committen parallel.
- Conventional Commits: `feat(game): …`, `fix(menu): …`, `chore: …`.
- Nur die eigenen Ordner anfassen. Änderungen an `shared/` kurz im Team abstimmen.
