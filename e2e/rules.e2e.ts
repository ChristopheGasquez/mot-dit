import { expect, test } from './fixtures';

test.describe('first launch', () => {
  test.use({ onboarded: false });

  test('G15 the rules open at first launch only, then on demand (CA-90, CA-93) @mobile', async ({
    page,
  }) => {
    await page.goto('/');
    const rules = page.getByRole('dialog', { name: 'Comment jouer' });
    await expect(rules).toBeVisible();
    await expect(page).toHaveURL(/\/rules$/);

    await rules.getByRole('button', { name: "C'est parti" }).click();
    await expect(rules).toBeHidden();
    await expect(page).toHaveURL(/\/$/);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
    await expect(rules).toBeHidden();

    await page.getByRole('link', { name: 'Règles' }).click();
    await expect(rules).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(rules).toBeHidden();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('link', { name: 'Règles' }).click();
    await expect(rules).toBeVisible();
    await page.goBack();
    await expect(rules).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  });
});
