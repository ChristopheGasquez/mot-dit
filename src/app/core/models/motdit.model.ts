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

export type GameResult = 'won' | 'lost' | 'abandoned';

export type GameStatus = 'playing' | GameResult;

/** Same shape as MotditGameDto in the API contract. */
export interface FinishedGame {
  id: string;
  lang: Lang;
  wordLength: WordLength;
  word: string;
  result: GameResult;
  guesses: string[];
  firstLetterGiven: boolean;
  durationSeconds: number;
  score: number;
  scoreVersion: number;
  fromGuest: boolean;
  playedAt: string; // ISO 8601, UTC
}

/** A send waiting for the API (motdit:<profile>:queue), in order. */
export type QueueItem =
  | { kind: 'game'; game: FinishedGame }
  | { kind: 'cycleReset'; lang: Lang; wordLength: WordLength; resetAt: string };

/** A reset of the word list of a combination. */
export interface Cycle {
  lang: Lang;
  wordLength: WordLength;
  resetAt: string;
}

/** Answer of GET /motdit/sync: everything (full) or what arrived since `since`. */
export interface SyncResponse {
  serverTime: string;
  full: boolean;
  games: FinishedGame[];
  cycles: Cycle[];
  played?: { lang: Lang; wordLength: WordLength; words: string[] }[];
}

/** Answer of GET /motdit/stats for one filter. */
export interface StatsResponse {
  filter: { lang?: Lang; wordLength?: WordLength };
  played: number;
  won: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  distribution: { tries: number[]; lost: number; abandoned: number };
  averageTimeSeconds: number | null;
  bestTimeSeconds: number | null;
  totalScore: number;
  bestScore: number | null;
  computedAt: string;
}

/** Last stats received, by filter: 'all-all', 'fr-8'… */
export type CachedStats = Record<string, StatsResponse>;

/** Answer of GET /motdit/games: linked-me pagination, the most recent first. */
export interface HistoryResponse {
  data: FinishedGame[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

/** Answer of POST /motdit/games: every game sent is in one of the lists. */
export interface PostGamesResponse {
  accepted: string[];
  duplicates: string[];
  rejected: { id: string | null; code: string; params?: object }[];
}

export type Combo = `${Lang}-${WordLength}`;

/** Words played since the last reset, per language and length. */
export type Played = Partial<Record<Combo, { resetAt: string | null; words: string[] }>>;

/** Device preferences (motdit:prefs), whoever plays; reduced motion comes with MD-506. */
export interface Prefs {
  uiLang: Lang;
  wordLang: Lang;
  wordLength: WordLength;
  firstLetterGiven: boolean;
  keyboard: 'auto' | 'azerty' | 'qwerty';
  sound: boolean;
  vibration: boolean;
  reducedMotion: 'system' | 'on' | 'off';
}
