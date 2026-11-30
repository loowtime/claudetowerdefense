import { MAPS } from '../shared/content';
import type { MapDef } from '../shared/types';
import { ACHIEVEMENTS, MODEL_NAMES, SKINS } from './data';

/* Templates: statischer Text aus data.ts. Map-Daten kommen aus JSON-Dateien und werden escaped. */
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const sparkle = (cls = 'spark') =>
  `<svg class="${cls}" viewBox="-12 -12 24 24" aria-hidden="true">${[0, 45, 90, 135]
    .map((r) => `<rect x="-1.4" y="-11" width="2.8" height="22" rx="1.4" transform="rotate(${r})"/>`)
    .join('')}</svg>`;

const lock = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none"/></svg>`;

const back = `<button class="back" data-action="nav:main"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none"/></svg>Hauptmenü</button>`;

const panel = (title: string, body: string, aside = '') => `
  <section class="panel" aria-labelledby="panel-title">
    <header class="panel-head">
      ${back}
      <h2 id="panel-title">${title}</h2>
      ${aside}
    </header>
    ${body}
  </section>`;

export function mainScreen(): string {
  const item = (action: string, label: string) =>
    `<li><button class="item" data-action="${action}">${label}</button></li>`;
  const locked = (label: string) =>
    `<li><button class="item locked" data-action="locked" aria-disabled="true">${label}${lock}<span class="badge">Bald</span></button></li>`;
  return `
  <div class="main">
    <h1 class="title"><span class="t1">Claude</span><span class="t2">Tower Defense</span></h1>
    <p class="lede">Stell Haiku, Sonnet, Opus und Fable auf und lass jeden RAM-Ballon platzen, bevor er durchkommt.</p>
    <nav aria-label="Hauptmenü">
      <button class="play" data-action="nav:karten">${sparkle()}Spielen</button>
      <ul class="items">
        ${item('nav:shop', 'Model-Shop')}
        ${item('nav:erfolge', 'Erfolge')}
        ${item('nav:einstellungen', 'Einstellungen')}
        ${locked('Multiplayer')}
        ${locked('Agent-Labor')}
      </ul>
    </nav>
    <p class="version">Version 0.1</p>
  </div>`;
}

/** Vorschau direkt aus den Wegpunkten der Map-JSON (1 Tile = 1 SVG-Einheit). */
function mapPreview(m: MapDef): string {
  const lines = m.paths
    .map((p) => `<polyline points="${p.map(([c, r]) => `${c + 0.5},${r + 0.5}`).join(' ')}"/>`)
    .join('');
  const blocked = (m.blocked ?? []).map(([c, r]) => `<rect x="${c}" y="${r}" width="1" height="1"/>`).join('');
  return `<svg class="map-preview" viewBox="0 0 ${m.cols} ${m.rows}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${blocked}${lines}</svg>`;
}

/** photos: echte Fotos der 3D-Karten (aus src/main.ts); fehlt eines, bleibt die Weg-Skizze. */
export function mapScreen(mapId: string, photos: Record<string, string> = {}): string {
  const maps = Object.entries(MAPS)
    .map(([id, m]) => {
      const facts = [
        `${m.cols} × ${m.rows} Felder`,
        m.paths.length === 1 ? '1 Weg' : `${m.paths.length} Wege`,
        `${m.lives ?? 20} Leben`,
      ].join(', ');
      return `
    <button class="map${id === mapId ? ' is-selected' : ''}" data-action="map:${esc(id)}" aria-pressed="${id === mapId}">
      ${photos[id] ? `<img class="map-preview map-photo" src="${photos[id]}" alt="">` : mapPreview(m)}
      <span class="map-name">${esc(m.name)}</span>
      <span class="map-text">${facts}</span>
    </button>`;
    })
    .join('');
  return panel(
    'Karte wählen',
    `<div class="maps">${maps}</div>
     <div class="panel-foot"><button class="play" data-action="start">${sparkle()}Spiel starten</button></div>`,
  );
}

export function shopScreen(tokens: number, owned: Set<string>): string {
  const groups = (['fable', 'opus', 'sonnet', 'haiku'] as const)
    .map((model) => {
      const skins = SKINS.filter((s) => s.model === model)
        .map((s) => {
          const has = owned.has(s.id);
          const poor = !has && s.price > tokens;
          const label = has ? 'Gekauft' : poor ? 'Zu wenig Credits' : `Kaufen für ${s.price.toLocaleString('de-DE')}`;
          return `
          <div class="skin${has ? ' is-owned' : ''}" style="--a:${s.colors[0]};--b:${s.colors[1]}">
            <div class="skin-preview">${sparkle()}</div>
            <span class="skin-name">${s.name}</span>
            <button class="buy" data-action="buy:${s.id}" ${has || poor ? 'disabled' : ''}>${label}</button>
          </div>`;
        })
        .join('');
      return `<div class="skin-group"><h3 class="sub">${MODEL_NAMES[model]}</h3><div class="skins">${skins}</div></div>`;
    })
    .join('');
  return panel(
    'Model-Shop',
    `<div class="shop">${groups}</div>`,
    `<p class="tokens" aria-live="polite">${sparkle()}<span>${tokens.toLocaleString('de-DE')} Credits</span></p>`,
  );
}

