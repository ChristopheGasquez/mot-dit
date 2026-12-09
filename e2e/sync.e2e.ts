import { Page } from '@playwright/test';

import { player, SERVER_TIME } from './fake-api';
import { expect, seedStorage, storedKeys, storedSession, test } from './fixtures';

const SYNC_ICON = 'Données en attente de synchronisation';

/** A signed-in player gives up a game just started: it is finished, as a defeat. */
// The end window is a lazy chunk the blocked service worker cannot serve offline: not awaited here
async function abandonGame(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Abandonner la partie' }).click();
  await page
    .getByRole('dialog', { name: 'Abandonner la partie ?' })
    .getByRole('button', { name: 'Abandonner', exact: true })
    .click();
}

async function startGame(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Menu du joueur' })).toBeVisible();
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
}

function stored(page: Page, key: string): Promise<{ id?: string; game?: { id: string } }[]> {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);
}

test('S18 offline, finished games wait in the queue; back online they are sent (CA-77, CA-78)', async ({
  page,
  context,
  api,
}) => {
  await startGame(page);
  await context.setOffline(true);

  await abandonGame(page);

  await expect(page.getByRole('img', { name: SYNC_ICON })).toBeVisible();
  expect(api.calls).not.toContain('POST /motdit/games');
  const [queued] = await stored(page, 'motdit:user:u1:queue');

  await context.setOffline(false);

  await expect(page.getByRole('img', { name: SYNC_ICON })).toHaveCount(0);
  const sent = api.requests.filter(({ path }) => path === '/motdit/games');
  expect(
    sent.map(({ body }) => (body as { games: { id: string }[] }).games.map(({ id }) => id)),
  ).toEqual([[queued.game?.id]]);
  expect(await stored(page, 'motdit:user:u1:queue')).toEqual([]);
});

test('S19 a game refused by the server leaves the queue and stays on the device (CA-89)', async ({
  page,
  api,
}) => {
  api.rejectGames = true;
  await startGame(page);

  await abandonGame(page);

  await expect
    .poll(() => api.calls.filter((call) => call === 'POST /motdit/games'))
    .toHaveLength(1);
  await expect.poll(() => stored(page, 'motdit:user:u1:queue')).toEqual([]);
  await expect(page.getByRole('img', { name: SYNC_ICON })).toHaveCount(0);
  expect(await stored(page, 'motdit:user:u1:games')).toHaveLength(1);
});

test('S20 a new device finds the account: games, played words, stats (CA-83)', async ({
  page,
  api,
}) => {
  const game = {
    id: '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c91',
    lang: 'fr',
    wordLength: 8,
    word: 'MOUTARDE',
    result: 'won',
    guesses: ['MOUTARDE'],
    firstLetterGiven: true,
    durationSeconds: 40,
    score: 1310,
    scoreVersion: 1,
    fromGuest: false,
    playedAt: '2026-12-05T10:00:00.000Z',
  };
  api.account = { games: [game], played: [{ lang: 'fr', wordLength: 8, words: ['MOUTARDE'] }] };

  await page.goto('/');

  await expect.poll(() => stored(page, 'motdit:user:u1:games')).toEqual([game]);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('motdit:user:u1:played') ?? '{}')),
  ).toEqual({ 'fr-8': { resetAt: null, words: ['MOUTARDE'] } });
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(JSON.parse(localStorage.getItem('motdit:user:u1:stats') ?? '{}')),
      ),
    )
    .toEqual(['all-all', 'fr-8']);
  expect(await storedKeys(page)).not.toContain('motdit:user:u1:current');
});

test('S21 the next sync asks only for what changed since the last one', async ({ page, api }) => {
  await page.goto('/');
  await expect.poll(() => storedSession(page)).toMatchObject({ lastServerTime: SERVER_TIME });

  await page.reload();

  await expect
    .poll(() =>
      api.requests.filter(({ path }) => path === '/motdit/sync').map(({ query }) => query),
    )
    .toEqual([undefined, `?since=${SERVER_TIME}`]);
});

test('S22 an expired session: the game goes on, the queue waits, then leaves once renewed (CA-80)', async ({
  page,
  api,
}) => {
  await startGame(page);
  // Signed out elsewhere: the access token and the refresh are refused
  api.user = null;
  api.accessExpired = true;

  await abandonGame(page);
  await expect(page.getByRole('dialog', { name: 'Perdu' })).toBeVisible();
  await page.keyboard.press('Escape');

  const banner = page.locator('app-session-banner');
  await expect(banner).toContainText('Votre session a expiré.');
  await expect(page.getByRole('img', { name: SYNC_ICON })).toBeVisible();
  expect(await stored(page, 'motdit:user:u1:queue')).toHaveLength(1);

  // Signed in again in another tab or app, then back on the game
  api.user = player();
  api.accessExpired = false;
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await expect(page.getByRole('img', { name: SYNC_ICON })).toHaveCount(0);
  await expect(banner).toBeEmpty();
  expect(await stored(page, 'motdit:user:u1:queue')).toEqual([]);
});

