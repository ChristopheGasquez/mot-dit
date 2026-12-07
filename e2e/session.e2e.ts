import { ADMIN_URL, APP_URL, player } from './fake-api';
import { expect, seedStorage, storedKeys, storedSession, test } from './fixtures';

// Most of these tests read the API calls and the device storage

test('S1 guest with an account that has access: signed in at startup', async ({ page, api }) => {
  await page.goto('/');

  await expect
    .poll(() => storedSession(page))
    .toMatchObject({ profile: 'user:u1', name: 'Player u1' });
  // Then the account is downloaded (MD-314)
  await expect
    .poll(() => api.calls)
    .toEqual(['GET /auth/me', 'GET /motdit/sync', 'GET /motdit/stats', 'GET /motdit/stats']);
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

  await expect
    .poll(() => storedSession(page))
    .toMatchObject({ profile: 'user:u1', name: 'Player u1' });
  expect(api.calls.slice(0, 3)).toEqual(['GET /auth/me', 'POST /auth/refresh', 'GET /auth/me']);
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
  // CA-80: invited to sign in again
  await expect(page.locator('app-session-banner')).toContainText('Votre session a expiré.');
  await expect(page.getByRole('link', { name: 'Se reconnecter' })).toHaveAttribute(
    'href',
    /\/auth\/login\?returnUrl=/,
  );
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
  await expect(page.locator('.toast')).toHaveText(
    "Votre compte n'a pas accès à Mot Dit. Vous jouez en invité.",
  );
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

  await expect
    .poll(() => storedSession(page))
    .toMatchObject({ profile: 'user:B', name: 'Player B' });
  expect((await storedKeys(page)).filter((key) => key.startsWith('motdit:user:A:'))).toEqual([]);
  // B starts from scratch: a full sync, A's serverTime forgotten
  await expect
    .poll(() => api.requests.filter(({ path }) => path === '/motdit/sync'))
    .toEqual([{ method: 'GET', path: '/motdit/sync', body: null }]);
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
  expect(api.calls.filter((call) => call.includes('/auth/'))).toEqual([
    'GET /auth/me',
    'POST /auth/logout',
  ]);
  expect(await storedSession(page)).toEqual({ profile: 'guest' });
  expect(await storedKeys(page)).toEqual(['motdit:onboarded', 'motdit:session']);
});

test('S11 back from the sign-in page without signing in: still a guest, no message (CA-72)', async ({
  page,
  api,
}) => {
  api.user = null;
  await page.route(`${ADMIN_URL}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>linked-me</h1>' }),
  );
  await page.goto('/');

  await page.locator('.home__account').click();
  await expect(page).toHaveURL(new RegExp(`^${ADMIN_URL}/auth/login`));
  await page.goBack();

  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await expect(page.locator('.home__account')).toHaveText('Se connecter');
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('S12 offline, the sign-in of the menu is disabled and says why (CA-71)', async ({
  page,
  context,
  api,
}) => {
  api.user = null;
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await context.setOffline(true);

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  const signIn = page.getByRole('menuitem', { name: /Se connecter/ });

  await expect(signIn).toHaveAttribute('aria-disabled', 'true');
  await expect(signIn).toContainText('Connexion disponible en ligne uniquement');
  await signIn.click({ force: true });
  await expect(page).toHaveURL(/\/game$/);
});

test('S13 an account without access, back on the game screen: told there (CA-135)', async ({
  page,
  api,
}) => {
  api.user = null;
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  api.user = player('u1', []);
  await page.reload();

  await expect(page).toHaveURL(/\/game$/);
  await expect(page.locator('.toast')).toHaveText(
    "Votre compte n'a pas accès à Mot Dit. Vous jouez en invité.",
  );
});

test('S24 the account in the settings: name, profile, sign-out online only (CA-86, CA-88)', async ({
  page,
  context,
}) => {
  await page.goto('/settings');
  const settings = page.getByRole('dialog', { name: 'Paramètres' });
  await expect(settings).toContainText('Connecté en tant que Player u1');
  await expect(settings.getByRole('link', { name: 'Mon profil' })).toHaveAttribute(
    'href',
    `${ADMIN_URL}/me`,
  );
  const signOut = settings.getByRole('button', { name: 'Se déconnecter' });

  await context.setOffline(true);
  await expect(signOut).toBeDisabled();
  await expect(settings).toContainText('Nécessite une connexion');

  await context.setOffline(false);
  await signOut.click();
  await page
    .getByRole('dialog', { name: 'Se déconnecter ?' })
    .getByRole('button', { name: 'Se déconnecter' })
    .click();

  await expect(settings.getByRole('link', { name: 'Se connecter' })).toBeVisible();
  expect(await storedSession(page)).toEqual({ profile: 'guest' });
});

test('S25 sign-out tries the queue first, then warns about the games lost (CA-81, CA-82)', async ({
  page,
  api,
}) => {
  const queued = ['7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9ca1', '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9ca2'];
  await seedStorage(page, {
    'motdit:session': { profile: 'user:u1', name: 'Player u1' },
    'motdit:user:u1:queue': queued.map((id) => ({ kind: 'game', game: { id } })),
  });
  api.fail('POST', '/motdit/games', 500);
  await page.goto('/');
  const sends = () => api.calls.filter((call) => call === 'POST /motdit/games').length;
  await expect.poll(sends).toBe(1);

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();

  const confirm = page.getByRole('dialog', { name: 'Se déconnecter ?' });
  await expect(confirm).toContainText('2 parties non synchronisées seront perdues.');
  expect(sends()).toBe(2);

  await confirm.getByRole('button', { name: 'Se déconnecter' }).click();

  await expect.poll(() => storedSession(page)).toEqual({ profile: 'guest' });
  expect((await storedKeys(page)).filter((key) => key.startsWith('motdit:user:u1:'))).toEqual([]);
});

test('S26 another account found while A was playing: A leaves with its game and queue (CA-134)', async ({
  page,
  api,
}) => {
  await seedStorage(page, {
    'motdit:session': { profile: 'user:A', name: 'Player A' },
    'motdit:user:A:queue': [{ kind: 'game', game: { id: '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9cb1' } }],
    'motdit:user:A:current': {
      id: '7d6c2b4e-1a0f-4c8e-9b3d-5e2f1a0b9cb2',
      lang: 'fr',
      wordLength: 8,
      word: 'MOUTARDE',
      firstLetterGiven: true,
      guesses: [],
      input: 'MOU',
      elapsedMs: 5000,
    },
  });
  api.user = player('B');

  await page.goto('/');

  await expect.poll(() => storedSession(page)).toMatchObject({ profile: 'user:B' });
  await expect(page).toHaveURL(`${APP_URL}/`);
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  const keys = await storedKeys(page);
  expect(keys.filter((key) => key.startsWith('motdit:user:A:'))).toEqual([]);
  expect(keys).not.toContain('motdit:user:B:current');
  expect(api.calls).not.toContain('POST /motdit/games');
});
