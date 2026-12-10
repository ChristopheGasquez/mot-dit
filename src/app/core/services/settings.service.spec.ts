import { TestBed } from '@angular/core/testing';

import { SettingsService } from './settings.service';
import { StorageService } from './storage.service';

describe('SettingsService', () => {
  function create(browserLanguage = 'fr-FR'): SettingsService {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browserLanguage);
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([browserLanguage]);
    return TestBed.inject(SettingsService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    document.documentElement.classList.remove('motion-reduced');
  });

  it('starts with the defaults of the spec (CA-55)', () => {
    expect(create().prefs()).toEqual({
      uiLang: 'fr',
      wordLang: 'fr',
      wordLength: 8,
      firstLetterGiven: true,
      keyboard: 'auto',
      sound: true,
      vibration: true,
      reducedMotion: 'system',
    });
  });

  it.each([
    { browser: 'en-US', lang: 'en' },
    { browser: 'de-DE', lang: 'fr' },
  ])('takes the texts and words in the browser language ($browser)', ({ browser, lang }) => {
    expect(create(browser).prefs()).toMatchObject({ uiLang: lang, wordLang: lang });
  });

  it('keeps the words in the language of the texts chosen before', () => {
    localStorage.setItem('motdit:prefs', JSON.stringify({ uiLang: 'en' }));

    expect(create('fr-FR').prefs()).toMatchObject({ uiLang: 'en', wordLang: 'en' });
  });

  it('completes the preferences saved before the settings window', () => {
    localStorage.setItem('motdit:prefs', JSON.stringify({ wordLang: 'en', wordLength: 6 }));

    expect(create().prefs()).toMatchObject({
      uiLang: 'fr',
      wordLang: 'en',
      wordLength: 6,
      keyboard: 'auto',
    });
  });

  it('saves each change', () => {
    const settings = create();

    settings.update({ wordLength: 6 });

    expect(settings.prefs().wordLength).toBe(6);
    expect(TestBed.inject(StorageService).prefs()).toEqual(settings.prefs());
  });

  it('opens with the last choices (CA-56)', () => {
    create().update({ wordLang: 'en', wordLength: 6 });

    TestBed.resetTestingModule();

    expect(create().prefs()).toMatchObject({ wordLang: 'en', wordLength: 6 });
  });

  describe('reduced motion (CA-107)', () => {
    let system: EventTarget & { matches: boolean };

    beforeEach(() => {
      system = Object.assign(new EventTarget(), { matches: false });
      vi.spyOn(window, 'matchMedia').mockReturnValue(system as unknown as MediaQueryList);
    });

    function systemChanges(matches: boolean): void {
      system.matches = matches;
      system.dispatchEvent(Object.assign(new Event('change'), { matches }));
    }

    function reduced(): boolean {
      TestBed.tick();
      return document.documentElement.classList.contains('motion-reduced');
    }

    it('follows the system setting, even when it changes', () => {
      system.matches = true;
      const settings = create();

      expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
      expect(settings.reducedMotion()).toBe(true);
      expect(reduced()).toBe(true);

      systemChanges(false);

      expect(settings.reducedMotion()).toBe(false);
      expect(reduced()).toBe(false);
    });

    it('reduces the motion when asked, whatever the system', () => {
      const settings = create();

      settings.update({ reducedMotion: 'on' });

      expect(reduced()).toBe(true);
    });

    it('keeps the motion when asked, whatever the system', () => {
      system.matches = true;
      const settings = create();

      settings.update({ reducedMotion: 'off' });
      systemChanges(true);

      expect(reduced()).toBe(false);
    });
  });
});
