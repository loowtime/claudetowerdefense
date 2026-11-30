// Spiel-Logik ohne DOM und ohne Three.js: läuft im Browser und in Tests.
import { ENEMY_TYPES, TOWER_TYPES } from '../shared/content';
import { EventBus } from '../shared/events';
import type { Difficulty, Effect, EnemyDef, MapDef, TowerDef } from '../shared/types';

const EFFECTS: Effect[] = ['none', 'slow', 'splash'];
export const SPAWN_INTERVAL = 0.8;
const SLOW_FACTOR = 0.5;
const SLOW_TIME = 2;
export const SPLASH_RADIUS = 1; // auch Größe der Explosion in view.ts
const DART_SPEED = 7; // Tiles pro Sekunde
const DIFFICULTY_HP: Record<Difficulty, number> = { easy: 0.7, normal: 1, hard: 1.4 };

type Loose = Record<string, unknown>;
const loose = (v: unknown): Loose => (v && typeof v === 'object' ? (v as Loose) : {});
const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
// Nur lokale Asset-Pfade, damit Claude-Antworten keine fremden URLs laden.
const assetPath = (v: unknown) =>
  typeof v === 'string' && /^\/?assets\/[\w\-/.]+$/.test(v) && !v.includes('..') ? v : undefined;
const key = (c: number, r: number) => `${c},${r}`;

export type ResolvedGroup = EnemyDef & { type: string; count: number };
export type Phase = 'build' | 'loading' | 'wave' | 'over' | 'won';

interface Path { pts: { x: number; y: number }[]; lens: number[]; total: number }

export interface Tower { id: number; type: string; def: TowerDef; c: number; r: number; x: number; y: number; cooldown: number }
export interface Enemy extends EnemyDef {
  id: number; type: string; maxHp: number; path: Path; d: number; x: number; y: number; slowUntil: number; leaked: boolean;
}
// Ein fliegender Dart: startet am Turm, folgt dem Ziel und trifft erst beim Ankommen.
// x/y = aktuelle Position, tx/ty = Zielpunkt (bleibt stehen, wenn das Ziel vorher stirbt), flown = schon geflogene Strecke.
export interface Shot { from: Tower; target: Enemy; x: number; y: number; tx: number; ty: number; flown: number; effect: Effect }

export type GameEvents = {
  towerPlaced: Tower;
  towerFired: { tower: Tower; target: Enemy };
  shotHit: { tower: Tower; x: number; y: number; effect: Effect }; // Geschoss angekommen (z. B. für Explosionen)
  waveStart: { number: number; wave: { taunt: string; enemies: ResolvedGroup[] } };
  waveEnd: { number: number; income: number };
  enemyKilled: Enemy;
  enemyLeaked: Enemy;
  gameOver: void;
  victory: void;
};

export type Snapshot = ReturnType<Game['snapshot']>;
// Liefert die nächste Welle (darf async sein, z. B. Claude) oder null = gewonnen.
export type WaveProvider = (n: number, snapshot: Snapshot) => unknown;

// Alles von außen (Map, Claude) ist nicht vertrauenswürdig: begrenzen.
export function sanitizeTower(raw: unknown): TowerDef {
  const d = loose(raw);
  return {
    name: String(d.name ?? 'Tower').slice(0, 40),
    damage: clamp(d.damage, 0, 500, 10),
    range: clamp(d.range, 0.5, 8, 3),
    fireRate: clamp(d.fireRate, 0.1, 10, 1),
    effect: EFFECTS.includes(d.effect as Effect) ? (d.effect as Effect) : 'none',
    cost: clamp(d.cost, 0, 10000, 100),
    income: clamp(d.income, 0, 500, 0),
    model: assetPath(d.model),
    ...(Array.isArray(d.size) ? { size: [Math.round(clamp(d.size[0], 1, 3, 1)), Math.round(clamp(d.size[1], 1, 3, 1))] as [number, number] } : {}),
  };
}

