import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withRouterConfig } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideTransloco, TranslocoConfig } from '@jsverse/transloco';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { AppConfigService } from './core/services/app-config.service';
import { AuthService } from './core/services/auth.service';
import { LanguageService } from './core/services/language.service';
import { SoundService } from './core/services/sound.service';
import { SyncService } from './core/services/sync.service';
import { TranslocoHttpLoader } from './core/services/transloco-loader.service';

export const i18nConfig: Partial<TranslocoConfig> = {
  availableLangs: ['fr', 'en'],
  // LanguageService sets the active language at startup
  defaultLang: 'fr',
  fallbackLang: 'fr',
  // Texts already shown follow a change of language
  reRenderOnLangChange: true,
  prodMode: !isDevMode(),
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // A navigation cancelled by back (confirmGuard) puts the browser history back as it was
    provideRouter(routes, withRouterConfig({ canceledNavigationResolution: 'computed' })),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    provideTransloco({
      config: i18nConfig,
      loader: TranslocoHttpLoader,
    }),
    provideAppInitializer(() => {
      inject(LanguageService);
      // Listens from startup: the first action on the page unlocks the sounds (CA-103)
      inject(SoundService);
      // Watches the network and the session from startup to send the queue
      inject(SyncService);
    }),
    provideAppInitializer(() => {
      const auth = inject(AuthService);
      // Rendering waits for the config, never for the session check
      return inject(AppConfigService)
        .load()
        .then(() => auth.checkSession());
    }),
  ],
};
