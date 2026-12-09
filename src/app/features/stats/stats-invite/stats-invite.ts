import { Component, inject, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { StorageService } from '../../../core/services/storage.service';

/** Statistics are for signed-in players: a guest is invited to sign in (CA-60, CA-61). */
@Component({
  imports: [TranslocoPipe],
  selector: 'app-stats-invite',
  styleUrl: './stats-invite.scss',
  templateUrl: './stats-invite.html',
})
export class StatsInvite {
  readonly later = output();

  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;
  // Guest games kept on the device, offered to the account at sign-in
  protected readonly pending = inject(StorageService).games('guest').length;
}
