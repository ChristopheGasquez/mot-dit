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
