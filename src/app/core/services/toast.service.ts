import { Injectable, signal } from '@angular/core';

// "A few seconds" (spec): long enough to read a short message
const DURATION_MS = 2000;

export interface ToastMessage {
  key: string;
}

/** One floating message at a time; a new one replaces the one shown. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly #message = signal<ToastMessage | null>(null);
  readonly message = this.#message.asReadonly();
  #timeout?: ReturnType<typeof setTimeout>;

  show(key: string): void {
    clearTimeout(this.#timeout);
    this.#message.set({ key });
    this.#timeout = setTimeout(() => this.#message.set(null), DURATION_MS);
  }
}
