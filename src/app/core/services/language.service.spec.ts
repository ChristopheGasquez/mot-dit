import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { LanguageService } from './language.service';

describe('LanguageService', () => {
  const setActiveLang = vi.fn();

  afterEach(() => {
    vi.restoreAllMocks();
    setActiveLang.mockReset();
  });

  function create(browserLanguage: string): LanguageService {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browserLanguage);
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([browserLanguage]);
    TestBed.configureTestingModule({
      providers: [{ provide: TranslocoService, useValue: { setActiveLang } }],
    });
    return TestBed.inject(LanguageService);
  }

  it.each([
    { browser: 'en-US', lang: 'en' },
    { browser: 'fr-FR', lang: 'fr' },
    { browser: 'de-DE', lang: 'fr' },
  ])('follows the browser ($browser) at once', ({ browser, lang }) => {
    const service = create(browser);

    expect(service.lang()).toBe(lang);
    expect(setActiveLang).toHaveBeenCalledWith(lang);
    expect(document.documentElement.lang).toBe(lang);
  });

  it('applies a new language', () => {
    const service = create('fr-FR');

    service.lang.set('en');
    TestBed.tick();

    expect(setActiveLang).toHaveBeenLastCalledWith('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
