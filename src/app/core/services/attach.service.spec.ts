import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { FinishedGame } from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { AttachService } from './attach.service';
import { ConfirmService } from './confirm.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';
import { ToastService } from './toast.service';

const GAMES_URL = 'https://api.test/motdit/games';

function game(id: string): FinishedGame {
  return {
    id,
    lang: 'fr',
    wordLength: 5,
    word: 'COEUR',
    result: 'won',
    guesses: ['COEUR'],
    firstLetterGiven: true,
    durationSeconds: 30,
    score: 1020,
    scoreVersion: 1,
    fromGuest: true,
    playedAt: `2026-12-0${id}T10:00:00.000Z`,
  };
}

describe('AttachService', () => {
  const ask = vi.fn<(key: string, params?: object) => Observable<boolean>>();
  const show = vi.fn();
  const push = vi.fn();
  let storage: StorageService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    ask.mockReset();
    show.mockReset();
    push.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiUrl: 'https://api.test' } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: { show } },
        { provide: SyncService, useValue: { push } },
      ],
    });
    storage = TestBed.inject(StorageService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function guestGames(...ids: string[]): void {
    ids.forEach((id) => storage.addGame('guest', game(id)));
    storage.savePlayed('guest', { 'fr-5': { resetAt: null, words: ['COEUR'] } });
  }

  it('asks nothing without guest games (CA-76)', () => {
    TestBed.inject(AttachService).offer();

    expect(ask).not.toHaveBeenCalled();
  });

  it('asks with the number of guest games (CA-73)', () => {
    guestGames('1', '2');
    ask.mockReturnValue(of(false));

    TestBed.inject(AttachService).offer();

    expect(ask).toHaveBeenCalledWith('confirm.attach', { count: 2 });
  });

  it('keeps the guest games on No, for the next sign-in (CA-75, CA-136)', () => {
    guestGames('1', '2');
    ask.mockReturnValue(of(false));

    TestBed.inject(AttachService).offer();

    expect(storage.games('guest')).toHaveLength(2);
    expect(push).not.toHaveBeenCalled();
  });

  it('sends the guest games in one call on Yes, then empties the guest profile (CA-74)', () => {
    guestGames('1', '2');
    ask.mockReturnValue(of(true));

    TestBed.inject(AttachService).offer();
    const request = http.expectOne(GAMES_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ games: [game('1'), game('2')] });
    request.flush({ accepted: ['1'], duplicates: [], rejected: [{ id: '2', code: 'x' }] });

    expect(storage.games('guest')).toEqual([]);
    expect(storage.played('guest')).toEqual({});
    expect(show).not.toHaveBeenCalled();
  });

  it('then syncs, for the attached games and stats to come back (CA-74)', () => {
    guestGames('1');
    ask.mockReturnValue(of(true));

    TestBed.inject(AttachService).offer();
    expect(push).not.toHaveBeenCalled();
    http.expectOne(GAMES_URL).flush({ accepted: ['1'], duplicates: [], rejected: [] });

    expect(push).toHaveBeenCalledOnce();
  });

  it('keeps everything when the network fails', () => {
    guestGames('1');
    ask.mockReturnValue(of(true));

    TestBed.inject(AttachService).offer();
    http.expectOne(GAMES_URL).error(new ProgressEvent('error'), { status: 0 });

    expect(storage.games('guest')).toHaveLength(1);
    expect(show).toHaveBeenCalledWith('api.network');
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps everything when the server fails', () => {
    guestGames('1');
    ask.mockReturnValue(of(true));

    TestBed.inject(AttachService).offer();
    http.expectOne(GAMES_URL).flush({}, { status: 500, statusText: 'Server Error' });

    expect(storage.games('guest')).toHaveLength(1);
    expect(show).toHaveBeenCalledWith('api.unknown');
  });
});
