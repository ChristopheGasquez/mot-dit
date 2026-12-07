import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Lang } from '../models/motdit.model';
import { LanguageService } from './language.service';
import { SettingsService } from './settings.service';
import { StorageService } from './storage.service';

describe('SettingsService', () => {
  function create(uiLang: Lang): SettingsService {
    TestBed.configureTestingModule({
      providers: [{ provide: LanguageService, useValue: { lang: signal(uiLang) } }],
    });
    return TestBed.inject(SettingsService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it.each<Lang>(['fr', 'en'])(
    'starts with words in the language of the texts (%s) and 8 letters (CA-55)',
    (lang) => {
      expect(create(lang).prefs()).toEqual({ wordLang: lang, wordLength: 8 });
    },
  );

  it('saves each change', () => {
    const settings = create('fr');

    settings.update({ wordLength: 6 });

    expect(settings.prefs()).toEqual({ wordLang: 'fr', wordLength: 6 });
    expect(TestBed.inject(StorageService).prefs()).toEqual({ wordLang: 'fr', wordLength: 6 });
  });

  it('opens with the last choices (CA-56)', () => {
    create('fr').update({ wordLang: 'en', wordLength: 6 });

    TestBed.resetTestingModule();

    expect(create('fr').prefs()).toEqual({ wordLang: 'en', wordLength: 6 });
  });
});
