import { inject, Injectable } from '@angular/core';
import { catchError, EMPTY, filter, switchMap } from 'rxjs';

import { AuthService } from './auth.service';
import { ConfirmService } from './confirm.service';
import { ToastService } from './toast.service';

/** Sign-out asked by the player, from the menu or the settings: confirmed first (spec). */
@Injectable({ providedIn: 'root' })
export class SignOutService {
  readonly #auth = inject(AuthService);
  readonly #confirm = inject(ConfirmService);
  readonly #toast = inject(ToastService);

  signOut(): void {
    this.#confirm
      .ask('confirm.signOut')
      .pipe(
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
