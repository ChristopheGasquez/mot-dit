import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { Router } from '@angular/router';
import { catchError, EMPTY, switchMap } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { LanguageService } from '../../core/services/language.service';

// Provisional home page for the sign-in test (MD-005), replaced by the real one (MD-201)
@Component({
  imports: [TranslocoPipe],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  readonly #destroyRef = inject(DestroyRef);
  readonly #game = inject(GameService);
  readonly #language = inject(LanguageService);
  readonly #router = inject(Router);

  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;
  protected readonly signOutFailed = signal(false);
  protected readonly playing = computed(() => this.#game.status() === 'playing');

  // Provisional defaults until the home page choices (MD-201) and the settings (MD-205)
  protected play(): void {
    if (this.playing()) {
      void this.#router.navigate(['/game']);
      return;
    }
    this.#game
      .start(this.#language.lang(), 8, true)
      .pipe(
        switchMap(() => this.#router.navigate(['/game'])),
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
