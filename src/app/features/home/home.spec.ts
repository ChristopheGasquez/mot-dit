import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { of, Subject } from 'rxjs';

import fr from '../../../../public/i18n/fr.json';
import { Session } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { Home } from './home';

const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';

describe('Home', () => {
  const session = signal<Session>({ profile: 'guest' });
  const signedIn = signal(false);
  const reconnectNeeded = signal(false);
  const accessDenied = signal(false);
  const online = signal(true);
  const logout = vi.fn();
  let fixture: ComponentFixture<Home>;

  function render(): HTMLElement {
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function signIn(): void {
    session.set({ profile: 'user:u1', name: 'Ada' });
    signedIn.set(true);
  }

  beforeEach(() => {
    session.set({ profile: 'guest' });
    signedIn.set(false);
    reconnectNeeded.set(false);
    accessDenied.set(false);
    online.set(true);
    logout.mockReset();
    TestBed.configureTestingModule({
      imports: [
        Home,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        {
          provide: AuthService,
          useValue: {
            session,
            signedIn,
            reconnectNeeded,
            accessDenied,
            logout,
            loginUrl: LOGIN_URL,
          },
        },
        { provide: ConnectivityService, useValue: { online } },
      ],
    });
  });

  it('invites a guest to sign in on linked-me-admin', () => {
    const page = render();

    expect(page.textContent).toContain('Connectez-vous pour enregistrer votre progression.');
    expect(page.querySelector('a')?.getAttribute('href')).toBe(LOGIN_URL);
    expect(page.querySelector('a')?.textContent?.trim()).toBe('Se connecter');
  });

  it('replaces the sign-in link offline', () => {
    online.set(false);

    const page = render();

    expect(page.querySelector('a')).toBeNull();
    expect(page.textContent).toContain('Connexion disponible en ligne uniquement');
  });

  it('tells a guest whose account has no access', () => {
    accessDenied.set(true);

    expect(render().querySelector('[role="alert"]')?.textContent).toContain(
      "Votre compte n'a pas accès à Mot Dit. Vous jouez en invité.",
    );
  });

  it('greets a signed-in player and offers to sign out', () => {
    signIn();

    const page = render();

    expect(page.textContent).toContain('Bonjour Ada !');
    expect(page.querySelector('button')?.textContent?.trim()).toBe('Se déconnecter');
    expect(page.querySelector('a')).toBeNull();
  });

  it('asks to sign in again once the session has expired', () => {
    signIn();
    reconnectNeeded.set(true);

    const page = render();

    expect(page.textContent).toContain('Votre session a expiré.');
    expect(page.querySelector('a')?.getAttribute('href')).toBe(LOGIN_URL);
    expect(page.querySelector('a')?.textContent?.trim()).toBe('Se reconnecter');
  });

  it('disables signing out offline', () => {
    signIn();
    online.set(false);

    const page = render();

    expect(page.querySelector('button')?.disabled).toBe(true);
    expect(page.textContent).toContain('Nécessite une connexion');
  });

  it('signs out', () => {
    signIn();
    logout.mockReturnValue(of(undefined));
    const page = render();

    page.querySelector('button')?.click();
    fixture.detectChanges();

    expect(logout).toHaveBeenCalled();
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  it('tells when signing out failed, until the next try', () => {
    signIn();
    const failure = new Subject<void>();
    logout.mockReturnValue(failure);
    const page = render();

    page.querySelector('button')?.click();
    failure.error(new Error('offline'));
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      "La déconnexion n'a pas abouti. Réessayez.",
    );

    logout.mockReturnValue(of(undefined));
    page.querySelector('button')?.click();
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });
});
