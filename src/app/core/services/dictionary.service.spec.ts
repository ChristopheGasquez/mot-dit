import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DictionaryFile, Lang, WordLength } from '../models/motdit.model';
import { Dictionary, DictionaryService } from './dictionary.service';

function file(
  lang: Lang,
  wordLength: WordLength,
  solutions: string[],
  extra: string[],
): DictionaryFile {
  return { version: '2026-12-06', lang, wordLength, solutions, extra };
}

describe('DictionaryService', () => {
  let service: DictionaryService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DictionaryService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the file of the language and length, without credentials (CA-20)', () => {
    let dictionary: Dictionary | undefined;

    service.get('fr', 5).subscribe((value) => (dictionary = value));
    const req = http.expectOne('/dict/fr-5.json');
    expect(req.request.withCredentials).toBe(false);
    req.flush(file('fr', 5, ['COEUR', 'TABLE'], ['ELEVE']));

    expect(dictionary?.solutions).toEqual(['COEUR', 'TABLE']);
    expect([...(dictionary?.accepted ?? [])].sort()).toEqual(['COEUR', 'ELEVE', 'TABLE']);
  });

  it('keeps each language and length apart (CA-51)', () => {
    const solutions: Record<string, readonly string[]> = {};

    service.get('fr', 6).subscribe((value) => (solutions['fr'] = value.solutions));
    service.get('en', 6).subscribe((value) => (solutions['en'] = value.solutions));
    http.expectOne('/dict/fr-6.json').flush(file('fr', 6, ['JARDIN'], []));
    http.expectOne('/dict/en-6.json').flush(file('en', 6, ['GARDEN'], []));

    expect(solutions).toEqual({ fr: ['JARDIN'], en: ['GARDEN'] });
  });

  it('loads a dictionary once, then keeps it in memory', () => {
    const received: Dictionary[] = [];

    service.get('fr', 7).subscribe((value) => received.push(value));
    service.get('fr', 7).subscribe((value) => received.push(value));
    http.expectOne('/dict/fr-7.json').flush(file('fr', 7, ['MAISONS'], []));
    service.get('fr', 7).subscribe((value) => received.push(value));
    http.expectNone('/dict/fr-7.json');

    expect(received).toHaveLength(3);
    expect(received[1]).toBe(received[0]);
    expect(received[2]).toBe(received[0]);
  });

  it('reports a failed load and tries again on the next call', () => {
    const error = vi.fn();

    service.get('en', 8).subscribe({ error });
    http.expectOne('/dict/en-8.json').flush(null, { status: 404, statusText: 'Not Found' });
    expect(error).toHaveBeenCalled();

    let dictionary: Dictionary | undefined;
    service.get('en', 8).subscribe((value) => (dictionary = value));
    http.expectOne('/dict/en-8.json').flush(file('en', 8, ['COMPUTER'], []));
    expect(dictionary?.solutions).toEqual(['COMPUTER']);
  });
});
