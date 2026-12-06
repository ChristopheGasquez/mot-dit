import { Dialog } from '@angular/cdk/dialog';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { ConfirmData, ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';

/** Confirmations stay out of the URL (architecture): opened over the screen. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly #dialog = inject(Dialog);

  /** True only when the player confirms; Escape, backdrop and cancel answer false. */
  ask(key: string, params?: ConfirmData['params']): Observable<boolean> {
    return this.#dialog
      .open<boolean>(ConfirmDialog, {
        data: { key, params },
        ariaLabelledBy: 'confirm-dialog-title',
        backdropClass: 'dialog-backdrop',
        // The safe answer has the focus: Enter never confirms by mistake
        autoFocus: '.confirm__cancel',
      })
      .closed.pipe(map((confirmed) => confirmed === true));
  }
}
