import { readFileSync } from 'node:fs';

import { type Page } from '@playwright/test';

import { expect, test } from './fixtures';

const DICTIONARIES = ['fr', 'en'].flatMap((lang) =>
  [5, 6, 7, 8].map((length) => `/dict/${lang}-${length}.json`),
);
const SOUNDS = ['correct', 'present', 'absent', 'refused', 'won', 'lost'].map(
  (name) => `/sounds/${name}.wav`,
);

/** The files the service worker has cached so far, by path. */
function cached(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      const requests = await (await caches.open(name)).keys();
      paths.push(...requests.map((request) => new URL(request.url).pathname));
    }
    return paths;
  });
}

test('O1 opened once, the game plays in airplane mode: every language and length, sounds included (CA-123)', async ({
  page,
  context,
  api,
}) => {
  api.user = null;
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();

  // The first visit: the service worker takes everything, nothing opened but the home screen
  await expect
    .poll(() => cached(page), { timeout: 60_000 })
    .toEqual(
      expect.arrayContaining([...DICTIONARIES, ...SOUNDS, '/i18n/en.json', '/dict/ATTRIBUTION.md']),
    );

  // Airplane mode: no network at all, for the page and for the service worker
  await context.setOffline(true);
  await context.route('**/*', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();

  // Every dictionary and sound is there
  const statuses = await page.evaluate(
    (paths) => Promise.all(paths.map(async (path) => (await fetch(path)).status)),
    [...DICTIONARIES, ...SOUNDS],
  );
  expect(statuses.every((status) => status === 200)).toBe(true);

  // A game in a language and a length never opened online: English, 5 letters
  const { solutions } = JSON.parse(readFileSync('public/dict/en-5.json', 'utf8')) as {
    solutions: string[];
  };
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: '5 lettres' }).click();
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  // A known word with the first letter given
  const first = (await page.locator('.grid__tile').first().textContent())?.trim() ?? '';
  const word = solutions.find((solution) => solution.startsWith(first)) ?? '';
  await page.keyboard.type(word.slice(1));
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
});
