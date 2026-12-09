import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthService } from '../../core/services/auth.service';
import { StatsInvite } from './stats-invite/stats-invite';

/** Statistics of a signed-in player, an invitation for a guest (CA-60, CA-61, CA-66). */
@Component({
  imports: [StatsInvite, TranslocoPipe],
  selector: 'app-stats',
  styleUrl: './stats.scss',
  templateUrl: './stats.html',
})
export class Stats {
  readonly #location = inject(Location);
  readonly #router = inject(Router);

  protected readonly auth = inject(AuthService);

  /** Back where the player came from (their game, CA-66); home when opened from a link. */
  protected back(): void {
    if (this.#router.lastSuccessfulNavigation()?.previousNavigation) {
      this.#location.back();
    } else {
      void this.#router.navigate(['/']);
    }
  }
}
