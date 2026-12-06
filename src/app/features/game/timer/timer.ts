import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { interval } from 'rxjs';

import { GameService } from '../../../core/services/game.service';
import { formatDuration } from '../../../core/utils/format-duration';

// Often enough for the seconds to change on time
const TICK_MS = 250;

@Component({
  imports: [TranslocoPipe],
  selector: 'app-timer',
  styleUrl: './timer.scss',
  templateUrl: './timer.html',
})
export class Timer {
  readonly #game = inject(GameService);
  readonly #tick = toSignal(interval(TICK_MS));

  protected readonly time = computed(() => {
    this.#tick();
    return formatDuration(Math.floor(this.#game.elapsedMs() / 1000));
  });
}
