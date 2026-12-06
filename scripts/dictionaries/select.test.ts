import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildLanguage,
  checkFile,
  classify,
  parseBlacklist,
  sample,
  type DictionaryFile,
  type Entry,
} from './select.ts';

const LENGTHS = [5, 6];
const entry = (form: string, frequency = 1, notSolution: string | null = null): Entry => ({
  form,
  frequency,
  notSolution,
});

describe('classify', () => {
  it('normalizes with the game function (SD-12, CA-20, CA-21)', () => {
    assert.deepEqual(classify('élève', LENGTHS), { word: 'ELEVE' });
    assert.deepEqual(classify('cœur', LENGTHS), { word: 'COEUR' });
  });

  it('rejects what the common filters exclude', () => {
    assert.deepEqual(classify('arc-en-ciel', [11]), { reason: 'not A to Z' });
    assert.deepEqual(classify("aujourd'hui", [11]), { reason: 'not A to Z' });
    assert.deepEqual(classify('chat', LENGTHS), { reason: 'length' });
    assert.deepEqual(classify('Paris', LENGTHS), { reason: 'proper noun' });
    assert.deepEqual(classify('Élise', LENGTHS), { reason: 'proper noun' });
    assert.deepEqual(classify('NASA', [4]), { reason: 'acronym' });
  });
});

describe('buildLanguage', () => {
  it('keeps every accepted word once, solutions excluded from extra (SD-02 to SD-04)', () => {
    const result = buildLanguage(
      [
        entry('jardin'),
        entry('jardins', 1, 'nature'),
        entry('Paris'),
        entry('table'),
        entry('table'),
      ],
      LENGTHS,
      10,
      new Set(),
    );

    assert.deepEqual(result.lengths.get(5), {
      solutions: ['TABLE'],
      extra: [],
      candidates: 1,
      blacklisted: 0,
    });
    assert.deepEqual(result.lengths.get(6), {
      solutions: ['JARDIN'],
      extra: [],
      candidates: 1,
      blacklisted: 0,
    });
    assert.equal(result.rejections.get('proper noun'), 1);
    assert.equal(result.rejections.get('length'), 1);
  });

  it('keeps the most frequent solutions, then sorts them (SD-06)', () => {
    const result = buildLanguage(
      [entry('arbre', 5), entry('table', 9), entry('livre', 7), entry('zebre', 7)],
      LENGTHS,
      2,
      new Set(),
    );

    assert.deepEqual(result.lengths.get(5)?.solutions, ['LIVRE', 'TABLE']);
    assert.deepEqual(result.lengths.get(5)?.extra, ['ARBRE', 'ZEBRE']);
    assert.equal(result.lengths.get(5)?.candidates, 4);
  });

  it('merges colliding forms: a solution if one form qualifies, with its frequency', () => {
    const result = buildLanguage(
      [entry('pêche', 3), entry('péché', 2), entry('pêché', 99, 'nature'), entry('table', 4)],
      LENGTHS,
      1,
      new Set(),
    );

    assert.deepEqual(result.lengths.get(5)?.solutions, ['TABLE']);
    assert.deepEqual(result.lengths.get(5)?.extra, ['PECHE']);
    assert.deepEqual(result.collisions.get('PECHE'), ['péché', 'pêche', 'pêché']);
  });

  it('takes blacklisted words out of the solutions only, before the cut (SD-05)', () => {
    const result = buildLanguage(
      [entry('merde', 9), entry('table', 5), entry('livre', 1)],
      LENGTHS,
      2,
      new Set(['MERDE']),
    );

    assert.deepEqual(result.lengths.get(5), {
      solutions: ['LIVRE', 'TABLE'],
      extra: ['MERDE'],
      candidates: 3,
      blacklisted: 1,
    });
  });

  it('counts the forms that cannot be solutions by reason', () => {
    const result = buildLanguage(
      [
        entry('tables', 1, 'nature'),
        entry('zebre', 1, 'frequency'),
        entry('karen', 1, 'prevalence'),
      ],
      LENGTHS,
      10,
      new Set(),
    );

    assert.equal(result.rejections.get('not a solution: nature'), 1);
    assert.equal(result.rejections.get('not a solution: frequency'), 1);
    assert.equal(result.lengths.get(5)?.solutions.length, 0);
    assert.deepEqual(result.lengths.get(5)?.extra, ['KAREN', 'ZEBRE']);
  });
});

describe('parseBlacklist', () => {
  it('reads one word per line, without blank lines and comments', () => {
    assert.deepEqual(
      parseBlacklist('# header\nMERDE\n\nPUTAIN # slur\n'),
      new Set(['MERDE', 'PUTAIN']),
    );
  });
});

describe('checkFile', () => {
  const file = (solutions: string[], extra: string[]): DictionaryFile => ({
    version: '2026-12-06',
    lang: 'fr',
    wordLength: 5,
    solutions,
    extra,
  });

  it('accepts a valid file', () => {
    assert.deepEqual(checkFile(file(['TABLE'], ['ARBRE']), new Set(), 1), []);
  });

  it('reports wrong words, duplicates, blacklisted and extra solutions', () => {
    assert.deepEqual(
      checkFile(
        file(['TABLE', 'MERDE'], ['ARBRE', 'TABLE', 'COEUR!', 'LIVRES']),
        new Set(['MERDE']),
        1,
      ),
      [
        'fr-5: not 5 letters A to Z: COEUR!, LIVRES',
        'fr-5: duplicate words',
        'fr-5: blacklisted solutions: MERDE',
        'fr-5: more than 1 solutions',
      ],
    );
  });
});

describe('sample', () => {
  it('draws the same words for the same seed (SD-01)', () => {
    const words = Array.from({ length: 100 }, (_, i) => `W${i}`);

    assert.deepEqual(sample(words, 5, 42), sample(words, 5, 42));
    assert.notDeepEqual(sample(words, 5, 42), sample(words, 5, 43));
    assert.equal(new Set(sample(words, 5, 42)).size, 5);
    assert.equal(sample(['A'], 5, 42).length, 1);
  });
});
