import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { ConfirmData, ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';

/** Confirmations stay out of the URL (architecture): opened over the screen. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly #dialog = inject(Dialog);
  #open?: DialogRef<boolean>;

  /** True only when the player confirms; Escape, backdrop and cancel answer false. */
  ask(
    key: string,
    params?: ConfirmData['params'],
    note?: ConfirmData['note'],
  ): Observable<boolean> {
    this.#open = this.#dialog.open<boolean>(ConfirmDialog, {
      data: { key, params, note },
      ariaLabelledBy: 'confirm-dialog-title',
      backdropClass: 'dialog-backdrop',
      // The safe answer has the focus: Enter never confirms by mistake
      autoFocus: '.confirm__cancel',
      // Back closes it through confirmGuard, which also keeps the screen (CA-93)
      closeOnNavigation: false,
    });
    return this.#open.closed.pipe(map((confirmed) => confirmed === true));
  }

  /** Closes the confirmation being asked, as if cancelled; false when there is none. */
  dismiss(): boolean {
    const open = !!this.#open && this.#dialog.openDialogs.includes(this.#open);
    this.#open?.close(false);
    this.#open = undefined;
    return open;
  }
}
