import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, effect, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';

/** Expired session: the player keeps playing, invited to sign in again (CA-80, CA-133). */
@Component({
  imports: [TranslocoPipe],
  selector: 'app-session-banner',
  styleUrl: './session-banner.scss',
  templateUrl: './session-banner.html',
})
export class SessionBanner {
  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;

  constructor() {
    // Read out once when it shows (spec, accessibility)
    const announcer = inject(LiveAnnouncer);
    const transloco = inject(TranslocoService);
    effect(() => {
      if (this.auth.reconnectNeeded()) {
        void announcer.announce(transloco.translate('account.sessionExpired'));
      }
    });
  }
}
