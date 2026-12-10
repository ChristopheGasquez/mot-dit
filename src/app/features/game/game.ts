import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, tap } from 'rxjs';

import { ConfirmService } from '../../core/services/confirm.service';
import { GameService } from '../../core/services/game.service';
import { HapticsService } from '../../core/services/haptics.service';
import { SettingsService } from '../../core/services/settings.service';
import { SoundService } from '../../core/services/sound.service';
import { ToastService } from '../../core/services/toast.service';
import { SessionBanner } from '../../shared/components/session-banner/session-banner';
import { Toast } from '../../shared/components/toast/toast';
import { UpdateBanner } from '../../shared/components/update-banner/update-banner';
import { PlayerMenu } from '../player-menu/player-menu';
import { Grid } from './grid/grid';
import { Keyboard, KeyboardLayout } from './keyboard/keyboard';
import { Timer } from './timer/timer';

// Spec: short for a found letter, none for an absent one, a double one for a refused word
const TILE_VIBRATION_MS = 30;
const REFUSED_VIBRATION = [30, 60, 30];

@Component({
  imports: [
    Grid,
    Keyboard,
    PlayerMenu,
    RouterLink,
    RouterOutlet,
    SessionBanner,
    Timer,
    Toast,
    TranslocoPipe,
    UpdateBanner,
  ],
  selector: 'app-game',
  styleUrl: './game.scss',
  templateUrl: './game.html',
  host: {
    // Focused at each page change (App)
    tabindex: '-1',
    '(document:keydown)': 'onKeydown($event)',
    '(document:visibilitychange)': 'onVisibilityChange()',
    '(window:pagehide)': 'service.pause()',
  },
})
export class Game {
  readonly #confirm = inject(ConfirmService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #dialog = inject(Dialog);
  readonly #haptics = inject(HapticsService);
  readonly #settings = inject(SettingsService);
  readonly #sound = inject(SoundService);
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
    // A game already over when the screen opens was heard then
    const overBefore = this.service.finished()?.id;
    // The game left with its account (switch, sign-out): nothing to show here any more
    effect(() => {
      if (!this.service.game()) {
        void untracked(() => router.navigate(['/']));
      }
    });
    effect(() => {
      const finished = this.service.finished();
      if (finished && !this.service.revealing()) {
        if (finished.id !== overBefore && finished.result !== 'abandoned') {
          untracked(() => this.#sound.play(finished.result === 'won' ? 'won' : 'lost'));
        }
        void untracked(() => router.navigate(['end'], { relativeTo: route }));
      }
    });

    // Each tile sounds its state as it turns over (CA-102)
    effect(() => {
      const revealed = this.service.revealed();
      if (!this.service.revealing() || revealed === 0) {
        return;
      }
      const state = untracked(() => this.service.evaluations().at(-1)?.[revealed - 1]);
      if (state) {
        this.#sound.play(state);
        if (state !== 'absent') {
          this.#haptics.vibrate(TILE_VIBRATION_MS);
        }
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
      this.#sound.play('refused');
      this.#haptics.vibrate(REFUSED_VIBRATION);
    }
  }

  /** The physical keyboard plays like the virtual one (CA-16 to CA-18). */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || this.#dialog.openDialogs.length) {
      return;
    }
    if (/^[a-z]$/i.test(event.key)) {
      this.#release(event.target);
      this.service.typeLetter(event.key.toUpperCase());
    } else if (event.key === 'Backspace') {
      this.#release(event.target);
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

  // Typing means playing: Enter then plays the row, not the button clicked or tabbed to before
  #release(target: EventTarget | null): void {
    if (this.#activates(target)) {
      (target as HTMLElement).blur();
    }
  }
}
