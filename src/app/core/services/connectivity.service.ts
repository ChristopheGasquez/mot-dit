import { Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { fromEvent, map, merge } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  /**
   * Whether the device has a network. True does not prove the API is reachable: calls keep their
   * own error handling.
   */
  readonly online = toSignal(
    merge(fromEvent(window, 'online'), fromEvent(window, 'offline')).pipe(
      map(() => navigator.onLine),
    ),
    { initialValue: navigator.onLine },
  );
}
