import { Location } from '@angular/common';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { NEVER, Observable, of, throwError } from 'rxjs';

import fr from '../../../../public/i18n/fr.json';
import { CachedStats, FinishedGame, Prefs, StatsResponse } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { LanguageService } from '../../core/services/language.service';
import { SettingsService } from '../../core/services/settings.service';
import { StorageService } from '../../core/services/storage.service';
import { SyncService } from '../../core/services/sync.service';
import { Stats } from './stats';

@Component({ template: '' })
class Blank {}

function response(values: Partial<StatsResponse> = {}): StatsResponse {
  return {
    filter: {},
    played: 4,
    won: 3,
    winRate: 0.75,
    currentStreak: 1,
    bestStreak: 2,
    distribution: { tries: [0, 1, 2, 0, 0, 0], lost: 1, abandoned: 0 },
    averageTimeSeconds: 178,
    bestTimeSeconds: 52,
    totalScore: 24560,
    bestScore: 1312,
    computedAt: '2026-12-09T10:00:00.000Z',
    ...values,
  };
}

function game(lang: 'fr' | 'en', wordLength: 5 | 6 | 7 | 8, playedAt: string): FinishedGame {
  return {
    id: playedAt,
    lang,
    wordLength,
    playedAt,
    word: 'MONTAGNE',
    result: 'lost',
    guesses: [],
    durationSeconds: 60,
    score: 0,
  } as unknown as FinishedGame;
}

