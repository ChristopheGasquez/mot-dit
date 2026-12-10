import type { Page, Route } from '@playwright/test';

import type { MeResponse } from '../src/app/core/models/me.model';

export const APP_PORT = 4410;
export const APP_URL = `http://localhost:${APP_PORT}`;
// Never resolved: every request to it is answered by the fake API
export const API_URL = 'http://api.e2e.test';
export const ADMIN_URL = 'http://admin.e2e.test';

// Cross-origin requests with credentials: the browser still checks CORS on a fulfilled route
const CORS = {
  'access-control-allow-origin': APP_URL,
  'access-control-allow-credentials': 'true',
};
const PREFLIGHT = {
  ...CORS,
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
  'access-control-allow-headers': 'content-type',
};

export const SERVER_TIME = '2026-12-06T10:00:00.000Z';

export interface ApiRequest {
  method: string;
  path: string;
  body: unknown;
  /** The query string, when there is one. */
  query?: string;
}

type Reply = [status: number, body: unknown];

export function player(id = 'u1', permissions = ['realm:motdit']): MeResponse {
  return {
    id,
    email: `${id}@example.test`,
    name: `Player ${id}`,
    isEmailChecked: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    roles: ['USER'],
    permissions,
  };
}

/** In-memory linked-me-api: one per test, holds the signed-in user. */
export class FakeApi {
  /** null: signed out, /auth/me and /auth/refresh answer 401. */
  user: MeResponse | null = player();
  /** Expired access token: every request but the refresh answers 401 without code. */
  accessExpired = false;
  /** POST /motdit/games rejects every game (inconsistent data). */
  rejectGames = false;
  /** What GET /motdit/sync answers: the account on the server. */
  account: { games: unknown[]; played: unknown[] } = { games: [], played: [] };
  /** Scores in every answer of GET /motdit/stats; the counts come from the account games. */
  stats: { totalScore: number; bestScore: number | null } = { totalScore: 0, bestScore: null };
  /** Requests received, preflights excepted, in order. */
  readonly requests: ApiRequest[] = [];
  // Games accepted since the last GET /motdit/sync
  readonly #received: unknown[] = [];
  readonly #failures = new Map<string, Reply>();
  readonly #hanging = new Set<string>();

  async install(page: Page): Promise<void> {
    await page.route(`${API_URL}/**`, (route) => this.#handle(route));
  }

  /** Requests received as `METHOD /path`. */
  get calls(): string[] {
    return this.requests.map(({ method, path }) => `${method} ${path}`);
  }

  /** Every later `method path` request answers this error; status 0 is a network failure. */
  fail(method: string, path: string, status: number, body: unknown = {}): void {
    this.#failures.set(`${method} ${path}`, [status, body]);
  }

  /** Every later `method path` request never gets an answer. */
  hang(method: string, path: string): void {
    this.#hanging.add(`${method} ${path}`);
  }

  async #handle(route: Route): Promise<void> {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: PREFLIGHT });
    }
    const url = new URL(request.url());
    const path = url.pathname;
    const body = request.postDataJSON();
    this.requests.push({ method, path, body, ...(url.search && { query: url.search }) });
    if (this.#hanging.has(`${method} ${path}`)) {
      return;
    }
    const failure = this.#failures.get(`${method} ${path}`);
    if (failure?.[0] === 0) {
      return route.abort('internetdisconnected');
    }
    const [status, json] = failure ?? this.#reply(method, path, body, url.searchParams);
    return route.fulfill({ status, json, headers: CORS });
  }

  #reply(
    method: string,
    path: string,
    body: { games?: { id: string }[] } | null,
    query: URLSearchParams,
  ): Reply {
    if (this.accessExpired && path !== '/auth/refresh') {
      return [401, { message: 'Unauthorized' }];
    }
    switch (`${method} ${path}`) {
      case 'GET /auth/me':
        // No code: an expired access token, the app tries a refresh
        return this.user ? [200, this.user] : [401, { message: 'Unauthorized' }];
      case 'POST /auth/refresh':
        if (!this.user) {
          return [401, { code: 'auth.refresh.invalid_token' }];
        }
        this.accessExpired = false;
        return [200, {}];
      case 'DELETE /motdit/data':
        return [200, { message: 'Game data deleted', code: 'motdit.data.deleted' }];
      case 'POST /auth/logout':
        this.user = null;
        return [201, { message: 'Logged out', code: 'auth.logout.success' }];
      case 'POST /motdit/games': {
        const ids = (body?.games ?? []).map(({ id }) => id);
        return this.rejectGames
          ? [
              200,
              {
                accepted: [],
                duplicates: [],
                rejected: ids.map((id) => ({ id, code: 'motdit.game.inconsistent_result' })),
              },
            ]
          : this.#receive(body?.games ?? []);
      }
      case 'GET /motdit/sync': {
        // Everything the first time, then the games received since the last sync
        const received = this.#received.splice(0);
        return query.has('since')
          ? [200, { serverTime: SERVER_TIME, full: false, games: received, cycles: [] }]
          : [200, { serverTime: SERVER_TIME, full: true, cycles: [], ...this.account }];
      }
      case 'GET /motdit/stats':
        return [200, this.#stats(query)];
      case 'GET /motdit/games':
        return [200, this.#history(query)];
      default:
        return [404, { message: 'Not Found' }];
    }
  }

  // Accepted games join the account, as on the server
  #receive(games: { id: string }[]): Reply {
    this.account.games.push(...games);
    this.#received.push(...games);
    return [200, { accepted: games.map(({ id }) => id), duplicates: [], rejected: [] }];
  }

  #matching(query: URLSearchParams): AccountGame[] {
    return (this.account.games as AccountGame[]).filter(
      (game) =>
        (!query.has('lang') || game.lang === query.get('lang')) &&
        (!query.has('wordLength') || String(game.wordLength) === query.get('wordLength')),
    );
  }

  // Counts of the account games matching the filter; streaks and times are not computed
  #stats(query: URLSearchParams): unknown {
    const games = this.#matching(query);
    const won = games.filter((game) => game.result === 'won');
    const tries = [0, 0, 0, 0, 0, 0];
    won.forEach((game) => tries[game.guesses.length - 1]++);
    return {
      filter: Object.fromEntries(query),
      played: games.length,
      won: won.length,
      winRate: games.length ? won.length / games.length : 0,
      currentStreak: 0,
      bestStreak: 0,
      distribution: {
        tries,
        lost: games.filter((game) => game.result === 'lost').length,
        abandoned: games.filter((game) => game.result === 'abandoned').length,
      },
      averageTimeSeconds: null,
      bestTimeSeconds: null,
      computedAt: SERVER_TIME,
      ...this.stats,
    };
  }

  // linked-me pagination, the most recent first
  #history(query: URLSearchParams): unknown {
    const games = this.#matching(query).sort((a, b) => b.playedAt.localeCompare(a.playedAt));
    const page = Number(query.get('page') ?? 1);
    const limit = Number(query.get('limit') ?? 20);
    return {
      data: games.slice((page - 1) * limit, page * limit),
      meta: {
        page,
        limit,
        total: games.length,
        totalPages: Math.ceil(games.length / limit),
        sortBy: 'playedAt',
        sortOrder: 'desc',
      },
    };
  }
}

interface AccountGame {
  lang: string;
  wordLength: number;
  result: string;
  guesses: string[];
  playedAt: string;
}
