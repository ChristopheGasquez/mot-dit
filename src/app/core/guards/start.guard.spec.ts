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
import { startGuard } from './start.guard';

describe('startGuard', () => {
  const status = signal<GameStatus | null>(null);

  beforeEach(() => {
    status.set(null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: GameService, useValue: { status } }],
    });
  });

  function check(): ReturnType<typeof startGuard> {
    return TestBed.runInInjectionContext(() =>
      startGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('opens the game being played at once (CA-91)', () => {
    status.set('playing');

    const result = check() as UrlTree;

    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/game');
  });

  it('stays home without a game being played', () => {
    status.set('won');

    expect(check()).toBe(true);
  });

  it('stays home after the first navigation (CA-37)', () => {
    status.set('playing');
    vi.spyOn(TestBed.inject(Router), 'navigated', 'get').mockReturnValue(true);

    expect(check()).toBe(true);
  });
});
