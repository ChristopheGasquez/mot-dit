import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, untracked } from '@angular/core';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  Router,
  RouterOutlet,
} from '@angular/router';
import { filter, take, tap } from 'rxjs/operators';

import { AttachService } from './core/services/attach.service';
import { AuthService } from './core/services/auth.service';
import { ToastService } from './core/services/toast.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  readonly #attach = inject(AttachService);
  readonly #auth = inject(AuthService);
  readonly #toast = inject(ToastService);

  constructor() {
    const loader = inject(DOCUMENT).querySelector('.app-loader');
    // The startup screen stays until the first page; a redirect is not the end
    inject(Router)
      .events.pipe(
        filter(
          (event) =>
            event instanceof NavigationEnd ||
            event instanceof NavigationError ||
            (event instanceof NavigationCancel &&
              event.code !== NavigationCancellationCode.Redirect),
        ),
        take(1),
        tap(() => loader?.remove()),
      )
      .subscribe();

    // Wherever the player lands: back from sign-in, the game screen may be the one (CA-135)
    effect(() => {
      if (this.#auth.accessDenied()) {
        untracked(() => this.#toast.show('account.accessDenied'));
      }
    });

    // At each sign-in of a new account on the device (CA-73, CA-130)
    effect(() => {
      if (this.#auth.signedInAnew()) {
        untracked(() => {
          this.#auth.signedInAnew.set(false);
          this.#attach.offer();
        });
      }
    });
  }
}
