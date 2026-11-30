// Eine laufende Partie: Engine + 3D-Ansicht + Eingabe. Spricht nach außen nur über den Event-Bus.
import type * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bus } from '../shared/events';
import type { Difficulty, MapDef } from '../shared/types';
import { Game } from './engine';
import { GameView, type Tile } from './view';

export class GameSession {
  readonly game: Game;
  paused = false;
  private readonly view: GameView;
  private readonly abort = new AbortController();
  private readonly hud = document.createElement('div');
  private selected: string;
  private hover: Tile | null = null;
  private hudText = '';
  private taunt = '';
  private lastCredits = NaN; // NaN: erster Frame meldet den Startwert

  constructor(renderer: THREE.WebGLRenderer, loader: GLTFLoader, map: MapDef, difficulty: Difficulty) {
    this.game = new Game(map, { difficulty });
    this.view = new GameView(renderer, this.game, loader);
    this.selected = Object.keys(this.game.towerTypes)[0];

    const signal = this.abort.signal;
    const canvas = renderer.domElement;
    canvas.addEventListener('pointermove', (e) => (this.hover = this.view.pick(e.clientX, e.clientY)), { signal });
    canvas.addEventListener('pointerleave', () => (this.hover = null), { signal });
    canvas.addEventListener('click', (e) => {
      const tile = this.view.pick(e.clientX, e.clientY);
      if (tile && !this.paused) this.game.placeTower(this.selected, tile.c, tile.r);
    }, { signal });
    addEventListener('keydown', (e) => {
      const id = Object.keys(this.game.towerTypes)[Number(e.key) - 1];
      if (id) this.selected = id;
      if (e.code === 'Space' && !this.paused) {
        e.preventDefault();
        void this.game.startWave();
      }
    }, { signal });
    addEventListener('resize', () => this.view.resize(), { signal });

    const ev = this.game.events;
    ev.on('waveStart', ({ number, wave }) => {
      this.taunt = wave.taunt;
      bus.emit('game:waveStart', { wave: number, taunt: wave.taunt });
    });
    const over = (won: boolean) => {
      const { waveNumber: wave, creditsEarned, creditsSpent } = this.game;
      bus.emit('game:over', { won, wave, creditsEarned, creditsSpent });
    };
    ev.on('gameOver', () => over(false));
    ev.on('victory', () => over(true));

    // Debug-HUD, bis es eine echte Spiel-Oberfläche gibt.
    this.hud.className = 'debug-hud';
    document.body.append(this.hud);
  }

  frame(dt: number) {
    if (!this.paused) this.game.update(dt);
    this.view.setHover(this.hover, this.selected);
    this.view.render(this.paused ? 0 : dt);
    const g = this.game;
    if (g.credits !== this.lastCredits) bus.emit('game:credits', { credits: (this.lastCredits = g.credits) });
    const towers = Object.entries(g.towerTypes)
      .map(([id, d], i) => `${i + 1}:${d.name}(${d.cost})${id === this.selected ? '*' : ''}`)
      .join(' ');
    const text = `Leben ${g.lives} | Credits ${g.credits} | Welle ${g.waveNumber} | ${this.paused ? 'pause' : g.phase}\n${towers} | Leertaste = Welle${this.taunt ? `\n„${this.taunt}“` : ''}`;
    if (text !== this.hudText) this.hud.textContent = this.hudText = text;
  }

  dispose() {
    this.abort.abort();
    this.view.dispose();
    this.hud.remove();
  }
}
