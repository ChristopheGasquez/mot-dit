import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { LanguageService } from './language.service';
import { SettingsService } from './settings.service';

describe('LanguageService', () => {
  const setActiveLang = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-FR');
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR']);
    TestBed.configureTestingModule({
      providers: [{ provide: TranslocoService, useValue: { setActiveLang } }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setActiveLang.mockReset();
    localStorage.clear();
  });

  it('applies the language of the texts at once', () => {
    const service = TestBed.inject(LanguageService);

    expect(service.lang()).toBe('fr');
    expect(setActiveLang).toHaveBeenCalledWith('fr');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('follows the setting', () => {
    TestBed.inject(LanguageService);

    TestBed.inject(SettingsService).update({ uiLang: 'en' });
    TestBed.tick();

    expect(setActiveLang).toHaveBeenLastCalledWith('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