export function sanitizeWave(raw: unknown): { taunt: string; enemies: ResolvedGroup[] } {
  const w = loose(raw);
  const groups = Array.isArray(w.enemies) ? w.enemies : [];
  return {
    taunt: typeof w.taunt === 'string' ? w.taunt.slice(0, 200) : '',
    enemies: groups.slice(0, 20).map((g) => {
      const d = loose(g);
      const type = typeof d.type === 'string' && ENEMY_TYPES[d.type] ? d.type : 'ram8';
      const base = ENEMY_TYPES[type];
      return {
        ...base,
        type,
        count: Math.round(clamp(d.count, 1, 100, 5)),
        hp: clamp(d.hp, 1, 10000, base.hp),
        speed: clamp(d.speed, 0.2, 6, base.speed),
      };
    }),
  };
}

// Ersatz, wenn die Map keine Wellen hat oder der Provider (Claude) ausfällt.
export function fallbackWave(n: number) {
  const enemies = [{ type: 'ram8', count: 6 + n * 2 }];
  if (n >= 3) enemies.push({ type: 'ram16', count: n * 2 });
  if (n >= 5) enemies.push({ type: 'ram64', count: n });
  if (n >= 8) enemies.push({ type: 'rack', count: n - 6 });
  if (n % 10 === 0) enemies.push({ type: 'stargate', count: n / 10 });
  return { enemies, taunt: '' };
}

function buildPath(points: [number, number][]): Path {
  const pts = points.map(([c, r]) => ({ x: c + 0.5, y: r + 0.5 }));
  const lens: number[] = [];
  for (let i = 1; i < pts.length; i++) lens.push(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, lens, total: lens.reduce((a, b) => a + b, 0) };
}

