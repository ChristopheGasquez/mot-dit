import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, EMPTY, filter, switchMap, tap } from 'rxjs';

import { MOTDIT } from '../models/motdit.constants';
import { PostGamesResponse } from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { ConfirmService } from './confirm.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';
import { ToastService } from './toast.service';

/** Guest games joining the account at sign-in (CA-73 to CA-76, CA-136). */
@Injectable({ providedIn: 'root' })
export class AttachService {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);
  readonly #storage = inject(StorageService);
  readonly #confirm = inject(ConfirmService);
  readonly #toast = inject(ToastService);
  readonly #sync = inject(SyncService);

  offer(): void {
    const games = this.#storage.games('guest').slice(-MOTDIT.GAMES_PER_REQUEST_MAX);
    if (!games.length) {
      return;
    }
    this.#confirm
      .ask('confirm.attach', { count: games.length })
      .pipe(
        filter(Boolean),
        switchMap(() =>
          this.#http.post<PostGamesResponse>(`${this.#config.apiUrl}/motdit/games`, { games }),
        ),
        // Accepted, duplicates and rejected alike: the guest profile is done with
        tap(() => {
          this.#storage.removeProfile('guest');
          // The attached games come back with the account data and its stats
          this.#sync.push();
        }),
        catchError((error: unknown) => {
          // Nothing removed: the question comes back at the next sign-in
          const network = error instanceof HttpErrorResponse && error.status === 0;
          this.#toast.show(network ? 'api.network' : 'api.unknown');
          return EMPTY;
        }),
      )
      .subscribe();
  }
}
