import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, effect, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { UpdateService } from '../../../core/services/update.service';

/** New version: a strip with Reload, read out once (CA-108, CA-125). */
@Component({
  imports: [TranslocoPipe],
  selector: 'app-update-banner',
  styleUrl: './update-banner.scss',
  templateUrl: './update-banner.html',
})
export class UpdateBanner {
  protected readonly update = inject(UpdateService);

  constructor() {
    const announcer = inject(LiveAnnouncer);
    const transloco = inject(TranslocoService);
    effect(() => {
      if (this.update.available()) {
        void announcer.announce(transloco.translate('app.updateAvailable'));
      }
    });
  }
}
