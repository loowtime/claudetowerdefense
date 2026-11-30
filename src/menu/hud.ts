import type { AppEvents, EventBus, GameState } from '../shared/events';
import './hud.css';

/*
 * Spiel-HUD über dem Canvas: oben große Zahlen in den Ecken (Leben, Credits | Welle),
 * unten ein Turm-Dock mit Hotkeys, der Tempo-Knopf (1× / 2×, Taste F) und der Welle-Button.
 * Bekommt alles per game:state und meldet Klicks als menu:selectTower / menu:startWave.
 * Der DOM wird einmal pro Partie gebaut, danach werden nur Texte und Klassen gesetzt.
 */

const sparkle = `<svg class="spark" viewBox="-12 -12 24 24" aria-hidden="true">${[0, 45, 90, 135]
  .map((r) => `<rect x="-1.4" y="-11" width="2.8" height="22" rx="1.4" transform="rotate(${r})"/>`)
  .join('')}</svg>`;
const heart = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>`;
const server = `<svg class="ico line" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M8 7h.01M8 17h.01"/></svg>`;

/** Farbe pro Turm (Modellfarben aus CLAUDE.md); unbekannte Map-Türme bekommen Papierweiß. */
const towerColor = (id: string) =>
  ['haiku', 'sonnet', 'opus', 'fable', 'datacenter'].includes(id) ? `var(--t-${id})` : 'var(--paper)';
const SHORT: Record<string, string> = { datacenter: 'Rechenz.' };
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const TAUNT_MS = 7000;
const SPEEDS = [1, 2]; // Tempo-Stufen, der Knopf schaltet reihum
const fastForward = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5v11l8-5.5zM12 6.5v11l8-5.5z"/></svg>`;

export class Hud {
  private towersKey = '';
  private icons: Record<string, string> = {}; // gerenderte 3D-Bilder pro Turm-ID (src/menu/icons.ts)
  private last: GameState | null = null;
  private tauntTimer = 0;
  private speed = 1;
  private el!: {
    waveLabel: HTMLElement; lives: HTMLElement; credits: HTMLElement; wave: HTMLElement; waves: HTMLElement; left: HTMLElement;
    taunt: HTMLElement; tauntText: HTMLElement; speed: HTMLButtonElement; speedText: HTMLElement; go: HTMLButtonElement; goText: HTMLElement; cards: HTMLButtonElement[];
  };

