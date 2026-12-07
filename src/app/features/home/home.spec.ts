import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';

import fr from '../../../../public/i18n/fr.json';
import { CurrentGame, GameStatus, Session } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { LanguageService } from '../../core/services/language.service';
import { SettingsService } from '../../core/services/settings.service';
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
  const game = signal<Partial<CurrentGame> | null>(null);
  const cancel = vi.fn();
  const abandon = vi.fn();
  const ask = vi.fn<(key: string) => Observable<boolean>>();
  let fixture: ComponentFixture<Home>;

  function render(): HTMLElement {
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function button(page: HTMLElement, name: string): HTMLButtonElement | undefined {
    return [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
  }

  function choice(page: HTMLElement, label: string): HTMLButtonElement | null {
    return page.querySelector(`button[aria-label="${label}"]`);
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
    game.set(null);
    cancel.mockReset();
    abandon.mockReset();
    ask.mockReset();
    localStorage.clear();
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
        { provide: GameService, useValue: { start, status, game, cancel, abandon } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: LanguageService, useValue: { lang: signal('fr') } },
        provideRouter([]),
      ],
    });
  });

  it('starts a game in the chosen language and length, then opens it', () => {
    start.mockReturnValue(of(undefined));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const page = render();

    button(page, 'English')?.click();
    choice(page, '6 lettres')?.click();
    button(page, 'Jouer')?.click();

    expect(start).toHaveBeenCalledWith('en', 6, true);
    expect(navigate).toHaveBeenCalledWith(['/game']);
  });

  it('shows the choices made, 8 letters at first (CA-55)', () => {
    const page = render();

    expect(button(page, 'Français')?.getAttribute('aria-pressed')).toBe('true');
    expect(button(page, 'English')?.getAttribute('aria-pressed')).toBe('false');
    expect(choice(page, '8 lettres')?.getAttribute('aria-pressed')).toBe('true');
    expect(choice(page, '5 lettres')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('remembers the last choices (CA-56)', () => {
    TestBed.inject(SettingsService).update({ wordLang: 'en', wordLength: 6 });

    const page = render();

    expect(button(page, 'English')?.getAttribute('aria-pressed')).toBe('true');
    expect(choice(page, '6 lettres')?.getAttribute('aria-pressed')).toBe('true');
  });

  describe('with a game being played', () => {
    beforeEach(() => status.set('playing'));

    it('cancels a game without any guess, without asking (CA-34)', () => {
      game.set({ guesses: [] });
      const page = render();

      choice(page, '5 lettres')?.click();
      fixture.detectChanges();

      expect(ask).not.toHaveBeenCalled();
      expect(cancel).toHaveBeenCalled();
      expect(abandon).not.toHaveBeenCalled();
      expect(choice(page, '5 lettres')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('asks before giving up a game with a guess; kept on second thoughts (CA-35)', () => {
      game.set({ guesses: ['JOUETS'] });
      ask.mockReturnValue(of(false));
      const page = render();

      button(page, 'English')?.click();
      fixture.detectChanges();

      expect(ask).toHaveBeenCalledWith('confirm.changeSettings');
      expect(abandon).not.toHaveBeenCalled();
      expect(cancel).not.toHaveBeenCalled();
      expect(button(page, 'Français')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('abandons the game, then changes, once confirmed (CA-35)', () => {
      game.set({ guesses: ['JOUETS'] });
      ask.mockReturnValue(of(true));
      const page = render();

      button(page, 'English')?.click();
      fixture.detectChanges();

      expect(abandon).toHaveBeenCalled();
      expect(button(page, 'English')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('does nothing on the choice already made', () => {
      game.set({ guesses: ['JOUETS'] });
      const page = render();

      button(page, 'Français')?.click();
      choice(page, '8 lettres')?.click();

      expect(ask).not.toHaveBeenCalled();
      expect(cancel).not.toHaveBeenCalled();
    });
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

  it('opens the rules on demand', () => {
    const page = render();

    expect(page.querySelector('a[aria-label="Règles"]')?.getAttribute('href')).toBe('/rules');
  });

  it('invites a guest to sign in on linked-me-admin', () => {
    const page = render();

    expect(page.textContent).toContain('Connectez-vous pour enregistrer votre progression.');
    expect(page.querySelector('a.home__account')?.getAttribute('href')).toBe(LOGIN_URL);
    expect(page.querySelector('a.home__account')?.textContent?.trim()).toBe('Se connecter');
  });

  it('replaces the sign-in link offline', () => {
    online.set(false);

    const page = render();

    expect(page.querySelector('a.home__account')).toBeNull();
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
    expect(page.querySelector('a.home__account')).toBeNull();
  });

  it('asks to sign in again once the session has expired', () => {
    signIn();
    reconnectNeeded.set(true);

    const page = render();

    expect(page.textContent).toContain('Votre session a expiré.');
    expect(page.querySelector('a.home__account')?.getAttribute('href')).toBe(LOGIN_URL);
    expect(page.querySelector('a.home__account')?.textContent?.trim()).toBe('Se reconnecter');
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
