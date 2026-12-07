import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { SignOutService } from '../../core/services/sign-out.service';
import { SyncService } from '../../core/services/sync.service';

/** Player tile and its menu; a guest at home goes straight to sign-in (CA-94 to CA-96). */
@Component({
  imports: [CdkMenu, CdkMenuItem, CdkMenuTrigger, NgTemplateOutlet, RouterLink, TranslocoPipe],
  selector: 'app-player-menu',
  styleUrl: './player-menu.scss',
  templateUrl: './player-menu.html',
})
export class PlayerMenu {
  readonly #game = inject(GameService);

  /** In a game: the menu offers Abandon, and a guest gets the menu too. */
  readonly inGame = input(false);
  readonly abandon = output();

  protected readonly auth = inject(AuthService);
  protected readonly online = inject(ConnectivityService).online;
  protected readonly pending = inject(SyncService).pending;
  protected readonly signOut = inject(SignOutService);
  protected readonly playing = computed(() => this.#game.status() === 'playing');
  protected readonly initial = computed(() =>
    (this.auth.session().name?.trim()[0] ?? '').toUpperCase(),
  );
}
