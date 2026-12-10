import { DialogRef } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../public/i18n/fr.json';
import { Session } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { ResetService } from '../../core/services/reset.service';
import { SettingsService } from '../../core/services/settings.service';
import { SignOutService } from '../../core/services/sign-out.service';
import { Settings } from './settings';

const PROFILE_URL = 'https://admin.test/me';
const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';

describe('Settings', () => {
  const session = signal<Session>({ profile: 'guest' });
  const signedIn = signal(false);
  const online = signal(true);
  const close = vi.fn();
  const signOut = vi.fn();
  const reset = vi.fn();
  let fixture: ComponentFixture<Settings>;

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-FR');
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR']);
    session.set({ profile: 'guest' });
    signedIn.set(false);
    online.set(true);
    close.mockReset();
    signOut.mockReset();
    reset.mockReset();
    // Not in jsdom: a device that vibrates
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true });
    TestBed.configureTestingModule({
      imports: [
        Settings,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: DialogRef, useValue: { close } },
        {
          provide: AuthService,
          useValue: { session, signedIn, loginUrl: LOGIN_URL, profileUrl: PROFILE_URL },
        },
        { provide: SignOutService, useValue: { signOut } },
        { provide: ResetService, useValue: { reset } },
        { provide: ConnectivityService, useValue: { online } },
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    delete (navigator as Partial<Navigator>).vibrate;
  });

  function render(): HTMLElement {
    fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function control(page: HTMLElement, name: string): HTMLButtonElement {
    return [...page.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
    ) as HTMLButtonElement;
  }

  function prefs() {
    return TestBed.inject(SettingsService).prefs();
  }

  it('turns the first letter off, for the next game (CA-100)', () => {
    const page = render();
    const toggle = control(page, 'Première lettre donnée');
    expect(toggle.getAttribute('role')).toBe('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(page.textContent).toContain("S'applique à la prochaine partie");

    toggle.click();
    fixture.detectChanges();

    expect(prefs().firstLetterGiven).toBe(false);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('chooses the keyboard layout, automatic at first (CA-105, CA-106)', () => {
    const page = render();
    expect(control(page, 'Auto').getAttribute('aria-pressed')).toBe('true');

    control(page, 'QWERTY').click();
    fixture.detectChanges();

    expect(prefs().keyboard).toBe('qwerty');
    expect(control(page, 'QWERTY').getAttribute('aria-pressed')).toBe('true');
    expect(control(page, 'Auto').getAttribute('aria-pressed')).toBe('false');
  });

  it('reduces the motion, as the system at first (CA-107)', () => {
    const page = render();
    const group = page.querySelector('[aria-labelledby="settings-motion"]');
    expect(group?.getAttribute('role')).toBe('group');
    expect(page.querySelector('#settings-motion')?.textContent?.trim()).toBe('Animations réduites');
    expect(control(page, 'Système').getAttribute('aria-pressed')).toBe('true');

    control(page, 'Oui').click();
    fixture.detectChanges();

    expect(prefs().reducedMotion).toBe('on');
    expect(control(page, 'Oui').getAttribute('aria-pressed')).toBe('true');

    control(page, 'Non').click();
    fixture.detectChanges();

    expect(prefs().reducedMotion).toBe('off');
    expect(control(page, 'Système').getAttribute('aria-pressed')).toBe('false');
  });

  it('chooses the language of the texts', () => {
    const page = render();
    expect(control(page, 'Français').getAttribute('aria-pressed')).toBe('true');

    control(page, 'English').click();

    expect(prefs().uiLang).toBe('en');
    expect(prefs().wordLang).toBe('fr');
  });

  it.each([
    { name: 'Sons', setting: 'sound' as const },
    { name: 'Vibrations', setting: 'vibration' as const },
  ])('turns $name off', ({ name, setting }) => {
    const page = render();
    expect(control(page, name).getAttribute('aria-checked')).toBe('true');

    control(page, name).click();
    fixture.detectChanges();

    expect(prefs()[setting]).toBe(false);
    expect(control(page, name).getAttribute('aria-checked')).toBe('false');
  });

  it('hides Vibrations on a device that cannot vibrate (CA-104)', () => {
    delete (navigator as Partial<Navigator>).vibrate;

    const page = render();

    expect(control(page, 'Sons')).toBeDefined();
    expect(control(page, 'Vibrations')).toBeUndefined();
  });

  it('closes', () => {
    control(render(), 'Fermer').click();

    expect(close).toHaveBeenCalled();
  });

  it('links to About, at the bottom', () => {
    const link = render().querySelector('a.settings__about');

    expect(link?.textContent?.trim()).toBe('À propos · version, dictionnaires, crédits');
    expect(link?.getAttribute('href')).toBe('/about');
    expect(link?.parentElement?.lastElementChild).toBe(link);
  });

  describe('account', () => {
    it('lets a guest sign in', () => {
      const link = render().querySelector('a.settings__sign-in');

      expect(link?.getAttribute('href')).toBe(LOGIN_URL);
      expect(link?.textContent?.trim()).toBe('Se connecter');
    });

    it('needs a connection to sign in', () => {
      online.set(false);

      const page = render();

      expect(page.querySelector('a.settings__sign-in')).toBeNull();
      expect(control(page, 'Se connecter').disabled).toBe(true);
      expect(page.textContent).toContain('Nécessite une connexion');
    });

    describe('signed in', () => {
      beforeEach(() => {
        session.set({ profile: 'user:u1', name: 'Ada' });
        signedIn.set(true);
      });

      it('names the player, links to their profile and lets them sign out (CA-88)', () => {
        const page = render();

        expect(page.textContent).toContain('Connecté en tant que Ada');
        const profile = page.querySelector<HTMLAnchorElement>('.settings__link');
        expect(profile?.textContent?.trim()).toBe('Mon profil');
        expect(profile?.getAttribute('href')).toBe(PROFILE_URL);
        expect(control(page, 'Se connecter')).toBeUndefined();

        control(page, 'Se déconnecter').click();

        expect(signOut).toHaveBeenCalled();
      });

      it('lets them reset their data', () => {
        control(render(), 'Réinitialiser statistiques et historique').click();

        expect(reset).toHaveBeenCalled();
      });

      it('needs a connection to sign out or reset (CA-86)', () => {
        online.set(false);

        const page = render();

        expect(control(page, 'Se déconnecter').disabled).toBe(true);
        expect(control(page, 'Réinitialiser statistiques et historique').disabled).toBe(true);
        expect(page.textContent).toContain('Nécessite une connexion');
      });
    });
  });
});
