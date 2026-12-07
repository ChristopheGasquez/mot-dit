import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { GameService } from '../services/game.service';
import { StorageService } from '../services/storage.service';

/**
 * First navigation to the home page only: a game being played opens at once (CA-91), the rules
 * at first launch (CA-90). Back home later, it stays home ("Resume", CA-37).
 */
export const startGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  // Also guards /rules, its child: no redirect there, nor any loop
  if (router.navigated || state.url !== '/') {
    return true;
  }
  if (inject(GameService).status() === 'playing') {
    return router.createUrlTree(['/game']);
  }
  return inject(StorageService).onboarded() ? true : router.createUrlTree(['/rules']);
};
