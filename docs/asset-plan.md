# Claude Tower Defense – Asset-Plan (MVP)

Stand: 30.11.2026 · Ziel: Mit wenig Zeit 4 spielbare Claude-Türme (Haiku, Sonnet, Opus, Fable) plus Gegner in 3D mit Animationen

> **Umsetzungsstand:** Alle 4 Türme sind gebaut und im Spiel. Abschnitte 2–4 beschreiben, was tatsächlich umgesetzt ist; wo der ursprüngliche Plan anders aussah, steht das dabei. Abschnitt 1 (Recherche) bleibt als Hintergrund.

## 1. Woher kommt ein 3D-Claude?

| Quelle | Was es ist | Taugt es? |
|---|---|---|
| Offizielles Anthropic-Modell | Gibt es nicht öffentlich (kein GLB/FBX gefunden) | – |
| MakerWorld / Printables Fan-Modelle von „Clawd“ (das orange Pixel-Maskottchen von Claude Code) | Druckdateien (STL/3MF), oft Lizenz **BY-NC-SA**, ausdrücklich inoffiziell | Nur als **Referenz**. Konvertieren lohnt kaum: hohe Polygonzahl, keine UVs, kein Rig, Lizenz unklar |
| GitHub `clawd-mochi` | STL vom Clawd inkl. Variante mit gequetschten Augen | Ebenfalls nur Referenz |
| KI Image-to-3D (Meshy, Tripo, Hunyuan3D) | Bild rein, GLB raus, teils mit Auto-Rig | Machbar, aber die Auto-Rigs sind für Menschen gebaut. Clawd ist ein Block mit Stummelbeinen, und mehrere Varianten sehen am Ende nicht einheitlich aus |
| **Selbst bauen (Empfehlung)** | Clawd ist Pixel-Art, also als Voxel-Modell in MagicaVoxel oder Blender in ca. 30–60 Min nachgebaut | Sauber, einheitlich, low-poly und ohne Lizenzprobleme |

**Empfehlung:** Ein **Basis-Clawd als Voxel-Modell**. Alle 4 Türme sind dieselbe Basis plus **Accessoire** (Hut, Waffe), **Farbakzent** und **eigenes Projektil**. Das spart am meisten Zeit, denn es gibt nur 1 Rig und 1 Animationsset.

> Rechtlicher Hinweis: Anthropic hält die Marke „Clawd“ und ist bei Namensnutzung schon aktiv geworden (Clawdbot musste im Jan. 2026 umbenannt werden). Für einen internen Prototyp oder Hackathon ist das unkritisch. Vor einer öffentlichen Veröffentlichung sollten Name und Design aber geklärt werden.

## 2. Die 4 Türme (benannt nach den Claude-Modellen)

| # | Turm | Bloons-Vorbild | Rolle | Accessoire | Projektil / Effekt | Preis-Stufe |
|---|---|---|---|---|---|---|
| 1 | **Haiku** | Dart Monkey | Billiger Einzelschuss, Einstiegsturm | keins (Basis-Clawd) | Dart (`fx/dart.glb`) | € |
| 2 | **Sonnet** | Ninja Monkey | Schnell | Stirnband mit ✳, wehende Bandenden, Maske | **Shuriken in Form des Claude-Sternchens ✳** (`fx/shuriken.glb`) | €€ |
| 3 | **Opus** | Bomb Shooter | Flächenschaden | Goldener Bauhelm, Mörser-Rohr über der rechten Schulter | Bombe aus dem Rohr (`fx/bomb.glb`) + Partikel-Explosion | €€€ |
| 4 | **Fable** | Super Monkey | Teuerster Turm, extrem schnelles Dauerfeuer, große Reichweite | Umhang, Domino-Maske, goldenes ✳ auf der Brust, schwebt | Salve kleiner ✳ (Shuriken halb so groß) + lavendelfarbenes Funkeln | €€€€ |

Werte (Schaden, Reichweite, Preis) stehen in `src/shared/content.ts`. Getarnte Gegner gibt es (noch) nicht; Sonnet hat dafür keine Sonderfähigkeit.

Die Reihenfolge der Modelle passt zur Preis- und Stärkekurve: Haiku ist günstig und schnell zu haben, Fable ist das Endgame.

