import { type Page } from '@playwright/test';

import { expect, seedStorage, test } from './fixtures';

// A single solution makes the draw deterministic
const DICTIONARY = {
  version: 'test',
  lang: 'fr',
  wordLength: 8,
  solutions: ['MAGASINS'],
  extra: ['MOUTARDE'],
};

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

test.beforeEach(async ({ page }) => {
  await page.route('**/dict/fr-8.json', (route) => route.fulfill({ json: DICTIONARY }));
});

test('ST1 a guest is invited, with the games of the device; Later goes back (CA-60) @mobile', async ({
  page,
  api,
}) => {
  api.user = null;
  await seedStorage(page, {
    'motdit:guest:games': [
      guestGame('7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c81', 'MOUTARDE'),
      guestGame('7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c82', 'CAROTTES'),
    ],
  });
  await page.goto('/');

  await page.getByRole('link', { name: 'Statistiques' }).click();

  await expect(page).toHaveURL(/\/stats$/);
  await expect(
    page.getByRole('heading', { name: 'Vos statistiques vous attendent' }),
  ).toBeVisible();
  await expect(
    page.getByText('Vos 2 parties déjà jouées seront ajoutées à votre compte.'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Se connecter' })).toHaveAttribute(
    'href',
    /\/auth\/login\?returnUrl=.*%2Fstats$/,
  );

  await page.getByRole('button', { name: 'Plus tard' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
});

test('ST2 a guest without any game: no count (CA-61)', async ({ page, api }) => {
  api.user = null;
  await page.goto('/stats');

  await expect(
    page.getByRole('heading', { name: 'Vos statistiques vous attendent' }),
  ).toBeVisible();
  await expect(page.getByText(/déjà jouée/)).toHaveCount(0);

  // Opened from a link: back leads home
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('ST3 statistics from a game: back to the same game (CA-66)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('ou');
  const tiles = page.locator('.grid__row').first().locator('.grid__tile');
  await expect(tiles.nth(2)).toHaveText('U');

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Statistiques' }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await page.getByRole('button', { name: 'Retour' }).click();

  await expect(page).toHaveURL(/\/game$/);
  await expect(tiles.nth(1)).toHaveText('O');
  await expect(tiles.nth(2)).toHaveText('U');
});

test('ST4 statistics from the end window: back to it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('agasins');
  await page.keyboard.press('Enter');
  const end = page.getByRole('dialog', { name: 'Bravo !' });
  await expect(end).toBeVisible();

  await end.getByRole('link', { name: 'Statistiques' }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(end).toBeHidden();
  await page.getByRole('button', { name: 'Retour' }).click();

  await expect(page).toHaveURL(/\/game\/end$/);
  await expect(end).toBeVisible();
});

function accountGame(id: string, word: string, result: 'won' | 'lost', playedAt: string) {
  return {
    ...guestGame(id, word),
    result,
    guesses: result === 'won' ? ['MOUTARDE', word] : Array(6).fill('MOUTARDE'),
    score: result === 'won' ? 1260 : 0,
    fromGuest: false,
    playedAt,
  };
}

/** Each figure as "label value", with plain spaces. */
function figures(page: Page) {
  return page
    .locator('.stats__figure')
    .evaluateAll((items) =>
      items.map((item) =>
        `${item.querySelector('dt')?.textContent?.trim()} ${item.querySelector('dd')?.textContent?.trim()}`.replace(
          /\s/g,
          ' ',
        ),
      ),
    );
}

test('ST5 a player sees the stats of their last game; none in English (CA-62, CA-65) @mobile', async ({
  page,
  api,
}) => {
  api.account = {
    games: [
      accountGame(
        '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c91',
        'MONTAGNE',
        'won',
        '2026-12-05T10:00:00.000Z',
      ),
      accountGame(
        '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c92',
        'CAROTTES',
        'lost',
        '2026-12-05T11:00:00.000Z',
      ),
    ],
    played: [],
  };
  api.stats = { totalScore: 1260, bestScore: 1260 };
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('motdit:user:u1:games')))
    .toContain('CAROTTES');

  await page.getByRole('link', { name: 'Statistiques' }).click();

  await expect(page.locator('.stats__option[aria-pressed="true"]')).toHaveText(['Français', '8']);
  await expect
    .poll(() => figures(page))
    .toEqual([
      'parties 2',
      'victoires 50 %',
      'série en cours 0',
      'meilleure série 0',
      'temps moyen –',
      'meilleur temps –',
      'score total 1 260',
      'meilleur score 1 260',
    ]);
  await expect(page.locator('.stats__bar--top')).toHaveText('1');

  await page.getByRole('button', { name: 'English' }).click();

  await expect(page.getByText('Aucune partie pour ces filtres')).toBeVisible();
  expect(api.requests.filter(({ path }) => path === '/motdit/stats').at(-1)?.query).toBe(
    '?lang=en&wordLength=8',
  );
});

test('ST6 offline: the last stats received, or online only (CA-69)', async ({
  page,
  api,
  context,
}) => {
  api.account = {
    games: [
      accountGame(
        '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c91',
        'MONTAGNE',
        'won',
        '2026-12-05T10:00:00.000Z',
      ),
    ],
    played: [],
  };
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('motdit:user:u1:games')))
    .toContain('MONTAGNE');
  await page.getByRole('link', { name: 'Statistiques' }).click();
  await expect.poll(async () => (await figures(page))[0]).toBe('parties 1');

  await context.setOffline(true);
  await page.getByRole('button', { name: '5 lettres' }).click();

  await expect(page.getByText('Statistiques disponibles en ligne')).toBeVisible();

  await page.getByRole('button', { name: '8 lettres' }).click();

  await expect.poll(async () => (await figures(page))[0]).toBe('parties 1');
});

