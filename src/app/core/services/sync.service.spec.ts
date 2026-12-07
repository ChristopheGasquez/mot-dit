import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FinishedGame, QueueItem, Session } from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';
import { ConnectivityService } from './connectivity.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';

const API = 'https://api.test';
const GAMES = `${API}/motdit/games`;
const USER = 'user:u1';

function game(id: string): QueueItem {
  return { kind: 'game', game: { id } as FinishedGame };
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
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiUrl: API } },
        {
          provide: AuthService,
          useValue: { session, signedIn, verified, sessionExpired, checkSession },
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

  /** The service, its startup effects run (and a first send of the queue answered by the test). */
  function create(queue: QueueItem[] = []): SyncService {
    storage.saveQueue(USER, queue);
    const service = TestBed.inject(SyncService);
    TestBed.tick();
    return service;
  }

  /** Lets a send that found nothing to do end. */
  async function idle(queue: QueueItem[] = []): Promise<SyncService> {
    const service = create(queue);
    await settle();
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
    await settle();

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
      accepted: first.request.body.games.map((g: FinishedGame) => g.id),
      duplicates: [],
      rejected: [],
    });
    await settle();

    expect(answerGames(['200']).body.games).toEqual([{ id: '200' }]);
    await settle();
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
    await settle();

    expect(storage.queue(USER)).toEqual([]);
  });

  it('sends at once a game finished online, nothing for a guest', async () => {
    verified.set(true);
    const service = await idle();

    service.enqueue('guest', game('g'));
    expect(storage.queue('guest')).toEqual([]);

    service.enqueue(USER, game('1'));
    expect(service.pending()).toBe(1);
    answerGames(['1']);
    await settle();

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
    verified.set(true);
    const service = await idle();

    service.enqueue(USER, game('1'));
    service.enqueue(USER, game('2'));
    service.push();
    answerGames(['1']);
    await settle();

    expect(answerGames(['2']).body).toEqual({ games: [{ id: '2' }] });
    await settle();
    http.expectNone(GAMES);
  });

  it('tries again later after a failure, ever more slowly', async () => {
    verified.set(true);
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
    await settle();

    expect(service.pending()).toBe(0);
  });

  it('waits as long as the API asks after too many requests', async () => {
    verified.set(true);
    (await idle()).enqueue(USER, game('1'));

    http
      .expectOne(GAMES)
      .flush({ params: { retryAfter: 42 } }, { status: 429, statusText: 'Too Many Requests' });
    await settle();
    await vi.advanceTimersByTimeAsync(41_999);
    http.expectNone(GAMES);
    await vi.advanceTimersByTimeAsync(1);

    answerGames(['1']);
    await settle();
  });

  it('stops trying once the session has expired, and starts again at the next sign-in', async () => {
    verified.set(true);
    (await idle()).enqueue(USER, game('1'));

    sessionExpired.set(true);
    http.expectOne(GAMES).flush({}, { status: 401, statusText: 'Unauthorized' });
    await settle();
    await vi.advanceTimersByTimeAsync(600_000);
    http.expectNone(GAMES);

    sessionExpired.set(false);
    TestBed.tick();
    answerGames(['1']);
    await settle();
  });

  it('never writes the queue of an account that left meanwhile', async () => {
    verified.set(true);
    create([game('1')]);

    session.set({ profile: 'user:u2', name: 'Bob' });
    answerGames(['1']);
    await settle();

    expect(storage.queue(USER)).toEqual([game('1')]);
    expect(storage.queue('user:u2')).toEqual([]);
  });

  describe('back online or on the game', () => {
    it('sends the queue of a confirmed account', async () => {
      verified.set(true);
      const service = await idle();
      online.set(false);
      service.enqueue(USER, game('1'));
      online.set(true);

      window.dispatchEvent(new Event('online'));

      answerGames(['1']);
      await settle();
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
