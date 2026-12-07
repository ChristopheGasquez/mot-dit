import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CurrentGame, Session, StatsResponse } from '../models/motdit.model';
import { AuthService } from './auth.service';
import { Dictionary, DictionaryService } from './dictionary.service';
import { GameService, REVEAL_STEP_MS } from './game.service';
import { SettingsService } from './settings.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';

// A single solution makes the draw deterministic
const dictionary: Dictionary = {
  solutions: ['JARDIN'],
  accepted: new Set([
    'JARDIN',
    'JOUETS',
    'JAUNES',
    'JUMEAU',
    'JOUEUR',
    'JETONS',
    'JUPONS',
    'TABLES',
  ]),
};

function typeWord(service: GameService, letters: string): void {
  [...letters].forEach((letter) => service.typeLetter(letter));
}

describe('GameService', () => {
  const session = signal<Session>({ profile: 'guest' });
  const enqueue = vi.fn();
  const refreshStats = vi.fn();
  let service: GameService;

  /** Types the letters, plays the row and waits for the end of its reveal. */
  function play(letters: string): void {
    typeWord(service, letters);
    service.submit();
    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    session.set({ profile: 'guest' });
    enqueue.mockReset();
    refreshStats.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: DictionaryService, useValue: { get: () => of(dictionary) } },
        { provide: AuthService, useValue: { session } },
        { provide: SyncService, useValue: { enqueue, refreshStats } },
      ],
    });
    service = TestBed.inject(GameService);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('has no game before the first start', () => {
    expect(service.game()).toBeNull();
    expect(service.status()).toBeNull();
    expect(service.evaluations()).toEqual([]);
    expect(service.keyboard().size).toBe(0);
  });

  it('starts a game with the drawn word and the first letter given (CA-13)', () => {
    service.start('fr', 6, true).subscribe();

    expect(service.game()).toEqual({
      id: expect.any(String),
      lang: 'fr',
      wordLength: 6,
      word: 'JARDIN',
      firstLetterGiven: true,
      guesses: [],
      input: 'J',
      elapsedMs: 0,
    });
    expect(service.status()).toBe('playing');
  });

  it('starts with an empty row without the first letter', () => {
    service.start('fr', 6, false).subscribe();

    expect(service.game()?.input).toBe('');
  });

  it('pre-fills the first letter again on the next row (CA-13)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');

    expect(service.submit()).toBeNull();
    expect(service.game()?.guesses).toEqual(['JOUETS']);
    expect(service.game()?.input).toBe('J');
  });

  it('never deletes the locked first letter (CA-14)', () => {
    service.start('fr', 6, true).subscribe();
    service.typeLetter('A');

    service.deleteLetter();
    service.deleteLetter();

    expect(service.game()?.input).toBe('J');
  });

  it('deletes every typed letter without the first letter', () => {
    service.start('fr', 6, false).subscribe();
    service.typeLetter('T');

    service.deleteLetter();
    service.deleteLetter();

    expect(service.game()?.input).toBe('');
  });

  it('ignores a letter on a full row (CA-15)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETSX');

    expect(service.game()?.input).toBe('JOUETS');
  });

  it('refuses a row too short, unknown or already tried without using a try', () => {
    service.start('fr', 6, false).subscribe();
    typeWord(service, 'JOUE');
    expect(service.submit()).toBe('tooShort');

    typeWord(service, 'TX');
    expect(service.submit()).toBe('unknownWord');

    service.deleteLetter();
    play('S');
    typeWord(service, 'JOUETS');
    expect(service.submit()).toBe('alreadyTried');

    expect(service.game()?.guesses).toEqual(['JOUETS']);
    expect(service.game()?.input).toBe('JOUETS');
  });

  it('colors each guess against the word', () => {
    service.start('fr', 6, false).subscribe();
    typeWord(service, 'TABLES');
    service.submit();

    expect(service.evaluations()).toEqual([
      ['absent', 'correct', 'absent', 'absent', 'absent', 'absent'],
    ]);
  });

  it('is won when the word is found, then ignores any input', () => {
    service.start('fr', 6, true).subscribe();
    play('ARDIN');

    expect(service.status()).toBe('won');
    service.typeLetter('A');
    service.deleteLetter();
    expect(service.submit()).toBeNull();
    expect(service.game()?.input).toBe('J');
    expect(service.game()?.guesses).toEqual(['JARDIN']);
  });

  it('is lost after six wrong guesses', () => {
    service.start('fr', 6, true).subscribe();
    ['OUETS', 'AUNES', 'UMEAU', 'OUEUR', 'ETONS'].forEach(play);
    expect(service.status()).toBe('playing');

    typeWord(service, 'UPONS');
    service.submit();

    expect(service.status()).toBe('lost');
  });

  it('wins on the sixth guess', () => {
    service.start('fr', 6, true).subscribe();
    ['OUETS', 'AUNES', 'UMEAU', 'OUEUR', 'ETONS', 'ARDIN'].forEach(play);

    expect(service.status()).toBe('won');
  });

  it('turns the tiles of a guess over one by one, left to right (CA-07)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');
    service.submit();

    expect(service.revealing()).toBe(true);
    expect(service.revealed()).toBe(0);
    vi.advanceTimersByTime(0);
    expect(service.revealed()).toBe(1);
    vi.advanceTimersByTime(REVEAL_STEP_MS * 5);
    expect(service.revealed()).toBe(6);
    expect(service.revealing()).toBe(true);

    vi.advanceTimersByTime(REVEAL_STEP_MS);
    expect(service.revealing()).toBe(false);
  });

  it('ignores any input while a guess turns over (CA-19)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');
    service.submit();

    typeWord(service, 'AUNES');
    service.deleteLetter();
    expect(service.submit()).toBeNull();
    expect(service.game()?.input).toBe('J');

    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
    service.typeLetter('A');
    expect(service.game()?.input).toBe('JA');
  });

  it('colors the keys once the last tile has turned over (CA-07)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'AUNES');
    service.submit();

    expect(service.keyboard().size).toBe(0);
    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);

    expect(Object.fromEntries(service.keyboard())).toEqual({
      J: 'correct',
      A: 'correct',
      U: 'absent',
      N: 'present',
      E: 'absent',
      S: 'absent',
    });
  });

  it('stops the reveal of the previous game when a new one starts', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');
    service.submit();

    service.start('fr', 6, true).subscribe();
    expect(service.revealing()).toBe(false);
    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
    expect(service.revealed()).toBe(0);
  });

  describe('clock', () => {
    const MINUTE = 60_000;

    it('counts nothing until the game shows, then counts (CA-40)', () => {
      service.start('fr', 6, true).subscribe();
      vi.advanceTimersByTime(MINUTE);
      expect(service.elapsedMs()).toBe(0);

      service.resume();
      vi.advanceTimersByTime(125_000);

      expect(service.elapsedMs()).toBe(125_000);
    });

    it('counts nothing while the game is hidden (CA-41)', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      vi.advanceTimersByTime(125_000);

      service.pause();
      vi.advanceTimersByTime(10 * MINUTE);
      expect(service.elapsedMs()).toBe(125_000);
      expect(service.game()?.elapsedMs).toBe(125_000);

      service.resume();
      vi.advanceTimersByTime(5000);
      expect(service.elapsedMs()).toBe(130_000);
    });

    it('keeps counting when resumed twice', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      vi.advanceTimersByTime(MINUTE);

      service.resume();

      expect(service.elapsedMs()).toBe(MINUTE);
    });

    it('stops when the game is won', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      vi.advanceTimersByTime(MINUTE);

      play('ARDIN');
      service.resume();
      vi.advanceTimersByTime(MINUTE);

      expect(service.elapsedMs()).toBe(MINUTE);
    });

    it('stops when the game is lost', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      ['OUETS', 'AUNES', 'UMEAU', 'OUEUR', 'ETONS', 'UPONS'].forEach(play);
      const lostAt = service.elapsedMs();

      vi.advanceTimersByTime(MINUTE);

      expect(service.elapsedMs()).toBe(lostAt);
    });

    it('starts from zero on a new game', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      vi.advanceTimersByTime(MINUTE);

      service.start('fr', 6, true).subscribe();

      expect(service.elapsedMs()).toBe(0);
    });
  });

  describe('end of the game', () => {
    function storage(): StorageService {
      return TestBed.inject(StorageService);
    }

    it('keeps a game won and marks its word as played', () => {
      vi.setSystemTime(new Date('2026-12-06T10:00:00.000Z'));
      service.start('fr', 6, true).subscribe();
      service.resume();
      vi.advanceTimersByTime(72_600);
      play('OUETS');
      expect(storage().games('guest')).toEqual([]);

      play('ARDIN');

      const finished = {
        id: service.game()?.id,
        lang: 'fr',
        wordLength: 6,
        word: 'JARDIN',
        result: 'won',
        guesses: ['JOUETS', 'JARDIN'],
        firstLetterGiven: true,
        durationSeconds: 74,
        score: 600 + 200 + 226,
        scoreVersion: 1,
        fromGuest: true,
        playedAt: expect.stringMatching(/^2026-12-06T10:01:1/),
      };
      expect(service.finished()).toEqual(finished);
      expect(enqueue).toHaveBeenCalledWith('guest', { kind: 'game', game: finished });
      expect(storage().games('guest')).toEqual([finished]);
      expect(storage().played('guest')).toEqual({ 'fr-6': { resetAt: null, words: ['JARDIN'] } });
    });

    it('reloads the stats of the combination when a game starts (data model)', () => {
      service.start('fr', 6, true).subscribe();

      expect(refreshStats).toHaveBeenCalledWith('fr', 6);
    });

    it('works out the total and the record of an account from the stats and the queue (CA-47)', () => {
      session.set({ profile: 'user:u1' });
      TestBed.tick();
      storage().saveStats('user:u1', {
        'all-all': { totalScore: 20_000 } as StatsResponse,
        'fr-6': { bestScore: 100 } as StatsResponse,
      });
      service.start('fr', 6, true).subscribe();
      play('ARDIN');

      expect(service.totals()).toEqual({
        total: 20_000 + service.finished()!.score,
        record: true,
      });

      service.start('fr', 6, true).subscribe();
      expect(service.totals()).toBeNull();
    });

    it('has no total nor record for a guest (CA-46)', () => {
      service.start('fr', 6, true).subscribe();
      play('ARDIN');

      expect(service.totals()).toBeNull();
    });

    it('keeps a game lost with a score of 0', () => {
      service.start('fr', 6, true).subscribe();
      ['OUETS', 'AUNES', 'UMEAU', 'OUEUR', 'ETONS', 'UPONS'].forEach(play);

      expect(service.finished()).toMatchObject({ result: 'lost', score: 0 });
      expect(storage().played('guest')['fr-6']?.words).toEqual(['JARDIN']);
    });

    it('keeps the games of a signed-in player in their profile', () => {
      session.set({ profile: 'user:u1', name: 'Ada' });
      service.start('fr', 6, true).subscribe();
      play('ARDIN');

      expect(storage().games('user:u1')).toHaveLength(1);
      expect(storage().games('user:u1')[0].fromGuest).toBe(false);
      expect(storage().games('guest')).toEqual([]);
    });

    it('forgets the game just over when a new one starts', () => {
      service.start('fr', 6, true).subscribe();
      play('ARDIN');

      service.start('fr', 6, true).subscribe();

      expect(service.finished()).toBeNull();
    });

    it('draws a word not played yet', () => {
      vi.spyOn(TestBed.inject(DictionaryService), 'get').mockReturnValue(
        of({ ...dictionary, solutions: ['JARDIN', 'JOUETS'] }),
      );
      storage().savePlayed('guest', { 'fr-6': { resetAt: null, words: ['JARDIN'] } });

      service.start('fr', 6, true).subscribe();

      expect(service.game()?.word).toBe('JOUETS');
    });

    it('starts a new cycle once every word has been played (CA-54)', () => {
      vi.setSystemTime(new Date('2026-12-06T10:00:00.000Z'));
      storage().savePlayed('guest', {
        'fr-6': { resetAt: null, words: ['JARDIN'] },
        'en-5': { resetAt: null, words: ['HEART'] },
      });

      service.start('fr', 6, true).subscribe();

      expect(service.game()?.word).toBe('JARDIN');
      expect(storage().played('guest')).toEqual({
        'fr-6': { resetAt: '2026-12-06T10:00:00.000Z', words: [] },
        'en-5': { resetAt: null, words: ['HEART'] },
      });
      expect(enqueue).toHaveBeenCalledWith('guest', {
        kind: 'cycleReset',
        lang: 'fr',
        wordLength: 6,
        resetAt: '2026-12-06T10:00:00.000Z',
      });
    });

    it('replays in the same language and length, the clock running (CA-38)', () => {
      service.start('fr', 6, true).subscribe();
      play('ARDIN');

      service.replay().subscribe();
      vi.advanceTimersByTime(5000);

      expect(service.game()).toMatchObject({ lang: 'fr', wordLength: 6, guesses: [], input: 'J' });
      expect(service.finished()).toBeNull();
      expect(service.elapsedMs()).toBe(5000);
    });

    it('replays with the first letter setting of the moment (CA-100)', () => {
      service.start('fr', 6, true).subscribe();
      TestBed.inject(SettingsService).update({ firstLetterGiven: false });
      expect(service.game()?.input).toBe('J');
      play('ARDIN');

      service.replay().subscribe();

      expect(service.game()).toMatchObject({ firstLetterGiven: false, input: '' });
    });

    it('replays nothing without a game', () => {
      const done = vi.fn();

      service.replay().subscribe({ complete: done });

      expect(done).toHaveBeenCalled();
      expect(service.game()).toBeNull();
    });

    it('keeps an abandoned game as lost with its word played (CA-32)', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      vi.advanceTimersByTime(30_000);
      play('OUETS');

      service.abandon();

      expect(service.status()).toBe('abandoned');
      expect(service.finished()).toMatchObject({
        result: 'abandoned',
        guesses: ['JOUETS'],
        score: 0,
        durationSeconds: 31,
      });
      expect(storage().games('guest')).toHaveLength(1);
      expect(storage().played('guest')['fr-6']?.words).toEqual(['JARDIN']);
    });

    it('ignores any input once abandoned', () => {
      service.start('fr', 6, true).subscribe();
      service.abandon();

      typeWord(service, 'ARDIN');
      service.submit();

      expect(service.game()?.input).toBe('J');
      expect(service.game()?.guesses).toEqual([]);
    });

    it('abandons neither while revealing nor once over', () => {
      service.start('fr', 6, true).subscribe();
      typeWord(service, 'OUETS');
      service.submit();

      service.abandon();
      expect(service.finished()).toBeNull();

      vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
      play('ARDIN');
      service.abandon();
      expect(service.finished()?.result).toBe('won');
      expect(storage().games('guest')).toHaveLength(1);
    });
  });

  describe('profile of the device changing', () => {
    function storage(): StorageService {
      return TestBed.inject(StorageService);
    }

    it('drops the game of an account that left, and saves nothing for the next one (CA-134)', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      typeWord(service, 'AUNES');
      service.submit();
      expect(service.revealing()).toBe(true);

      session.set({ profile: 'user:B' });
      TestBed.tick();

      expect(service.game()).toBeNull();
      expect(service.revealing()).toBe(false);
      expect(service.finished()).toBeNull();
      expect(service.elapsedMs()).toBe(0);
      service.typeLetter('A');
      expect(storage().current('user:B')).toBeNull();
    });

    it('loads the game of the new profile, if any', () => {
      service.start('fr', 6, true).subscribe();
      const other = { ...service.game()!, id: 'other', input: 'JA' };
      storage().saveCurrent('user:B', other);

      session.set({ profile: 'user:B' });
      TestBed.tick();

      expect(service.game()).toEqual(other);
      service.typeLetter('R');
      expect(storage().current('user:B')?.input).toBe('JAR');
    });

    it('keeps the game of a guest who signs in, moved to the account (CA-137)', () => {
      service.start('fr', 6, true).subscribe();
      typeWord(service, 'AUNES');
      service.submit();
      storage().moveCurrent('guest', 'user:B');

      session.set({ profile: 'user:B' });
      TestBed.tick();

      expect(service.game()?.guesses).toEqual(['JAUNES']);
      expect(service.revealing()).toBe(true);
    });
  });

  describe('game being played', () => {
    function saved(): CurrentGame | null {
      return TestBed.inject(StorageService).current('guest');
    }

    it('is saved at each key, guess and pause, with the time shown', () => {
      service.start('fr', 6, true).subscribe();
      expect(saved()?.input).toBe('J');
      service.resume();
      vi.advanceTimersByTime(4000);

      service.typeLetter('O');
      expect(saved()).toMatchObject({ input: 'JO', elapsedMs: 4000 });

      play('UETS');
      expect(saved()?.guesses).toEqual(['JOUETS']);

      vi.advanceTimersByTime(1000);
      service.pause();
      expect(saved()?.elapsedMs).toBe(4000 + REVEAL_STEP_MS * 6 + 1000);
    });

    it('is removed once the game is over', () => {
      service.start('fr', 6, true).subscribe();
      play('ARDIN');

      expect(saved()).toBeNull();
    });

    it('is dropped without a trace when cancelled (CA-34)', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();

      service.cancel();

      expect(service.game()).toBeNull();
      expect(service.status()).toBeNull();
      expect(saved()).toBeNull();
      expect(TestBed.inject(StorageService).games('guest')).toEqual([]);
      expect(TestBed.inject(StorageService).played('guest')).toEqual({});
    });

    it('is removed once the game is abandoned', () => {
      service.start('fr', 6, true).subscribe();
      service.abandon();

      expect(saved()).toBeNull();
    });

    it('is saved in the profile of a signed-in player', () => {
      session.set({ profile: 'user:u1', name: 'Ada' });
      service.start('fr', 6, true).subscribe();

      expect(TestBed.inject(StorageService).current('user:u1')).not.toBeNull();
      expect(saved()).toBeNull();
    });

    it('comes back when the app opens again (CA-36)', () => {
      service.start('fr', 6, true).subscribe();
      service.resume();
      play('AUNES');
      typeWord(service, 'OU');
      vi.advanceTimersByTime(60_000);
      service.pause();

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: DictionaryService, useValue: { get: () => of(dictionary) } },
          { provide: AuthService, useValue: { session } },
          { provide: SyncService, useValue: { enqueue, refreshStats } },
          { provide: SyncService, useValue: { enqueue, refreshStats } },
        ],
      });
      const reopened = TestBed.inject(GameService);

      expect(reopened.game()).toMatchObject({ guesses: ['JAUNES'], input: 'JOU' });
      expect(reopened.keyboard().get('A')).toBe('correct');
      expect(reopened.elapsedMs()).toBe(REVEAL_STEP_MS * 6 + 60_000);
      expect(reopened.revealing()).toBe(false);

      typeWord(reopened, 'ETX');
      expect(reopened.submit()).toBe('unknownWord');
      reopened.deleteLetter();
      reopened.typeLetter('S');
      expect(reopened.submit()).toBeNull();
    });

    it('keeps the game when its dictionary cannot be loaded', () => {
      service.start('fr', 6, true).subscribe();

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: DictionaryService, useValue: { get: () => throwError(() => new Error('x')) } },
          { provide: AuthService, useValue: { session } },
          { provide: SyncService, useValue: { enqueue, refreshStats } },
          { provide: SyncService, useValue: { enqueue, refreshStats } },
        ],
      });
      const reopened = TestBed.inject(GameService);

      expect(reopened.game()?.input).toBe('J');
      expect(reopened.submit()).toBeNull();
    });
  });
});
