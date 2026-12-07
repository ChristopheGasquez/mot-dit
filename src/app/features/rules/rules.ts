import { DialogRef } from '@angular/cdk/dialog';
import { Component, DestroyRef, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { Lang } from '../../core/models/motdit.model';
import { LanguageService } from '../../core/services/language.service';
import { StorageService } from '../../core/services/storage.service';

// One example row: first letter in place, second elsewhere, the others absent
const EXAMPLE: Record<Lang, string> = { fr: 'LIVRE', en: 'WORDS' };

@Component({
  imports: [TranslocoPipe],
  selector: 'app-rules',
  styleUrl: './rules.scss',
  templateUrl: './rules.html',
  host: { class: 'dialog dialog--sheet' },
})
export class Rules {
  protected readonly dialogRef = inject(DialogRef);

  protected readonly letters = [...EXAMPLE[inject(LanguageService).lang()]];
  protected readonly absent = this.letters.slice(2).join(', ');

  constructor() {
    // However it closes (button, Escape, back), the rules no longer open by themselves
    const storage = inject(StorageService);
    inject(DestroyRef).onDestroy(() => storage.saveOnboarded());
  }
}
