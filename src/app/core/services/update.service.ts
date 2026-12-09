import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { filter, map } from 'rxjs';

import { GameService } from './game.service';

/** A new version downloaded by the service worker: offered, never forced (CA-125, CA-128). */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  readonly #document = inject(DOCUMENT);
  readonly #game = inject(GameService);

  // Never emits without a service worker (dev server, tests); ignored, the version applies at
  // the next launch (CA-128)
  readonly available = toSignal(
    inject(SwUpdate).versionUpdates.pipe(
      filter((event) => event.type === 'VERSION_READY'),
      map(() => true),
    ),
    { initialValue: false },
  );

  /** The game being played is saved first, clock included (CA-126). */
  reload(): void {
    this.#game.pause();
    this.#document.location.reload();
  }
}
