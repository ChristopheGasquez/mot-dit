import { type Page } from '@playwright/test';

import { expect, test } from './fixtures';

// A single solution makes the draw deterministic
const DICTIONARY = {
  version: 'test',
  lang: 'fr',
  wordLength: 8,
  solutions: ['MAGASINS'],
  extra: ['MOUTARDE'],
};

function row(page: Page, index: number) {
  return page.locator('.grid__row').nth(index).locator('.grid__tile');
}

test.beforeEach(async ({ page }) => {
  await page.route('**/dict/fr-8.json', (route) => route.fulfill({ json: DICTIONARY }));
});

test('G1 a game: first letter given, typing on the virtual keyboard, a guess played @mobile', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();

  await expect(page).toHaveURL(/\/game$/);
  await expect(page.locator('.game__tag')).toHaveText('FR · 8');
  for (let i = 0; i < 6; i++) {
    await expect(row(page, i).first()).toHaveText('M'); // CA-13
  }

  const keyboard = page.getByRole('group', { name: 'Clavier AZERTY' });
  await keyboard.getByRole('button', { name: 'Effacer' }).click();
  await expect(row(page, 0).first()).toHaveText('M'); // CA-14

  for (const letter of 'OUTARDEX') {
    await keyboard.getByRole('button', { name: letter, exact: true }).click();
  }
  await expect(row(page, 0)).toHaveText([...'MOUTARDE']); // CA-15

  await keyboard.getByRole('button', { name: 'Entrée' }).click();
  await keyboard.getByRole('button', { name: 'S', exact: true }).click(); // CA-19
  await expect(row(page, 0).first()).toHaveAttribute('data-state', 'correct');
  await expect(row(page, 0).last()).toHaveAttribute('data-state', 'absent');
  await expect(row(page, 1).first()).toHaveText('M');
  await expect(row(page, 1).nth(1)).toHaveText('');

  // CA-07: the keys take their colors once the row has turned over
  const key = (name: string) => keyboard.getByRole('button', { name, exact: true });
  await expect(key('M')).toHaveAttribute('data-state', 'correct');
  await expect(key('A')).toHaveAttribute('data-state', 'present');
  await expect(key('O')).toHaveAttribute('data-state', 'absent');
  await expect(key('R')).toHaveAttribute('data-state', 'absent');
});

test('G3 a game on the physical keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.keyboard.type('outardex'); // CA-16, CA-15
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ControlOrMeta+a'); // CA-17
  await page.keyboard.type('1é');
  await expect(row(page, 0)).toHaveText([...'MOUTARD', '']);

  await page.keyboard.type('e');
  await page.keyboard.press('Enter');
  await expect(row(page, 0).first()).toHaveAttribute('data-state', 'correct');
  await expect(row(page, 1).first()).toHaveText('M');
});

test('G2 /game without a game goes back home', async ({ page }) => {
  await page.goto('/game');

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
});
