import { inject, Injectable } from '@angular/core';

import { SettingsService } from './settings.service';

/** Vibrations on the devices that can (never on iPhone), when the setting allows. */
@Injectable({ providedIn: 'root' })
export class HapticsService {
  readonly #settings = inject(SettingsService);

  vibrate(pattern: number | number[]): void {
    if (this.#settings.prefs().vibration && 'vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  }
}
