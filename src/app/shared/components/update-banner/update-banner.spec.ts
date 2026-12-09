import { LiveAnnouncer } from '@angular/cdk/a11y';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { UpdateService } from '../../../core/services/update.service';
import { UpdateBanner } from './update-banner';

describe('UpdateBanner', () => {
  const available = signal(false);
  const reload = vi.fn();
  const announce = vi.fn();
  let fixture: ComponentFixture<UpdateBanner>;

  beforeEach(() => {
    available.set(false);
    reload.mockReset();
    announce.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [
        UpdateBanner,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: UpdateService, useValue: { available, reload } },
        { provide: LiveAnnouncer, useValue: { announce } },
      ],
    });
  });

  function render(): HTMLElement {
    fixture = TestBed.createComponent(UpdateBanner);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows nothing without a new version', () => {
    expect(render().querySelector('.banner')).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('offers to reload, read out once (CA-108, CA-125)', () => {
    const page = render();

    available.set(true);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(page.querySelector('.banner__text')?.textContent?.trim()).toBe(
      'Nouvelle version disponible',
    );
    expect(announce).toHaveBeenCalledExactlyOnceWith('Nouvelle version disponible');
  });

  it('reloads on demand (CA-126)', () => {
    available.set(true);
    const page = render();

    (page.querySelector('.banner__action') as HTMLButtonElement).click();

    expect(page.querySelector('.banner__action')?.textContent?.trim()).toBe('Recharger');
    expect(reload).toHaveBeenCalled();
  });
});
