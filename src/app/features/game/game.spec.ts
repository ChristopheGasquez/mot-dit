import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../public/i18n/fr.json';
import { CurrentGame, GameStatus, LetterState } from '../../core/models/motdit.model';
import { GameService } from '../../core/services/game.service';
import { Game } from './game';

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

describe('Game', () => {
  const game = signal<CurrentGame | null>(GAME);
  const service = {
    game,
    evaluations: signal<LetterState[][]>([]),
    status: signal<GameStatus | null>('playing'),
    typeLetter: vi.fn(),
    deleteLetter: vi.fn(),
    submit: vi.fn(),
  };

  beforeEach(() => {
    game.set(GAME);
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
      providers: [provideRouter([]), { provide: GameService, useValue: service }],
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

  it('lays out the keyboard by the word language', () => {
    expect(render().querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier AZERTY');

    game.set({ ...GAME, lang: 'en' });
    expect(render().querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier QWERTY');
  });

  it('plays the keys of the virtual keyboard', () => {
    const page = render();

    key(page, 'A').click();
    key(page, 'Effacer').click();
    key(page, 'Entrée').click();

    expect(service.typeLetter).toHaveBeenCalledWith('A');
    expect(service.deleteLetter).toHaveBeenCalled();
    expect(service.submit).toHaveBeenCalled();
  });

  it('shows nothing without a game', () => {
    game.set(null);

    expect(render().children).toHaveLength(0);
  });
});
