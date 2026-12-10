import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, Signal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { getBrowserLang } from '@jsverse/transloco';
import { fromEvent, map } from 'rxjs';

import { Prefs } from '../models/motdit.model';
import { StorageService } from './storage.service';

/** Preferences of the device, whoever plays: kept across games and sign-ins. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly #storage = inject(StorageService);

  readonly #prefs = signal<Prefs>(defaults(this.#storage.prefs()));
  readonly prefs = this.#prefs.asReadonly();

  // The system setting, followed live (CA-107)
  readonly #systemReduced = systemReducedMotion();
  readonly reducedMotion = computed(() => {
    const choice = this.#prefs().reducedMotion;
    return choice === 'system' ? this.#systemReduced() : choice === 'on';
  });

  constructor() {
    // One class on <html>, read by the styles of every screen
    const root = inject(DOCUMENT).documentElement;
    effect(() => root.classList.toggle('motion-reduced', this.reducedMotion()));
  }

  update(changes: Partial<Prefs>): void {
    this.#prefs.update((prefs) => ({ ...prefs, ...changes }));
    this.#storage.savePrefs(this.#prefs());
  }
}

function systemReducedMotion(): Signal<boolean> {
  const query = matchMedia('(prefers-reduced-motion: reduce)');
  return toSignal(
    fromEvent<MediaQueryListEvent>(query, 'change').pipe(map((event) => event.matches)),
    {
      initialValue: query.matches,
    },
  );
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
    reducedMotion: 'system',
    ...saved,
  };
}