**Backlog, falls Zeit bleibt:** Rate-Limit-Clawd (verlangsamt Gegner, wie Ice Monkey) und Orchestrator-Clawd (Support, wie Monkey Village). Beide brauchen nur Partikel und keine Projektil-Modelle.

## 3. Asset-Liste

### A. Türme
- [x] `towers/clawd.glb`: ein Modell für alle Türme, per Skript erzeugt (`npm run assets:clawd`, `scripts/assets/clawd.ts`). Kein Rig: animiert werden Einzelteile (`body`, `arm_L`/`arm_R`, `eye_L`/`eye_R`, `leg_1`–`4`). Andockpunkte `socket_head`, `socket_back`, `socket_hand_R`, `socket_muzzle`
- [x] Accessoires als Kind-Objekte `acc_sonnet`, `acc_opus`, `acc_fable`; das Spiel und das Menü zeigen nur das des jeweiligen Turms (Haiku = nackte Basis)
- [x] Fable: Umhang aus zwei Teilen (`cape_top`, `cape_bottom`), weht in `idle`; das Schweben macht `view.ts` (`HOVER`)
- [x] Farben als Vertex-Farben, ein Material, keine Textur (statt der geplanten Palette-Textur). Farbakzente nach der Palette in `CLAUDE.md`

### B. Animationen (Clips in `clawd.glb`, abgespielt von `src/game/animator.ts`)
| Clip | Typ | Wann im Spiel |
|---|---|---|
| `idle` | Loop | Grundzustand: atmen, Arme wippen, blinzeln; Sonnets Bandenden und Fables Umhang wehen |
| `alert` | Loop | Gegner in Reichweite während einer Welle |
| `attack` | einmalig | bei jedem Schuss (bei hoher Feuerrate schneller) |
| `attack_opus` | einmalig | Opus-Schuss: Rückstoß, Rohr kippt hoch, Nachladen |
| `attack_fable` | einmalig | Fable-Schuss: Stoß mit beiden Armen, Umhang fliegt nach hinten |
| `look` | einmalig | ab und zu, wenn nichts los ist |
| `place` | einmalig | beim Bauen |
| `cheer` | einmalig | nach jeder Welle und beim Sieg |
| `sad` | einmalig, bleibt stehen | Game Over |

Gibt es `attack_<turm-id>`, nimmt das Spiel diesen Clip statt `attack`. Ohne Ziel schaut jeder Turm zum Pfad, sonst zu dem Gegner, auf den die Engine zielt. Upgrades gibt es (noch) nicht.

### C. Projektile & Effekte
- [x] Dart (Haiku), Shuriken (Sonnet), Bombe (Opus), kleine Sternchen (Fable): je ein Mesh unter `public/assets/fx/`, per Skript erzeugt (`npm run assets:dart`, `assets:shuriken`, `assets:bomb`). Pfade in `PROJECTILE_MODELS` (`src/shared/content.ts`), der Ladebildschirm lädt sie vor
- [x] Geschosse fliegen in einem Bogen mit Drehung und treffen erst beim Ankommen; Türme schießen nicht auf Gegner, die schon erledigt sind
- [x] Explosion (Opus) und Mündungsrauch als Partikel in `src/game/fx.ts`: Blitz, Feuerbälle, Druckwelle, Funken, Rauch; Fable funkelt beim Treffer
- [x] Platz-Effekt beim Ballon: in `src/game/altman.ts` (Felix)

### D. Gegner: Altman-Ballons mit RAM

> **Umgesetzt** in `src/game/altman.ts` (Felix): grinsender Voxel-Kopf über einem Geister-Shirt, 1–3 RAM-Riegel an Kabeln, Stufen `ram64` → `ram16` → `ram8` → `altman` (nur noch das Gesicht). Das Gesicht ist eine Voxel-Karikatur im Code, kein Bild. Server-Rack und Stargate laufen noch mit Platzhaltern. Der ursprüngliche Plan dazu folgt hier unverändert.
Die „Bloons“ sind Ballons mit einem **karikierten Sam-Altman-Gesicht**, hinter dem RAM-Riegel hervorschauen (Anspielung darauf, dass OpenAI den RAM-Markt leerkauft). Die Gegnerstufe zeigt sich daran, **wie viel RAM** hinten dranhängt. Platzt ein Ballon, fällt die nächstkleinere Stufe heraus, genau wie bei Bloons.

