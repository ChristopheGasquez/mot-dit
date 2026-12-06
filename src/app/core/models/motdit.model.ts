export type Lang = 'fr' | 'en';

export type WordLength = 5 | 6 | 7 | 8;

export type Profile = 'guest' | `user:${string}`;

export interface Session {
  profile: Profile;
  name?: string; // display name from GET /auth/me
  lastServerTime?: string; // serverTime of the last GET /motdit/sync
}

export type LetterState = 'correct' | 'present' | 'absent';

/** Why a guess is refused: also the key of its message (game.messages.*). */
export type GuessError = 'tooShort' | 'unknownWord' | 'alreadyTried';

export interface DictionaryFile {
  version: string; // changes at each generation whose words differ
  lang: Lang;
  wordLength: WordLength;
  solutions: string[]; // words that can be drawn, normalized A-Z, sorted
  extra: string[]; // other accepted guesses, solutions excluded
}

export interface CurrentGame {
  id: string; // UUID, created at launch
  lang: Lang;
  wordLength: WordLength;
  word: string;
  firstLetterGiven: boolean;
  guesses: string[];
  input: string; // letters of the current row, the locked first letter included
  elapsedMs: number; // displayed time at the last save; the running clock is not stored
}

export type GameStatus = 'playing' | 'won' | 'lost';
