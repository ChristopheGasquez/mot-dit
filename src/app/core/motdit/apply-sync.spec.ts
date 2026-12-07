import { FinishedGame, QueueItem, SyncResponse } from '../models/motdit.model';
import { applySync, ProfileData } from './apply-sync';

function game(id: string, word: string, playedAt: string, score = 100): FinishedGame {
  return {
    id,
    lang: 'fr',
    wordLength: 6,
    word,
    result: 'won',
    guesses: [word],
    firstLetterGiven: true,
    durationSeconds: 30,
    score,
    scoreVersion: 1,
    fromGuest: false,
    playedAt,
  };
}

const JARDIN = game('1', 'JARDIN', '2026-12-01T10:00:00.000Z');
const PLANTE = game('2', 'PLANTE', '2026-12-03T10:00:00.000Z');
const FLEURS = game('3', 'FLEURS', '2026-12-05T10:00:00.000Z');

function sync(changes: Partial<SyncResponse>): SyncResponse {
  return { serverTime: '2026-12-06T10:00:00.000Z', full: false, games: [], cycles: [], ...changes };
}

const LOCAL: ProfileData = {
  games: [JARDIN],
  played: { 'fr-6': { resetAt: null, words: ['JARDIN'] } },
};

describe('applySync', () => {
  describe('changes since the last sync', () => {
    it('adds a new game and plays its word', () => {
      expect(applySync(LOCAL, sync({ games: [PLANTE] }), [])).toEqual({
        games: [JARDIN, PLANTE],
        played: { 'fr-6': { resetAt: null, words: ['JARDIN', 'PLANTE'] } },
      });
    });

    it('replaces a known game by the server copy, its score first (CA-49)', () => {
      const scored = { ...JARDIN, score: 978 };

      expect(applySync(LOCAL, sync({ games: [scored] }), []).games).toEqual([scored]);
    });

    it('keeps out of the played words a game older than the reset of its combination', () => {
      const local: ProfileData = {
        games: [],
        played: { 'fr-6': { resetAt: '2026-12-02T00:00:00.000Z', words: [] } },
      };

      expect(applySync(local, sync({ games: [JARDIN] }), [])).toEqual({
        games: [JARDIN],
        played: local.played,
      });
    });

    it('applies a newer reset, keeping the words played since', () => {
      const local: ProfileData = {
        games: [JARDIN, FLEURS],
        played: { 'fr-6': { resetAt: null, words: ['JARDIN', 'FLEURS'] } },
      };
      const cycle = {
        lang: 'fr' as const,
        wordLength: 6 as const,
        resetAt: '2026-12-04T00:00:00.000Z',
      };

      expect(applySync(local, sync({ cycles: [cycle] }), []).played).toEqual({
        'fr-6': { resetAt: '2026-12-04T00:00:00.000Z', words: ['FLEURS'] },
      });
    });

    it('ignores an older reset', () => {
      const local: ProfileData = {
        games: [],
        played: { 'fr-6': { resetAt: '2026-12-04T00:00:00.000Z', words: ['FLEURS'] } },
      };
      const cycle = {
        lang: 'fr' as const,
        wordLength: 6 as const,
        resetAt: '2026-12-01T00:00:00.000Z',
      };

      expect(applySync(local, sync({ cycles: [cycle] }), []).played).toEqual(local.played);
    });

    it('leaves the queue to the sends', () => {
      expect(applySync(LOCAL, sync({}), [{ kind: 'game', game: PLANTE }])).toEqual(LOCAL);
    });
  });

  describe('full sync', () => {
    it('replaces the data of the device by the account (CA-83)', () => {
      const received = sync({
        full: true,
        games: [PLANTE, FLEURS],
        cycles: [{ lang: 'fr', wordLength: 6, resetAt: '2026-12-02T00:00:00.000Z' }],
        played: [
          { lang: 'fr', wordLength: 6, words: ['PLANTE', 'FLEURS'] },
          { lang: 'en', wordLength: 5, words: ['HEART'] },
        ],
      });

      expect(applySync(LOCAL, received, [])).toEqual({
        games: [PLANTE, FLEURS],
        played: {
          'fr-6': { resetAt: '2026-12-02T00:00:00.000Z', words: ['PLANTE', 'FLEURS'] },
          'en-5': { resetAt: null, words: ['HEART'] },
        },
      });
    });

    it('plays the queue again on top: an emptied account keeps the games not sent yet (CA-87)', () => {
      const queue: QueueItem[] = [
        { kind: 'game', game: PLANTE },
        { kind: 'cycleReset', lang: 'fr', wordLength: 6, resetAt: '2026-12-04T00:00:00.000Z' },
        { kind: 'game', game: FLEURS },
      ];

      expect(applySync(LOCAL, sync({ full: true }), queue)).toEqual({
        games: [PLANTE, FLEURS],
        played: { 'fr-6': { resetAt: '2026-12-04T00:00:00.000Z', words: ['FLEURS'] } },
      });
    });
  });
});
