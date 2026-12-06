import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { GameService } from '../services/game.service';

/**
 * First navigation only: a game being played opens at once (CA-91). Back home later, it stays
 * home ("Resume", CA-37). First launch → rules comes with MD-202.
 */
export const startGuard: CanActivateFn = () => {
  const router = inject(Router);
  const playing = inject(GameService).status() === 'playing';
  return !router.navigated && playing ? router.createUrlTree(['/game']) : true;
};