export function achievementScreen(): string {
  const done = ACHIEVEMENTS.filter((a) => a.progress >= 1).length;
  const cards = ACHIEVEMENTS.map((a) => {
    const unlocked = a.progress >= 1;
    return `
    <li class="ach${unlocked ? ' is-unlocked' : ''}">
      <span class="ach-icon">${unlocked ? sparkle() : lock}</span>
      <span class="ach-name">${a.name}</span>
      <span class="ach-text">${a.text}</span>
      ${unlocked ? '' : `<span class="bar" role="progressbar" aria-valuenow="${Math.round(a.progress * 100)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${a.progress * 100}%"></span></span>`}
    </li>`;
  }).join('');
  return panel(
    'Erfolge',
    `<ul class="achs">${cards}</ul>`,
    `<p class="count">${done} von ${ACHIEVEMENTS.length} freigeschaltet</p>`,
  );
}

export function settingsScreen(): string {
  const range = (id: string, label: string, value: number) => `
    <label class="row" for="${id}"><span>${label}</span>
      <input type="range" id="${id}" min="0" max="100" value="${value}" />
    </label>`;
  const toggle = (id: string, label: string, on: boolean) => `
    <label class="row" for="${id}"><span>${label}</span>
      <input type="checkbox" role="switch" class="switch" id="${id}" ${on ? 'checked' : ''} />
    </label>`;
  return panel(
    'Einstellungen',
    `<div class="settings">
      ${range('music', 'Musik', 70)}
      ${range('sfx', 'Effekte', 85)}
      <div class="row"><span id="quality-label">Grafikqualität</span>
        <div class="seg" role="radiogroup" aria-labelledby="quality-label">
          ${['Niedrig', 'Mittel', 'Hoch']
            .map((q, i) => `<label><input type="radio" name="quality" ${i === 2 ? 'checked' : ''}/><span>${q}</span></label>`)
            .join('')}
        </div>
      </div>
      ${toggle('shadows', 'Schatten', true)}
      ${toggle('fps', 'FPS anzeigen', false)}
      <label class="row" for="lang"><span>Sprache</span>
        <select id="lang"><option>Deutsch</option><option>English</option></select>
      </label>
    </div>`,
  );
}

const TIPS = [
  'Rechenzentren schießen nicht, zahlen aber nach jeder Welle 30 Credits.',
  'Platzt ein Server-Rack, kommen zwei 64-GB-Ballons heraus.',
  'Fable feuert am schnellsten, kostet aber 400 Credits.',
  'Opus macht Flächenschaden, ideal gegen dichte Wellen.',
  'Mit der Leertaste startest du die nächste Welle.',
];

export const RAM_CHIPS = 8;

export function loadingScreen(done: number, total: number, tip: number): string {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const lit = Math.round((pct / 100) * RAM_CHIPS);
  // 3D-Sternchen: gleiche Form mehrfach hintereinander gestapelt (translateZ), dreht sich als Ganzes
  const layers = Array.from({ length: 7 }, (_, i) => `<span style="--z:${i}">${sparkle()}</span>`).join('');
  const chips = Array.from({ length: RAM_CHIPS }, (_, i) => `<i${i < lit ? ' class="on"' : ''}></i>`).join('');
  return `
  <div class="loading">
    <div class="load-logo" aria-hidden="true"><div class="load-logo-spin">${layers}</div></div>
    <h1 class="title"><span class="t1">Claude</span><span class="t2">Tower Defense</span></h1>
    <div class="load-ram" role="progressbar" aria-label="Modelle laden" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">${chips}</div>
    <p class="load-text">${total ? `Lade 3D-Modelle · ${done} von ${total}` : 'Starte …'}</p>
    <p class="load-tip"><b>Tipp</b> ${TIPS[tip % TIPS.length]}</p>
  </div>`;
}

export function pauseScreen(): string {
  return `
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
    <h2 id="dialog-title">Pausiert</h2>
    <button class="play" data-action="resume">${sparkle()}Fortsetzen</button>
    <button class="item" data-action="restart">Neu starten</button>
    <button class="item" data-action="quit">Zum Hauptmenü</button>
  </div>`;
}

export function endScreen(won: boolean, wave: number): string {
  return `
  <div class="dialog ${won ? 'is-won' : 'is-lost'}" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
    ${sparkle('end-spark')}
    <h2 id="dialog-title">${won ? 'Alle Wellen abgewehrt' : 'Das Kontextfenster ist übergelaufen'}</h2>
    <p class="wave">${won ? `Gewonnen nach Welle ${wave}` : `Bis Welle ${wave} durchgehalten`}</p>
    <button class="play" data-action="restart">${sparkle()}Nochmal spielen</button>
    <button class="item" data-action="quit">Zum Hauptmenü</button>
  </div>`;
}
