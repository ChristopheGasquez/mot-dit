import { LetterState } from '../models/motdit.model';

const RANK: Record<LetterState, number> = { absent: 0, present: 1, correct: 2 };

/**
 * The most informative state of each letter played: correct, then present, then absent
 * (CA-05, CA-06).
 */
export function keyboardState(
  guesses: readonly string[],
  evaluations: readonly (readonly LetterState[])[],
): Map<string, LetterState> {
  const states = new Map<string, LetterState>();
  guesses.forEach((guess, row) => {
    [...guess].forEach((letter, i) => {
      const state = evaluations[row][i];
      const known = states.get(letter);
      if (!known || RANK[state] > RANK[known]) {
        states.set(letter, state);
      }
    });
  });
  return states;
}
