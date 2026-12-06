import { Dialog } from '@angular/cdk/dialog';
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
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class Game {
  readonly #dialog = inject(Dialog);

  protected readonly service = inject(GameService);

  // The 'auto' layout follows the word language; the setting comes with lot 2
  protected readonly layout = computed<KeyboardLayout>(() =>
    this.service.game()?.lang === 'en' ? 'qwerty' : 'azerty',
  );

  /** The physical keyboard plays like the virtual one (CA-16 to CA-18). */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || this.#dialog.openDialogs.length) {
      return;
    }
    if (/^[a-z]$/i.test(event.key)) {
      this.service.typeLetter(event.key.toUpperCase());
    } else if (event.key === 'Backspace') {
      this.service.deleteLetter();
    } else if (event.key === 'Enter' && !this.#activates(event.target)) {
      // Without it, the button focused would also be clicked
      event.preventDefault();
      this.service.submit();
    }
  }

  // Enter on a focused link or button keeps its native action (keyboard navigation)
  #activates(target: EventTarget | null): boolean {
    return target instanceof Element && !!target.closest('a, button');
  }
}