| Stufe | Name | Bloons-Vorbild | Optik | Verhalten |
|---|---|---|---|---|
| 1 | **8 GB** | Red Bloon | Kopf-Ballon, 1 RAM-Riegel | langsam, 1 Treffer |
| 2 | **16 GB** | Blue Bloon | 2 Riegel | etwas schneller → platzt zu 8 GB |
| 3 | **64 GB** | Green/Yellow | 4 Riegel im Fächer, leicht glühend | schnell → platzt zu 16 GB |
| 4 | **Server-Rack** | Ceramic | Ballon mit ganzem Rack dahinter, Gesicht mit Sonnenbrille | viele Treffer → platzt zu 2× 64 GB |
| 5 | **Stargate** (Boss) | MOAB | Großes Luftschiff in Rechenzentrums-Form, Altman-Gesicht vorne | sehr viele Treffer → platzt zu 4× Server-Rack |

Optional später: getarnte Variante (nur Sonnet und Fable sehen sie) mit halbtransparentem Ballon.

**Asset-Liste Gegner:**
- [ ] 1 Ballon-Kopf-Mesh (Kugel mit Gesichts-Textur), Stufen nur über die RAM-Anbauten und die Farbe unterscheiden
- [ ] RAM-Riegel als Einzelmodell (1 Mesh, mehrfach instanziert)
- [ ] Server-Rack-Modell
- [ ] Stargate-Boss-Modell
- [ ] Animationen: nur per Code (Schweben/Wackeln, Squash beim Treffer). Gegner brauchen kein Rig
- [ ] Platz-Effekt: Ballonfetzen + herumfliegende RAM-Chips

**Wichtig beim Gesicht:** Nur eine **gezeichnete Karikatur** im Low-Poly-/Pixel-Stil verwenden, **kein Foto** und keine fotorealistische KI-Kopie. Ein echtes Foto bringt Urheberrechts-Probleme (der Fotograf hat die Rechte) und Probleme mit dem Persönlichkeitsrecht. Eine klar überzeichnete Karikatur ist als Satire deutlich sicherer. Für ein internes Projekt bzw. einen Hackathon ist das unproblematisch. Bei einer öffentlichen Veröffentlichung gilt das Gleiche wie bei Clawd: vorher abklären.

### D2. Rechenzentrum und Dörfer
- [x] `towers/datacenter.glb` (`npm run assets:datacenter`): Voxel-Servergebäude mit drei Racks und blinkenden LEDs, ✳-Logo, zwei Dach-Lüftern und zwei Lautsprechern. Clips `idle` (0,8 s: Lüfter, LEDs, Lautsprecher wummern, Gebäude staucht sich) und `place` (kracht von oben herunter)
- [x] Lärm: Im Takt des Wummerns laufen hellblaue Schallringe bis `LOUD_RADIUS` (3 Tiles) über den Boden (`fx.soundWave`)
- [x] Dörfer (`src/game/village.ts`): Häuser, Menschen, Schafe und Hühner auf freien Feldern abseits des Pfads, gleiche Map = gleiche Dörfer. Wird ein Rechenzentrum in Reichweite gebaut, erschrecken alle (Hüpfer, rotes „!“) und rennen vom Lärm weg bis vom Spielfeld; ein Haus auf dem Bauplatz wird in einer Staubwolke plattgemacht

### E. Sonstiges
- Map-Kacheln: Pfad, Boden, Deko (Terminal, Tastatur, Kaffeetasse)
- UI: 4 Turm-Icons (Render vom 3D-Modell), Währungs-Icon (Token), Leben-Icon

## 4. Technische Vorgaben für Three.js
**Format und Maßstab**
- **GLB** (glTF binär), Y-up, 1 Einheit = 1 Kachel. Turm ca. 0,8 Einheiten hoch, Ballon ca. 0,6
- Pivot unten mittig, Blickrichtung **+Z**. Dann dreht `object.lookAt(gegner.position)` den Turm direkt richtig
- Blender-Export: „glTF 2.0 (.glb)“, *+Y Up* an, *Apply Modifiers* an, Animationen: *Actions* (jede Action wird ein eigener Clip)

