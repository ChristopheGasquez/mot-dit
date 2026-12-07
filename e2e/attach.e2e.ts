import { Page } from '@playwright/test';

import { expect, seedStorage, storedKeys, storedSession, test } from './fixtures';

function guestGame(id: string, word: string) {
  return {
    id,
    lang: 'fr',
    wordLength: 8,
    word,
    result: 'won',
    guesses: [word],
    firstLetterGiven: true,
    durationSeconds: 40,
    score: 1310,
    scoreVersion: 1,
    fromGuest: true,
    playedAt: '2026-12-01T10:00:00.000Z',
  };
}

const GUEST_GAMES = [
  guestGame('7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c81', 'MOUTARDE'),
  guestGame('7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c82', 'CAROTTES'),
];

async function seedGuestGames(page: Page): Promise<void> {
  await seedStorage(page, {
    'motdit:guest:games': GUEST_GAMES,
    'motdit:guest:played': { 'fr-8': { resetAt: null, words: ['MOUTARDE', 'CAROTTES'] } },
  });
}

test('S14 guest games join the account on Yes (CA-73, CA-74)', async ({ page, api }) => {
  await seedGuestGames(page);
  await page.goto('/');

  const dialog = page.getByRole('dialog', { name: 'Rattacher vos 2 parties à votre compte ?' });
  await dialog.getByRole('button', { name: 'Oui, les rattacher' }).click();

  await expect
    .poll(() => api.requests.filter(({ path }) => path === '/motdit/games'))
    .toEqual([{ method: 'POST', path: '/motdit/games', body: { games: GUEST_GAMES } }]);
  await expect
    .poll(async () => (await storedKeys(page)).filter((key) => key.startsWith('motdit:guest:')))
    .toEqual([]);
  expect(await storedSession(page)).toMatchObject({ profile: 'user:u1', name: 'Player u1' });
});

test('S15 guest games stay on the device on No (CA-75)', async ({ page, api }) => {
  await seedGuestGames(page);
  await page.goto('/');

  const dialog = page.getByRole('dialog', { name: 'Rattacher vos 2 parties à votre compte ?' });
  await dialog.getByRole('button', { name: 'Non' }).click();

  await expect(dialog).toHaveCount(0);
  expect(api.calls).not.toContain('POST /motdit/games');
  expect(await storedKeys(page)).toEqual(
    expect.arrayContaining(['motdit:guest:games', 'motdit:guest:played']),
  );
});

test('S16 nothing to attach without guest games (CA-76)', async ({ page }) => {
  await page.goto('/');

  await expect
    .poll(() => storedSession(page))
    .toMatchObject({ profile: 'user:u1', name: 'Player u1' });
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('S17 the game a guest is playing goes on with the account (CA-137)', async ({ page }) => {
  await seedStorage(page, {
    'motdit:guest:current': {
      id: '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c83',
      lang: 'fr',
      wordLength: 8,
      word: 'MOUTARDE',
      firstLetterGiven: true,
      guesses: [],
      input: 'MOU',
      elapsedMs: 5000,
    },
  });
  await page.goto('/');

  await expect(page).toHaveURL(/\/game$/);
  await expect
    .poll(() => storedSession(page))
    .toMatchObject({ profile: 'user:u1', name: 'Player u1' });
  await page.getByRole('button', { name: 'T', exact: true }).click();

  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem('motdit:user:u1:current') ?? 'null')),
    )
    .toMatchObject({ word: 'MOUTARDE', input: 'MOUT' });
  expect(await storedKeys(page)).not.toContain('motdit:guest:current');
});
