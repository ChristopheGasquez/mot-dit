import { TestBed } from '@angular/core/testing';

import { FinishedGame } from '../models/motdit.model';
import { StorageService } from './storage.service';

function finished(id: string, playedAt: string): FinishedGame {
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
    playedAt,
  };
}

describe('StorageService', () => {
  let storage: StorageService;

  beforeEach(() => {
    storage = TestBed.inject(StorageService);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('reads the session it saved', () => {
    storage.saveSession({ profile: 'user:1', name: 'Ada' });

    expect(storage.session()).toEqual({ profile: 'user:1', name: 'Ada' });
  });

  it('starts as a guest', () => {
    expect(storage.session()).toEqual({ profile: 'guest' });
  });

  it('starts as a guest when the stored session is corrupted', () => {
    localStorage.setItem('motdit:session', '{not json');

    expect(storage.session()).toEqual({ profile: 'guest' });
  });

  it('removes the keys of one profile only', () => {
    localStorage.setItem('motdit:user:1:games', '[]');
    localStorage.setItem('motdit:user:1:queue', '[]');
    localStorage.setItem('motdit:user:12:games', '[]');
    localStorage.setItem('motdit:guest:games', '[]');
    localStorage.setItem('motdit:prefs', '{}');

    storage.removeProfile('user:1');

    expect(Object.keys(localStorage).sort()).toEqual([
      'motdit:guest:games',
      'motdit:prefs',
      'motdit:user:12:games',
    ]);
  });

  it('keeps going when the storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    vi.spyOn(Object, 'keys').mockImplementationOnce(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(() => storage.saveSession({ profile: 'user:1' })).not.toThrow();
    expect(storage.session()).toEqual({ profile: 'guest' });
    expect(() => storage.removeProfile('user:1')).not.toThrow();
  });

  describe('finished games', () => {
    it('has none at first', () => {
      expect(storage.games('guest')).toEqual([]);
    });

    it('reads the games it added', () => {
      const game = finished('g1', '2026-12-06T10:00:00.000Z');

      storage.addGame('guest', game);

      expect(storage.games('guest')).toEqual([game]);
      expect(storage.games('user:1')).toEqual([]);
    });

    it('keeps the 200 most recent games', () => {
      const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString();
      for (let i = 1; i <= 200; i++) {
        storage.addGame('guest', finished(`g${i}`, day(i)));
      }

      storage.addGame('guest', finished('old', day(0)));
      expect(storage.games('guest').map((game) => game.id)).not.toContain('old');

      storage.addGame('guest', finished('g201', day(201)));
      const ids = storage.games('guest').map((game) => game.id);
      expect(ids).toHaveLength(200);
      expect(ids[0]).toBe('g2');
      expect(ids.at(-1)).toBe('g201');
    });

    it('reads a corrupted list as empty', () => {
      localStorage.setItem('motdit:guest:games', '{not json');

      expect(storage.games('guest')).toEqual([]);
    });
  });

  it('replaces the games, the 200 most recent kept by date of play', () => {
    const games = Array.from(
      { length: 201 },
      (_, i) =>
        ({
          id: `${i}`,
          playedAt: `2026-12-01T10:00:${String(i % 60).padStart(2, '0')}.${String(i).padStart(3, '0')}Z`,
        }) as never,
    ).reverse();

    storage.saveGames('user:1', games);

    const kept = storage.games('user:1');
    expect(kept).toHaveLength(200);
    expect(kept.map(({ playedAt }) => playedAt)).toEqual(
      [...kept.map(({ playedAt }) => playedAt)].sort(),
    );
  });

  it('removes the game data of a profile, its game being played and the others aside', () => {
    for (const key of ['games', 'played', 'stats', 'queue', 'current']) {
      localStorage.setItem(`motdit:user:1:${key}`, '[]');
    }
    localStorage.setItem('motdit:user:2:games', '[]');

    storage.removeGameData('user:1');

    expect(Object.keys(localStorage).sort()).toEqual([
      'motdit:user:1:current',
      'motdit:user:2:games',
    ]);
  });

  it('reads the stats it saved, per profile', () => {
    const stats = { 'all-all': { played: 3 } } as never;
    expect(storage.stats('user:1')).toEqual({});

    storage.saveStats('user:1', stats);

    expect(storage.stats('user:1')).toEqual(stats);
    expect(storage.stats('user:2')).toEqual({});
  });

  it('reads the queue it saved, per profile', () => {
    const reset = { kind: 'cycleReset', lang: 'fr', wordLength: 6, resetAt: 'x' } as const;
    expect(storage.queue('user:1')).toEqual([]);

    storage.saveQueue('user:1', [reset]);

    expect(storage.queue('user:1')).toEqual([reset]);
    expect(storage.queue('user:2')).toEqual([]);
  });

  it('knows whether the rules were seen on the device', () => {
    expect(storage.onboarded()).toBe(false);

    storage.saveOnboarded();

    expect(storage.onboarded()).toBe(true);
  });

  describe('preferences', () => {
    it('reads the preferences it saved', () => {
      expect(storage.prefs()).toEqual({});

      const prefs = {
        uiLang: 'fr' as const,
        wordLang: 'en' as const,
        wordLength: 5 as const,
        firstLetterGiven: true,
        keyboard: 'auto' as const,
        sound: true,
        vibration: true,
        reducedMotion: 'system' as const,
      };
      storage.savePrefs(prefs);

      expect(storage.prefs()).toEqual(prefs);
    });

    it('reads corrupted preferences as none', () => {
      localStorage.setItem('motdit:prefs', '{not json');

      expect(storage.prefs()).toEqual({});
    });
  });

  describe('game being played', () => {
    const GAME = {
      id: 'g1',
      lang: 'fr' as const,
      wordLength: 5 as const,
      word: 'COEUR',
      firstLetterGiven: true,
      guesses: [],
      input: 'CA',
      elapsedMs: 4000,
    };

    it('reads the game it saved, per profile, until removed', () => {
      expect(storage.current('guest')).toBeNull();

      storage.saveCurrent('guest', GAME);
      expect(storage.current('guest')).toEqual(GAME);
      expect(storage.current('user:1')).toBeNull();

      storage.removeCurrent('guest');
      expect(storage.current('guest')).toBeNull();
    });

    it('moves the game being played to another profile (CA-137)', () => {
      storage.moveCurrent('guest', 'user:1');
      expect(storage.current('user:1')).toBeNull();

      storage.saveCurrent('guest', GAME);
      storage.moveCurrent('guest', 'user:1');

      expect(storage.current('user:1')).toEqual(GAME);
      expect(storage.current('guest')).toBeNull();
    });

    it('reads a corrupted game as none', () => {
      localStorage.setItem('motdit:guest:current', '{not json');

      expect(storage.current('guest')).toBeNull();
    });

    it('keeps going when the storage is blocked', () => {
      vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(() => storage.removeCurrent('guest')).not.toThrow();
    });
  });

  describe('played words', () => {
    it('has none at first', () => {
      expect(storage.played('guest')).toEqual({});
    });

    it('reads the words it saved', () => {
      storage.savePlayed('user:1', { 'fr-5': { resetAt: null, words: ['COEUR'] } });

      expect(storage.played('user:1')).toEqual({ 'fr-5': { resetAt: null, words: ['COEUR'] } });
      expect(storage.played('guest')).toEqual({});
    });
  });
});
