import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Entry } from './select.ts';

export interface FrenchCriteria {
  minFrequency: number;
  minPrevalence: number;
  solutionPos: string[];
}

export interface EnglishCriteria {
  acceptedMaxLevel: number;
  solutionMaxLevel: number;
  minZipf: number;
}

const LEXIQUE_COLUMNS = ['1_Mot', '5_Cgram', '9_InfoVER', '10_FreqMot', '14_IsLem', '33_Preval'];

/** Lexique 4 (Lexique4.tsv): every form, with the solution criteria of the French list. */
export function readLexique(path: string, criteria: FrenchCriteria): Entry[] {
  const [header, ...lines] = readFileSync(path, 'utf8').split('\n');
  // Only the line ending goes: trailing empty cells are columns too
  const columns = header.replace(/\r$/, '').split('\t');
  const missing = LEXIQUE_COLUMNS.filter((name) => !columns.includes(name));
  if (missing.length > 0) {
    throw new Error(`${path}: missing columns ${missing.join(', ')}`);
  }
  const [form, pos, verbInfo, frequency, isLemma, prevalence] = LEXIQUE_COLUMNS.map((name) =>
    columns.indexOf(name),
  );
  return lines
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const cells = line.replace(/\r$/, '').split('\t');
      const entry: Entry = {
        form: cells[form],
        frequency: Number(cells[frequency]) || 0,
        notSolution: null,
      };
      const base = cells[pos] === 'VER' ? cells[verbInfo].includes('inf') : cells[isLemma] === '1';
      if (!criteria.solutionPos.includes(cells[pos]) || !base) {
        entry.notSolution = 'nature';
      } else if (cells[prevalence] === '' || Number(cells[prevalence]) < criteria.minPrevalence) {
        entry.notSolution = 'prevalence';
      } else if (entry.frequency < criteria.minFrequency) {
        entry.notSolution = 'frequency';
      }
      return entry;
    });
}

/** SCOWL en_US word lists (final/american-words.NN and final/english-words.NN): lowest level of each word. */
export function readScowl(dir: string, maxLevel: number): Map<string, number> {
  const levels = new Map<string, number>();
  for (const name of readdirSync(join(dir, 'final'))) {
    const match = /^(american|english)-words\.(\d+)$/.exec(name);
    const level = Number(match?.[2]);
    if (!match || level > maxLevel) {
      continue;
    }
    for (const word of readFileSync(join(dir, 'final', name), 'latin1').split('\n')) {
      const trimmed = word.trim();
      if (trimmed !== '') {
        levels.set(trimmed, Math.min(levels.get(trimmed) ?? level, level));
      }
    }
  }
  return levels;
}

/**
 * AGID (infl.txt): inflected forms, e.g. "walk V: walked | walking | walks". A form that is also
 * an entry of its own (building, meeting) is a base form and stays, unless AGID marks that entry
 * as questionable ("cares V?: caressed…").
 */
export function readInflections(path: string): Set<string> {
  const heads = new Set<string>();
  const forms = new Set<string>();
  for (const line of readFileSync(path, 'latin1').split('\n')) {
    const colon = line.indexOf(':');
    if (colon < 0) {
      continue;
    }
    const [head, pos] = line.slice(0, colon).split(' ');
    if (!pos.endsWith('?')) {
      heads.add(head);
    }
    for (const part of line
      .slice(colon + 1)
      .replace(/\{[^}]*\}/g, '')
      .split(/[|,]/)) {
      const form = part
        .trim()
        .split(' ')[0]
        .replace(/[~<!?]+$/, '');
      if (form !== '') {
        forms.add(form);
      }
    }
  }
  return new Set([...forms].filter((form) => !heads.has(form)));
}

/** wordfreq export (en-freq.tsv: word, zipf). */
export function readWordfreq(path: string): Map<string, number> {
  const zipf = new Map<string, number>();
  for (const line of readFileSync(path, 'utf8').split('\n').slice(1)) {
    const [word, value] = line.split('\t');
    if (word) {
      zipf.set(word, Number(value));
    }
  }
  return zipf;
}

export function englishEntries(
  levels: ReadonlyMap<string, number>,
  inflections: ReadonlySet<string>,
  zipf: ReadonlyMap<string, number>,
  criteria: EnglishCriteria,
): Entry[] {
  return [...levels].map(([form, level]) => {
    const entry: Entry = { form, frequency: zipf.get(form) ?? 0, notSolution: null };
    if (level > criteria.solutionMaxLevel) {
      entry.notSolution = 'SCOWL level';
    } else if (inflections.has(form)) {
      entry.notSolution = 'inflected';
    } else if (entry.frequency < criteria.minZipf) {
      entry.notSolution = 'frequency';
    }
    return entry;
  });
}
