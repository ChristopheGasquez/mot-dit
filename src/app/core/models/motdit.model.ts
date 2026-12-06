export type Lang = 'fr' | 'en';

export type Profile = 'guest' | `user:${string}`;

export interface Session {
  profile: Profile;
  name?: string; // display name from GET /auth/me
  lastServerTime?: string; // serverTime of the last GET /motdit/sync
}

export type LetterState = 'correct' | 'present' | 'absent';
