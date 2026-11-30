import { DEFAULT_MAP } from '../shared/content';
import type { AppEvents, EventBus } from '../shared/events';
import { DEFAULT_DIFFICULTY, SKINS, START_CREDITS } from './data';
import * as S from './screens';
import './menu.css';

type MenuScreen = 'main' | 'karten' | 'shop' | 'erfolge' | 'einstellungen';
type Screen = MenuScreen | 'laden' | 'pause' | 'ende' | 'none';

const MENU_SCREENS: MenuScreen[] = ['main', 'karten', 'shop', 'erfolge', 'einstellungen'];

/**
 * Menü-Overlay über dem Three.js-Canvas.
 * Spricht mit dem Spiel nur über den EventBus (src/shared/events.ts).
 * Escape im Spiel öffnet die Pause; das Menü sendet dann game:pause / game:resume.
 */
export class Menu {
  private screen: Screen = 'none';
  private mapId = DEFAULT_MAP; // gleiche Karte wie die Vorschau im Hintergrund
  private tokens = START_CREDITS;
  private owned = new Set<string>(['haiku-dew']);
  private result = { won: false, wave: 0 };
  private load = { done: 0, total: 0, tip: Math.floor(Math.random() * 100) };
  private mapPhotos: Record<string, string> = {}; // Fotos der 3D-Karten für die Kartenwahl

  constructor(
    private root: HTMLElement,
    private bus: EventBus<AppEvents>,
  ) {
    root.addEventListener('click', (e) => this.onClick(e));
    window.addEventListener('keydown', (e) => this.onKey(e));
    // Während einer Partie (screen 'none') ignorieren: sonst öffnet Browser-Zurück ein Menü über dem laufenden Spiel
    window.addEventListener('hashchange', () => this.screen !== 'none' && this.fromHash());
    bus.on('game:over', (r) => {
      this.result = r;
      this.show('ende');
    });
  }

  /** Startet im Screen aus der URL (#/karten usw.), sonst Hauptmenü. */
  fromHash(): void {
    const name = location.hash.replace(/^#\/?/, '') as MenuScreen;
    if (this.screen === 'laden' || this.screen === 'pause' || this.screen === 'ende') return;
    if (MENU_SCREENS.includes(name)) this.show(name);
    else if (name === ('' as MenuScreen) || this.screen !== 'none') this.show('main');
  }

  private show(screen: Screen): void {
    this.screen = screen;
    this.root.dataset.screen = screen;
    this.root.innerHTML = this.render();
    if (MENU_SCREENS.includes(screen as MenuScreen)) {
      const hash = screen === 'main' ? '#/' : `#/${screen}`;
      if (location.hash !== hash) history.replaceState(null, '', hash);
    } else if (screen === 'none') {
      history.replaceState(null, '', '#/spiel');
    }
    this.root.querySelector<HTMLElement>('[data-autofocus], .play, .back')?.focus({ preventScroll: true });
  }

  private render(): string {
    switch (this.screen) {
      case 'main': return S.mainScreen();
      case 'karten': return S.mapScreen(this.mapId, this.mapPhotos);
      case 'shop': return S.shopScreen(this.tokens, this.owned);
      case 'erfolge': return S.achievementScreen();
      case 'einstellungen': return S.settingsScreen();
      case 'laden': return S.loadingScreen(this.load.done, this.load.total, this.load.tip);
      case 'pause': return S.pauseScreen();
      case 'ende': return S.endScreen(this.result.won, this.result.wave);
      case 'none': return '';
    }
  }

  private onClick(e: MouseEvent): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const [action, arg] = btn.dataset.action!.split(':') as [string, string | undefined];

    switch (action) {
      case 'nav':
        this.show(arg as MenuScreen);
        break;
      case 'map':
        this.mapId = arg!;
        this.bus.emit('menu:preview', { mapId: this.mapId }); // Hintergrund zeigt die gewählte Karte
        this.rerenderKeepFocus(`[data-action="map:${CSS.escape(arg!)}"]`);
        break;
      case 'start':
      case 'restart': // menu:start beendet eine laufende Partie selbst
        this.show('none');
        this.bus.emit('menu:start', { mapId: this.mapId, difficulty: DEFAULT_DIFFICULTY });
        break;
      case 'resume':
        this.resume();
        break;
      case 'quit':
        this.bus.emit('menu:quit');
        this.show('main');
        break;
      case 'buy':
        this.buy(arg!);
        break;
      case 'locked':
        this.wiggle(btn);
        break;
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (this.screen === 'none') {
      this.show('pause');
      this.bus.emit('game:pause');
    } else if (this.screen === 'pause') {
      this.resume();
    } else if (MENU_SCREENS.includes(this.screen as MenuScreen) && this.screen !== 'main') {
      this.show('main');
    }
  }

  /** Ladebildschirm zeigen bzw. Fortschritt aktualisieren. */
  loading(done: number, total: number): void {
    this.load.done = done;
    this.load.total = total;
    if (this.screen !== 'laden') return this.show('laden');
    // Nur Fortschritt aktualisieren, nicht neu zeichnen: sonst startet die Logo-Drehung bei jedem Schritt neu
    const pct = total ? Math.round((done / total) * 100) : 0;
    const lit = Math.round((pct / 100) * S.RAM_CHIPS);
    this.root.querySelector('.load-ram')?.setAttribute('aria-valuenow', String(pct));
    this.root.querySelectorAll('.load-ram i').forEach((chip, i) => chip.classList.toggle('on', i < lit));
    const text = this.root.querySelector('.load-text');
    if (text) text.textContent = total ? `Loading 3D models · ${done} of ${total}` : 'Starting …';
  }

  /** Fotos der echten 3D-Karten; ersetzen in der Kartenwahl die Weg-Skizzen. */
  setMapPhotos(photos: Record<string, string>): void {
    this.mapPhotos = photos;
    if (this.screen === 'karten') this.root.innerHTML = this.render();
  }

  /** Nach dem Laden in den Screen aus der URL (sonst Hauptmenü). */
  ready(): void {
    this.screen = 'none';
    this.fromHash();
    if (this.screen === 'none') this.show('main');
  }

  private resume(): void {
    this.show('none');
    this.bus.emit('game:resume');
  }

  private rerenderKeepFocus(selector: string): void {
    this.root.innerHTML = this.render();
    this.root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }

  private buy(id: string): void {
    const skin = SKINS.find((s) => s.id === id);
    if (!skin || this.owned.has(id) || skin.price > this.tokens) return;
    this.tokens -= skin.price;
    this.owned.add(id);
    this.rerenderKeepFocus(`[data-action="buy:${id}"]`);
    const card = this.root.querySelector(`[data-action="buy:${id}"]`)?.closest('.skin');
    card?.classList.add('just-bought');
  }

  private wiggle(btn: HTMLElement): void {
    btn.classList.remove('is-wiggling');
    void btn.offsetWidth; // Animation neu starten
    btn.classList.add('is-wiggling');
  }
}
