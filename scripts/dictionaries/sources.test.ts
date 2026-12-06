import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  englishEntries,
  readInflections,
  readLexique,
  readScowl,
  readWordfreq,
} from './sources.ts';

const dir = mkdtempSync(join(tmpdir(), 'motdit-sources-'));

function file(name: string, content: string, encoding: BufferEncoding = 'utf8'): string {
  const path = join(dir, name);
  writeFileSync(path, content, encoding);
  return path;
}

describe('readLexique', () => {
  const columns = [
    '1_Mot',
    '5_Cgram',
    '9_InfoVER',
    '10_FreqMot',
    '14_IsLem',
    '33_Preval',
    '35_RT_FLP',
  ];
  const row = (cells: string[]) => [...cells, ''].join('\t');
  const path = file(
    'lexique.tsv',
    [
      columns.join('\t'),
      row(['jardin', 'NOM', '', '50', '1', '99']),
      row(['jardins', 'NOM', '', '20', '0', '99']),
      row(['jardiner', 'VER', 'inf', '3', '1', '95']),
      row(['jardine', 'VER', 'ind:pre:3', '2', '0', '95']),
      row(['karen', 'NOM', '', '30', '1', '10']),
      row(['aprés', 'ADV', '', '30', '1', '']),
      row(['party', 'NOM', '', '9', '1', '']),
      row(['rare', 'ADJ', '', '0.1', '1', '90']),
      '',
    ].join('\n'),
  );
  const criteria = { minFrequency: 1, minPrevalence: 80, solutionPos: ['NOM', 'ADJ', 'VER'] };

  it('tells which forms can be solutions, and why not', () => {
    assert.deepEqual(
      readLexique(path, criteria).map(({ form, notSolution }) => [form, notSolution]),
      [
        ['jardin', null],
        ['jardins', 'nature'],
        ['jardiner', null],
        ['jardine', 'nature'],
        ['karen', 'prevalence'],
        ['aprés', 'nature'],
        ['party', 'prevalence'],
        ['rare', 'frequency'],
      ],
    );
    assert.equal(readLexique(path, criteria)[0].frequency, 50);
  });

  it('stops on a missing column', () => {
    const broken = file('broken.tsv', '1_Mot\t5_Cgram\njardin\tNOM\n');

    assert.throws(() => readLexique(broken, criteria), /missing columns 9_InfoVER/);
  });
});

describe('English sources', () => {
  const scowl = join(dir, 'scowl');
  mkdirSync(join(scowl, 'final'), { recursive: true });
  writeFileSync(join(scowl, 'final/english-words.10'), 'house\nhouses\n');
  writeFileSync(join(scowl, 'final/american-words.35'), 'color\nhouse\n');
  writeFileSync(join(scowl, 'final/english-words.50'), 'zebra\n');
  writeFileSync(join(scowl, 'final/english-words.80'), 'zymurgy\n');
  writeFileSync(join(scowl, 'final/british-words.10'), 'colour\n');
  writeFileSync(join(scowl, 'final/english-proper-names.10'), 'Paris\n');

  it('keeps the lowest SCOWL level of the en_US word lists, up to the maximum', () => {
    assert.deepEqual(
      readScowl(scowl, 70),
      new Map([
        ['house', 10],
        ['houses', 10],
        ['color', 35],
        ['zebra', 50],
      ]),
    );
  });

  it('lists inflected forms, except those that are entries of their own', () => {
    const path = file(
      'infl.txt',
      [
        'build V: built, builded 2 | building | builds',
        'building N: buildings',
        'lie V: lied {fib}, lay {recline} | lain | lying | lies',
        'child V?: childed | childing | childes!',
        'care V: cared | caring | cares',
        'cares V?: caressed | caressing | caresses',
        '',
      ].join('\n'),
      'latin1',
    );

    assert.deepEqual([...readInflections(path)].sort(), [
      'builded',
      'buildings',
      'builds',
      'built',
      'cared',
      'cares',
      'caressed',
      'caresses',
      'caressing',
      'caring',
      'childed',
      'childes',
      'childing',
      'lain',
      'lay',
      'lied',
      'lies',
      'lying',
    ]);
  });

  it('reads the wordfreq export and tells which words can be solutions', () => {
    const zipf = readWordfreq(file('en-freq.tsv', 'word\tzipf\nhouse\t5.71\ncolor\t4.9\n'));

    assert.deepEqual(
      englishEntries(readScowl(scowl, 70), new Set(['houses']), zipf, {
        acceptedMaxLevel: 70,
        solutionMaxLevel: 35,
        minZipf: 3,
      }),
      [
        { form: 'color', frequency: 4.9, notSolution: null },
        { form: 'house', frequency: 5.71, notSolution: null },
        { form: 'houses', frequency: 0, notSolution: 'inflected' },
        { form: 'zebra', frequency: 0, notSolution: 'SCOWL level' },
      ],
    );
  });
});
