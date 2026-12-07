import { Page } from '@playwright/test';

import { expect, test } from './fixtures';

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
