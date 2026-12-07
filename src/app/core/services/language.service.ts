import { computed, effect, inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { SettingsService } from './settings.service';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly #settings = inject(SettingsService);
  readonly #transloco = inject(TranslocoService);

  /** Language of the texts: the setting, the browser's at first. */
  readonly lang = computed(() => this.#settings.prefs().uiLang);

  constructor() {
    // At once, not in the effect: the first texts loaded are in the right language
    this.#apply(this.lang());
    effect(() => this.#apply(this.lang()));
  }

  #apply(lang: string): void {
    this.#transloco.setActiveLang(lang);
    document.documentElement.lang = lang;
  }
}
