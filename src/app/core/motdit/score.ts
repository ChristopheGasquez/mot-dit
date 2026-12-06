import { MOTDIT } from '../models/motdit.constants';
import { WordLength } from '../models/motdit.model';

/**
 * round((100·L + 50·R + max(0, 300 − T)) × B), 0 unless won. Shown at once; the server computes
 * it again and its value wins.
 */
export function score(game: {
  result: 'won' | 'lost' | 'abandoned';
  wordLength: WordLength;
  guesses: readonly string[];
  firstLetterGiven: boolean;
  durationSeconds: number;
}): number {
  if (game.result !== 'won') {
    return 0;
  }
  const points =
    MOTDIT.SCORE_POINTS_PER_LETTER * game.wordLength +
    MOTDIT.SCORE_POINTS_PER_REMAINING_TRY * (MOTDIT.MAX_TRIES - game.guesses.length) +
    Math.max(0, MOTDIT.SCORE_SPEED_BONUS_SECONDS - game.durationSeconds);
  return Math.round(points * (game.firstLetterGiven ? 1 : MOTDIT.SCORE_NO_FIRST_LETTER_MULTIPLIER));
}
