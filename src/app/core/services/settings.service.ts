import { inject, Injectable, signal } from '@angular/core';

import { Prefs } from '../models/motdit.model';
import { LanguageService } from './language.service';
import { StorageService } from './storage.service';

/** Preferences of the device, whoever plays: kept across games and sign-ins. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly #storage = inject(StorageService);

  readonly #prefs = signal<Prefs>({
    // Words in the language of the texts, 8 letters at first launch (CA-55)
    wordLang: inject(LanguageService).lang(),
    wordLength: 8,
    ...this.#storage.prefs(),
  });
  readonly prefs = this.#prefs.asReadonly();

  update(changes: Partial<Prefs>): void {
    this.#prefs.update((prefs) => ({ ...prefs, ...changes }));
    this.#storage.savePrefs(this.#prefs());
  }
}
