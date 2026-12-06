import { effect, inject, Injectable, signal } from '@angular/core';
import { getBrowserLang, TranslocoService } from '@jsverse/transloco';

import { Lang } from '../models/motdit.model';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly #transloco = inject(TranslocoService);

  /** Language of the texts: the browser's, French unless it is English. */
  readonly lang = signal<Lang>(getBrowserLang() === 'en' ? 'en' : 'fr');

  constructor() {
    // At once, not in the effect: the first texts loaded are in the right language
    this.#apply(this.lang());
    effect(() => this.#apply(this.lang()));
  }

  #apply(lang: Lang): void {
    this.#transloco.setActiveLang(lang);
    document.documentElement.lang = lang;
  }
}