  constructor(
    private root: HTMLElement,
    private bus: EventBus<AppEvents>,
  ) {
    root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) return;
      if (btn.dataset.tower) bus.emit('menu:selectTower', { id: btn.dataset.tower });
      else if (btn.dataset.action === 'wave') bus.emit('menu:startWave');
      else if (btn.dataset.action === 'speed') this.toggleSpeed();
      btn.blur(); // Leertaste soll danach nicht den Button erneut auslösen
    });
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyF' && !this.root.hidden && !e.repeat && !e.metaKey && !e.ctrlKey) this.toggleSpeed();
    });
    bus.on('game:state', (s) => this.update(s));
    bus.on('game:waveStart', ({ taunt }) => this.showTaunt(taunt));
    bus.on('menu:start', () => this.hide());
    bus.on('menu:quit', () => this.hide());
  }

  /** Bilder der echten Turm-Modelle; ersetzen ab dem nächsten Spielstand die Sternchen-Icons. */
  setIcons(icons: Record<string, string>) {
    this.icons = icons;
    this.towersKey = ''; // erzwingt Neubau der Karten
    if (this.last && !this.root.hidden) this.update(this.last); // game:state kommt nur bei Änderungen
  }

  private toggleSpeed() {
    this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
    this.bus.emit('menu:speed', { speed: this.speed });
    this.showSpeed();
  }

  private showSpeed() {
    if (!this.el) return;
    this.el.speedText.textContent = `${this.speed}×`;
    this.el.speed.classList.toggle('is-fast', this.speed > 1);
    this.el.speed.setAttribute('aria-pressed', String(this.speed > 1));
  }

  private hide() {
    this.root.hidden = true;
    this.speed = 1; // neue Partie startet im Normaltempo (die Session auch)
    this.last = null;
    this.towersKey = '';
    clearTimeout(this.tauntTimer);
  }

  private build(s: GameState) {
    const cards = s.towers
      .map(
        (t, i) => `
      <button class="hud-card" data-tower="${esc(t.id)}" style="--c:${towerColor(t.id)}" aria-pressed="false">
        ${i < 9 ? `<span class="hud-key">${i + 1}</span>` : ''}
        <span class="hud-icon${this.icons[t.id] ? ' has-model' : ''}">${
          this.icons[t.id] ? `<img src="${this.icons[t.id]}" alt="">` : t.id === 'datacenter' ? server : sparkle
        }</span>
        <span class="hud-name">${esc(SHORT[t.id] ?? t.name)}</span>
        <span class="hud-cost">${sparkle}${t.cost}</span>
      </button>`,
      )
      .join('');
    this.root.innerHTML = `
      <div class="hud-tl" aria-label="Spielstand">
        <span class="hud-big hud-lives" title="Leben">${heart}<span data-el="lives"></span></span>
        <span class="hud-big hud-credits" title="API-Credits">${sparkle}<span data-el="credits"></span></span>
      </div>
      <div class="hud-tr">
        <span class="hud-label" data-el="waveLabel">Welle</span>
        <span class="hud-big"><span data-el="wave"></span><span class="hud-of" data-el="waves"></span></span>
        <span class="hud-left" data-el="left"></span>
      </div>
      <div class="hud-taunt" data-el="taunt" hidden><span class="hud-avatar">${sparkle}</span><span data-el="tauntText"></span></div>
      <div class="hud-bar">
        <nav class="hud-dock" aria-label="Türme">${cards}</nav>
        <button class="hud-speed" data-action="speed" data-el="speed" title="Tempo umschalten (F)" aria-pressed="false">${fastForward}<span data-el="speedText"></span></button>
        <button class="hud-go" data-action="wave" data-el="go">${sparkle}<span data-el="goText"></span></button>
      </div>`;
    const q = (n: string) => this.root.querySelector<HTMLElement>(`[data-el="${n}"]`)!;
    this.el = {
      waveLabel: q('waveLabel'), lives: q('lives'), credits: q('credits'), wave: q('wave'), waves: q('waves'), left: q('left'),
      taunt: q('taunt'), tauntText: q('tauntText'), speed: q('speed') as HTMLButtonElement, speedText: q('speedText'), go: q('go') as HTMLButtonElement, goText: q('goText'),
      cards: [...this.root.querySelectorAll<HTMLButtonElement>('.hud-card')],
    };
    this.showSpeed();
  }

  private update(s: GameState) {
    this.last = s;
    const key = s.towers.map((t) => `${t.id}:${t.cost}`).join();
    if (key !== this.towersKey) {
      this.towersKey = key;
      this.build(s);
    }
    this.root.hidden = false;
    const e = this.el;
    e.lives.textContent = String(s.lives);
    e.credits.textContent = String(s.credits);
    const build = s.phase === 'build';
    // Vor einer Welle die kommende zeigen (sonst stünde am Anfang „Welle 0“)
    e.waveLabel.textContent = build ? 'Nächste Welle' : 'Welle';
    e.wave.textContent = String(build ? s.wave + 1 : s.wave);
    e.waves.textContent = s.waves ? ` / ${s.waves}` : '';
    e.left.textContent = s.phase === 'wave' ? `${s.enemiesLeft} Ballons übrig` : '';
    e.cards.forEach((card, i) => {
      const t = s.towers[i];
      const sel = t.id === s.selected;
      card.classList.toggle('is-selected', sel);
      card.setAttribute('aria-pressed', String(sel));
      card.classList.toggle('is-poor', t.cost > s.credits);
      card.title = `${t.name}: ${t.cost} Credits${t.cost > s.credits ? ' (zu wenig Credits)' : ''}`;
    });
    e.go.disabled = !build;
    e.go.classList.toggle('is-busy', !build);
    e.goText.textContent = build
      ? `Welle ${s.wave + 1}`
      : s.phase === 'loading' ? 'Claude plant …' : s.phase === 'wave' ? 'Welle läuft' : 'Vorbei';
    if (s.phase === 'over' || s.phase === 'won') e.taunt.hidden = true;
  }

  private showTaunt(taunt: string) {
    if (!this.el || !taunt) return;
    this.el.tauntText.textContent = `„${taunt}“`;
    this.el.taunt.hidden = false;
    clearTimeout(this.tauntTimer);
    this.tauntTimer = window.setTimeout(() => (this.el.taunt.hidden = true), TAUNT_MS);
  }
}
