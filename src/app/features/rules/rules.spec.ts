import { DialogRef } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../public/i18n/fr.json';
import { Lang } from '../../core/models/motdit.model';
import { LanguageService } from '../../core/services/language.service';
import { StorageService } from '../../core/services/storage.service';
import { Rules } from './rules';

describe('Rules', () => {
  const close = vi.fn();
  const lang = signal<Lang>('fr');

  beforeEach(() => {
    close.mockReset();
    lang.set('fr');
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [
        Rules,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: DialogRef, useValue: { close } },
        { provide: LanguageService, useValue: { lang } },
      ],
    });
  });

  afterEach(() => localStorage.clear());

  function render() {
    const fixture = TestBed.createComponent(Rules);
    fixture.detectChanges();
    return fixture;
  }

  function tiles(page: HTMLElement): string[][] {
    return [...page.querySelectorAll('.rules__tile')].map((tile) => [
      tile.textContent ?? '',
      tile.getAttribute('data-state') ?? '',
    ]);
  }

  it('explains the colors with an example row', () => {
    const page = render().nativeElement as HTMLElement;

    expect(page.querySelector('#rules-title')?.textContent?.trim()).toBe('Comment jouer');
    expect(tiles(page)).toEqual([
      ['L', 'correct'],
      ['I', 'present'],
      ['V', 'absent'],
      ['R', 'absent'],
      ['E', 'absent'],
    ]);
    expect(
      [...page.querySelectorAll('.rules__legend li')].map((li) => li.textContent?.trim()),
    ).toEqual([
      'L est dans le mot, à la bonne place.',
      'I est dans le mot, à une autre place.',
      'V, R, E ne sont pas dans le mot.',
    ]);
  });

  it('takes an English example for English texts', () => {
    lang.set('en');

    const page = render().nativeElement as HTMLElement;

    expect(
      tiles(page)
        .map(([letter]) => letter)
        .join(''),
    ).toBe('WORDS');
  });

  it.each(['Fermer', "C'est parti"])('closes with %s', (name) => {
    const page = render().nativeElement as HTMLElement;

    [...page.querySelectorAll('button')]
      .find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name)
      ?.click();

    expect(close).toHaveBeenCalled();
  });

  it('no longer opens by itself once closed, however (CA-90)', () => {
    const fixture = render();
    expect(TestBed.inject(StorageService).onboarded()).toBe(false);

    fixture.destroy();

    expect(TestBed.inject(StorageService).onboarded()).toBe(true);
  });
});
