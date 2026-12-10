import { DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { version } from '../../../../package.json';
import fr from '../../../../public/i18n/fr.json';
import { About } from './about';

describe('About', () => {
  const close = vi.fn();

  beforeEach(() => {
    close.mockReset();
    TestBed.configureTestingModule({
      imports: [
        About,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [{ provide: DialogRef, useValue: { close } }],
    });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(About);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the version of the app', () => {
    expect(render().querySelector('.about__version')?.textContent?.trim()).toBe(
      `Version ${version}`,
    );
  });

  it('cites the dictionary sources, the credits and what happens to the data', () => {
    const page = render();

    expect(page.querySelector('#about-title')?.textContent?.trim()).toBe('À propos');
    const sections = [...page.querySelectorAll('section')].map((section) => [
      section.querySelector('h3')?.textContent?.trim(),
      section.querySelector('p')?.textContent?.trim(),
    ]);
    expect(sections).toEqual([
      ['Dictionnaires', fr.about.dictionariesText],
      ['Crédits', fr.about.creditsText],
    ]);
    expect(page.querySelector('.about__note')?.textContent?.trim()).toBe(fr.about.dataNote);
  });

  it('links to the full sources and licenses, in a new tab', () => {
    const link = render().querySelector('a.about__link');

    expect(link?.textContent?.trim()).toBe('Sources et licences complètes');
    expect(link?.getAttribute('href')).toBe('/dict/ATTRIBUTION.md');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  it('closes', () => {
    const page = render();

    page.querySelector<HTMLButtonElement>('[aria-label="Fermer"]')?.click();

    expect(close).toHaveBeenCalled();
  });
});
