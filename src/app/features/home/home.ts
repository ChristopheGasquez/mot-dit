import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, EMPTY } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';

// Provisional home page for the sign-in test (MD-005), replaced by the real one (MD-201)
@Component({
  imports: [TranslocoPipe],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  readonly #destroyRef = inject(DestroyRef);

  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;
  protected readonly signOutFailed = signal(false);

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
