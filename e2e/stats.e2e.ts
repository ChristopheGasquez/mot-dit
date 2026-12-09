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
