import { CachedStats, FinishedGame, QueueItem, StatsResponse } from '../models/motdit.model';
import { accountTotals } from './account-totals';

function game(id: string, score: number, lang: 'fr' | 'en' = 'fr', wordLength = 8): FinishedGame {
  return { id, lang, wordLength, score } as FinishedGame;
}

function queued(...games: FinishedGame[]): QueueItem[] {
  return games.map((queuedGame) => ({ kind: 'game', game: queuedGame }));
}

function stats(totalScore: number, bestScore: number | null): CachedStats {
  return {
    'all-all': { totalScore } as StatsResponse,
    'fr-8': { bestScore } as StatsResponse,
  };
}

describe('accountTotals', () => {
  it('adds the game to the total known and beats the best score known (CA-47)', () => {
    const won = game('g1', 1089);

    expect(accountTotals(won, stats(20_000, 1000), queued(won))).toEqual({
      total: 21_089,
      record: true,
    });
  });

  it('counts the queue in the total and in the best score known (CA-48)', () => {
    const waiting = game('g0', 900);
    const won = game('g1', 850);

    expect(accountTotals(won, stats(20_000, 800), queued(waiting, won))).toEqual({
      total: 21_750,
      record: false,
    });
  });

  it('counts the game once, in the queue or not', () => {
    const won = game('g1', 500);

    expect(accountTotals(won, stats(1000, 400), []).total).toBe(1500);
    expect(accountTotals(won, stats(1000, 400), queued(won, won)).total).toBe(1500);
  });

  it('compares the record to the games of the same language and length only', () => {
    const won = game('g1', 500);
    const queue: QueueItem[] = [
      ...queued(game('g2', 900, 'en'), game('g3', 900, 'fr', 6)),
      { kind: 'cycleReset', lang: 'fr', wordLength: 8, resetAt: '2026-12-06T10:00:00.000Z' },
    ];

    expect(accountTotals(won, stats(0, 400), queue)).toEqual({ total: 2300, record: true });
  });

  it('makes a record of the first game won in a combination, never of a game at 0', () => {
    expect(accountTotals(game('g1', 300), stats(0, null), []).record).toBe(true);
    expect(accountTotals(game('g1', 0), stats(0, null), []).record).toBe(false);
  });

  it('knows neither total nor record before the stats are received', () => {
    expect(accountTotals(game('g1', 300), {}, [])).toEqual({ total: null, record: false });
    expect(
      accountTotals(game('g1', 300), { 'fr-8': { bestScore: 100 } as StatsResponse }, []),
    ).toEqual({
      total: null,
      record: true,
    });
  });
});
