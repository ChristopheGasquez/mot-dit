import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameService } from '../../core/services/game.service';
import { Grid } from './grid/grid';
import { Keyboard, KeyboardLayout } from './keyboard/keyboard';

@Component({
  imports: [RouterLink, TranslocoPipe, Grid, Keyboard],
  selector: 'app-game',
  styleUrl: './game.scss',
  templateUrl: './game.html',
})
export class Game {
  protected readonly service = inject(GameService);

  // The 'auto' layout follows the word language; the setting comes with lot 2
  protected readonly layout = computed<KeyboardLayout>(() =>
    this.service.game()?.lang === 'en' ? 'qwerty' : 'azerty',
  );
}
