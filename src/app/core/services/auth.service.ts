import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, finalize, map, share } from 'rxjs/operators';

import { AppConfigService } from './app-config.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  // Refresh in progress, shared by every request waiting for it (success or failure)
  #refresh$: Observable<void> | null = null;

  /** The API refused to renew the session (401 on /auth/refresh): the player must sign in again. */
  readonly sessionExpired = signal(false);

  refreshSession(): Observable<void> {
    if (this.#refresh$) {
      return this.#refresh$;
    }
    this.#refresh$ = this.#http.post<unknown>(`${this.#config.apiUrl}/auth/refresh`, {}).pipe(
      map(() => undefined),
      catchError((error: unknown) => {
        // Throttle, network or server errors keep the session: only a rejected refresh token ends it
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.sessionExpired.set(true);
        }
        return throwError(() => error);
      }),
      finalize(() => (this.#refresh$ = null)),
      share(),
    );
    return this.#refresh$;
  }
}
