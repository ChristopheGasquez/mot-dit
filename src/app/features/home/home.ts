import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { catchError, EMPTY, filter, switchMap, tap } from 'rxjs';

import { Lang, Prefs, WordLength } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { SettingsService } from '../../core/services/settings.service';

// The account part stays provisional until the player menu (MD-203)
@Component({
  imports: [RouterLink, RouterOutlet, TranslocoPipe],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  readonly #confirm = inject(ConfirmService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #game = inject(GameService);
  readonly #router = inject(Router);
  readonly #settings = inject(SettingsService);

  protected readonly auth = inject(AuthService);
  protected readonly prefs = this.#settings.prefs;
  protected readonly langs: Lang[] = ['fr', 'en'];
  protected readonly lengths: WordLength[] = [5, 6, 7, 8];
  protected readonly online = inject(ConnectivityService).online;
  protected readonly signOutFailed = signal(false);
  protected readonly playing = computed(() => this.#game.status() === 'playing');

  // The first letter stays given until the settings window (MD-205)
  protected play(): void {
    if (this.playing()) {
      void this.#router.navigate(['/game']);
      return;
    }
    const { wordLang, wordLength } = this.prefs();
    this.#game
      .start(wordLang, wordLength, true)
      .pipe(
        switchMap(() => this.#router.navigate(['/game'])),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe();
  }

  /** Another language or length; a game being played gives way to it (CA-34, CA-35). */
  protected choose(changes: Partial<Prefs>): void {
    const game = this.#game.game();
    if (!this.playing() || !game) {
      this.#settings.update(changes);
      return;
    }
    if (game.guesses.length === 0) {
      this.#game.cancel();
      this.#settings.update(changes);
      return;
    }
    this.#confirm
      .ask('confirm.changeSettings')
      .pipe(
        filter(Boolean),
        tap(() => {
          this.#game.abandon();
          this.#settings.update(changes);
        }),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe();
  }

  protected signOut(): void {
    this.signOutFailed.set(false);
    this.auth
      .logout()
      .pipe(
        catchError(() => {
          this.signOutFailed.set(true);
          return EMPTY;
        }),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe();
  }
}
