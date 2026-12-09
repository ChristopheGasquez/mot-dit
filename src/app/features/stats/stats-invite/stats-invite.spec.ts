import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { FinishedGame } from '../../../core/models/motdit.model';
import { AuthService } from '../../../core/services/auth.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';
import { StorageService } from '../../../core/services/storage.service';
import { StatsInvite } from './stats-invite';

const LOGIN_URL = 'https://admin.test/auth/login?returnUrl=x';

describe('StatsInvite', () => {
  const online = signal(true);
  const games = vi.fn((): FinishedGame[] => []);

  beforeEach(() => {
    online.set(true);
    games.mockReturnValue([]);
    TestBed.configureTestingModule({
      imports: [
        StatsInvite,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: AuthService, useValue: { loginUrl: LOGIN_URL } },
        { provide: ConnectivityService, useValue: { online } },
        { provide: StorageService, useValue: { games } },
      ],
    });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(StatsInvite);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function guestGames(count: number): void {
    games.mockImplementation(() =>
      Array.from({ length: count }, (_, i) => ({ id: `g${i}` }) as FinishedGame),
    );
  }

  it('invites to sign in (CA-60)', () => {
    const page = render();

    expect(page.querySelector('h2')?.textContent?.trim()).toBe('Vos statistiques vous attendent');
    expect(page.querySelector('.invite__text')?.textContent?.trim()).toBe(
      'Connectez-vous pour suivre vos statistiques, votre historique et vos scores, sur tous vos appareils.',
    );
    expect(page.querySelector('a.button--primary')?.getAttribute('href')).toBe(LOGIN_URL);
  });

  it('counts the guest games of the device (CA-60)', () => {
    guestGames(2);

    const page = render();

    expect(games).toHaveBeenCalledWith('guest');
    expect(page.querySelector('.invite__count')?.textContent?.trim()).toBe('2');
    expect(page.querySelector('.invite__pending')?.textContent).toContain(
      'Vos 2 parties déjà jouées seront ajoutées à votre compte.',
    );
  });

  it('says it in the singular for one game', () => {
    guestGames(1);

    expect(render().querySelector('.invite__pending')?.textContent).toContain(
      'Votre partie déjà jouée sera ajoutée à votre compte.',
    );
  });

  it('says nothing about games without any (CA-61)', () => {
    expect(render().querySelector('.invite__pending')).toBeNull();
  });

  it('cannot sign in offline, saying why', () => {
    online.set(false);

    const page = render();

    expect(page.querySelector('a')).toBeNull();
    expect(page.querySelector('.button--primary')?.getAttribute('aria-disabled')).toBe('true');
    expect(page.querySelector('.invite__hint')?.textContent?.trim()).toBe(
      'Connexion disponible en ligne uniquement',
    );
  });

  it('tells Later', () => {
    const fixture = TestBed.createComponent(StatsInvite);
    fixture.detectChanges();
    const later = vi.fn();
    fixture.componentInstance.later.subscribe(later);

    (fixture.nativeElement.querySelector('.invite__later') as HTMLButtonElement).click();

    expect(later).toHaveBeenCalled();
  });
});
