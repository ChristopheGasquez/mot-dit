import { inject, Injectable, signal } from '@angular/core';
import { getBrowserLang } from '@jsverse/transloco';

import { Prefs } from '../models/motdit.model';
import { StorageService } from './storage.service';

/** Preferences of the device, whoever plays: kept across games and sign-ins. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly #storage = inject(StorageService);

  readonly #prefs = signal<Prefs>(defaults(this.#storage.prefs()));
  readonly prefs = this.#prefs.asReadonly();

  update(changes: Partial<Prefs>): void {
    this.#prefs.update((prefs) => ({ ...prefs, ...changes }));
    this.#storage.savePrefs(this.#prefs());
  }
}

// Texts in the browser's language, French unless English; words in the language of the texts,
// 8 letters at first launch (CA-55)
function defaults(saved: Partial<Prefs>): Prefs {
  const uiLang = saved.uiLang ?? (getBrowserLang() === 'en' ? 'en' : 'fr');
  return {
    uiLang,
    wordLang: uiLang,
    wordLength: 8,
    firstLetterGiven: true,
    keyboard: 'auto',
    sound: true,
    vibration: true,
    ...saved,
  };
}
