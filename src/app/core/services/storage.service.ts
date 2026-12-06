import { Injectable } from '@angular/core';

import { Profile, Session } from '../models/motdit.model';

const SESSION_KEY = 'motdit:session';
const GUEST: Session = { profile: 'guest' };

@Injectable({ providedIn: 'root' })
export class StorageService {
  session(): Session {
    return this.#read<Session>(SESSION_KEY) ?? GUEST;
  }

  saveSession(session: Session): void {
    this.#write(SESSION_KEY, session);
  }

  /** Every key of a profile (current game, games, played words, queue, stats). */
  removeProfile(profile: Profile): void {
    try {
      const prefix = `motdit:${profile}:`;
      Object.keys(localStorage)
        .filter((key) => key.startsWith(prefix))
        .forEach((key) => localStorage.removeItem(key));
    } catch {
      // Storage blocked: nothing was kept on the device either
    }
  }

  #read<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch {
      return null; // blocked storage or corrupted value
    }
  }

  #write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Full or blocked storage: the app keeps going in memory
    }
  }
}
