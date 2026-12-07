import { ADMIN_URL, APP_URL, player } from './fake-api';
import { expect, seedStorage, storedKeys, storedSession, test } from './fixtures';

// Most of these tests read the API calls and the device storage

test('S1 guest with an account that has access: signed in at startup', async ({ page, api }) => {
  await page.goto('/');

  await expect.poll(() => storedSession(page)).toEqual({ profile: 'user:u1', name: 'Player u1' });
  expect(api.calls).toEqual(['GET /auth/me']);
});

test('S2 guest signed out on linked-me: stays a guest', async ({ page, api }) => {
  api.user = null;

  await page.goto('/');

  await expect.poll(() => api.calls).toEqual(['GET /auth/me', 'POST /auth/refresh']);
  expect(await storedSession(page)).toBeNull();
});

test('S3 expired access token: one refresh, /auth/me replayed', async ({ page, api }) => {
  api.accessExpired = true;

  await page.goto('/');

  await expect.poll(() => storedSession(page)).toEqual({ profile: 'user:u1', name: 'Player u1' });
  expect(api.calls).toEqual(['GET /auth/me', 'POST /auth/refresh', 'GET /auth/me']);
});

test('S4 signed in, refresh token rejected: the profile and its data stay', async ({
  page,
  api,
}) => {
  await seedStorage(page, {
    'motdit:session': { profile: 'user:u1', name: 'Player u1' },
    'motdit:user:u1:games': [],
  });
  api.user = null;

  await page.goto('/');

  await expect.poll(() => api.calls).toEqual(['GET /auth/me', 'POST /auth/refresh']);
  expect(await storedSession(page)).toEqual({ profile: 'user:u1', name: 'Player u1' });
  expect(await storedKeys(page)).toContain('motdit:user:u1:games');
});

for (const { failure, status } of [
  { failure: 'network failure', status: 0 },
  { failure: 'throttled', status: 429 },
  { failure: 'server error', status: 500 },
]) {
  test(`S5 signed in, ${failure} on /auth/me: nothing changes`, async ({ page, api }) => {
    await seedStorage(page, { 'motdit:session': { profile: 'user:u1', name: 'Player u1' } });
    api.fail('GET', '/auth/me', status);

    await page.goto('/');

    await expect.poll(() => api.calls).toEqual(['GET /auth/me']);
    expect(await storedSession(page)).toEqual({ profile: 'user:u1', name: 'Player u1' });
  });
}

test('S6 account without realm:motdit: back to guest, its data removed', async ({ page, api }) => {
  await seedStorage(page, {
    'motdit:session': { profile: 'user:u1', name: 'Player u1' },
    'motdit:user:u1:games': [],
  });
  api.user = player('u1', []);

  await page.goto('/');

  await expect.poll(() => storedSession(page)).toEqual({ profile: 'guest' });
  expect(await storedKeys(page)).toEqual(['motdit:onboarded', 'motdit:session']);
});

test('S7 another account on linked-me: the previous account leaves the device', async ({
  page,
  api,
}) => {
  await seedStorage(page, {
    'motdit:session': {
      profile: 'user:A',
      name: 'Player A',
      lastServerTime: '2026-12-01T00:00:00Z',
    },
    'motdit:user:A:queue': [],
  });
  api.user = player('B');

  await page.goto('/');

  await expect.poll(() => storedSession(page)).toEqual({ profile: 'user:B', name: 'Player B' });
  expect(await storedKeys(page)).toEqual(['motdit:onboarded', 'motdit:session']);
});

test('S8 startup never waits for the session check', async ({ page, api }) => {
  api.hang('GET', '/auth/me');

  await page.goto('/');

  await expect(page.locator('.app-loader')).toHaveCount(0);
  expect(api.calls).toEqual(['GET /auth/me']);
});

test('S9 sign-in link: linked-me-admin, back to the current page', async ({ page, api }) => {
  api.user = null;

  await page.goto('/');

  // The home page button and the player tile (CA-94, CA-97)
  const signIn = page.getByRole('link', { name: 'Se connecter' });
  await expect(signIn).toHaveCount(2);
  for (const link of await signIn.all()) {
    await expect(link).toHaveAttribute(
      'href',
      `${ADMIN_URL}/auth/login?returnUrl=${encodeURIComponent(`${APP_URL}/`)}`,
    );
  }
});

test('S10 sign out: the API first, then the device forgets the account', async ({ page, api }) => {
  await seedStorage(page, { 'motdit:user:u1:games': [] });
  await page.goto('/');
  await expect(page.getByText('Bonjour Player u1 !')).toBeVisible();

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await page
    .getByRole('dialog', { name: 'Se déconnecter ?' })
    .getByRole('button', { name: 'Se déconnecter' })
    .click();

  await expect(page.getByRole('link', { name: 'Se connecter' }).first()).toBeVisible();
  expect(api.calls).toEqual(['GET /auth/me', 'POST /auth/logout']);
  expect(await storedSession(page)).toEqual({ profile: 'guest' });
  expect(await storedKeys(page)).toEqual(['motdit:onboarded', 'motdit:session']);
});