test('ST7 every game of the account online, the last 200 offline (CA-67)', async ({
  page,
  api,
  context,
}) => {
  const start = Date.parse('2026-12-05T10:00:00.000Z');
  api.account = {
    games: Array.from({ length: 250 }, (_, i) =>
      accountGame(
        `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        'MONTAGNE',
        'won',
        new Date(start - i * 60_000).toISOString(),
      ),
    ),
    played: [],
  };
  await page.goto('/');
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem('motdit:user:u1:games') ?? '[]').length),
    )
    .toBe(200);
  await page.getByRole('link', { name: 'Statistiques' }).click();
  const games = page.locator('.history__game');
  await expect(games).toHaveCount(200);

  await page.locator('.history__end').scrollIntoViewIfNeeded();

  await expect(games).toHaveCount(250);
  expect(
    api.requests.filter(({ path }) => path === '/motdit/games').map(({ query }) => query),
  ).toEqual([
    '?lang=fr&page=1&limit=100&wordLength=8',
    '?lang=fr&page=2&limit=100&wordLength=8',
    '?lang=fr&page=3&limit=100&wordLength=8',
  ]);

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Toutes' }).click();

  await expect(games).toHaveCount(200);
});

test('ST8 offline, a filter never loaded: online only, the games of the device below (CA-69)', async ({
  page,
  api,
  context,
}) => {
  api.account = {
    games: [
      accountGame(
        '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c91',
        'MONTAGNE',
        'won',
        '2026-12-05T10:00:00.000Z',
      ),
      {
        ...accountGame(
          '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9c92',
          'JARDIN',
          'lost',
          '2026-12-04T10:00:00.000Z',
        ),
        wordLength: 6,
      },
    ],
    played: [],
  };
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('motdit:user:u1:games')))
    .toContain('JARDIN');
  await page.getByRole('link', { name: 'Statistiques' }).click();
  await expect(page.locator('.history__word')).toHaveText(['MONTAGNE']);

  await context.setOffline(true);
  await page.getByRole('button', { name: '6 lettres' }).click();

  await expect(page.getByText('Statistiques disponibles en ligne')).toBeVisible();
  await expect(page.locator('.history__word')).toHaveText(['JARDIN']);
});

test('ST9 with the keyboard, each new page starts at its top: stats, then back home (CA-109)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await page.getByRole('link', { name: 'Statistiques' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/stats$/);
  // The URL changes before the page shows: Tab only once the previous page is gone
  await expect(page.getByRole('heading', { level: 1, name: 'Statistiques' })).toBeVisible();
  await expect(page.locator('app-home')).toHaveCount(0);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Retour' })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await expect(page.locator('app-stats')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Statistiques' })).toBeFocused();
});

test('ST10 guest games attached from the statistics: the screen shows them at once (CA-74)', async ({
  page,
}) => {
  const games = [
    guestGame('7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9ca1', 'MOUTARDE'),
    guestGame('7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9ca2', 'CAROTTES'),
  ];
  await seedStorage(page, {
    'motdit:guest:games': games,
    'motdit:guest:played': { 'fr-8': { resetAt: null, words: ['MOUTARDE', 'CAROTTES'] } },
  });
  // Back from the sign-in started on the statistics screen
  await page.goto('/stats');
  await expect(page.getByText('Aucune partie pour ces filtres')).toBeVisible();

  const dialog = page.getByRole('dialog', { name: 'Rattacher vos 2 parties à votre compte ?' });
  await dialog.getByRole('button', { name: 'Oui, les rattacher' }).click();

  await expect.poll(() => figures(page)).toContain('parties 2');
  // Same date for both: any order
  await expect(page.locator('.history__word')).toHaveCount(2);
  await expect(page.locator('.history')).toContainText('MOUTARDE');
  await expect(page.locator('.history')).toContainText('CAROTTES');
});
