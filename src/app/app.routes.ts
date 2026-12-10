import { Routes } from '@angular/router';

import { confirmGuard } from './core/guards/confirm.guard';
import { gameEndGuard, gameGuard } from './core/guards/game.guard';
import { startGuard } from './core/guards/start.guard';
import { Game } from './features/game/game';
import { Home } from './features/home/home';
import { RoutedDialog } from './shared/components/routed-dialog/routed-dialog';

const endOfGame = () => import('./features/game/end-of-game/end-of-game').then((m) => m.EndOfGame);
// Focus on Replay: Enter starts the next game
const endOfGameConfig = {
  ariaLabelledBy: 'end-of-game-title',
  // The word is read with the title when the window opens (CA-108)
  ariaDescribedBy: 'end-of-game-word',
  backdropClass: 'dialog-backdrop',
  autoFocus: '.end__replay',
};

const rules = () => import('./features/rules/rules').then((m) => m.Rules);
// Focus on "Let's go": Enter closes the rules at first launch
const rulesConfig = {
  ariaLabelledBy: 'rules-title',
  backdropClass: 'dialog-backdrop',
  panelClass: 'dialog-pane--sheet',
  autoFocus: '.rules__start',
};

const about = () => import('./features/about/about').then((m) => m.About);
const aboutConfig = {
  ariaLabelledBy: 'about-title',
  backdropClass: 'dialog-backdrop',
  panelClass: 'dialog-pane--sheet',
};

const stats = () => import('./features/stats/stats').then((m) => m.Stats);

const settings = () => import('./features/settings/settings').then((m) => m.Settings);
const settingsConfig = {
  ariaLabelledBy: 'settings-title',
  backdropClass: 'dialog-backdrop',
  panelClass: 'dialog-pane--sheet',
};

export const routes: Routes = [
  {
    path: '',
    title: 'Mot Dit',
    component: Home,
    canActivate: [startGuard],
    canDeactivate: [confirmGuard],
    children: [
      { path: 'rules', component: RoutedDialog, data: { dialog: rules, config: rulesConfig } },
      {
        path: 'settings',
        component: RoutedDialog,
        data: { dialog: settings, config: settingsConfig },
      },
      { path: 'about', component: RoutedDialog, data: { dialog: about, config: aboutConfig } },
    ],
  },
  {
    path: 'game',
    title: 'Mot Dit',
    component: Game,
    canActivate: [gameGuard],
    canDeactivate: [confirmGuard],
    children: [
      { path: 'rules', component: RoutedDialog, data: { dialog: rules, config: rulesConfig } },
      {
        path: 'settings',
        component: RoutedDialog,
        data: { dialog: settings, config: settingsConfig },
      },
      { path: 'about', component: RoutedDialog, data: { dialog: about, config: aboutConfig } },
      {
        path: 'end',
        component: RoutedDialog,
        canActivate: [gameEndGuard],
        data: { dialog: endOfGame, config: endOfGameConfig },
      },
    ],
  },
  // Lazy: the statistics screen is opened far less often than the game
  { path: 'stats', title: 'Mot Dit', loadComponent: stats },
  { path: '**', redirectTo: '' },
];
