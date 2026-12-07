import { CachedStats, FinishedGame, QueueItem } from '../models/motdit.model';

export interface AccountTotals {
  /** null while the stats of the account have not been received yet */
  total: number | null;
  record: boolean;
}

/** Total and record of a game just over, from the last stats received and the queue (data model). */
export function accountTotals(
  game: FinishedGame,
  stats: CachedStats,
  queue: QueueItem[],
): AccountTotals {
  // The game itself counts once, whether it is in the queue yet or not
  const others = queue.flatMap((item) =>
    item.kind === 'game' && item.game.id !== game.id ? [item.game] : [],
  );
  const all = stats['all-all'];
  const total = all
    ? all.totalScore + game.score + others.reduce((sum, other) => sum + other.score, 0)
    : null;
  const combo = stats[`${game.lang}-${game.wordLength}`];
  if (!combo) {
    return { total, record: false };
  }
  const best = Math.max(
    combo.bestScore ?? 0,
    ...others
      .filter((other) => other.lang === game.lang && other.wordLength === game.wordLength)
      .map((other) => other.score),
  );
  return { total, record: game.score > best };
}
