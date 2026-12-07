import {
  Combo,
  Cycle,
  FinishedGame,
  Played,
  QueueItem,
  SyncResponse,
} from '../models/motdit.model';

/** Device data of a profile that a sync changes. */
export interface ProfileData {
  games: FinishedGame[];
  played: Played;
}

/** The answer of GET /motdit/sync applied to the device (data model, Synchronisation). */
export function applySync(local: ProfileData, sync: SyncResponse, queue: QueueItem[]): ProfileData {
  // A full sync replaces everything, then the queue not sent yet is played again on top (CA-87)
  let data: ProfileData = sync.full ? { games: [], played: receivedPlayed(sync) } : local;
  for (const cycle of sync.cycles) {
    data = applyReset(data, cycle);
  }
  for (const game of sync.games) {
    data = applyGame(data, game);
  }
  if (sync.full) {
    for (const item of queue) {
      data = item.kind === 'game' ? applyGame(data, item.game) : applyReset(data, item);
    }
  }
  return data;
}

// Same id: the server copy wins, its score included (CA-49); its word counts after the last reset only
function applyGame({ games, played }: ProfileData, game: FinishedGame): ProfileData {
  const combo: Combo = `${game.lang}-${game.wordLength}`;
  const current = played[combo] ?? { resetAt: null, words: [] };
  const counts = !current.resetAt || game.playedAt > current.resetAt;
  return {
    games: [...games.filter(({ id }) => id !== game.id), game],
    played:
      counts && !current.words.includes(game.word)
        ? { ...played, [combo]: { ...current, words: [...current.words, game.word] } }
        : played,
  };
}

// The most recent reset wins; the words played since stay played
function applyReset({ games, played }: ProfileData, cycle: Cycle): ProfileData {
  const combo: Combo = `${cycle.lang}-${cycle.wordLength}`;
  const current = played[combo];
  if (current?.resetAt && current.resetAt >= cycle.resetAt) {
    return { games, played };
  }
  const words = games
    .filter(
      (game) =>
        game.lang === cycle.lang &&
        game.wordLength === cycle.wordLength &&
        game.playedAt > cycle.resetAt,
    )
    .map(({ word }) => word);
  return {
    games,
    played: { ...played, [combo]: { resetAt: cycle.resetAt, words: [...new Set(words)] } },
  };
}

function receivedPlayed({ cycles, played = [] }: SyncResponse): Played {
  const result: Played = {};
  for (const { lang, wordLength, resetAt } of cycles) {
    result[`${lang}-${wordLength}`] = { resetAt, words: [] };
  }
  for (const { lang, wordLength, words } of played) {
    const combo: Combo = `${lang}-${wordLength}`;
    result[combo] = { resetAt: result[combo]?.resetAt ?? null, words };
  }
  return result;
}