function pointAt(path: Path, d: number) {
  for (let i = 0; i < path.lens.length; i++) {
    if (d <= path.lens[i]) {
      const t = path.lens[i] ? d / path.lens[i] : 0;
      const a = path.pts[i], b = path.pts[i + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    d -= path.lens[i];
  }
  const last = path.pts[path.pts.length - 1];
  return { x: last.x, y: last.y };
}

export class Game {
  readonly events = new EventBus<GameEvents>();
  readonly map: MapDef;
  readonly cols: number;
  readonly rows: number;
  readonly paths: Path[];
  readonly blocked: Set<string>;
  readonly pathTiles = new Set<string>();
  readonly towerTypes: Record<string, TowerDef> = {};
  credits: number;
  creditsEarned = 0; // in dieser Partie verdient (Ballons + Rechenzentren)
  creditsSpent = 0;
  lives: number;
  enemies: Enemy[] = [];
  towers: Tower[] = [];
  shots: Shot[] = [];
  spawnQueue: { at: number; group: ResolvedGroup; path: Path }[] = [];
  waveNumber = 0;
  phase: Phase = 'build';
  time = 0;
  private nextId = 1;
  private readonly hpFactor: number;
  readonly finiteWaves: number; // Infinity = endlos
  private readonly waveProvider: WaveProvider;

  constructor(map: MapDef, opts: { waveProvider?: WaveProvider; difficulty?: Difficulty } = {}) {
    if (!(map?.cols > 0) || !(map?.rows > 0)) throw new Error('Map braucht "cols" und "rows" > 0');
    if (!Array.isArray(map.paths) || !map.paths.length || map.paths.some((p) => !Array.isArray(p) || p.length < 2)) {
      throw new Error('Map braucht "paths" mit mindestens einem Pfad aus 2+ Punkten');
    }
    this.map = map;
    this.cols = map.cols;
    this.rows = map.rows;
    this.paths = map.paths.map(buildPath);
    this.blocked = new Set((map.blocked ?? []).map(([c, r]) => key(c, r)));
    for (const p of this.paths) {
      for (let i = 0; i < p.lens.length; i++) {
        const a = p.pts[i], b = p.pts[i + 1];
        const steps = Math.max(1, Math.ceil(p.lens[i] * 20));
        for (let s = 0; s <= steps; s++) {
          this.pathTiles.add(key(Math.floor(a.x + ((b.x - a.x) * s) / steps), Math.floor(a.y + ((b.y - a.y) * s) / steps)));
        }
      }
    }
    for (const [id, def] of Object.entries({ ...TOWER_TYPES, ...map.towers })) this.addTowerType(id, def);
    this.credits = map.startCredits ?? 150;
    this.lives = map.lives ?? 20;
    this.hpFactor = DIFFICULTY_HP[opts.difficulty ?? 'normal'] ?? 1;
    const waves = map.waves;
    this.finiteWaves = !opts.waveProvider && Array.isArray(waves) ? waves.length : Infinity;
    this.waveProvider = opts.waveProvider ?? (waves ? (n) => waves[n - 1] ?? null : fallbackWave);
  }

  addTowerType(id: string, def: unknown): TowerDef {
    return (this.towerTypes[id] = sanitizeTower(def));
  }

  /** Turm, der Tile (c, r) belegt – auch mehrteilige wie das 2×1-Rechenzentrum. */
  towerAt(c: number, r: number) {
    return this.towers.find((t) => {
      const [w, h] = t.def.size ?? [1, 1];
      return c >= t.c && c < t.c + w && r >= t.r && r < t.r + h;
    });
  }

  // Nie auf dem Pfad. Schießende Türme nur direkt daneben (auch diagonal); Gebäude ohne Schaden (Rechenzentrum) überall.
  // Mehrteilige Türme (size) brauchen alle Tiles ihrer Grundfläche frei; (c, r) = linke obere Tile.
  canBuild(c: number, r: number, def?: TowerDef) {
    const [w, h] = def?.size ?? [1, 1];
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) if (!this.tileFree(c + dc, r + dr)) return false;
    }
    return def?.damage === 0 || this.nextToPath(c, r);
  }

  private tileFree(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows &&
      !this.blocked.has(key(c, r)) && !this.pathTiles.has(key(c, r)) && !this.towerAt(c, r);
  }

  nextToPath(c: number, r: number) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) if ((dc || dr) && this.pathTiles.has(key(c + dc, r + dr))) return true;
    }
    return false;
  }

  placeTower(typeId: string, c: number, r: number): Tower | null {
    const def = this.towerTypes[typeId];
    if (!def || this.phase === 'over' || this.phase === 'won' || !this.canBuild(c, r, def) || this.credits < def.cost) return null;
    this.credits -= def.cost;
    this.creditsSpent += def.cost;
    const [w, h] = def.size ?? [1, 1];
    const tower = { id: this.nextId++, type: typeId, def, c, r, x: c + w / 2, y: r + h / 2, cooldown: 0 };
    this.towers.push(tower);
    this.events.emit('towerPlaced', tower);
    return tower;
  }

  // Kompakter Spielstand, z. B. als Kontext für Claude.
  snapshot() {
    return {
      map: { name: this.map.name, cols: this.cols, rows: this.rows, paths: this.map.paths },
      wave: this.waveNumber, credits: this.credits, lives: this.lives,
      towers: this.towers.map(({ type, c, r, def }) => ({ type, c, r, ...def })),
    };
  }

  async startWave(): Promise<boolean> {
    if (this.phase !== 'build') return false;
    this.phase = 'loading';
    const n = this.waveNumber + 1;
    let raw: unknown;
    try {
      raw = await this.waveProvider(n, this.snapshot());
    } catch (err) {
      console.warn('waveProvider fehlgeschlagen, nutze Ersatzwelle:', err);
      raw = fallbackWave(n);
    }
    if (this.phase !== 'loading') return false;
    if (raw == null) return this.win();
    let wave = sanitizeWave(raw);
    if (!wave.enemies.length) wave = sanitizeWave(fallbackWave(n));
    this.waveNumber = n;
    let at = this.time, i = 0;
    for (const group of wave.enemies) {
      // Abstand in Sekunden: mindestens SPAWN_INTERVAL, bei langen Gegnern (spacing in Tiles) entsprechend mehr
      const gap = Math.max(SPAWN_INTERVAL, (group.spacing ?? 0) / group.speed);
      for (let k = 0; k < group.count; k++, i++, at += gap) {
        this.spawnQueue.push({ at, group, path: this.paths[i % this.paths.length] });
      }
    }
    this.phase = 'wave';
    this.events.emit('waveStart', { number: n, wave });
    return true;
  }

  private win() {
    this.phase = 'won';
    this.events.emit('victory');
    return false;
  }

  update(dt: number) {
    if (this.phase === 'over' || this.phase === 'won') return;
    dt = Math.min(dt, 0.1); // kein Sprung nach Tab-Wechsel
    this.time += dt;

    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.time) {
      const { group, path } = this.spawnQueue.shift()!;
      const { count: _, type, ...def } = group;
      this.enemies.push(this.spawn(type, def, path, 0));
    }

    for (const e of this.enemies) {
      e.d += e.speed * (e.slowUntil > this.time ? SLOW_FACTOR : 1) * dt;
      Object.assign(e, pointAt(e.path, e.d));
      if (e.d >= e.path.total) {
        e.leaked = true;
        this.lives -= e.damage;
        this.events.emit('enemyLeaked', e);
      }
    }

    for (const t of this.towers) {
      if (!t.def.damage) continue; // z. B. Rechenzentrum: schießt nicht
      t.cooldown -= dt;
      if (t.cooldown > 0) continue;
      let target: Enemy | null = null;
      for (const e of this.enemies) {
        if (e.hp > 0 && !e.leaked && Math.hypot(e.x - t.x, e.y - t.y) <= t.def.range && (!target || e.d > target.d)) target = e;
      }
      if (!target) continue;
      t.cooldown = 1 / t.def.fireRate;
      this.shots.push({ from: t, target, x: t.x, y: t.y, tx: target.x, ty: target.y, flown: 0, effect: t.def.effect });
      this.events.emit('towerFired', { tower: t, target });
    }

    // Darts fliegen zum Ziel; Schaden gibt es erst beim Ankommen.
    const step = DART_SPEED * dt;
    this.shots = this.shots.filter((s) => {
      if (s.target.hp > 0 && !s.target.leaked) [s.tx, s.ty] = [s.target.x, s.target.y];
      const dist = Math.hypot(s.tx - s.x, s.ty - s.y);
      if (dist <= step) {
        this.hit(s.from, s.target, s.tx, s.ty);
        this.events.emit('shotHit', { tower: s.from, x: s.tx, y: s.ty, effect: s.effect });
        return false;
      }
      s.x += ((s.tx - s.x) / dist) * step;
      s.y += ((s.ty - s.y) / dist) * step;
      s.flown += step;
      return true;
    });

    const popped: Enemy[] = [];
    this.enemies = this.enemies.filter((e) => {
      if (e.leaked) return false;
      if (e.hp > 0) return true;
      this.credits += e.reward;
      this.creditsEarned += e.reward;
      this.events.emit('enemyKilled', e);
      const kids = e.children;
      const def = kids && ENEMY_TYPES[kids.type];
      // Kinder leicht versetzt nach hinten, damit sie nicht exakt übereinander liegen.
      if (def) for (let k = 0; k < kids.count; k++) popped.push(this.spawn(kids.type, def, e.path, Math.max(0, e.d - k * 0.15)));
      return false;
    });
    this.enemies.push(...popped);

    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = 'over';
      this.events.emit('gameOver');
    } else if (this.phase === 'wave' && !this.spawnQueue.length && !this.enemies.length) {
      this.phase = 'build';
      // Rechenzentren zahlen pro überstandener Welle, nicht pro Sekunde (sonst lohnt Warten vor der Welle).
      const income = this.towers.reduce((sum, t) => sum + (t.def.income ?? 0), 0);
      this.credits += income;
      this.creditsEarned += income;
      this.events.emit('waveEnd', { number: this.waveNumber, income });
      if (this.waveNumber >= this.finiteWaves) this.win();
    }
  }

  private spawn(type: string, def: EnemyDef, path: Path, d: number): Enemy {
    const hp = def.hp * this.hpFactor;
    return { ...def, type, id: this.nextId++, hp, maxHp: hp, path, d, slowUntil: 0, leaked: false, ...pointAt(path, d) };
  }

  // Treffer bei (x, y). Ein Einzelziel, das schon tot oder durch ist, bekommt nichts mehr ab.
  private hit(tower: Tower, target: Enemy, x: number, y: number) {
    const { damage, effect } = tower.def;
    const alive = (e: Enemy) => e.hp > 0 && !e.leaked;
    const victims = effect === 'splash'
      ? this.enemies.filter((e) => alive(e) && Math.hypot(e.x - x, e.y - y) <= SPLASH_RADIUS)
      : alive(target) ? [target] : [];
    for (const e of victims) {
      e.hp -= damage;
      if (effect === 'slow') e.slowUntil = this.time + SLOW_TIME;
    }
  }
}
