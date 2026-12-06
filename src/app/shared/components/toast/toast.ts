import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, effect, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ToastService } from '../../../core/services/toast.service';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-toast',
  styleUrl: './toast.scss',
  templateUrl: './toast.html',
})
export class Toast {
  readonly #announcer = inject(LiveAnnouncer);
  readonly #transloco = inject(TranslocoService);

  protected readonly message = inject(ToastService).message;

  constructor() {
    // Read out by the CDK live region, a child of body: an open dialog hides app-root
    effect(() => {
      const message = this.message();
      if (message) {
        void this.#announcer.announce(this.#transloco.translate(message.key));
      }
    });
  }
}