describe('Stats', () => {
  const signedIn = signal(false);
  const verified = signal(false);
  const online = signal(true);
  const games = vi.fn((): FinishedGame[] => []);
  const cached = vi.fn((): CachedStats => ({}));
  const load = vi.fn((): Observable<StatsResponse> => of(response()));
  const prefs = signal({ wordLang: 'fr', wordLength: 8 } as Prefs);
  const synced = signal(0);

  beforeEach(() => {
    // Not implemented by jsdom, used by the history
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    signedIn.set(false);
    verified.set(false);
    online.set(true);
    synced.set(0);
    games.mockReset().mockReturnValue([]);
    cached.mockReset().mockReturnValue({});
    load.mockReset().mockImplementation(() => of(response()));
    prefs.set({ wordLang: 'fr', wordLength: 8 } as Prefs);
    TestBed.configureTestingModule({
      imports: [
        Stats,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([
          { path: '', component: Blank },
          { path: 'stats', component: Stats },
        ]),
        {
          provide: AuthService,
          useValue: {
            signedIn,
            verified,
            session: signal({ profile: 'user:u1' }),
            loginUrl: 'https://admin.test/login',
          },
        },
        { provide: ConnectivityService, useValue: { online } },
        { provide: StorageService, useValue: { games, stats: cached } },
        {
          provide: SyncService,
          useValue: { stats: load, history: vi.fn(() => NEVER), synced },
        },
        { provide: SettingsService, useValue: { prefs } },
        { provide: LanguageService, useValue: { lang: signal('fr') } },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  function create(): ComponentFixture<Stats> {
    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();
    return fixture;
  }

  function render(): HTMLElement {
    return create().nativeElement as HTMLElement;
  }

  /** A signed-in player whose account is confirmed, the stats answered. */
  async function signedInPage(settle = true): Promise<ComponentFixture<Stats>> {
    signedIn.set(true);
    verified.set(true);
    const fixture = create();
    if (settle) {
      await fixture.whenStable();
    }
    fixture.detectChanges();
    return fixture;
  }

  function page(fixture: ComponentFixture<Stats>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function pressed(element: HTMLElement): string[] {
    return [...element.querySelectorAll('[aria-pressed="true"]')].map(
      (button) => button.textContent?.trim() ?? '',
    );
  }

  /** Each figure as "label value", with plain spaces ("24 560" uses narrow ones in French). */
  function figures(element: HTMLElement): string[] {
    return [...element.querySelectorAll('.stats__figure')].map((figure) =>
      `${figure.querySelector('dt')?.textContent?.trim()} ${figure.querySelector('dd')?.textContent?.trim()}`.replace(
        /\s/g,
        ' ',
      ),
    );
  }

  function option(element: HTMLElement, label: string): HTMLButtonElement {
    return [...element.querySelectorAll<HTMLButtonElement>('.stats__option')].find(
      (button) => button.textContent?.trim() === label,
    ) as HTMLButtonElement;
  }

  it('shows its title', () => {
    expect(render().querySelector('h1')?.textContent?.trim()).toBe('Statistiques');
  });

  it('invites a guest to sign in (CA-60)', () => {
    const element = render();

    expect(element.querySelector('app-stats-invite')).not.toBeNull();
    expect(element.querySelector('.stats__filters')).toBeNull();
  });

  describe('a signed-in player', () => {
    it('filters on the last game played (CA-62)', async () => {
      games.mockReturnValue([
        game('fr', 5, '2026-12-08T10:00:00.000Z'),
        game('en', 6, '2026-12-09T10:00:00.000Z'),
        game('fr', 8, '2026-12-07T10:00:00.000Z'),
      ]);

      const element = page(await signedInPage());

      expect(pressed(element)).toEqual(['English', '6']);
      expect(load).toHaveBeenCalledExactlyOnceWith('en', 6);
    });

    it('filters on the choice made at home without any game', async () => {
      prefs.set({ wordLang: 'en', wordLength: 5 } as Prefs);

      expect(pressed(page(await signedInPage()))).toEqual(['English', '5']);
    });

    it('shows the figures received (CA-63, CA-64)', async () => {
      expect(figures(page(await signedInPage()))).toEqual([
        'parties 4',
        'victoires 75 %',
        'série en cours 1',
        'meilleure série 2',
        'temps moyen 02:58',
        'meilleur temps 00:52',
        'score total 24 560',
        'meilleur score 1 312',
      ]);
    });

    it('shows a dash for the times and a best score of 0 without a win (CA-68)', async () => {
      load.mockReturnValue(
        of(
          response({
            won: 0,
            winRate: 0,
            averageTimeSeconds: null,
            bestTimeSeconds: null,
            totalScore: 0,
            bestScore: null,
          }),
        ),
      );

      expect(figures(page(await signedInPage())).slice(4)).toEqual([
        'temps moyen –',
        'meilleur temps –',
        'score total 0',
        'meilleur score 0',
      ]);
    });

    it('shows the distribution, losses and abandons together, the most frequent lit', async () => {
      load.mockReturnValue(
        of(response({ distribution: { tries: [0, 2, 8, 14, 7, 3], lost: 5, abandoned: 3 } })),
      );

      const rows = [...page(await signedInPage()).querySelectorAll('.stats__row')];

      expect(
        rows.map(
          (row) =>
            `${row.querySelector('.stats__tries')?.textContent?.trim()} ${row.querySelector('.stats__bar')?.textContent?.trim()}`,
        ),
      ).toEqual(['1 0', '2 2', '3 8', '4 14', '5 7', '6 3', '× 8']);
      const bars = rows.map((row) => row.querySelector<HTMLElement>('.stats__bar'));
      expect(bars.map((bar) => bar?.classList.contains('stats__bar--top'))).toEqual([
        false,
        false,
        false,
        true,
        false,
        false,
        false,
      ]);
      expect(bars[3]?.style.width).toBe('100%');
      expect(parseFloat(bars[1]?.style.width ?? '')).toBeCloseTo((2 / 14) * 100, 3);
    });

    it('says when no game matches the filters (CA-65)', async () => {
      load.mockReturnValue(of(response({ played: 0 })));

      const element = page(await signedInPage());

      expect(element.querySelector('.stats__empty')?.textContent?.trim()).toBe(
        'Aucune partie pour ces filtres',
      );
      expect(element.querySelector('.stats__figures')).toBeNull();
    });

    it('loads the stats of the filter chosen', async () => {
      const fixture = await signedInPage();

      option(page(fixture), 'English').click();
      option(page(fixture), 'Toutes').click();
      await fixture.whenStable();

      expect(load).toHaveBeenLastCalledWith('en', 'all');
      expect(pressed(page(fixture))).toEqual(['English', 'Toutes']);
    });

    it('loads them again after a sync, attached games included (CA-74)', async () => {
      const fixture = await signedInPage();
      expect(load).toHaveBeenCalledOnce();

      synced.set(1);
      await fixture.whenStable();

      expect(load).toHaveBeenCalledTimes(2);
      expect(load).toHaveBeenLastCalledWith('fr', 8);
    });

    it('shows the last stats received offline (CA-69)', async () => {
      online.set(false);
      cached.mockReturnValue({ 'fr-8': response({ played: 9 }) });

      const element = page(await signedInPage());

      expect(load).not.toHaveBeenCalled();
      expect(figures(element)[0]).toBe('parties 9');
    });

    it('says the stats of a filter never loaded come online (CA-69)', async () => {
      online.set(false);

      const element = page(await signedInPage());

      expect(element.querySelector('.stats__empty')?.textContent?.trim()).toBe(
        'Statistiques disponibles en ligne',
      );
    });

    it('shows the last stats received while loading', async () => {
      load.mockReturnValue(NEVER);
      cached.mockReturnValue({ 'fr-8': response({ played: 9 }) });

      expect(figures(page(await signedInPage(false)))[0]).toBe('parties 9');
    });

    it('shows nothing while loading stats never received', async () => {
      load.mockReturnValue(NEVER);

      expect(page(await signedInPage(false)).querySelector('.stats__empty')).toBeNull();
    });

    it('falls back on the last stats received when the server fails', async () => {
      load.mockReturnValue(throwError(() => new Error('503')));
      cached.mockReturnValue({ 'fr-8': response({ played: 9 }) });

      expect(figures(page(await signedInPage()))[0]).toBe('parties 9');
    });
  });

  it('shows the history of the filter, below the stats', async () => {
    const element = page(await signedInPage());

    expect(element.querySelector('app-stats-history')).not.toBeNull();
  });

  describe('back', () => {
    function back(element: HTMLElement): void {
      (element.querySelector('button[aria-label="Retour"]') as HTMLButtonElement).click();
    }

    it('goes back where the player came from, their game for one (CA-66)', async () => {
      const harness = await RouterTestingHarness.create('/');
      await harness.navigateByUrl('/stats', Stats);
      const locationBack = vi.spyOn(TestBed.inject(Location), 'back');

      back(harness.routeNativeElement as HTMLElement);

      expect(locationBack).toHaveBeenCalled();
    });

    it('goes home when the screen was opened from a link', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const locationBack = vi.spyOn(TestBed.inject(Location), 'back');

      back(render());

      expect(locationBack).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/']);
    });

    it('is also where Later leads', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      (render().querySelector('.invite__later') as HTMLButtonElement).click();

      expect(navigate).toHaveBeenCalledWith(['/']);
    });
  });
});
