import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import fr from '../../../../public/i18n/fr.json';
import { GameStatus, Session } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { LanguageService } from '../../core/services/language.service';
import { Home } from './home';

const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';

describe('Home', () => {
  const session = signal<Session>({ profile: 'guest' });
  const signedIn = signal(false);
  const reconnectNeeded = signal(false);
  const accessDenied = signal(false);
  const online = signal(true);
  const logout = vi.fn();
  const start = vi.fn();
  const status = signal<GameStatus | null>(null);
  let fixture: ComponentFixture<Home>;

  function render(): HTMLElement {
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function button(page: HTMLElement, name: string): HTMLButtonElement | undefined {
    return [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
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
    start.mockReset();
    status.set(null);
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
        { provide: GameService, useValue: { start, status } },
        { provide: LanguageService, useValue: { lang: signal('fr') } },
        provideRouter([]),
      ],
    });
  });

  it('starts a game with the provisional defaults, then opens it', () => {
    start.mockReturnValue(of(undefined));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page = render();

    button(page, 'Jouer')?.click();

    expect(start).toHaveBeenCalledWith('fr', 8, true);
    expect(navigate).toHaveBeenCalledWith(['/game']);
  });

  it('resumes the game being played instead of starting one (CA-37)', () => {
    status.set('playing');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page = render();

    expect(button(page, 'Jouer')).toBeUndefined();
    button(page, 'Reprendre')?.click();

    expect(start).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/game']);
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
    expect(button(page, 'Se déconnecter')).toBeDefined();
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

    expect(button(page, 'Se déconnecter')?.disabled).toBe(true);
    expect(page.textContent).toContain('Nécessite une connexion');
  });

  it('signs out', () => {
    signIn();
    logout.mockReturnValue(of(undefined));
    const page = render();

    button(page, 'Se déconnecter')?.click();
    fixture.detectChanges();

    expect(logout).toHaveBeenCalled();
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  it('tells when signing out failed, until the next try', () => {
    signIn();
    const failure = new Subject<void>();
    logout.mockReturnValue(failure);
    const page = render();

    button(page, 'Se déconnecter')?.click();
    failure.error(new Error('offline'));
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      "La déconnexion n'a pas abouti. Réessayez.",
    );

    logout.mockReturnValue(of(undefined));
    button(page, 'Se déconnecter')?.click();
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });
});
