import { DestroyRef, inject, Injectable } from '@angular/core';

import { LetterState } from '../models/motdit.model';
import { SettingsService } from './settings.service';

export type SoundName = LetterState | 'refused' | 'won' | 'lost';

// Kenney Interface Sounds (CC0): glass_002, pluck_001, tick_004, error_004, confirmation_004,
// error_003; to be replaced by softer ones, same file names
const NAMES: SoundName[] = ['correct', 'present', 'absent', 'refused', 'won', 'lost'];
// The pack is loud for a word game: played softer
const VOLUME = 0.4;

/** Sounds through Web Audio, ready from the first action on the page (CA-103). */
@Injectable({ providedIn: 'root' })
export class SoundService {
  readonly #settings = inject(SettingsService);
  readonly #buffers = new Map<SoundName, AudioBuffer>();
  #context?: AudioContext;
  #output?: GainNode;

  constructor() {
    // Browsers only let a page play after an action of the player, which the spec asks too
    const unlock = new AbortController();
    const start = () => {
      unlock.abort();
      this.#start();
    };
    document.addEventListener('pointerdown', start, { capture: true, signal: unlock.signal });
    document.addEventListener('keydown', start, { capture: true, signal: unlock.signal });
    inject(DestroyRef).onDestroy(() => unlock.abort());
  }

  play(name: SoundName): void {
    const buffer = this.#buffers.get(name);
    if (!this.#settings.prefs().sound || !this.#context || !this.#output || !buffer) {
      return;
    }
    // iOS suspends the context when the app goes to the background
    if (this.#context.state === 'suspended') {
      void this.#context.resume();
    }
    const source = this.#context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.#output);
    source.start();
  }

  #start(): void {
    const context = new AudioContext();
    this.#context = context;
    this.#output = context.createGain();
    this.#output.gain.value = VOLUME;
    this.#output.connect(context.destination);
    // A sound that fails to load stays silent; the game goes on
    for (const name of NAMES) {
      fetch(`sounds/${name}.wav`)
        .then((response) => response.arrayBuffer())
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => this.#buffers.set(name, buffer))
        .catch(() => undefined);
    }
  }
}
