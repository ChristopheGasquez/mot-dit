import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { GameService } from '../services/game.service';

/** /game without a game being played goes back home. */
export const gameGuard: CanActivateFn = () =>
  inject(GameService).game() ? true : inject(Router).createUrlTree(['/']);