test('S23 signed out from another linked-me app: the banner, the data kept (CA-133)', async ({
  page,
  api,
}) => {
  await page.goto('/');
  await expect.poll(() => storedKeys(page)).toContain('motdit:user:u1:games');

  api.user = null;
  await page.reload();

  await expect(page.locator('app-session-banner')).toContainText('Votre session a expiré.');
  expect(await storedSession(page)).toMatchObject({ profile: 'user:u1' });
  expect(await storedKeys(page)).toContain('motdit:user:u1:games');
});

/** A signed-in player with games, played words, stats, 2 games the API refuses and a game being played. */
async function seedAccount(page: Page): Promise<void> {
  await seedStorage(page, {
    'motdit:session': { profile: 'user:u1', name: 'Player u1' },
    'motdit:user:u1:games': [],
    'motdit:user:u1:played': {},
    'motdit:user:u1:stats': {},
    'motdit:user:u1:queue': [
      '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9cc1',
      '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9cc2',
    ].map((id) => ({ kind: 'game', game: { id } })),
    'motdit:user:u1:current': {
      id: '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9cc3',
      lang: 'fr',
      wordLength: 8,
      word: 'MOUTARDE',
      firstLetterGiven: true,
      guesses: [],
      input: 'MOU',
      elapsedMs: 5000,
    },
  });
}

async function resetFromSettings(page: Page): Promise<void> {
  await page.goto('/game/settings');
  await page
    .getByRole('dialog', { name: 'Paramètres' })
    .getByRole('button', { name: 'Réinitialiser statistiques et historique' })
    .click();
  await page
    .getByRole('dialog', { name: 'Réinitialiser statistiques et historique ?' })
    .getByRole('button', { name: 'Continuer' })
    .click();
  await page
    .getByRole('dialog', { name: 'Action définitive' })
    .getByRole('button', { name: 'Tout effacer' })
    .click();
}

function accountKeys(page: Page): Promise<string[]> {
  return storedKeys(page).then((keys) =>
    keys.filter((key) => key.startsWith('motdit:user:u1:')).sort(),
  );
}

test('S27 a reset erases the game data once the API agrees, the game being played aside (CA-84)', async ({
  page,
  api,
}) => {
  await seedAccount(page);
  api.fail('POST', '/motdit/games', 500);

  await resetFromSettings(page);

  await expect.poll(() => accountKeys(page)).toEqual(['motdit:user:u1:current']);
  expect(api.calls).toContain('DELETE /motdit/data');
  await expect(page.getByRole('img', { name: SYNC_ICON })).toHaveCount(0);
});

test('S28 a reset the API refuses erases nothing and says so (CA-85)', async ({ page, api }) => {
  await seedAccount(page);
  api.fail('POST', '/motdit/games', 500);
  api.fail('DELETE', '/motdit/data', 500);

  await resetFromSettings(page);

  await expect(page.locator('.toast')).toHaveText("La réinitialisation n'a pas abouti. Réessayez.");
  expect(await accountKeys(page)).toEqual([
    'motdit:user:u1:current',
    'motdit:user:u1:games',
    'motdit:user:u1:played',
    'motdit:user:u1:queue',
    'motdit:user:u1:stats',
  ]);
});

/** Wins at once a game whose only word is MAGASINS; answers the score of the end window. */
async function winAtOnce(page: Page): Promise<number> {
  await page.route('**/dict/fr-8.json', (route) =>
    route.fulfill({
      json: { version: 'test', lang: 'fr', wordLength: 8, solutions: ['MAGASINS'], extra: [] },
    }),
  );
  await page.getByRole('button', { name: 'Jouer' }).click();
  await page.getByRole('group', { name: 'Clavier AZERTY' }).waitFor();
  for (const letter of 'AGASINS') {
    await page.getByRole('button', { name: letter, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Valider le mot' }).click();
  const score = page.getByRole('dialog', { name: 'Bravo !' }).locator('.end__stat--score dd');
  // Digits only: the record badge sits in the same cell
  return Number((await score.textContent())?.replace(/\D/g, ''));
}

function totalShown(page: Page): Promise<number> {
  return page
    .locator('.end__total strong')
    .textContent()
    .then((text) => Number(text?.replace(/\s/g, '')));
}

test('S29 the end window shows the total of the account and a new record (CA-47)', async ({
  page,
  api,
}) => {
  api.stats = { totalScore: 20_000, bestScore: 1 };
  await page.goto('/');
  await expect(page.getByRole('img', { name: SYNC_ICON })).toHaveCount(0);

  const score = await winAtOnce(page);

  expect(await totalShown(page)).toBe(20_000 + score);
  await expect(page.locator('.end__stat--score .end__record')).toHaveText('Record');
});

test('S30 games not sent yet count in the total and the best score (CA-48)', async ({
  page,
  api,
}) => {
  await seedStorage(page, {
    'motdit:session': { profile: 'user:u1', name: 'Player u1' },
    'motdit:user:u1:stats': { 'all-all': { totalScore: 20_000 } },
    'motdit:user:u1:queue': [
      {
        kind: 'game',
        game: {
          id: '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9cd1',
          lang: 'fr',
          wordLength: 8,
          score: 99_999,
        },
      },
    ],
  });
  api.fail('POST', '/motdit/games', 500);
  api.stats = { totalScore: 0, bestScore: 1 };
  await page.goto('/');

  const score = await winAtOnce(page);

  expect(await totalShown(page)).toBe(20_000 + 99_999 + score);
  await expect(page.locator('.end__record')).toHaveCount(0);
});
