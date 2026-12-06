import { GuessError, WordLength } from '../models/motdit.model';

/**
 * Why the typed row cannot be played, or null when it is a valid guess. A refused guess does not
 * use up an attempt.
 */
export function validateGuess(
  guess: string,
  accepted: ReadonlySet<string>,
  game: { wordLength: WordLength; guesses: readonly string[] },
): GuessError | null {
  if (guess.length < game.wordLength) {
    return 'tooShort';
  }
  if (!accepted.has(guess)) {
    return 'unknownWord';
  }
  if (game.guesses.includes(guess)) {
    return 'alreadyTried';
  }
  return null;
}
