import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { EMPTY, Observable, throwError } from 'rxjs';
import { catchError, finalize, map, share, tap } from 'rxjs/operators';

import { MeResponse } from '../models/me.model';
import { Profile, Session } from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { StorageService } from './storage.service';

const REALM = 'realm:motdit';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);
  readonly #storage = inject(StorageService);

  // Refresh in progress, shared by every request waiting for it (success or failure)
  #refresh$: Observable<void> | null = null;

  readonly session = signal<Session>(this.#storage.session());
  readonly signedIn = computed(() => this.session().profile !== 'guest');
  /** The API refused to renew the session (401 on /auth/refresh): the player must sign in again. */
  readonly sessionExpired = signal(false);
  /** Banner "Your session has expired": only for a signed-in profile. */
  readonly reconnectNeeded = computed(() => this.signedIn() && this.sessionExpired());
  /** "Your account does not have access to Mot Dit" to show once. */
  readonly accessDenied = signal(false);
  /** A new account on the device (button or session found at startup): guest games can join it. */
  readonly signedInAnew = signal(false);
  /** The API confirmed the account of the device: its queue may be sent. */
  readonly verified = signal(false);

  /** At startup, without blocking it: errors (network, 429, 5xx, rejected refresh) change nothing. */
  checkSession(): void {
    if (!this.#config.apiUrl) {
      return;
    }
    this.#http
      .get<MeResponse>(`${this.#config.apiUrl}/auth/me`)
      .pipe(
        tap((me) => (me.permissions.includes(REALM) ? this.#signIn(me) : this.denyAccess())),
        catchError(() => EMPTY),
      )
      .subscribe();
  }

  /** linked-me-admin sign-in, back to the current page. */
  get loginUrl(): string {
    return `${this.#config.adminUrl}/auth/login?returnUrl=${encodeURIComponent(location.href)}`;
  }

  /** linked-me-admin profile page, to change the display name. */
  get profileUrl(): string {
    return `${this.#config.adminUrl}/me`;
  }

  // The API response clears the cookies: the device forgets the account only after it
  logout(): Observable<void> {
    return this.#http.post<unknown>(`${this.#config.apiUrl}/auth/logout`, null).pipe(
      tap(() => {
        this.#leaveProfile();
        this.sessionExpired.set(false);
      }),
      map(() => undefined),
    );
  }

  /** Account without realm:motdit: back to guest, the device keeps nothing of the account. */
  denyAccess(): void {
    this.#leaveProfile();
    this.accessDenied.set(true);
  }

  /** serverTime of the last sync, sent back as `since` the next time. */
  saveServerTime(lastServerTime: string): void {
    this.#setSession({ ...this.session(), lastServerTime });
  }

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

  #signIn(me: MeResponse): void {
    const profile: Profile = `user:${me.id}`;
    if (this.session().profile !== profile) {
      // Another account than the device's: like a sign-out of the first one
      this.#leaveProfile();
      this.#storage.moveCurrent('guest', profile);
      this.signedInAnew.set(true);
    }
    this.sessionExpired.set(false);
    this.verified.set(true);
    this.#setSession({ ...this.session(), profile, name: me.name });
  }

  #leaveProfile(): void {
    const { profile } = this.session();
    if (profile !== 'guest') {
      this.#storage.removeProfile(profile);
      this.verified.set(false);
      this.#setSession({ profile: 'guest' });
    }
  }

  #setSession(session: Session): void {
    this.session.set(session);
    this.#storage.saveSession(session);
  }
}
