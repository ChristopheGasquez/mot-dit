import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { FinishedGame, Lang, WordLength } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { LanguageService } from '../../core/services/language.service';
import { SettingsService } from '../../core/services/settings.service';
import { StorageService } from '../../core/services/storage.service';
import { SyncService } from '../../core/services/sync.service';
import { formatDuration } from '../../core/utils/format-duration';
import { StatsHistory } from './stats-history/stats-history';
import { StatsInvite } from './stats-invite/stats-invite';

/** Statistics and history of a signed-in player, an invitation for a guest (CA-60 to CA-69). */
@Component({
  imports: [StatsHistory, StatsInvite, TranslocoPipe],
  selector: 'app-stats',
  styleUrl: './stats.scss',
  templateUrl: './stats.html',
  // Focused at each page change (App)
  host: { tabindex: '-1' },
})
export class Stats {
  readonly #language = inject(LanguageService);
  readonly #location = inject(Location);
  readonly #online = inject(ConnectivityService).online;
  readonly #router = inject(Router);
  readonly #settings = inject(SettingsService);
  readonly #storage = inject(StorageService);
  readonly #sync = inject(SyncService);

  protected readonly auth = inject(AuthService);
  protected readonly langs: Lang[] = ['fr', 'en'];
  protected readonly lengths: (WordLength | 'all')[] = ['all', 5, 6, 7, 8];

  // On the last game played, else on the choice made at home (CA-62)
  readonly #last = this.#lastGame();
  protected readonly lang = signal<Lang>(this.#last.lang);
  protected readonly length = signal<WordLength | 'all'>(this.#last.wordLength);

  // Online, fresh from the server; meanwhile, and offline, the last ones received (CA-69)
  readonly #fetched = rxResource({
    params: () =>
      this.auth.verified() && this.#online()
        ? { lang: this.lang(), length: this.length() }
        : undefined,
    stream: ({ params }) => this.#sync.stats(params.lang, params.length),
  });
  protected readonly stats = computed(
    () =>
      (this.#fetched.hasValue() ? this.#fetched.value() : undefined) ??
      this.#storage.stats(this.auth.session().profile)[`${this.lang()}-${this.length()}`],
  );
  protected readonly loading = this.#fetched.isLoading;

  protected readonly figures = computed(() => {
    const stats = this.stats();
    if (!stats) {
      return [];
    }
    const lang = this.#language.lang();
    const number = (value: number) => value.toLocaleString(lang);
    // No game won: no time to show (CA-68)
    const time = (seconds: number | null) => (seconds === null ? '–' : formatDuration(seconds));
    return [
      { label: 'stats.kpi.played', value: number(stats.played) },
      {
        label: 'stats.kpi.winRate',
        value: new Intl.NumberFormat(lang, { style: 'percent' }).format(stats.winRate),
      },
      { label: 'stats.kpi.currentStreak', value: number(stats.currentStreak) },
      { label: 'stats.kpi.bestStreak', value: number(stats.bestStreak) },
      { label: 'stats.kpi.averageTime', value: time(stats.averageTimeSeconds) },
      { label: 'stats.kpi.bestTime', value: time(stats.bestTimeSeconds) },
      { label: 'stats.kpi.totalScore', value: number(stats.totalScore) },
      { label: 'stats.kpi.bestScore', value: number(stats.bestScore ?? 0) },
    ];
  });

  // Wins in 1 to 6 tries, then games lost or abandoned; the most frequent try count lit
  protected readonly distribution = computed(() => {
    const distribution = this.stats()?.distribution;
    if (!distribution) {
      return [];
    }
    const rows = [
      ...distribution.tries.map((count, index) => ({
        label: String(index + 1),
        count,
        lost: false,
      })),
      { label: '×', count: distribution.lost + distribution.abandoned, lost: true },
    ];
    const max = Math.max(...rows.map((row) => row.count), 1);
    const top = Math.max(...distribution.tries);
    return rows.map((row) => ({
      ...row,
      width: (row.count / max) * 100,
      top: !row.lost && row.count > 0 && row.count === top,
    }));
  });

  /** Back where the player came from (their game, CA-66); home when opened from a link. */
  protected back(): void {
    if (this.#router.lastSuccessfulNavigation()?.previousNavigation) {
      this.#location.back();
    } else {
      void this.#router.navigate(['/']);
    }
  }

  #lastGame(): { lang: Lang; wordLength: WordLength } {
    const last = this.#storage
      .games(this.auth.session().profile)
      .reduce<FinishedGame | undefined>(
        (latest, game) => (!latest || game.playedAt > latest.playedAt ? game : latest),
        undefined,
      );
    const { wordLang, wordLength } = this.#settings.prefs();
    return last ?? { lang: wordLang, wordLength };
  }
}
