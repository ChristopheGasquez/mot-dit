import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of } from 'rxjs';

import fr from '../../../../../public/i18n/fr.json';
import { FinishedGame } from '../../../core/models/motdit.model';
import { AccountTotals } from '../../../core/motdit/account-totals';
import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { GameService } from '../../../core/services/game.service';
import { LanguageService } from '../../../core/services/language.service';
import { EndOfGame } from './end-of-game';

const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';

const WON: FinishedGame = {
  id: 'g1',
  lang: 'fr',
  wordLength: 8,
  word: 'MONTAGNE',
  result: 'won',
  guesses: ['MAGASINS', 'MOUTARDE', 'MONTAGNE'],
  firstLetterGiven: true,
  durationSeconds: 161,
  score: 1089,
  scoreVersion: 1,
  fromGuest: true,
  playedAt: '2026-12-06T10:00:00.000Z',
};

describe('EndOfGame', () => {
  const finished = signal<FinishedGame | null>(WON);
  const signedIn = signal(false);
  const online = signal(true);
  const replay = vi.fn();
  const totals = signal<AccountTotals | null>(null);

  beforeEach(() => {
    finished.set(WON);
    signedIn.set(false);
    online.set(true);
    replay.mockReset();
    totals.set(null);
    TestBed.configureTestingModule({
      imports: [
        EndOfGame,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: GameService, useValue: { finished, replay, totals } },
        { provide: AuthService, useValue: { signedIn, loginUrl: LOGIN_URL } },
        { provide: ConnectivityService, useValue: { online } },
        { provide: LanguageService, useValue: { lang: signal('fr') } },
      ],
    });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(EndOfGame);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Each stat as "label value". */
  function stats(page: HTMLElement): string[] {
    return [...page.querySelectorAll('.end__stat')].map(
      (stat) =>
        `${stat.querySelector('dt')?.textContent?.trim()} ${stat.querySelector('dd')?.textContent?.trim()}`,
    );
  }

  describe('total and record', () => {
    it('shows the total of the account, and a record on the score (CA-47)', () => {
      signedIn.set(true);
      totals.set({ total: 21_089, record: true });

      const page = render();

      expect(page.querySelector('.end__total')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Total cumulé 21 089',
      );
      expect(page.querySelector('.end__stat--score .end__record')?.textContent?.trim()).toBe(
        'Record',
      );
    });

    it('shows the total alone without a record (CA-48)', () => {
      signedIn.set(true);
      totals.set({ total: 21_750, record: false });

      const page = render();

      expect(page.querySelector('.end__total strong')?.textContent?.replace(/\s/g, ' ')).toBe(
        '21 750',
      );
      expect(page.querySelector('.end__record')).toBeNull();
    });

    it('shows a record even before the total is known', () => {
      signedIn.set(true);
      totals.set({ total: null, record: true });

      const page = render();

      expect(page.querySelector('.end__total')).toBeNull();
      expect(page.querySelector('.end__stat--score .end__record')).not.toBeNull();
    });

    it('shows nothing when neither is known, nor for a guest (CA-46)', () => {
      expect(render().querySelector('.end__total')).toBeNull();

      totals.set({ total: null, record: false });
      expect(render().querySelector('.end__total')).toBeNull();
    });
  });

  it('shows a game won: tries, time and score (CA-30)', () => {
    const page = render();

    expect(page.querySelector('#end-of-game-title')?.textContent?.trim()).toBe('Bravo !');
    expect(page.querySelector('.end__word')?.textContent?.replace(/\s/g, '')).toBe('MONTAGNE');
    // Described by it when the window opens (CA-108)
    expect(page.querySelector('#end-of-game-word')?.getAttribute('aria-label')).toBe(
      'Le mot était MONTAGNE',
    );
    expect(stats(page)).toEqual(['essais 3/6', 'temps 02:41', 'score 1 089']);
  });

  it('shows a game lost: the word, the time and a score of 0 (CA-31)', () => {
    finished.set({ ...WON, result: 'lost', score: 0, guesses: Array(6).fill('MAGASINS') });

    const page = render();

    expect(page.querySelector('#end-of-game-title')?.textContent?.trim()).toBe('Perdu');
    expect(page.querySelector('.end__word')?.getAttribute('data-result')).toBe('lost');
    expect(stats(page)).toEqual(['temps 02:41', 'score 0']);
  });

  it('invites a guest to sign in to keep their scores (CA-46)', () => {
    const invite = render().querySelector('.end__invite');

    expect(invite?.textContent?.trim()).toBe('Connectez-vous pour sauvegarder vos scores');
    expect(invite?.getAttribute('href')).toBe(LOGIN_URL);
  });

  it('keeps the invitation as plain text offline', () => {
    online.set(false);

    const invite = render().querySelector('.end__invite');

    expect(invite?.tagName).toBe('P');
  });

  it('does not invite a signed-in player', () => {
    signedIn.set(true);

    expect(render().querySelector('.end__invite')).toBeNull();
  });

  it('replays, then shows the new game (CA-38)', () => {
    replay.mockReturnValue(of(undefined));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    (render().querySelector('.end__replay') as HTMLButtonElement).click();

    expect(replay).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/game']);
  });

  it('goes back home, or to the statistics', () => {
    const links = [...render().querySelectorAll('.end__secondary a')];

    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['Statistiques', '/stats'],
      ['Accueil', '/'],
    ]);
  });

  it('shows nothing without a game just over', () => {
    finished.set(null);

    expect(render().querySelector('.end__title')).toBeNull();
  });
});
