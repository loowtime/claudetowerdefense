# Claude Tower Defense – Asset-Plan (MVP)

Stand: 30.11.2026 · Ziel: Mit wenig Zeit 4 spielbare Claude-Türme (Haiku, Sonnet, Opus, Fable) plus Gegner in 3D mit Animationen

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
| 1 | **Haiku** | Dart Monkey | Billiger Einzelschuss, Einstiegsturm | keins (Basis-Clawd) | Token-Würfel | € |
| 2 | **Sonnet** | Ninja Monkey | Schnell, trifft auch getarnte Gegner | Stirnband + Maske | **Shuriken in Form des Claude-Sternchens ✳** | €€ |
| 3 | **Opus** | Bomb Shooter | Flächenschaden | Bauhelm + Rohr auf dem Rücken | Bombe + Explosion | €€€ |
| 4 | **Fable** | Super Monkey | Teuerster Turm, extrem schnelles Dauerfeuer, große Reichweite | Umhang + Superhelden-Maske, schwebt leicht | Strahl- bzw. Salven-Effekt (viele kleine ✳) | €€€€ |

Die Reihenfolge der Modelle passt zur Preis- und Stärkekurve: Haiku ist günstig und schnell zu haben, Fable ist das Endgame.

**Backlog, falls Zeit bleibt:** Rate-Limit-Clawd (verlangsamt Gegner, wie Ice Monkey) und Orchestrator-Clawd (Support, wie Monkey Village). Beide brauchen nur Partikel und keine Projektil-Modelle.

## 3. Asset-Liste

### A. Türme (Pflicht)
- [ ] `clawd_base.glb`: Basismodell mit Rig (Root, Body, 4 Beine, 2 Arme/Scheren, Augen) und Andockpunkten `head`, `hand_R`, `back`
- [ ] 3 Accessoire-Sets (Sonnet, Opus, Fable; Haiku ist die nackte Basis) als eigene kleine GLBs oder als Kind-Meshes, die per Code ein- und ausgeblendet werden
- [ ] Fable bekommt zusätzlich einen Umhang (2–3 Bones, damit er beim Idle weht) und ein Schweben statt Wippen
- [ ] 1 gemeinsame Palette-Textur (z. B. 256×1 px). Die Varianten unterscheiden sich über einen Farbakzent

### B. Animationen (pro Turm gleich, ein Set für alle)
| Animation | Typ | Wie machen? |
|---|---|---|
| `idle` | Loop | Leichtes Wippen + Blinzeln (Augen skalieren) |
| `attack` | One-shot, ca. 0,3 s | Rückstoß / Arm nach vorn, Squash & Stretch |
| `place` | One-shot | Aufploppen beim Platzieren → **per Code-Tween** |
| `upgrade` | One-shot | Hüpfer + Partikel → **per Code-Tween** |

So reichen **2 echte Animationen** in Blender (`idle`, `attack`), der Rest läuft per Code. Optional pro Typ eine eigene `attack` (z. B. Ninja wirft, Sniper zielt), falls Zeit bleibt.

### C. Projektile & Effekte
- [ ] Token-Würfel (Haiku) · Sternchen-Shuriken (Sonnet) · Bombe (Opus) · Salve aus Mini-Sternchen bzw. Strahl (Fable)
- [ ] Treffer-Effekt, Explosion, Platzier-Staub, **Platz-Effekt beim Ballon** (siehe unten)

### D. Gegner: Altman-Ballons mit RAM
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
- 1 Material pro Modell, eine gemeinsame **Palette-Textur** (PNG, sRGB). Im Code reicht dann `MeshToonMaterial` oder `MeshLambertMaterial` mit `flatShading` für den Voxel-Look
- Ballon-Gesicht als eigene PNG-Textur (512×512 reicht), damit man die Karikatur austauschen kann, ohne das Modell neu zu exportieren

**Benennung (damit die Devs per Name zugreifen können)**
- Clips: `idle`, `attack` (Three.js: `AnimationMixer` + `THREE.AnimationClip.findByName(gltf.animations, 'attack')`)
- Andockpunkte als leere Objekte bzw. Bones: `socket_head`, `socket_hand_R`, `socket_back`, `socket_muzzle` (Startpunkt der Projektile)
- Accessoires als Kind-Objekte: `acc_sonnet`, `acc_opus`, `acc_fable`. Sichtbarkeit per `getObjectByName(...).visible`
- Ballon-Anbauten: `ram_1` … `ram_4`, damit die Stufen 8 GB bis 64 GB **ein einziges Modell** sein können, bei dem nur Riegel ein- und ausgeblendet werden

**Hinweise für die Devs**
- Mehrere Türme desselben Typs mit **`SkeletonUtils.clone()`** kopieren, nicht mit `.clone()`, sonst teilen sich die Rigs die Knochen
- Ballons haben kein Rig. Bei vielen Gegnern lohnt `InstancedMesh`
- Laut README werden GLBs **Draco-komprimiert** und Texturen als **WebP/KTX2** ausgeliefert. Dafür nach dem Export einmal `npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp` laufen lassen. Im Code braucht der `GLTFLoader` dann einen `DRACOLoader`

**Ordnerstruktur im Repo**
```
public/assets/
  towers/    clawd.glb (Basis + alle Accessoires)
  enemies/   balloon.glb, rack.glb, stargate.glb, face_altman.png
  fx/        token.glb, shuriken.glb, bomb.glb
  textures/  palette.png
  ui/        icon_haiku.png, icon_sonnet.png, icon_opus.png, icon_fable.png
```

## 5. Workflow, schnellster Weg
1. Clawd in **MagicaVoxel** nachbauen (frei) → als OBJ exportieren
2. In **Blender**: Voxel-Mesh aufräumen, einfaches Rig anlegen, `idle` + `attack` animieren
3. Accessoires als einzelne Voxel-Modelle bauen und an die Bones hängen
4. Die 4 Türme als GLB exportieren (oder 1 GLB mit allen Accessoires, Sichtbarkeit per Code)
5. Optional für Ideen: Konzeptbilder per KI erzeugen und in Meshy/Tripo testen, ob ein Accessoire schneller fertig wird als selbst gebaut

**Zeitschätzung:** Basis + Rig + 2 Animationen ca. 3–4 h, je Accessoire ca. 20–30 Min (Fable mit Umhang eher 1 h), Projektile/Partikel ca. 1–2 h. **Für die 4 Türme also ein knapper Arbeitstag.** Gegner: Karikatur-Textur ca. 1–2 h, RAM-Riegel + Rack ca. 1 h, Stargate-Boss ca. 1–2 h, also **etwa ein halber Tag zusätzlich**.

## Quellen
- [MakerWorld: Claude Code Mascot (Fan-Modell)](https://makerworld.com/de/models/2556712-claude-code-mascot-double-sided-expression-multi-p)
- [MakerWorld: Clawd-Modell](https://makerworld.com/en/models/3038973)
- [GitHub: clawd-mochi](https://github.com/yousifamanuel/clawd-mochi)
- [Meshy: AI Animation / Auto-Rig](https://meshy.ai/features/ai-animation-generator)
- [Tripo: AI 3D Character Generators 2026](https://www.tripo3d.ai/blog/3d-character-ai-generator)
- [Vergleich: Best AI 3D Model Generators](https://ludo.ai/compare/best-ai-3d-model-generators)
- [AOL: Clawdbot-Umbenennung (Markenrecht)](https://www.aol.com/articles/clawdbot-officially-changed-name-very-231638496.html)
