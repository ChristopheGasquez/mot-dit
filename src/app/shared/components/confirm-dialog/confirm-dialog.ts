import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** A group of keys of `confirm.*`: title, text, confirm and cancel. */
export interface ConfirmData {
  key: string;
  params?: Record<string, unknown>;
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
}
