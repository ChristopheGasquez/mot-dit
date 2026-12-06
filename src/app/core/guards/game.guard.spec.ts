import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';

import { CurrentGame } from '../models/motdit.model';
import { GameService } from '../services/game.service';
import { gameGuard } from './game.guard';

describe('gameGuard', () => {
  const game = signal<CurrentGame | null>(null);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: GameService, useValue: { game } }],
    });
  });

  function check(): ReturnType<typeof gameGuard> {
    return TestBed.runInInjectionContext(() =>
      gameGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('opens the game being played', () => {
    game.set({
      id: 'g1',
      lang: 'fr',
      wordLength: 5,
      word: 'COEUR',
      firstLetterGiven: true,
      guesses: [],
      input: 'C',
      elapsedMs: 0,
    });

    expect(check()).toBe(true);
  });

  it('goes back home without a game', () => {
    game.set(null);

    const result = check() as UrlTree;

    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/');
  });
});
