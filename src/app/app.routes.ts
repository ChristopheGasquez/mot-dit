import { Routes } from '@angular/router';

import { gameGuard } from './core/guards/game.guard';
import { Game } from './features/game/game';
import { Home } from './features/home/home';

export const routes: Routes = [
  { path: '', title: 'Mot Dit', component: Home },
  { path: 'game', title: 'Mot Dit', component: Game, canActivate: [gameGuard] },
  { path: '**', redirectTo: '' },
];
