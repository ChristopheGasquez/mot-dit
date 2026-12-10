import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { Lang, Prefs } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { ResetService } from '../../core/services/reset.service';
import { SettingsService } from '../../core/services/settings.service';
import { SignOutService } from '../../core/services/sign-out.service';

/** Applied at once, except the first letter, for the next game (spec). */
@Component({
  imports: [RouterLink, TranslocoPipe],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
  host: { class: 'dialog dialog--sheet' },
})
export class Settings {
  readonly #settings = inject(SettingsService);

  protected readonly dialogRef = inject(DialogRef);
  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;
  protected readonly signOut = inject(SignOutService);
  protected readonly reset = inject(ResetService);
  protected readonly prefs = this.#settings.prefs;
  protected readonly keyboards: Prefs['keyboard'][] = ['auto', 'azerty', 'qwerty'];
  protected readonly langs: Lang[] = ['fr', 'en'];
  // iPhone cannot vibrate: the setting would do nothing (CA-104)
  protected readonly canVibrate = 'vibrate' in navigator;
  protected readonly keyboardLabels: Record<Prefs['keyboard'], string> = {
    auto: 'settings.keyboardAuto',
    azerty: 'settings.keyboardAzerty',
    qwerty: 'settings.keyboardQwerty',
  };
  protected readonly motions: { value: Prefs['reducedMotion']; label: string }[] = [
    { value: 'system', label: 'settings.system' },
    { value: 'on', label: 'settings.yes' },
    { value: 'off', label: 'settings.no' },
  ];

  protected update(changes: Partial<Prefs>): void {
    this.#settings.update(changes);
  }
}
