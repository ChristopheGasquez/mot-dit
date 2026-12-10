import { Dialog } from '@angular/cdk/dialog';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import fr from '../../../../public/i18n/fr.json';
import { CurrentGame, FinishedGame, GameStatus, LetterState } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { HapticsService } from '../../core/services/haptics.service';
import { SettingsService } from '../../core/services/settings.service';
import { SoundService } from '../../core/services/sound.service';
import { ToastService } from '../../core/services/toast.service';
import { PlayerMenu } from '../player-menu/player-menu';
import { UpdateService } from '../../core/services/update.service';
import { Game } from './game';
import { SyncService } from '../../core/services/sync.service';

const GAME: CurrentGame = {
  id: 'g1',
  lang: 'fr',
  wordLength: 6,
  word: 'JARDIN',
  firstLetterGiven: true,
  guesses: [],
  input: 'J',
  elapsedMs: 0,
};

@Component({ template: '' })
class SomeDialog {}

function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  document.dispatchEvent(event);
  return event;
}

describe('Game', () => {
  const game = signal<CurrentGame | null>(GAME);
  const show = vi.fn();
  const ask = vi.fn();
  const play = vi.fn();
  const reconnectNeeded = signal(false);
  const updateAvailable = signal(false);
  const vibrate = vi.fn();
  const service = {
    game,
    evaluations: signal<LetterState[][]>([]),
    status: signal<GameStatus | null>('playing'),
    revealing: signal(false),
    finished: signal<FinishedGame | null>(null),
    revealed: signal(0),
    keyboard: signal(new Map<string, LetterState>([['J', 'correct']])),
    typeLetter: vi.fn(),
    deleteLetter: vi.fn(),
    submit: vi.fn(),
    abandon: vi.fn(),
    elapsedMs: vi.fn(() => 0),
    resume: vi.fn(),
    pause: vi.fn(),
  };

  beforeEach(() => {
    // Not implemented by jsdom, called by the grid
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
    game.set(GAME);
    service.revealing.set(false);
    service.revealed.set(0);
    reconnectNeeded.set(false);
    updateAvailable.set(false);
    service.evaluations.set([]);
    service.finished.set(null);
    service.status.set('playing');
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [
        Game,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: UpdateService, useValue: { available: updateAvailable, reload: vi.fn() } },
        provideRouter([]),
        { provide: GameService, useValue: service },
        { provide: ToastService, useValue: { message: signal(null), show } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: SoundService, useValue: { play } },
        { provide: HapticsService, useValue: { vibrate } },
        { provide: SyncService, useValue: { pending: signal(0) } },
        {
          provide: AuthService,
          useValue: {
            session: signal({ profile: 'guest' }),
            signedIn: signal(false),
            reconnectNeeded,
          },
        },
        { provide: ConnectivityService, useValue: { online: signal(true) } },
      ],
    });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(Game);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function key(page: HTMLElement, name: string): HTMLButtonElement {
    return [...page.querySelectorAll<HTMLButtonElement>('.keyboard__key')].find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === name,
    ) as HTMLButtonElement;
  }

  it('shows the language and length of the word, and the way back home', () => {
    const page = render();

    const tag = page.querySelector('.game__tag');
    expect(tag?.textContent?.trim()).toBe('FR · 6');
    expect(tag?.getAttribute('aria-label')).toBe('Français, 6 lettres');
    expect(page.querySelector('.game__back')?.getAttribute('href')).toBe('/');
    expect(page.querySelector('.game__back')?.getAttribute('aria-label')).toBe(
      "Retour à l'accueil",
    );
  });

  it('shows the grid of the game', () => {
    const page = render();

    expect(page.querySelectorAll('.grid__row')).toHaveLength(6);
    expect(page.querySelector('.grid__tile')?.textContent?.trim()).toBe('J');
  });

  it('lays out the keyboard by the word language (CA-105)', () => {
    expect(render().querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier AZERTY');

    game.set({ ...GAME, lang: 'en' });
    expect(render().querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier QWERTY');
  });

  describe('sounds and vibrations', () => {
    it('sounds each tile as it turns over, a short vibration for a found letter (CA-102)', () => {
      const fixture = TestBed.createComponent(Game);
      fixture.detectChanges();
      game.set({ ...GAME, guesses: ['JAUNES'] });
      service.evaluations.set([['correct', 'present', 'absent', 'absent', 'absent', 'absent']]);
      service.revealing.set(true);

      for (let tile = 1; tile <= 3; tile++) {
        service.revealed.set(tile);
        fixture.detectChanges();
      }
      service.revealing.set(false);
      fixture.detectChanges();

      expect(play.mock.calls).toEqual([['correct'], ['present'], ['absent']]);
      expect(vibrate.mock.calls).toEqual([[30], [30]]);
    });

    it('plays nothing outside a reveal', () => {
      service.revealed.set(6);
      service.evaluations.set([['correct', 'correct', 'correct', 'correct', 'correct', 'correct']]);

      render();

      expect(play).not.toHaveBeenCalled();
    });

    it('sounds a refused guess, with a double vibration', () => {
      service.submit.mockReturnValueOnce('unknownWord');
      const page = render();

      key(page, 'Valider le mot').click();

      expect(play).toHaveBeenCalledWith('refused');
      expect(vibrate).toHaveBeenCalledWith([30, 60, 30]);
    });
  });

  it('shows the banner of an expired session above the grid (CA-80)', () => {
    reconnectNeeded.set(true);

    const banner = render().querySelector('app-session-banner');

    expect(banner?.textContent).toContain('Votre session a expiré.');
    expect(banner?.nextElementSibling?.nextElementSibling?.classList).toContain('game__board');
  });

  it('offers a new version above the grid, the game going on (CA-125)', () => {
    updateAvailable.set(true);

    const banner = render().querySelector('app-update-banner');

    expect(banner?.textContent).toContain('Nouvelle version disponible');
    expect(banner?.nextElementSibling?.classList).toContain('game__board');
    expect(service.pause).not.toHaveBeenCalled();
  });

  it('turns the sound off from the header, as the setting (CA-101)', () => {
    const fixture = TestBed.createComponent(Game);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.game__sound') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Couper le son');

    button.click();
    fixture.detectChanges();

    expect(TestBed.inject(SettingsService).prefs().sound).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('Activer le son');
  });

  it('keeps the layout chosen in the settings (CA-106)', () => {
    TestBed.inject(SettingsService).update({ keyboard: 'qwerty' });

    expect(render().querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier QWERTY');
  });

  it('plays the keys of the virtual keyboard', () => {
    const page = render();

    key(page, 'A').click();
    key(page, 'Effacer').click();
    key(page, 'Valider le mot').click();

    expect(service.typeLetter).toHaveBeenCalledWith('A');
    expect(service.deleteLetter).toHaveBeenCalled();
    expect(service.submit).toHaveBeenCalled();
  });

  it('shows nothing without a game', () => {
    game.set(null);

    expect(render().children).toHaveLength(0);
  });

  it('plays the letters, Backspace and Enter of the physical keyboard (CA-16)', () => {
    render();

    press('a');
    press('Backspace');
    const enter = press('Enter');

    expect(service.typeLetter).toHaveBeenCalledWith('A');
    expect(service.deleteLetter).toHaveBeenCalled();
    expect(service.submit).toHaveBeenCalled();
    expect(enter.defaultPrevented).toBe(true);
  });

  it('types a capital letter with Shift', () => {
    render();

    press('A', { shiftKey: true });

    expect(service.typeLetter).toHaveBeenCalledWith('A');
  });

  it('ignores the keys combined with Ctrl, Cmd or Alt (CA-17)', () => {
    render();

    press('a', { ctrlKey: true });
    press('r', { metaKey: true });
    press('a', { altKey: true });
    press('Enter', { ctrlKey: true });

    expect(service.typeLetter).not.toHaveBeenCalled();
    expect(service.submit).not.toHaveBeenCalled();
  });

  it('ignores the other keys (CA-17)', () => {
    render();

    ['1', 'é', 'Dead', 'Shift', 'F5', ' '].forEach((key) => press(key));

    expect(service.typeLetter).not.toHaveBeenCalled();
    expect(service.deleteLetter).not.toHaveBeenCalled();
    expect(service.submit).not.toHaveBeenCalled();
  });

  it('ignores the physical keyboard while a window is open (CA-18)', () => {
    render();
    const dialog = TestBed.inject(Dialog).open(SomeDialog);

    press('a');
    press('Enter');
    expect(service.typeLetter).not.toHaveBeenCalled();
    expect(service.submit).not.toHaveBeenCalled();

    dialog.close();
    press('a');
    expect(service.typeLetter).toHaveBeenCalledWith('A');
  });

  it('keeps Enter on a focused link for keyboard navigation', () => {
    const page = render();
    const back = page.querySelector<HTMLElement>('.game__back');

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    back?.dispatchEvent(enter);

    expect(service.submit).not.toHaveBeenCalled();
    expect(enter.defaultPrevented).toBe(false);
  });

  it('leaves the focused button once a letter is typed or deleted: Enter then plays the row', () => {
    const page = render();
    const back = page.querySelector<HTMLElement>('.game__back');

    for (const key of ['a', 'Backspace']) {
      back?.focus();
      back?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      expect(document.activeElement, key).not.toBe(back);
    }

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    document.activeElement?.dispatchEvent(enter);

    expect(service.submit).toHaveBeenCalled();
  });

  it('keeps the focus where it is when a virtual key is pressed', () => {
    const page = render();
    const key = page.querySelector('.keyboard__key') as HTMLButtonElement;

    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    key.dispatchEvent(mousedown);

    expect(mousedown.defaultPrevented).toBe(true);
  });

  it('colors the keys played', () => {
    const page = render();

    expect(key(page, 'J').dataset['state']).toBe('correct');
  });

  it('tells a refused guess and shakes the current row (CA-10 to CA-12)', () => {
    service.submit.mockReturnValueOnce('unknownWord');
    const fixture = TestBed.createComponent(Game);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    key(page, 'Valider le mot').click();
    fixture.detectChanges();

    expect(show).toHaveBeenCalledWith('game.messages.unknownWord');
    expect(page.querySelectorAll('.grid__row')[0].classList).toContain('grid__row--shake');

    page.querySelectorAll('.grid__row')[0].dispatchEvent(new Event('animationend'));
    fixture.detectChanges();
    expect(page.querySelector('.grid__row--shake')).toBeNull();
  });

  it('tells nothing when the guess is played', () => {
    service.submit.mockReturnValue(null);
    const page = render();

    key(page, 'Valider le mot').click();

    expect(show).not.toHaveBeenCalled();
    expect(page.querySelector('.grid__row--shake')).toBeNull();
  });

  describe('clock', () => {
    function setHidden(hidden: boolean): void {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }

    afterEach(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    });

    it('runs while the game shows (CA-40)', () => {
      const fixture = TestBed.createComponent(Game);
      fixture.detectChanges();
      expect(service.resume).toHaveBeenCalledOnce();
      expect(fixture.nativeElement.querySelector('.timer')?.textContent?.trim()).toBe('00:00');

      fixture.destroy();
      expect(service.pause).toHaveBeenCalledOnce();
    });

    it('stops while the page is hidden (CA-41)', () => {
      render();
      service.resume.mockClear();

      setHidden(true);
      expect(service.pause).toHaveBeenCalledOnce();

      setHidden(false);
      expect(service.resume).toHaveBeenCalledOnce();
    });

    it('stops when the page is left', () => {
      render();

      window.dispatchEvent(new Event('pagehide'));

      expect(service.pause).toHaveBeenCalledOnce();
    });
  });

  describe('end window', () => {
    const OVER = { id: 'g1', result: 'won' } as FinishedGame;

    it('opens once the last guess has turned over', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(Game);
      fixture.detectChanges();

      service.revealing.set(true);
      service.finished.set(OVER);
      fixture.detectChanges();
      expect(navigate).not.toHaveBeenCalled();

      service.revealing.set(false);
      fixture.detectChanges();
      expect(navigate).toHaveBeenCalledOnce();
      expect(navigate.mock.calls[0][0]).toEqual(['end']);
    });

    describe('sounds', () => {
      function finish(over: FinishedGame): void {
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        const fixture = TestBed.createComponent(Game);
        fixture.detectChanges();
        service.revealing.set(true);
        service.finished.set(over);
        fixture.detectChanges();
        expect(play).not.toHaveBeenCalled();
        service.revealing.set(false);
        fixture.detectChanges();
      }

      it('sounds a win as the window opens', () => {
        finish(OVER);

        expect(play).toHaveBeenCalledExactlyOnceWith('won');
      });

      it('sounds a loss as the window opens', () => {
        finish({ ...OVER, result: 'lost' });

        expect(play).toHaveBeenCalledExactlyOnceWith('lost');
      });

      it('plays nothing for an abandoned game', () => {
        finish({ ...OVER, result: 'abandoned' });

        expect(play).not.toHaveBeenCalled();
      });

      it('plays nothing for a game already over when the screen opens', () => {
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        service.finished.set(OVER);

        render();

        expect(play).not.toHaveBeenCalled();
      });
    });

    it('stays closed while the game goes on', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      render();

      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it('goes back home once the game has left with its account (CA-134)', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Game);
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();

    game.set(null);
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/']);
  });

  describe('abandon', () => {
    // From the player menu, tested on its own
    function abandonFromMenu(): void {
      const fixture = TestBed.createComponent(Game);
      fixture.detectChanges();
      fixture.debugElement.query(By.directive(PlayerMenu)).componentInstance.abandon.emit();
    }

    it('abandons once confirmed (CA-32)', () => {
      ask.mockReturnValue(of(true));

      abandonFromMenu();

      expect(ask).toHaveBeenCalledWith('confirm.abandon');
      expect(service.abandon).toHaveBeenCalled();
    });

    it('goes on with the game when the player keeps it (CA-33)', () => {
      ask.mockReturnValue(of(false));

      abandonFromMenu();

      expect(service.abandon).not.toHaveBeenCalled();
    });
  });
});
