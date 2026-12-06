import { Routes } from '@angular/router';

import { gameEndGuard, gameGuard } from './core/guards/game.guard';
import { startGuard } from './core/guards/start.guard';
import { Game } from './features/game/game';
import { Home } from './features/home/home';
import { RoutedDialog } from './shared/components/routed-dialog/routed-dialog';

const endOfGame = () => import('./features/game/end-of-game/end-of-game').then((m) => m.EndOfGame);
// Focus on Replay: Enter starts the next game
const endOfGameConfig = {
  ariaLabelledBy: 'end-of-game-title',
  backdropClass: 'dialog-backdrop',
  autoFocus: '.end__replay',
};

export const routes: Routes = [
  { path: '', title: 'Mot Dit', component: Home, canActivate: [startGuard] },
  {
    path: 'game',
    title: 'Mot Dit',
    component: Game,
    canActivate: [gameGuard],
    children: [
      {
        path: 'end',
        component: RoutedDialog,
        canActivate: [gameEndGuard],
        data: { dialog: endOfGame, config: endOfGameConfig },
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
