import { Routes } from '@angular/router';

import { Home } from './features/home/home';

export const routes: Routes = [
  { path: '', title: 'Mot Dit', component: Home },
  { path: '**', redirectTo: '' },
];
