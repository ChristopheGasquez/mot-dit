import { normalize } from '../../src/app/core/motdit/normalize.ts';

export type Lang = 'fr' | 'en';

/** One form read from a source, with the reason why it cannot be a solution (null when it can). */
export interface Entry {
  form: string;
  frequency: number;
  notSolution: string | null;
}

export interface LengthResult {
  solutions: string[];
  extra: string[];
  /** Words meeting every criterion, before the blacklist and the cut to solutionsPerLength */
  candidates: number;
  blacklisted: number;
}

export interface LanguageResult {
  lengths: Map<number, LengthResult>;
  rejections: Map<string, number>;
  /** Normalized words coming from several source forms, e.g. PECHE ← pêche, pêché, péché */
  collisions: Map<string, string[]>;
}

export interface DictionaryFile {
  version: string;
  lang: Lang;
  wordLength: number;
  solutions: string[];
  extra: string[];
}

/** Common filters: the normalized word, or the reason why the form is rejected. */
export function classify(
  form: string,
  lengths: readonly number[],
): { word: string } | { reason: string } {
  if (form.length > 1 && form === form.toUpperCase() && form !== form.toLowerCase()) {
    return { reason: 'acronym' };
  }
  if (form[0] !== form[0].toLowerCase()) {
    return { reason: 'proper noun' };
  }
  const word = normalize(form);
  if (!/^[A-Z]+$/.test(word)) {
    return { reason: 'not A to Z' };
  }
  if (!lengths.includes(word.length)) {
    return { reason: 'length' };
  }
  return { word };
}

function count(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

export function buildLanguage(
  entries: readonly Entry[],
  lengths: readonly number[],
  solutionsPerLength: number,
  blacklist: ReadonlySet<string>,
): LanguageResult {
  const rejections = new Map<string, number>();
  const forms = new Map<string, Set<string>>();
  // Best frequency among the forms that can be a solution
  const solutionFrequency = new Map<string, number>();

  for (const entry of entries) {
    const result = classify(entry.form, lengths);
    if ('reason' in result) {
      count(rejections, result.reason);
      continue;
    }
    const { word } = result;
    forms.set(word, (forms.get(word) ?? new Set()).add(entry.form));
    if (entry.notSolution === null) {
      solutionFrequency.set(word, Math.max(solutionFrequency.get(word) ?? 0, entry.frequency));
    } else {
      count(rejections, `not a solution: ${entry.notSolution}`);
    }
  }

  const result: LanguageResult = { lengths: new Map(), rejections, collisions: new Map() };
  for (const [word, sources] of [...forms].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (sources.size > 1) {
      result.collisions.set(word, [...sources].sort());
    }
  }
  for (const length of lengths) {
    const accepted = [...forms.keys()].filter((word) => word.length === length).sort();
    const candidates = accepted
      .filter((word) => solutionFrequency.has(word))
      .sort((a, b) => solutionFrequency.get(b)! - solutionFrequency.get(a)! || (a < b ? -1 : 1));
    // Blacklisted words leave before the cut so that they do not take a solution's place
    const allowed = candidates.filter((word) => !blacklist.has(word));
    const solutions = new Set(allowed.slice(0, solutionsPerLength));
    result.lengths.set(length, {
      solutions: [...solutions].sort(),
      extra: accepted.filter((word) => !solutions.has(word)),
      candidates: candidates.length,
      blacklisted: candidates.length - allowed.length,
    });
  }
  return result;
}

/** One normalized word per line; blank lines and # comments ignored. */
export function parseBlacklist(text: string): Set<string> {
  return new Set(
    text
      .split('\n')
      .map((line) => line.replace(/#.*/, '').trim())
      .filter((line) => line !== ''),
  );
}

/** SD-02 to SD-06: the problems found in a file, none when it is valid. */
export function checkFile(
  file: DictionaryFile,
  blacklist: ReadonlySet<string>,
  solutionsPerLength: number,
): string[] {
  const name = `${file.lang}-${file.wordLength}`;
  const problems: string[] = [];
  const words = [...file.solutions, ...file.extra];
  const wrong = words.filter((word) => !/^[A-Z]+$/.test(word) || word.length !== file.wordLength);
  if (wrong.length > 0) {
    problems.push(
      `${name}: not ${file.wordLength} letters A to Z: ${wrong.slice(0, 5).join(', ')}`,
    );
  }
  if (new Set(words).size !== words.length) {
    problems.push(`${name}: duplicate words`);
  }
  const banned = file.solutions.filter((word) => blacklist.has(word));
  if (banned.length > 0) {
    problems.push(`${name}: blacklisted solutions: ${banned.slice(0, 5).join(', ')}`);
  }
  if (file.solutions.length > solutionsPerLength) {
    problems.push(`${name}: more than ${solutionsPerLength} solutions`);
  }
  return problems;
}

/** Up to n words drawn with a fixed seed (mulberry32), so that the report is reproducible. */
export function sample(words: readonly string[], n: number, seed: number): string[] {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = [...words];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n).sort();
}
