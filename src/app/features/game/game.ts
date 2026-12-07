import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, tap } from 'rxjs';

import { ConfirmService } from '../../core/services/confirm.service';
import { GameService } from '../../core/services/game.service';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { Toast } from '../../shared/components/toast/toast';
import { PlayerMenu } from '../player-menu/player-menu';
import { Grid } from './grid/grid';
import { Keyboard, KeyboardLayout } from './keyboard/keyboard';
import { Timer } from './timer/timer';

@Component({
  imports: [RouterLink, RouterOutlet, TranslocoPipe, Grid, Keyboard, PlayerMenu, Timer, Toast],
  selector: 'app-game',
  styleUrl: './game.scss',
  templateUrl: './game.html',
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '(document:visibilitychange)': 'onVisibilityChange()',
    '(window:pagehide)': 'service.pause()',
  },
})
export class Game {
  readonly #confirm = inject(ConfirmService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #dialog = inject(Dialog);
  readonly #settings = inject(SettingsService);
  readonly #toast = inject(ToastService);

  protected readonly service = inject(GameService);
  protected readonly shaking = signal(false);
  protected readonly sound = computed(() => this.#settings.prefs().sound);

  // 'auto' follows the word language (CA-105); a forced layout stays (CA-106)
  protected readonly layout = computed<KeyboardLayout>(() => {
    const keyboard = this.#settings.prefs().keyboard;
    if (keyboard !== 'auto') {
      return keyboard;
    }
    return this.service.game()?.lang === 'en' ? 'qwerty' : 'azerty';
  });

  constructor() {
    // The clock counts only while the game shows (CA-41)
    this.service.resume();
    this.#destroyRef.onDestroy(() => this.service.pause());

    // The end window opens once the last guess has turned over
    const router = inject(Router);
    const route = inject(ActivatedRoute);
    effect(() => {
      if (this.service.finished() && !this.service.revealing()) {
        void untracked(() => router.navigate(['end'], { relativeTo: route }));
      }
    });
  }

  /** Same setting as Sounds in the settings, kept for the next visit (CA-101). */
  protected toggleSound(): void {
    this.#settings.update({ sound: !this.sound() });
  }

  protected onVisibilityChange(): void {
    if (document.hidden) {
      this.service.pause();
    } else {
      this.service.resume();
    }
  }

  /** After confirmation only; "Continue the game" leaves it as it was, clock included (CA-33). */
  protected abandon(): void {
    this.#confirm
      .ask('confirm.abandon')
      .pipe(
        filter(Boolean),
        tap(() => this.service.abandon()),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe();
  }

  /** Plays the current row; a refused one is told and shakes (CA-10 to CA-12). */
  protected submit(): void {
    const error = this.service.submit();
    if (error) {
      this.#toast.show(`game.messages.${error}`);
      this.shaking.set(true);
    }
  }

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
      this.submit();
    }
  }

  // Enter on a focused link or button keeps its native action (keyboard navigation)
  #activates(target: EventTarget | null): boolean {
    return target instanceof Element && !!target.closest('a, button');
  }
}
