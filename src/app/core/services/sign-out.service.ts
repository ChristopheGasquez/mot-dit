import { inject, Injectable } from '@angular/core';
import { catchError, EMPTY, filter, from, switchMap } from 'rxjs';

import { AuthService } from './auth.service';
import { ConfirmService } from './confirm.service';
import { SyncService } from './sync.service';
import { ToastService } from './toast.service';

/**
 * Sign-out asked by the player, from the menu or the settings: the queue is sent first, then the
 * confirmation warns about the games still waiting, which leave with the account (CA-81, CA-82).
 */
@Injectable({ providedIn: 'root' })
export class SignOutService {
  readonly #auth = inject(AuthService);
  readonly #confirm = inject(ConfirmService);
  readonly #sync = inject(SyncService);
  readonly #toast = inject(ToastService);

  signOut(): void {
    from(this.#sync.flush())
      .pipe(
        switchMap(() => {
          const count = this.#sync.pending();
          const note = count
            ? {
                key: `confirm.signOut.unsynced_${count === 1 ? 'one' : 'other'}`,
                params: { count },
              }
            : undefined;
          return this.#confirm.ask('confirm.signOut', undefined, note);
        }),
        filter(Boolean),
        switchMap(() => this.#auth.logout()),
        catchError(() => {
          this.#toast.show('account.signOutError');
          return EMPTY;
        }),
      )
      .subscribe();
  }
}
