import { LetterState } from '../models/motdit.model';

/**
 * Colors of a guess against the target (same length, A to Z): correct letters first, then the
 * others left to right while the target still has that letter available.
 */
export function evaluate(guess: string, target: string): LetterState[] {
  const states = [...guess].map<LetterState>((letter, i) =>
    letter === target[i] ? 'correct' : 'absent',
  );
  // Letters of the target not found at their place yet
  const available = new Map<string, number>();
  [...target].forEach((letter, i) => {
    if (states[i] !== 'correct') {
      available.set(letter, (available.get(letter) ?? 0) + 1);
    }
  });
  [...guess].forEach((letter, i) => {
    const left = available.get(letter) ?? 0;
    if (states[i] === 'absent' && left > 0) {
      states[i] = 'present';
      available.set(letter, left - 1);
    }
  });
  return states;
}
