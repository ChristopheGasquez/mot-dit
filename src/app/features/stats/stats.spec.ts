import { Location } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../public/i18n/fr.json';
import { AuthService } from '../../core/services/auth.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { StorageService } from '../../core/services/storage.service';
import { Stats } from './stats';

@Component({ template: '' })
class Blank {}

describe('Stats', () => {
  const signedIn = signal(false);

  beforeEach(() => {
    signedIn.set(false);
    TestBed.configureTestingModule({
      imports: [
        Stats,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([
          { path: '', component: Blank },
          { path: 'stats', component: Stats },
        ]),
        { provide: AuthService, useValue: { signedIn, loginUrl: 'https://admin.test/login' } },
        { provide: ConnectivityService, useValue: { online: signal(true) } },
        { provide: StorageService, useValue: { games: () => [] } },
      ],
    });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(Stats);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows its title', () => {
    expect(render().querySelector('h1')?.textContent?.trim()).toBe('Statistiques');
  });

  it('invites a guest to sign in (CA-60)', () => {
    expect(render().querySelector('app-stats-invite')).not.toBeNull();
  });

  it('does not invite a signed-in player', () => {
    signedIn.set(true);

    expect(render().querySelector('app-stats-invite')).toBeNull();
  });

  describe('back', () => {
    function back(page: HTMLElement): void {
      (page.querySelector('button[aria-label="Retour"]') as HTMLButtonElement).click();
    }

    it('goes back where the player came from, their game for one (CA-66)', async () => {
      const harness = await RouterTestingHarness.create('/');
      await harness.navigateByUrl('/stats', Stats);
      const locationBack = vi.spyOn(TestBed.inject(Location), 'back');

      back(harness.routeNativeElement as HTMLElement);

      expect(locationBack).toHaveBeenCalled();
    });

    it('goes home when the screen was opened from a link', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const locationBack = vi.spyOn(TestBed.inject(Location), 'back');

      back(render());

      expect(locationBack).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/']);
    });

    it('is also where Later leads', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      (render().querySelector('.invite__later') as HTMLButtonElement).click();

      expect(navigate).toHaveBeenCalledWith(['/']);
    });
  });
});
