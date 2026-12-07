import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** A group of keys of `confirm.*`: title, text, confirm and cancel. */
export interface ConfirmData {
  key: string;
  params?: Record<string, unknown>;
  /** A warning under the text, e.g. games that would be lost. */
  note?: { key: string; params?: Record<string, unknown> };
}

@Component({
  imports: [TranslocoPipe],
  selector: 'app-confirm-dialog',
  styleUrl: './confirm-dialog.scss',
  templateUrl: './confirm-dialog.html',
  host: { class: 'dialog' },
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmData>(DIALOG_DATA);
  protected readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  // A count in the params picks the singular or plural title
  protected readonly titleKey = this.#titleKey(this.data.params?.['count']);

  #titleKey(count: unknown): string {
    if (count === undefined) {
      return '.title';
    }
    return count === 1 ? '.title_one' : '.title_other';
  }
}
