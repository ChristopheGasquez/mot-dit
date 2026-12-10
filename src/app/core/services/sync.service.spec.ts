import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  FinishedGame,
  QueueItem,
  Session,
  StatsResponse,
  SyncResponse,
} from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';
import { ConnectivityService } from './connectivity.service';
import { SettingsService } from './settings.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';

const API = 'https://api.test';
const GAMES = `${API}/motdit/games`;
const SYNC = `${API}/motdit/sync`;
const STATS = `${API}/motdit/stats`;
const USER = 'user:u1';
const NOTHING_NEW: SyncResponse = {
  serverTime: '2026-12-06T10:00:00.000Z',
  full: false,
  games: [],
  cycles: [],
};

function game(id: string): QueueItem {
  return { kind: 'game', game: { id } as FinishedGame };
}

function finished(id: string, word: string, score = 100): FinishedGame {
  return {
    id,
    lang: 'fr',
    wordLength: 6,
    word,
    result: 'won',
    guesses: [word],
    firstLetterGiven: true,
    durationSeconds: 30,
    score,
    scoreVersion: 1,
    fromGuest: false,
    playedAt: `2026-12-0${id}T10:00:00.000Z`,
  };
}

const RESET: QueueItem = {
  kind: 'cycleReset',
  lang: 'fr',
  wordLength: 6,
  resetAt: '2026-12-06T10:00:00.000Z',
};

