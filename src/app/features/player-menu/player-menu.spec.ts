import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Observable, of, throwError } from 'rxjs';

import fr from '../../../../public/i18n/fr.json';
import { GameStatus, Session } from '../../core/models/motdit.model';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { GameService } from '../../core/services/game.service';
import { ToastService } from '../../core/services/toast.service';
import { PlayerMenu } from './player-menu';
import { SyncService } from '../../core/services/sync.service';

const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';

describe('PlayerMenu', () => {
  const session = signal<Session>({ profile: 'guest' });
  const signedIn = signal(false);
  const online = signal(true);
  const pending = signal(0);
  const status = signal<GameStatus | null>('playing');
  const logout = vi.fn<() => Observable<void>>();
  const ask = vi.fn<(key: string) => Observable<boolean>>();
  const show = vi.fn();
  let fixture: ComponentFixture<PlayerMenu>;

  beforeEach(() => {
    session.set({ profile: 'guest' });
    signedIn.set(false);
    online.set(true);
    pending.set(0);
    status.set('playing');
    logout.mockReset();
    ask.mockReset();
    show.mockReset();
    TestBed.configureTestingModule({
      imports: [
        PlayerMenu,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: SyncService, useValue: { pending } },
        {
          provide: AuthService,
          useValue: { session, signedIn, logout, loginUrl: LOGIN_URL },
        },
        { provide: ConnectivityService, useValue: { online } },
        { provide: GameService, useValue: { status } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: { show } },
      ],
    });
  });

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  function render(inGame = false): HTMLElement {
    fixture = TestBed.createComponent(PlayerMenu);
    fixture.componentRef.setInput('inGame', inGame);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function signIn(): void {
    session.set({ profile: 'user:u1', name: 'ada Lovelace' });
    signedIn.set(true);
  }

  /** Opens the menu and returns its items: label and whether disabled. */
  function openMenu(page: HTMLElement): HTMLElement[] {
    (page.querySelector('button.player') as HTMLButtonElement).click();
    fixture.detectChanges();
    return [...document.querySelectorAll<HTMLElement>('.menu__item')];
  }

  function labels(items: HTMLElement[]): string[] {
    return items.map((item) => item.textContent?.trim() ?? '');
  }

  function item(items: HTMLElement[], label: string): HTMLElement {
    return items.find((i) => i.textContent?.trim() === label) as HTMLElement;
  }

  describe('a guest at home', () => {
    it('goes straight to sign-in (CA-94)', () => {
      const tile = render().querySelector('a.player');

      expect(tile?.getAttribute('href')).toBe(LOGIN_URL);
      expect(tile?.getAttribute('aria-label')).toBe('Se connecter');
    });

    it('cannot sign in offline', () => {
      online.set(false);

      const page = render();

      expect(page.querySelector('a')).toBeNull();
      expect(page.querySelector('.player')?.getAttribute('aria-disabled')).toBe('true');
    });
  });

  it('shows a discreet icon while data waits to be sent (CA-77)', () => {
    signIn();
    expect(render().querySelector('.player__sync')).toBeNull();

    pending.set(3);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.player__sync')
        ?.getAttribute('aria-label'),
    ).toBe('Données en attente de synchronisation');
  });

  it('opens the menu of a guest in a game (CA-95)', () => {
    const items = openMenu(render(true));

    expect(labels(items)).toEqual(['Règles', 'Paramètres', 'Abandonner la partie', 'Se connecter']);
    expect(item(items, 'Règles').getAttribute('href')).toBe('/rules');
    expect(item(items, 'Paramètres').getAttribute('href')).toBe('/settings');
    expect(item(items, 'Se connecter').getAttribute('href')).toBe(LOGIN_URL);
  });

  it('shows the initial of a signed-in player, and their menu (CA-96)', () => {
    signIn();
    const page = render();

    expect(page.querySelector('.player__tile')?.textContent?.trim()).toBe('A');
    expect(page.querySelector('.player')?.getAttribute('aria-label')).toBe('Menu du joueur');
    expect(labels(openMenu(page))).toEqual(['Règles', 'Paramètres', 'Se déconnecter']);
  });

  it('offers to abandon the game being played only', () => {
    const emitted = vi.fn();
    const page = render(true);
    fixture.componentInstance.abandon.subscribe(emitted);

    item(openMenu(page), 'Abandonner la partie').click();
    expect(emitted).toHaveBeenCalledOnce();

    status.set('won');
    fixture.detectChanges();
    expect(item(openMenu(page), 'Abandonner la partie').getAttribute('aria-disabled')).toBe('true');
  });

  it('disables signing in and out offline, saying why (CA-71)', () => {
    online.set(false);
    const signInItem = openMenu(render(true)).find((i) => i.textContent?.includes('Se connecter'));
    expect(signInItem?.getAttribute('aria-disabled')).toBe('true');
    expect(signInItem?.querySelector('.menu__hint')?.textContent).toContain(
      'Connexion disponible en ligne uniquement',
    );

    document.querySelector('.cdk-overlay-container')?.replaceChildren();
    signIn();
    expect(item(openMenu(render(true)), 'Se déconnecter').getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  describe('signing out', () => {
    beforeEach(() => signIn());

    it('asks first, and stays signed in on second thoughts', () => {
      ask.mockReturnValue(of(false));

      item(openMenu(render()), 'Se déconnecter').click();

      expect(ask).toHaveBeenCalledWith('confirm.signOut');
      expect(logout).not.toHaveBeenCalled();
    });

    it('signs out once confirmed', () => {
      ask.mockReturnValue(of(true));
      logout.mockReturnValue(of(undefined));

      item(openMenu(render()), 'Se déconnecter').click();

      expect(logout).toHaveBeenCalled();
      expect(show).not.toHaveBeenCalled();
    });

    it('tells when it failed', () => {
      ask.mockReturnValue(of(true));
      logout.mockReturnValue(throwError(() => new Error('offline')));

      item(openMenu(render()), 'Se déconnecter').click();

      expect(show).toHaveBeenCalledWith('account.signOutError');
    });
  });
});
