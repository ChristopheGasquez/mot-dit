import { Injectable } from '@angular/core';

export interface AppConfig {
  apiUrl: string;
  adminUrl: string;
}

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  #config: AppConfig = { apiUrl: '', adminUrl: '' };

  load(): Promise<void> {
    return (
      fetch('/config.json')
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`${res.status}`))))
        .then((config: AppConfig) => {
          this.#config = config;
        })
        // Offline before the service worker has it, or no file: play as a guest, no API calls
        .catch(() => undefined)
    );
  }

  get apiUrl(): string {
    return this.#config.apiUrl;
  }

  get adminUrl(): string {
    return this.#config.adminUrl;
  }
}
