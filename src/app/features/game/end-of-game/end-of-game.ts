import { Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { switchMap } from 'rxjs';

import { MOTDIT } from '../../../core/models/motdit.constants';
import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { GameService } from '../../../core/services/game.service';
import { LanguageService } from '../../../core/services/language.service';
import { formatDuration } from '../../../core/utils/format-duration';

@Component({
  imports: [RouterLink, TranslocoPipe],
  selector: 'app-end-of-game',
  styleUrl: './end-of-game.scss',
  templateUrl: './end-of-game.html',
  host: { class: 'dialog' },
})
export class EndOfGame {
  readonly #destroyRef = inject(DestroyRef);
  readonly #language = inject(LanguageService);
  readonly #router = inject(Router);
  readonly #service = inject(GameService);

  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;
  protected readonly game = this.#service.finished;
  protected readonly maxTries = MOTDIT.MAX_TRIES;

  protected readonly letters = computed(() => [...(this.game()?.word ?? '')]);
  protected readonly time = computed(() => formatDuration(this.game()?.durationSeconds ?? 0));
  // "1 089" in French, "1,089" in English
  protected readonly score = computed(() =>
    (this.game()?.score ?? 0).toLocaleString(this.#language.lang()),
  );
  protected readonly totals = this.#service.totals;
  protected readonly total = computed(() =>
    this.totals()?.total?.toLocaleString(this.#language.lang()),
  );

  protected replay(): void {
    this.#service
      .replay()
      .pipe(
        switchMap(() => this.#router.navigate(['/game'])),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe();
  }
}
