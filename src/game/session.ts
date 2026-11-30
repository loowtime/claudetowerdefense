// Eine laufende Partie: Engine + 3D-Ansicht + Eingabe. Spricht nach außen nur über den Event-Bus.
import type * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bus, type GameState } from '../shared/events';
import type { Difficulty, MapDef } from '../shared/types';
import { Game } from './engine';
import { GameView, type Tile } from './view';

export class GameSession {
  readonly game: Game;
  paused = false;
  private speed = 1; // Spieltempo (menu:speed): so viele Engine-Schritte pro Frame
  private readonly view: GameView;
  private readonly abort = new AbortController();
  private selected: string;
  private hover: Tile | null = null;
  private readonly state: GameState;
  private stateDirty = true;
  private readonly offBus: (() => void)[] = [];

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
      if (id) this.select(id);
      if (e.code === 'Space') {
        e.preventDefault();
        this.startWave();
      }
    }, { signal });
    this.offBus.push(
      bus.on('menu:selectTower', ({ id }) => this.select(id)),
      bus.on('menu:startWave', () => this.startWave()),
      bus.on('menu:speed', ({ speed }) => (this.speed = Math.min(Math.max(1, Math.round(speed)), 4))),
    );
    addEventListener('resize', () => this.view.resize(), { signal });

    const ev = this.game.events;
    ev.on('waveStart', ({ number, wave }) => {
      bus.emit('game:waveStart', { wave: number, taunt: wave.taunt });
    });
    const over = (won: boolean) => {
      const { waveNumber: wave, creditsEarned, creditsSpent } = this.game;
      bus.emit('game:over', { won, wave, creditsEarned, creditsSpent });
    };
    ev.on('gameOver', () => over(false));
    ev.on('victory', () => over(true));

    const g = this.game;
    this.state = {
      lives: g.lives, credits: g.credits, wave: g.waveNumber, phase: g.phase, enemiesLeft: 0, selected: this.selected,
      waves: Number.isFinite(g.finiteWaves) ? g.finiteWaves : null,
      towers: Object.entries(g.towerTypes).map(([id, d]) => ({ id, name: d.name, cost: d.cost })),
    };
  }

  private select(id: string) {
    if (!this.game.towerTypes[id] || id === this.selected) return;
    this.selected = id;
    this.stateDirty = true;
  }

  private startWave() {
    if (!this.paused) void this.game.startWave();
  }

  /** Meldet den HUD-Stand nur, wenn sich etwas geändert hat (keine Allokation pro Frame). */
  private syncState() {
    const g = this.game, s = this.state;
    const left = g.enemies.length + g.spawnQueue.length;
    if (!this.stateDirty && s.lives === g.lives && s.credits === g.credits && s.wave === g.waveNumber &&
      s.phase === g.phase && s.enemiesLeft === left) return;
    Object.assign(s, { lives: g.lives, credits: g.credits, wave: g.waveNumber, phase: g.phase, enemiesLeft: left, selected: this.selected });
    this.stateDirty = false;
    bus.emit('game:state', s);
  }

  frame(dt: number) {
    // Schneller = mehrere normale Schritte statt eines großen (Geschosse und Treffer bleiben genau)
    if (!this.paused) for (let i = 0; i < this.speed; i++) this.game.update(dt);
    this.view.setHover(this.hover, this.selected);
    this.view.render(this.paused ? 0 : dt * this.speed);
    const g = this.game;
    this.syncState();
  }

  dispose() {
    this.abort.abort();
    this.offBus.forEach((off) => off());
    this.view.dispose();
  }
}
