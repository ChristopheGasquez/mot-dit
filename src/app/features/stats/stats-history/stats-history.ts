import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { finalize } from 'rxjs';

import { FinishedGame, Lang, WordLength } from '../../../core/models/motdit.model';
import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { LanguageService } from '../../../core/services/language.service';
import { StorageService } from '../../../core/services/storage.service';
import { SyncService } from '../../../core/services/sync.service';
import { formatDuration } from '../../../core/utils/format-duration';
import { formatPlayedAt } from '../../../core/utils/format-played-at';

/**
 * Games of the filter, the most recent first: those kept on the device, offline too; online, the
 * older ones of the account page by page as the end of the list comes into view (CA-67, CA-69).
 */
@Component({
  imports: [TranslocoPipe],
  selector: 'app-stats-history',
  styleUrl: './stats-history.scss',
  templateUrl: './stats-history.html',
})
export class StatsHistory {
  readonly #auth = inject(AuthService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #language = inject(LanguageService);
  readonly #online = inject(ConnectivityService).online;
  readonly #storage = inject(StorageService);
  readonly #sync = inject(SyncService);

  readonly lang = input.required<Lang>();
  readonly length = input.required<WordLength | 'all'>();
  /** Games counted by the server for the filter, when known: more to load beyond the device. */
  readonly played = input<number>();

  readonly #filter = computed(() => ({ lang: this.lang(), length: this.length() }));
  readonly #local = computed(() => {
    const { lang, length } = this.#filter();
    this.#sync.synced();
    return this.#storage
      .games(this.#auth.session().profile)
      .filter((game) => game.lang === lang && (length === 'all' || game.wordLength === length));
  });
  // Pages loaded from the server, started again for each filter
  readonly #loaded = linkedSignal({
    source: this.#filter,
    computation: () => ({ games: [] as FinishedGame[], page: 0, ended: false }),
  });
  readonly #loading = signal(false);
  readonly #endInView = signal(false);
  private readonly end = viewChild.required<ElementRef<HTMLElement>>('end');

  // A page may repeat games of the device, or shift when a game arrives: one line per game
  protected readonly games = computed(() => {
    const byId = new Map<string, FinishedGame>();
    for (const game of [...this.#local(), ...this.#loaded().games]) {
      if (!byId.has(game.id)) {
        byId.set(game.id, game);
      }
    }
    return [...byId.values()].sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  });

  protected readonly rows = computed(() => {
    const lang = this.#language.lang();
    const now = new Date();
    return this.games().map((game) => ({
      game,
      playedAt: formatPlayedAt(game.playedAt, now, lang),
      duration: formatDuration(game.durationSeconds),
      score: game.score.toLocaleString(lang),
    }));
  });

  readonly #more = computed(
    () =>
      this.#auth.verified() &&
      this.#online() &&
      !this.#loaded().ended &&
      (this.played() ?? 0) > this.games().length,
  );

  constructor() {
    effect((onCleanup) => {
      const observer = new IntersectionObserver(([entry]) =>
        this.#endInView.set(entry.isIntersecting),
      );
      observer.observe(this.end().nativeElement);
      onCleanup(() => observer.disconnect());
    });
    // Still in view after a page: the next one
    effect(() => {
      if (this.#endInView() && this.#more() && !this.#loading()) {
        untracked(() => this.#next());
      }
    });
  }

  #next(): void {
    const filter = this.#filter();
    const page = this.#loaded().page + 1;
    this.#loading.set(true);
    this.#sync
      .history(filter.lang, filter.length, page)
      .pipe(
        finalize(() => this.#loading.set(false)),
        takeUntilDestroyed(this.#destroyRef),
      )
      .subscribe({
        next: ({ data, meta }) => {
          if (this.#filter() === filter) {
            this.#loaded.update(({ games }) => ({
              games: [...games, ...data],
              page,
              ended: page >= meta.totalPages,
            }));
          }
        },
        // The games of the device stay; another filter, or another visit, tries again
        error: () => {
          if (this.#filter() === filter) {
            this.#loaded.update((loaded) => ({ ...loaded, ended: true }));
          }
        },
      });
  }
}
