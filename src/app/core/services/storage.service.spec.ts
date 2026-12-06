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