describe('SyncService', () => {
  const session = signal<Session>({ profile: USER, name: 'Ada' });
  const signedIn = signal(true);
  const verified = signal(false);
  const sessionExpired = signal(false);
  const online = signal(true);
  const checkSession = vi.fn();
  const saveServerTime = vi.fn((lastServerTime: string) =>
    session.update((current) => ({ ...current, lastServerTime })),
  );
  let storage: StorageService;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    session.set({ profile: USER, name: 'Ada' });
    signedIn.set(true);
    verified.set(false);
    sessionExpired.set(false);
    online.set(true);
    checkSession.mockReset();
    saveServerTime.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiUrl: API } },
        {
          provide: AuthService,
          useValue: { session, signedIn, verified, sessionExpired, checkSession, saveServerTime },
        },
        { provide: ConnectivityService, useValue: { online } },
      ],
    });
    storage = TestBed.inject(StorageService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    localStorage.clear();
  });

  /** The service, its startup effects run (a first run, if any, is answered by the test). */
  function create(queue: QueueItem[] = []): SyncService {
    storage.saveQueue(USER, queue);
    const service = TestBed.inject(SyncService);
    TestBed.tick();
    return service;
  }

  /** A confirmed account whose first run, with an empty queue, has ended. */
  async function idle(): Promise<SyncService> {
    verified.set(true);
    const service = create();
    await answerDownload();
    return service;
  }

  async function settle(): Promise<void> {
    await vi.advanceTimersByTimeAsync(0);
  }

  function answerGames(accepted: string[], duplicates: string[] = [], rejected: string[] = []) {
    const request = http.expectOne(GAMES);
    request.flush({
      accepted,
      duplicates,
      rejected: rejected.map((id) => ({ id, code: 'motdit.game.invalid' })),
    });
    return request.request;
  }

  function stats(filter: string): StatsResponse {
    return { computedAt: filter } as StatsResponse;
  }

  /** Answers the sync, then the stats of everything and of the combination chosen at home. */
  async function answerDownload(sync = NOTHING_NEW) {
    await settle();
    const syncRequest = http.expectOne((request) => request.url === SYNC);
    syncRequest.flush(sync);
    await settle();
    const statsRequests = [];
    for (let filter = 0; filter < 2; filter++) {
      const request = http.expectOne((r) => r.url === STATS);
      request.flush(stats(request.request.params.toString() || 'all'));
      statsRequests.push(request.request);
      await settle();
    }
    return { sync: syncRequest.request, stats: statsRequests };
  }

  it('counts what waits in the queue of the device profile (CA-77)', () => {
    const service = create([game('1'), RESET]);
    expect(service.pending()).toBe(2);

    session.set({ profile: 'guest' });
    TestBed.tick();

    expect(service.pending()).toBe(0);
  });

  it('sends nothing before the API has confirmed the account', async () => {
    create([game('1')]);
    await settle();

    http.expectNone(GAMES);
    http.expectNone((request) => request.url === SYNC);
  });

  it('sends the queue once the account is confirmed: games, then resets, all leaving it (CA-78, CA-89)', async () => {
    const service = create([game('1'), game('2'), game('3'), RESET]);

    verified.set(true);
    TestBed.tick();
    const sent = answerGames(['1'], ['2'], ['3']);
    expect(sent.method).toBe('POST');
    expect(sent.body).toEqual({ games: [{ id: '1' }, { id: '2' }, { id: '3' }] });
    await settle();
    const reset = http.expectOne(`${API}/motdit/cycles/fr/6`);
    expect(reset.request.method).toBe('PUT');
    expect(reset.request.body).toEqual({ resetAt: '2026-12-06T10:00:00.000Z' });
    reset.flush({});
    await answerDownload();

    expect(storage.queue(USER)).toEqual([]);
    expect(service.pending()).toBe(0);
  });

  it('sends the games 200 at most per call', async () => {
    create(Array.from({ length: 201 }, (_, i) => game(`${i}`)));

    verified.set(true);
    TestBed.tick();
    const first = http.expectOne(GAMES);
    expect(first.request.body.games).toHaveLength(200);
    first.flush({
      accepted: first.request.body.games.map(({ id }: FinishedGame) => id),
      duplicates: [],
      rejected: [],
    });
    await settle();

    expect(answerGames(['200']).body.games).toEqual([{ id: '200' }]);
    await answerDownload();
  });

  it('drops a reset the API will never accept', async () => {
    create([RESET]);

    verified.set(true);
    TestBed.tick();
    http
      .expectOne(`${API}/motdit/cycles/fr/6`)
      .flush(
        { code: 'motdit.cycle.reset_at_in_future' },
        { status: 400, statusText: 'Bad Request' },
      );
    await answerDownload();

    expect(storage.queue(USER)).toEqual([]);
  });

  it('sends at once a game finished online, nothing for a guest', async () => {
    const service = await idle();

    service.enqueue('guest', game('g'));
    expect(storage.queue('guest')).toEqual([]);

    service.enqueue(USER, game('1'));
    expect(service.pending()).toBe(1);
    answerGames(['1']);
    await answerDownload();

    expect(service.pending()).toBe(0);
  });

  it('keeps the queue offline or with an expired session', async () => {
    verified.set(true);
    online.set(false);
    const service = create();

    service.enqueue(USER, game('1'));
    online.set(true);
    sessionExpired.set(true);
    service.push();
    await settle();

    http.expectNone(GAMES);
    expect(service.pending()).toBe(1);
  });

  it('runs one send at a time, and once more for what came meanwhile', async () => {
    const service = await idle();

    service.enqueue(USER, game('1'));
    service.enqueue(USER, game('2'));
    service.push();
    answerGames(['1']);
    await settle();
    expect(answerGames(['2']).body).toEqual({ games: [{ id: '2' }] });
    await answerDownload();

    // The run asked for meanwhile: nothing left to send, a download only
    await answerDownload();
    http.expectNone(GAMES);
  });

  it('tries again later after a failure, ever more slowly', async () => {
    const service = await idle();
    service.enqueue(USER, game('1'));

    for (const delay of [5_000, 30_000, 120_000, 300_000, 300_000]) {
      http.expectOne(GAMES).flush({}, { status: 503, statusText: 'Unavailable' });
      await settle();
      await vi.advanceTimersByTimeAsync(delay - 1);
      http.expectNone(GAMES);
      await vi.advanceTimersByTimeAsync(1);
    }
    answerGames(['1']);
    await answerDownload();

    expect(service.pending()).toBe(0);
  });

  it('waits as long as the API asks after too many requests', async () => {
    (await idle()).enqueue(USER, game('1'));

    http
      .expectOne(GAMES)
      .flush({ params: { retryAfter: 42 } }, { status: 429, statusText: 'Too Many Requests' });
    await settle();
    await vi.advanceTimersByTimeAsync(41_999);
    http.expectNone(GAMES);
    await vi.advanceTimersByTimeAsync(1);

    answerGames(['1']);
    await answerDownload();
  });

  it('stops trying once the session has expired, and starts again at the next sign-in', async () => {
    (await idle()).enqueue(USER, game('1'));

    sessionExpired.set(true);
    http.expectOne(GAMES).flush({}, { status: 401, statusText: 'Unauthorized' });
    await settle();
    await vi.advanceTimersByTimeAsync(600_000);
    http.expectNone(GAMES);

    sessionExpired.set(false);
    TestBed.tick();
    answerGames(['1']);
    await answerDownload();
  });

  it('never writes the queue of an account that left meanwhile', async () => {
    verified.set(true);
    create([game('1')]);

    session.set({ profile: 'user:u2', name: 'Bob' });
    answerGames(['1']);
    await settle();

    expect(storage.queue(USER)).toEqual([game('1')]);
    expect(storage.queue('user:u2')).toEqual([]);
    http.expectNone((request) => request.url === SYNC);
  });

  describe('flush (sign-out, CA-81)', () => {
    it('sends at once and ends with the attempt', async () => {
      const service = await idle();
      online.set(false);
      service.enqueue(USER, game('1'));
      online.set(true);
      const done = vi.fn();

      void service.flush().then(done);
      answerGames(['1']);
      await settle();
      expect(done).not.toHaveBeenCalled();
      await answerDownload();

      expect(done).toHaveBeenCalled();
      expect(service.pending()).toBe(0);
    });

    it('waits for the send in progress', async () => {
      const service = await idle();
      service.enqueue(USER, game('1'));
      const done = vi.fn();

      void service.flush().then(done);
      await settle();
      expect(done).not.toHaveBeenCalled();
      answerGames(['1']);
      await answerDownload();
      // The run asked for meanwhile
      await answerDownload();

      expect(done).toHaveBeenCalled();
    });

    it('sends now rather than at the next try, and ends even when it fails', async () => {
      const service = await idle();
      service.enqueue(USER, game('1'));
      http.expectOne(GAMES).flush({}, { status: 503, statusText: 'Unavailable' });
      await settle();
      const done = vi.fn();

      void service.flush().then(done);
      http.expectOne(GAMES).flush({}, { status: 503, statusText: 'Unavailable' });
      await settle();

      expect(done).toHaveBeenCalled();
      expect(service.pending()).toBe(1);
      // The next try, 30 s later
      await vi.advanceTimersByTimeAsync(30_000);
      answerGames(['1']);
      await answerDownload();
    });

    it('ends at once offline', async () => {
      verified.set(true);
      online.set(false);
      const service = create([game('1')]);
      const done = vi.fn();

      void service.flush().then(done);
      await settle();

      expect(done).toHaveBeenCalled();
      http.expectNone(GAMES);
    });
  });

  describe('download (CA-83)', () => {
    it('asks for everything the first time, then for what changed since', async () => {
      verified.set(true);
      create();

      const first = await answerDownload();
      expect(first.sync.params.has('since')).toBe(false);
      expect(saveServerTime).toHaveBeenCalledWith('2026-12-06T10:00:00.000Z');

      TestBed.inject(SyncService).push();
      const next = await answerDownload();
      expect(next.sync.params.get('since')).toBe('2026-12-06T10:00:00.000Z');
    });

    it('applies the games and played words received, server copy first (CA-49)', async () => {
      storage.addGame(USER, finished('1', 'JARDIN', 900));
      verified.set(true);
      create();

      await answerDownload({
        ...NOTHING_NEW,
        games: [finished('1', 'JARDIN', 978), finished('2', 'PLANTE')],
      });

      expect(storage.games(USER).map(({ id, score }) => [id, score])).toEqual([
        ['1', 978],
        ['2', 100],
      ]);
      expect(storage.played(USER)['fr-6']?.words).toEqual(['JARDIN', 'PLANTE']);
    });

    it('keeps the stats of everything and of the combination chosen at home', async () => {
      const { wordLang, wordLength } = TestBed.inject(SettingsService).prefs();
      verified.set(true);
      create();

      const { stats: requests } = await answerDownload();

      expect(requests.map((request) => request.params.toString())).toEqual([
        '',
        `lang=${wordLang}&wordLength=${wordLength}`,
      ]);
      expect(Object.keys(storage.stats(USER))).toEqual(['all-all', `${wordLang}-${wordLength}`]);
    });

    it('forgets the other stats after a full sync only', async () => {
      storage.saveStats(USER, { 'fr-5': stats('old') });
      verified.set(true);
      create();
      await answerDownload();
      expect(storage.stats(USER)['fr-5']).toEqual(stats('old'));

      TestBed.inject(SyncService).push();
      await answerDownload({ ...NOTHING_NEW, full: true });

      expect(storage.stats(USER)['fr-5']).toBeUndefined();
    });

    it('tells the screens once the account data is saved', async () => {
      verified.set(true);
      create();
      const sync = TestBed.inject(SyncService);
      expect(sync.synced()).toBe(0);

      await answerDownload();
      expect(sync.synced()).toBe(1);

      sync.push();
      await answerDownload();
      expect(sync.synced()).toBe(2);
    });

    it('writes nothing for an account that left meanwhile', async () => {
      verified.set(true);
      create();
      await settle();

      session.set({ profile: 'user:u2', name: 'Bob' });
      http
        .expectOne((request) => request.url === SYNC)
        .flush({ ...NOTHING_NEW, games: [finished('1', 'JARDIN')] });
      await settle();

      expect(storage.games(USER)).toEqual([]);
      expect(saveServerTime).not.toHaveBeenCalled();
      http.expectNone((request) => request.url === STATS);
    });

    it('tries again later when the download fails', async () => {
      verified.set(true);
      create();
      await settle();

      http
        .expectOne((request) => request.url === SYNC)
        .flush({}, { status: 503, statusText: 'Unavailable' });
      await settle();
      await vi.advanceTimersByTimeAsync(5_000);

      await answerDownload();
    });
  });

  describe('stats of the statistics screen (CA-69)', () => {
    it('loads the stats of a filter, kept with the others', async () => {
      const service = await idle();
      storage.saveStats(USER, { 'all-all': stats('all') });
      let received: StatsResponse | undefined;

      service.stats('fr', 8).subscribe((value) => (received = value));
      const request = http.expectOne((r) => r.url === STATS);
      expect(request.request.params.toString()).toBe('lang=fr&wordLength=8');
      request.flush(stats('fr-8'));

      expect(received).toEqual(stats('fr-8'));
      expect(storage.stats(USER)).toEqual({ 'all-all': stats('all'), 'fr-8': stats('fr-8') });
    });

    it('asks every length without one', async () => {
      const service = await idle();

      service.stats('en', 'all').subscribe();
      const request = http.expectOne((r) => r.url === STATS);
      expect(request.request.params.toString()).toBe('lang=en');
      request.flush(stats('en-all'));

      expect(storage.stats(USER)['en-all']).toEqual(stats('en-all'));
    });
  });

  describe('history beyond the device (CA-67)', () => {
    it('asks a page of the filter, as large as the API allows', async () => {
      const service = await idle();
      const page = { data: [], meta: { page: 2, limit: 100, total: 250, totalPages: 3 } };
      let received: unknown;

      service.history('fr', 8, 2).subscribe((value) => (received = value));
      const request = http.expectOne((r) => r.url === `${API}/motdit/games` && r.method === 'GET');
      expect(request.request.params.toString()).toBe('lang=fr&page=2&limit=100&wordLength=8');
      request.flush(page);

      expect(received).toEqual(page);
    });

    it('asks every length without one', async () => {
      const service = await idle();

      service.history('en', 'all', 1).subscribe();

      const request = http.expectOne((r) => r.url === `${API}/motdit/games` && r.method === 'GET');
      expect(request.request.params.toString()).toBe('lang=en&page=1&limit=100');
      request.flush({ data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } });
    });
  });

  describe('stats of a game starting (data model)', () => {
    it('loads the stats of its combination, kept with the others', async () => {
      const service = await idle();
      storage.saveStats(USER, { 'all-all': stats('all') });

      service.refreshStats('en', 7);
      const request = http.expectOne((r) => r.url === STATS);
      expect(request.request.params.toString()).toBe('lang=en&wordLength=7');
      request.flush(stats('en-7'));

      expect(storage.stats(USER)).toEqual({ 'all-all': stats('all'), 'en-7': stats('en-7') });
    });

    it('keeps the cached stats when it fails', async () => {
      const service = await idle();
      storage.saveStats(USER, { 'en-7': stats('old') });

      service.refreshStats('en', 7);
      http.expectOne((r) => r.url === STATS).flush({}, { status: 503, statusText: 'Unavailable' });

      expect(storage.stats(USER)).toEqual({ 'en-7': stats('old') });
    });

    it('asks nothing for a guest or offline', () => {
      const service = create();
      service.refreshStats('en', 7);

      verified.set(true);
      online.set(false);
      service.refreshStats('en', 7);

      http.expectNone((r) => r.url === STATS);
    });

    it('stays when a sync ends meanwhile', async () => {
      verified.set(true);
      const service = create();
      await settle();

      service.refreshStats('en', 7);
      http
        .expectOne((r) => r.url === STATS && r.params.has('lang') && r.params.get('lang') === 'en')
        .flush(stats('en-7'));
      await answerDownload();

      expect(storage.stats(USER)['en-7']).toEqual(stats('en-7'));
    });
  });

  describe('back online or on the game', () => {
    it('sends the queue of a confirmed account', async () => {
      const service = await idle();
      online.set(false);
      service.enqueue(USER, game('1'));
      online.set(true);

      window.dispatchEvent(new Event('online'));

      answerGames(['1']);
      await answerDownload();
    });

    it('checks first an expired session, which may have been renewed elsewhere', async () => {
      await idle();
      sessionExpired.set(true);

      document.dispatchEvent(new Event('visibilitychange'));

      expect(checkSession).toHaveBeenCalled();
      http.expectNone(GAMES);
    });

    it('checks first a session never confirmed (offline start)', () => {
      create();

      document.dispatchEvent(new Event('visibilitychange'));

      expect(checkSession).toHaveBeenCalled();
    });

    it('does nothing for a guest', () => {
      session.set({ profile: 'guest' });
      signedIn.set(false);
      create();

      window.dispatchEvent(new Event('online'));

      expect(checkSession).not.toHaveBeenCalled();
    });

    it('waits while the page is hidden', () => {
      create();
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

      document.dispatchEvent(new Event('visibilitychange'));

      expect(checkSession).not.toHaveBeenCalled();
      vi.restoreAllMocks();
    });
  });
});
