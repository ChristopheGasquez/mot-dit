import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { version } from '../../../../package.json';

@Component({
  imports: [TranslocoPipe],
  selector: 'app-about',
  styleUrl: './about.scss',
  templateUrl: './about.html',
  host: { class: 'dialog dialog--sheet' },
})
export class About {
  protected readonly dialogRef = inject(DialogRef);
  protected readonly version = version;
}
