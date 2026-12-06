import { TestBed } from '@angular/core/testing';

import { StorageService } from './storage.service';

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
});
