import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';

import { GameStatus } from '../models/motdit.model';
import { GameService } from '../services/game.service';
import { StorageService } from '../services/storage.service';
import { startGuard } from './start.guard';

describe('startGuard', () => {
  const status = signal<GameStatus | null>(null);

  beforeEach(() => {
    status.set(null);
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: GameService, useValue: { status } }],
    });
  });

  afterEach(() => localStorage.clear());

  function check(url = '/'): ReturnType<typeof startGuard> {
    return TestBed.runInInjectionContext(() =>
      startGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
  }

  function target(result: ReturnType<typeof startGuard>): string {
    return TestBed.inject(Router).serializeUrl(result as UrlTree);
  }

  describe('rules seen', () => {
    beforeEach(() => TestBed.inject(StorageService).saveOnboarded());

    it('opens the game being played at once (CA-91)', () => {
      status.set('playing');

      expect(target(check())).toBe('/game');
    });

    it('stays home without a game being played (CA-92)', () => {
      status.set('won');

      expect(check()).toBe(true);
    });

    it('stays home after the first navigation (CA-37)', () => {
      status.set('playing');
      vi.spyOn(TestBed.inject(Router), 'navigated', 'get').mockReturnValue(true);

      expect(check()).toBe(true);
    });
  });

  it('opens the rules at first launch (CA-90)', () => {
    expect(target(check())).toBe('/rules');
  });

  it('lets the rules open, without a loop', () => {
    expect(check('/rules')).toBe(true);
  });

  it('opens nothing by itself after the first navigation', () => {
    vi.spyOn(TestBed.inject(Router), 'navigated', 'get').mockReturnValue(true);

    expect(check()).toBe(true);
  });
});
