import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, EMPTY, filter, switchMap, tap } from 'rxjs';

import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';
import { ConfirmService } from './confirm.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';
import { ToastService } from './toast.service';

/** Reset of the player's game data after two confirmations; the device follows the API (CA-84, CA-85). */
@Injectable({ providedIn: 'root' })
export class ResetService {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);
  readonly #auth = inject(AuthService);
  readonly #confirm = inject(ConfirmService);
  readonly #storage = inject(StorageService);
  readonly #sync = inject(SyncService);
  readonly #toast = inject(ToastService);

  reset(): void {
    const { profile } = this.#auth.session();
    this.#confirm
      .ask('confirm.reset')
      .pipe(
        filter(Boolean),
        switchMap(() => this.#confirm.ask('confirm.resetFinal')),
        filter(Boolean),
        switchMap(() => this.#http.delete(`${this.#config.apiUrl}/motdit/data`)),
        tap(() => {
          // Only once the API has answered; the queue goes too, played before the reset
          if (this.#auth.session().profile === profile) {
            this.#storage.removeGameData(profile);
            this.#sync.count();
          }
        }),
        catchError(() => {
          this.#toast.show('account.resetError');
          return EMPTY;
        }),
      )
      .subscribe();
  }
}
