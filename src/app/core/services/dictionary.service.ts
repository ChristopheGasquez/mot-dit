import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, shareReplay, throwError } from 'rxjs';

import { DictionaryFile, Lang, WordLength } from '../models/motdit.model';

export interface Dictionary {
  solutions: readonly string[];
  /** Solutions and extra words: every valid guess */
  accepted: ReadonlySet<string>;
}

/** Dictionaries loaded on demand, one per language and length, then kept in memory. */
@Injectable({ providedIn: 'root' })
export class DictionaryService {
  readonly #http = inject(HttpClient);
  readonly #dictionaries = new Map<string, Observable<Dictionary>>();

  get(lang: Lang, wordLength: WordLength): Observable<Dictionary> {
    const key = `${lang}-${wordLength}`;
    let dictionary = this.#dictionaries.get(key);
    if (!dictionary) {
      dictionary = this.#http.get<DictionaryFile>(`/dict/${key}.json`).pipe(
        map((file) => ({
          solutions: file.solutions,
          accepted: new Set([...file.solutions, ...file.extra]),
        })),
        // A failed load is not kept: the next call tries again
        catchError((error: unknown) => {
          this.#dictionaries.delete(key);
          return throwError(() => error);
        }),
        shareReplay(1),
      );
      this.#dictionaries.set(key, dictionary);
    }
    return dictionary;
  }
}
