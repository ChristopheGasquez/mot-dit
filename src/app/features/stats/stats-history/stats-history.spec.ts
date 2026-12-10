import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, of, Subject, throwError } from 'rxjs';

import fr from '../../../../../public/i18n/fr.json';
import { FinishedGame, HistoryResponse, Lang, WordLength } from '../../../core/models/motdit.model';
import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { LanguageService } from '../../../core/services/language.service';
import { StorageService } from '../../../core/services/storage.service';
import { SyncService } from '../../../core/services/sync.service';
import { StatsHistory } from './stats-history';

/** jsdom has none: the test says when the end of the list comes into view. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly disconnect = vi.fn();

  constructor(readonly callback: (entries: { isIntersecting: boolean }[]) => void) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe(): void {
    // The test triggers the callback
  }
}

function inView(visible = true): void {
  FakeIntersectionObserver.instances.at(-1)?.callback([{ isIntersecting: visible }]);
}

function game(
  id: string,
  values: Partial<FinishedGame> = {},
  lang: Lang = 'fr',
  wordLength: WordLength = 8,
): FinishedGame {
  return {
    id,
    lang,
    wordLength,
    word: 'MONTAGNE',
    result: 'won',
    guesses: ['MAGASINS', 'MOUTARDE', 'MONTAGNE'],
    firstLetterGiven: true,
    durationSeconds: 161,
    score: 1089,
    scoreVersion: 1,
    fromGuest: false,
    playedAt: `2026-12-0${id.slice(-1)}T10:00:00.000Z`,
    ...values,
  };
}

function page(data: FinishedGame[], number: number, totalPages: number): HistoryResponse {
  return { data, meta: { page: number, limit: 100, total: 0, totalPages } };
}

describe('StatsHistory', () => {
  const verified = signal(true);
  const online = signal(true);
  const synced = signal(0);
  const games = vi.fn((): FinishedGame[] => []);
  const history = vi.fn((): Observable<HistoryResponse> => of(page([], 1, 1)));
  let fixture: ComponentFixture<StatsHistory>;

  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 21, 30));
    verified.set(true);
    online.set(true);
    synced.set(0);
    games.mockReset().mockReturnValue([]);
    history.mockReset().mockReturnValue(of(page([], 1, 1)));
    TestBed.configureTestingModule({
      imports: [
        StatsHistory,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: AuthService, useValue: { verified, session: signal({ profile: 'user:u1' }) } },
        { provide: ConnectivityService, useValue: { online } },
        { provide: StorageService, useValue: { games } },
        { provide: SyncService, useValue: { history, synced } },
        { provide: LanguageService, useValue: { lang: signal('fr') } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function render(played?: number, lang: Lang = 'fr', length: WordLength | 'all' = 8): HTMLElement {
    fixture = TestBed.createComponent(StatsHistory);
    fixture.componentRef.setInput('lang', lang);
    fixture.componentRef.setInput('length', length);
    fixture.componentRef.setInput('played', played);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function words(element: HTMLElement): string[] {
    return [...element.querySelectorAll('.history__word')].map(
      (word) => word.textContent?.trim() ?? '',
    );
  }

  /** Each line: its texts, spaces made plain. */
  function lines(element: HTMLElement): string[] {
    return [...element.querySelectorAll('.history__game')].map((line) =>
      (line.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  }

  it('lists the games of the filter kept on the device, the most recent first (CA-69)', () => {
    games.mockReturnValue([
      game('g1', { word: 'CAROTTES' }),
      game('g3', { word: 'MONTAGNE' }),
      game('g2', { word: 'MOUTARDE' }, 'en'),
      game('g4', { word: 'JARDINS' }, 'fr', 7),
      game('g2', { id: 'g5', word: 'BALCONS', playedAt: '2026-12-02T10:00:00.000Z' }),
    ]);

    const element = render();

    expect(games).toHaveBeenCalledWith('user:u1');
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Historique');
    expect(words(element)).toEqual(['MONTAGNE', 'BALCONS', 'CAROTTES']);
    expect(words(render(undefined, 'fr', 'all'))).toEqual([
      'JARDINS',
      'MONTAGNE',
      'BALCONS',
      'CAROTTES',
    ]);
  });

  it('reads the games of the device again after a sync (CA-74)', () => {
    const element = render();
    expect(words(element)).toEqual([]);

    games.mockReturnValue([game('g1', { word: 'CAROTTES' })]);
    synced.set(1);
    fixture.detectChanges();

    expect(words(element)).toEqual(['CAROTTES']);
  });

  it('shows when, how and the result of each game', () => {
    games.mockReturnValue([
      game('g1', { playedAt: new Date(2026, 11, 9, 20, 14).toISOString() }),
      game('g2', {
        word: 'CHATEAU',
        result: 'lost',
        firstLetterGiven: false,
        durationSeconds: 312,
        score: 0,
        playedAt: new Date(2026, 11, 8, 19, 52).toISOString(),
      }),
      game('g3', {
        word: 'BALCONS',
        result: 'abandoned',
        durationSeconds: 185,
        score: 0,
        playedAt: new Date(2026, 11, 5, 20, 47).toISOString(),
      }),
      game('g4', {
        word: 'PLAGES',
        guesses: ['PLAGES'],
        score: 1310,
        playedAt: new Date(2026, 10, 30, 9, 5).toISOString(),
      }),
    ]);

    expect(lines(render())).toEqual([
      "MONTAGNE Aujourd'hui 20:14 · FR · 8 · 1re lettre Gagné en 3 essais 02:41 · 1 089",
      'CHATEAU Hier 19:52 · FR · 8 · sans 1re lettre Perdu 05:12 · 0',
      'BALCONS 5 déc. 20:47 · FR · 8 · 1re lettre Abandon 03:05 · 0',
      'PLAGES 30 nov. 09:05 · FR · 8 · 1re lettre Gagné en 1 essai 02:41 · 1 310',
    ]);
  });

  it('shows nothing without any game', () => {
    const element = render();

    expect(element.querySelector('h2')).toBeNull();
    expect(element.querySelector('.history__end')).not.toBeNull();
  });

  describe('beyond the device (CA-67)', () => {
    beforeEach(() => games.mockReturnValue([game('g9'), game('g8')]));

    it('asks nothing while the device has every game of the filter', () => {
      render(2);
      inView();

      expect(history).not.toHaveBeenCalled();
    });

    it('asks nothing before the end of the list is in view', () => {
      render(5);

      expect(history).not.toHaveBeenCalled();
    });

    it('loads the next page as the end comes into view, each game once', () => {
      history.mockReturnValue(of(page([game('g8'), game('g7'), game('g6')], 1, 2)));
      const element = render(5);

      inView();
      fixture.detectChanges();

      expect(history).toHaveBeenCalledWith('fr', 8, 1);
      expect(words(element)).toHaveLength(4);
    });

    it('goes on while the end stays in view, up to the last page', () => {
      history
        .mockReturnValueOnce(of(page([game('g7')], 1, 3)))
        .mockReturnValueOnce(of(page([game('g6')], 2, 3)))
        .mockReturnValueOnce(of(page([game('g5')], 3, 3)));

      render(10);
      inView();
      fixture.detectChanges();

      expect(history.mock.calls).toEqual([
        ['fr', 8, 1],
        ['fr', 8, 2],
        ['fr', 8, 3],
      ]);
    });

    it('waits for a page before asking the next one', () => {
      const answer = new Subject<HistoryResponse>();
      history.mockReturnValue(answer);

      render(10);
      inView();
      fixture.detectChanges();
      inView();
      fixture.detectChanges();

      expect(history).toHaveBeenCalledOnce();
    });

    it('stops on an error, the games of the device kept', () => {
      history.mockReturnValue(throwError(() => new Error('503')));
      const element = render(10);

      inView();
      fixture.detectChanges();
      inView(false);
      inView();
      fixture.detectChanges();

      expect(history).toHaveBeenCalledOnce();
      expect(words(element)).toHaveLength(2);
    });

    it('asks nothing offline or before the account is confirmed', () => {
      online.set(false);
      render(10);
      inView();
      fixture.detectChanges();

      online.set(true);
      verified.set(false);
      fixture.detectChanges();

      expect(history).not.toHaveBeenCalled();
    });

    it('starts again from the first page for another filter', () => {
      history.mockReturnValue(of(page([game('g7')], 1, 5)));
      render(3);
      inView();
      fixture.detectChanges();

      fixture.componentRef.setInput('length', 'all');
      fixture.componentRef.setInput('played', 4);
      fixture.detectChanges();

      expect(history.mock.calls[0]).toEqual(['fr', 8, 1]);
      expect(history.mock.calls[1]).toEqual(['fr', 'all', 1]);
    });
  });
});
