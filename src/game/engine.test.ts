import { describe, expect, test } from 'vitest';
import { ENEMY_TYPES, MAPS } from '../shared/content';
import { RAM_GAP, RAM_STICKS } from './altman';
import { Game, sanitizeTower, SPAWN_INTERVAL } from './engine';

const run = (game: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) game.update(1 / 60); };
const bugs = (count: number, type = 'ram8') => () => ({ enemies: [{ type, count }] });
const NUKE = { name: 'Nuke', damage: 500, range: 8, fireRate: 10, cost: 0 };

describe('Engine', () => {
  test('Maps werden aus src/shared/maps geladen', () => {
    // Neue JSON-Dateien kommen automatisch dazu, daher nur Mindestbestand prüfen
    expect(Object.keys(MAPS)).toEqual(expect.arrayContaining(['demo', 'sanfrancisco', 'twopaths']));
  });

  test('Spawn-Abstand: lange Gegner (spacing) kommen weiter auseinander, kurze im Grundtakt', async () => {
    const game = new Game(MAPS.demo, { waveProvider: () => ({ enemies: [{ type: 'ram8', count: 2 }, { type: 'altman', count: 2 }] }) });
    await game.startWave();
    const at = game.spawnQueue.map((s) => s.at);
    const ram8 = ENEMY_TYPES.ram8;
    expect(at[1] - at[0]).toBeCloseTo(Math.max(SPAWN_INTERVAL, ram8.spacing! / ram8.speed));
    expect(at[3] - at[2]).toBeCloseTo(Math.max(SPAWN_INTERVAL, ENEMY_TYPES.altman.spacing! / ENEMY_TYPES.altman.speed));
  });

  test('spacing reicht für die nachgezogenen RAM-Riegel', () => {
    for (const [type, sticks] of Object.entries(RAM_STICKS)) {
      const def = ENEMY_TYPES[type];
      expect(def, type).toBeDefined();
      expect(def.spacing ?? 0, type).toBeGreaterThanOrEqual(sticks * RAM_GAP * (def.scale ?? 1));
    }
  });

  test('Map-Gelände: Wasser und Deko sind nicht bebaubar, der Weg bleibt begehbar', () => {
    const sf = MAPS.sanfrancisco;
    const blocked = new Set((sf.blocked ?? []).map((t) => t.join()));
    expect(blocked.has('0,0')).toBe(true); // Pazifik
    expect(blocked.has('26,0')).toBe(true); // Solarfeld (Deko)
    expect(blocked.has('23,9')).toBe(false); // freies Wüsten-Tile für eigene Rechenzentren
    const game = new Game(sf);
    expect(game.canBuild(23, 9)).toBe(true);
    expect(game.pathTiles.has('18,7')).toBe(true); // Bay Bridge über Wasser
  });

  test('Bauen: nicht auf dem Pfad, kostet Credits, nicht zu teuer', () => {
    const game = new Game(MAPS.demo);
    expect(game.placeTower('haiku', 4, 4)).toBeNull(); // Pfad
    expect(game.placeTower('haiku', 5, 3)).not.toBeNull();
    expect(game.credits).toBe(110);
    expect(game.placeTower('haiku', 5, 3)).toBeNull(); // besetzt
    expect(game.placeTower('opus', 6, 3)).toBeNull(); // zu teuer
    expect(game.placeTower('haiku', 8, 4)).toBeNull(); // nicht neben dem Pfad
    expect(game.placeTower('haiku', 5, 1)).not.toBeNull(); // nur diagonal neben dem Pfad (Ecke)
  });

  test('Rechenzentrum belegt 2×1 Tiles und braucht beide frei', () => {
    const game = new Game(MAPS.sanfrancisco);
    game.credits = 1000;
    expect(game.canBuild(22, 9, game.towerTypes.datacenter)).toBe(false); // rechte Hälfte frei, linke nicht
    const dc = game.placeTower('datacenter', 23, 9);
    expect(dc).not.toBeNull();
    expect([dc!.x, dc!.y]).toEqual([24, 9.5]); // Mitte der Grundfläche
    expect(game.towerAt(24, 9)).toBe(dc); // rechte Hälfte ist auch belegt
    expect(game.placeTower('haiku', 24, 9)).toBeNull();
    expect(game.placeTower('datacenter', 24, 9)).toBeNull(); // würde die rechte Hälfte überlappen
    expect(game.canBuild(25, 7, game.towerTypes.datacenter)).toBe(false); // Deko-Rechenzentrum auf der Karte
  });

  test('Darts fliegen erst zum Ziel, dann gibt es Schaden', async () => {
    const game = new Game(MAPS.demo, { waveProvider: bugs(1) });
    game.placeTower('haiku', 3, 3);
    await game.startWave();
    while (!game.shots.length && game.time < 20) game.update(1 / 60);
    const enemy = game.shots[0].target;
    expect(enemy.hp).toBe(enemy.maxHp); // Dart ist unterwegs, noch kein Schaden
    const hits: string[] = [];
    game.events.on('shotHit', ({ tower }) => hits.push(tower.type));
    run(game, 0.5);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
    expect(hits[0]).toBe('haiku');
  });

  test('Gegner ohne Türme laufen durch, bis Game Over', async () => {
    const game = new Game(MAPS.demo, { waveProvider: bugs(25) });
    await game.startWave();
    run(game, 60);
    expect(game.lives).toBe(0);
    expect(game.phase).toBe('over');
  });

  test('Türme töten Gegner, geben Credits, Welle endet', async () => {
    const game = new Game(MAPS.demo, { waveProvider: bugs(3) });
    game.addTowerType('nuke', NUKE);
    game.placeTower('nuke', 5, 3);
    await game.startWave();
    run(game, 30);
    expect([game.lives, game.credits, game.phase]).toEqual([20, 156, 'build']); // 3× (8 GB + Gesicht) = 6 Credits
  });

  test('Platzen: Rack zerfällt Stufe für Stufe bis zum nackten Gesicht', async () => {
    const game = new Game(MAPS.demo, { waveProvider: bugs(1, 'rack') });
    game.addTowerType('nuke', NUKE);
    game.placeTower('nuke', 5, 3);
    const killed: string[] = [];
    game.events.on('enemyKilled', (e) => killed.push(e.type));
    await game.startWave();
    run(game, 30);
    expect(killed.sort()).toEqual(['altman', 'altman', 'rack', 'ram16', 'ram16', 'ram64', 'ram64', 'ram8', 'ram8']);
    expect([game.lives, game.phase]).toEqual([20, 'build']);
  });

  test('Rechenzentrum schießt nicht und zahlt Credits pro überstandener Welle', async () => {
    const game = new Game(MAPS.demo, { waveProvider: bugs(1) });
    game.addTowerType('nuke', NUKE);
    game.placeTower('nuke', 5, 3);
    expect(game.placeTower('datacenter', 0, 0)).not.toBeNull(); // weit weg vom Pfad: Gebäude ohne Schaden dürfen überall hin
    const fired: string[] = [];
    game.events.on('towerFired', ({ tower }) => fired.push(tower.type));
    let income = 0;
    game.events.on('waveEnd', (e) => (income = e.income));
    await game.startWave();
    run(game, 30);
    expect(fired).not.toContain('datacenter');
    expect(income).toBe(30);
    expect(game.credits).toBe(150 - 120 + 2 + 30); // 8 GB + Gesicht
    expect([game.creditsEarned, game.creditsSpent]).toEqual([2 + 30, 120]); // Nuke kostet 0
  });

  test('Schwierigkeit skaliert Gegner-Leben', async () => {
    const game = new Game(MAPS.demo, { waveProvider: bugs(1, 'rack'), difficulty: 'hard' });
    await game.startWave();
    game.update(0.01);
    expect(game.enemies[0].hp).toBeCloseTo(14);
  });

  test('Claude-Werte werden begrenzt, fremde URLs verworfen', () => {
    const t = sanitizeTower({ name: 'OP', damage: 9999, range: -5, fireRate: 'viel', effect: 'rm -rf', cost: -1, model: 'https://evil.example/x.glb' });
    expect(t).toMatchObject({ damage: 500, range: 0.5, fireRate: 1, effect: 'none', cost: 0, model: undefined });
    expect(sanitizeTower({ model: 'assets/towers/opus.glb' }).model).toBe('assets/towers/opus.glb');
    expect(sanitizeTower({ model: 'assets/../secret.glb' }).model).toBeUndefined();
  });

  test('Fehlerhafter Provider -> Ersatzwelle', async () => {
    const game = new Game(MAPS.demo, { waveProvider: () => { throw new Error('API down'); } });
    expect(await game.startWave()).toBe(true);
    expect(game.spawnQueue.length).toBeGreaterThan(0);
  });

  test('Map mit festen Wellen und zwei Pfaden ist gewinnbar', async () => {
    const game = new Game(MAPS.twopaths);
    game.addTowerType('nuke', NUKE);
    game.placeTower('nuke', 2, 2);
    for (let w = 0; w < 3; w++) {
      await game.startWave();
      run(game, 40);
    }
    expect([game.phase, game.lives]).toEqual(['won', 10]);
  });
});
