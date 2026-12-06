import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TranslocoHttpLoader } from './transloco-loader.service';

describe('TranslocoHttpLoader', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it.each(['fr', 'en'])('loads the %s translations from /i18n', (lang) => {
    let translation: unknown;

    TestBed.inject(TranslocoHttpLoader)
      .getTranslation(lang)
      .subscribe((value) => (translation = value));
    TestBed.inject(HttpTestingController).expectOne(`/i18n/${lang}.json`).flush({ hello: 'Hi' });

    expect(translation).toEqual({ hello: 'Hi' });
  });
});
