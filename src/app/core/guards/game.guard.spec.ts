import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';

import { CurrentGame, FinishedGame } from '../models/motdit.model';
import { GameService } from '../services/game.service';
import { gameEndGuard, gameGuard } from './game.guard';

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

describe('gameEndGuard', () => {
  const finished = signal<FinishedGame | null>(null);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: GameService, useValue: { finished } }],
    });
  });

  function check(): ReturnType<typeof gameEndGuard> {
    return TestBed.runInInjectionContext(() =>
      gameEndGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('opens the end window of a game just over', () => {
    finished.set({
      id: 'g1',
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
      playedAt: '2026-12-06T10:00:00.000Z',
    });

    expect(check()).toBe(true);
  });

  it('goes back to the game otherwise', () => {
    finished.set(null);

    const result = check() as UrlTree;

    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/game');
  });
});