**Geometrie und Material**
- Türme unter 2.000 Tris, Ballons unter 500 Tris (davon sind bis zu ~100 gleichzeitig im Bild)
- 1 Material pro Modell. Umgesetzt mit Vertex-Farben statt Palette-Textur, `MeshStandardMaterial` mit `flatShading` für den Voxel-Look. Ausnahme: Bombe und Explosion sind bewusst rund und weich schattiert (siehe `CLAUDE.md`)
- Ballon-Gesicht als eigene PNG-Textur (512×512 reicht), damit man die Karikatur austauschen kann, ohne das Modell neu zu exportieren

**Benennung (damit die Devs per Name zugreifen können)**
- Clips: siehe Tabelle in 3B (Three.js: `AnimationMixer` + `THREE.AnimationClip.findByName(gltf.animations, 'attack')`)
- Andockpunkte als leere Objekte bzw. Bones: `socket_head`, `socket_hand_R`, `socket_back`, `socket_muzzle` (Startpunkt der Projektile)
- Accessoires als Kind-Objekte: `acc_sonnet`, `acc_opus`, `acc_fable`. Sichtbarkeit per `getObjectByName(...).visible`
- Ballon-Anbauten: `ram_1` … `ram_4`, damit die Stufen 8 GB bis 64 GB **ein einziges Modell** sein können, bei dem nur Riegel ein- und ausgeblendet werden

**Hinweise für die Devs**
- Mehrere Türme desselben Typs mit **`SkeletonUtils.clone()`** kopieren, nicht mit `.clone()`, sonst teilen sich die Rigs die Knochen (das Spiel macht das bereits so)
- Ballons haben kein Rig. Bei vielen Gegnern lohnt `InstancedMesh`
- Draco/KTX2 wird unterstützt (`DRACOLoader`/`KTX2Loader` in `view.ts`), ist bei den aktuellen Modellen (alle unter 130 KB, keine Texturen) aber nicht nötig. Für größere Modelle: `npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp`

**Ordnerstruktur im Repo**
```
public/assets/
  towers/    clawd.glb (Basis + alle Accessoires)      ✓
  fx/        dart.glb, shuriken.glb, bomb.glb           ✓
  enemies/   (RAM-Gegner kommen aus altman.ts, kein GLB)
  ui/        Turm-Icons: offen
```

## 5. Workflow
**Tatsächlich umgesetzt:** Alle Modelle entstehen per Skript mit Three.js und `GLTFExporter`, ohne Blender:
1. Modell bzw. Clip in `scripts/assets/<name>.ts` ändern
2. `npm run assets:clawd` (bzw. `assets:dart`, `assets:shuriken`, `assets:bomb`) schreibt das GLB nach `public/assets/`
3. Prüfen: `npm run dev`, dann `/scripts/assets/viewer.html?tower=sonnet` (alle Clips per Knopf) und im Spiel

Ursprünglich geplant war der Weg über MagicaVoxel und Blender; der bleibt eine Option für aufwendigere Modelle.

**Zeitschätzung:** Basis + Rig + 2 Animationen ca. 3–4 h, je Accessoire ca. 20–30 Min (Fable mit Umhang eher 1 h), Projektile/Partikel ca. 1–2 h. **Für die 4 Türme also ein knapper Arbeitstag.** Gegner: Karikatur-Textur ca. 1–2 h, RAM-Riegel + Rack ca. 1 h, Stargate-Boss ca. 1–2 h, also **etwa ein halber Tag zusätzlich**.

## Quellen
- [MakerWorld: Claude Code Mascot (Fan-Modell)](https://makerworld.com/de/models/2556712-claude-code-mascot-double-sided-expression-multi-p)
- [MakerWorld: Clawd-Modell](https://makerworld.com/en/models/3038973)
- [GitHub: clawd-mochi](https://github.com/yousifamanuel/clawd-mochi)
- [Meshy: AI Animation / Auto-Rig](https://meshy.ai/features/ai-animation-generator)
- [Tripo: AI 3D Character Generators 2026](https://www.tripo3d.ai/blog/3d-character-ai-generator)
- [Vergleich: Best AI 3D Model Generators](https://ludo.ai/compare/best-ai-3d-model-generators)
- [AOL: Clawdbot-Umbenennung (Markenrecht)](https://www.aol.com/articles/clawdbot-officially-changed-name-very-231638496.html)
