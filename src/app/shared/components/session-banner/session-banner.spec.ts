import { LiveAnnouncer } from '@angular/cdk/a11y';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { SessionBanner } from './session-banner';

const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';
const TEXT = 'Votre session a expiré. Reconnectez-vous pour synchroniser vos parties.';

describe('SessionBanner', () => {
  const reconnectNeeded = signal(false);
  const online = signal(true);
  const announce = vi.fn();
  let fixture: ComponentFixture<SessionBanner>;

  beforeEach(() => {
    reconnectNeeded.set(false);
    online.set(true);
    announce.mockReset();
    TestBed.configureTestingModule({
      imports: [
        SessionBanner,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: AuthService, useValue: { reconnectNeeded, loginUrl: LOGIN_URL } },
        { provide: ConnectivityService, useValue: { online } },
        { provide: LiveAnnouncer, useValue: { announce } },
      ],
    });
    fixture = TestBed.createComponent(SessionBanner);
    fixture.detectChanges();
  });

  function banner(): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector('.banner');
  }

  it('stays hidden while the session is valid', () => {
    expect(banner()).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('asks to sign in again once the session has expired, read out once (CA-80)', () => {
    reconnectNeeded.set(true);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(banner()?.textContent).toContain(TEXT);
    const action = banner()?.querySelector('a');
    expect(action?.textContent?.trim()).toBe('Se reconnecter');
    expect(action?.getAttribute('href')).toBe(LOGIN_URL);
    expect(action?.hasAttribute('aria-disabled')).toBe(false);
    expect(announce).toHaveBeenCalledExactlyOnceWith(TEXT);
  });

  it('disables signing in again offline', () => {
    reconnectNeeded.set(true);
    online.set(false);
    fixture.detectChanges();

    const action = banner()?.querySelector('a');
    expect(action?.hasAttribute('href')).toBe(false);
    expect(action?.getAttribute('aria-disabled')).toBe('true');
  });
});
