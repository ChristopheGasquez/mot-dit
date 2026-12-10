import { readFileSync } from 'node:fs';

import { type Page } from '@playwright/test';

import { expect, test } from './fixtures';

// A single solution makes the draw deterministic
const DICTIONARY = {
  version: 'test',
  lang: 'fr',
  wordLength: 8,
  solutions: ['MAGASINS'],
  extra: ['MOUTARDE', 'MARCHAND', 'MONTAGNE', 'MOULINET', 'MINISTRE'],
};

function row(page: Page, index: number) {
  return page.locator('.grid__row').nth(index).locator('.grid__tile');
}

/** The page as if the app went to the background, or back. */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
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

  await keyboard.getByRole('button', { name: 'Valider le mot' }).click();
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

test('G4 refused guesses: told, no try used (CA-10 to CA-12)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  const message = page.locator('.toast');

  await page.keyboard.type('out');
  await page.keyboard.press('Enter');
  await expect(message).toHaveText('Pas assez de lettres');
  await expect(message).toBeHidden();

  await page.keyboard.type('ards');
  await page.keyboard.press('Enter');
  await expect(message).toHaveText('Mot inconnu');

  await page.keyboard.press('Backspace');
  await page.keyboard.type('e');
  await page.keyboard.press('Enter');
  // Input is ignored until the row has fully turned over (CA-19)
  await expect(row(page, 0).last()).toHaveAttribute('data-state', 'absent');
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(message).toHaveText('Déjà proposé');

  await expect(row(page, 1)).toHaveText([...'MOUTARDE']);
  await expect(row(page, 2).first()).toHaveAttribute('data-state', 'locked');
});

test('G5 the clock counts only while the game shows (CA-40, CA-41)', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  const timer = page.getByRole('timer');
  await expect(timer).toHaveText('00:00');

  // From here on, time only moves when the test says so (the pause itself may count 1 s)
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
  await page.clock.runFor('02:05');
  await expect(timer).toHaveText(/^02:0[56]$/);

  // 10 minutes in the background are not counted
  await setHidden(page, true);
  await page.clock.runFor('10:00');
  await setHidden(page, false);
  await page.clock.runFor(500);

  await expect(timer).toHaveText(/^02:0[5-7]$/);
});

test('G6 the screen reader text stays off screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toHaveText('Pas assez de lettres');

  const announcer = page.locator('.cdk-live-announcer-element');
  await expect(announcer).toHaveText('Pas assez de lettres');
  await expect(announcer).toHaveCSS('position', 'absolute');
  await expect(announcer).toHaveCSS('width', '1px');
});

test('G7 a game won: the end window, then Replay (CA-30, CA-38) @mobile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.getByRole('group', { name: 'Clavier AZERTY' }).waitFor();
  for (const letter of 'AGASINS') {
    await page.getByRole('button', { name: letter, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Valider le mot' }).click();

  const window = page.getByRole('dialog', { name: 'Bravo !' });
  await expect(window).toBeVisible();
  await expect(page).toHaveURL(/\/game\/end$/);
  await expect(window.getByRole('img', { name: 'Le mot était MAGASINS' })).toBeVisible();
  await expect(window.locator('.end__stat').first()).toHaveText(/1\/6/);
  await expect(window.getByRole('button', { name: 'Rejouer' })).toBeFocused();

  await window.getByRole('button', { name: 'Rejouer' }).click();

  await expect(window).toBeHidden();
  await expect(page).toHaveURL(/\/game$/);
  await expect(row(page, 0).first()).toHaveAttribute('data-state', 'typed');
  await expect(row(page, 0).nth(1)).toHaveAttribute('data-state', 'current');
  await expect(page.getByRole('timer')).toHaveText(/^00:0/);
});

test('G8 abandon: kept after second thoughts, then lost (CA-32, CA-33)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  const menu = page.getByRole('button', { name: 'Menu du joueur' });
  const abandon = page.getByRole('menuitem', { name: 'Abandonner la partie' });

  await menu.click();
  await abandon.click();
  const confirm = page.getByRole('dialog', { name: 'Abandonner la partie ?' });
  await confirm.getByRole('button', { name: 'Continuer la partie' }).click();
  await expect(confirm).toBeHidden();
  await page.keyboard.type('a');
  await expect(row(page, 1).nth(1)).toHaveText('A');

  await menu.click();
  await abandon.click();
  await confirm.getByRole('button', { name: 'Abandonner', exact: true }).click();

  const end = page.getByRole('dialog', { name: 'Perdu' });
  await expect(end).toBeVisible();
  await expect(end.getByRole('img', { name: 'Le mot était MAGASINS' })).toBeVisible();
});

test('G9 the game being played comes back when the app opens again (CA-36, CA-91)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  await page.keyboard.type('abc');

  await page.goto('/');

  await expect(page).toHaveURL(/\/game$/);
  await expect(row(page, 0).first()).toHaveAttribute('data-state', 'correct');
  await expect(row(page, 1)).toHaveText([...'MABC', '', '', '', '']);
  const key = page.getByRole('group', { name: 'Clavier AZERTY' }).getByRole('button', {
    name: 'M',
    exact: true,
  });
  await expect(key).toHaveAttribute('data-state', 'correct');
  await expect(page.getByRole('timer')).not.toHaveText('00:00');
});

test('G10 a 320 px wide screen: the 8-letter grid and the keyboard fit (CA-120)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const lastTile = await row(page, 0).last().boundingBox();
  const remove = await page.getByRole('button', { name: 'Effacer' }).boundingBox();
  expect((lastTile?.x ?? 0) + (lastTile?.width ?? 0)).toBeLessThanOrEqual(320);
  expect((remove?.x ?? 0) + (remove?.width ?? 0)).toBeLessThanOrEqual(320);
});

test('G11 a short screen: the keyboard stays at the bottom, the current row in view (CA-121)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  for (const word of ['outarde', 'archand', 'ontagne', 'oulinet', 'inistre']) {
    await page.keyboard.type(word);
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
    await expect(page.locator('[data-reveal]')).toHaveCount(0);
  }

  // The screen is short enough for the grid to scroll
  const scrolls = await page
    .locator('.game__board')
    .evaluate((board) => board.scrollHeight > board.clientHeight);
  expect(scrolls).toBe(true);
  const keyboard = await page.locator('.keyboard').boundingBox();
  expect(Math.round((keyboard?.y ?? 0) + (keyboard?.height ?? 0))).toBe(480);
  const board = await page.locator('.game__board').boundingBox();
  const current = await page.locator('.grid__row').nth(5).boundingBox();
  expect(current?.y ?? 0).toBeGreaterThanOrEqual(board?.y ?? 0);
  expect((current?.y ?? 0) + (current?.height ?? 0)).toBeLessThanOrEqual(
    (board?.y ?? 0) + (board?.height ?? 0),
  );
});

test('G12 a wide screen: the game stands in a centered 520 px column (CA-122)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  const column = await page.locator('app-game').boundingBox();
  expect(column?.width).toBe(520);
  expect(column?.x).toBe((1280 - 520) / 2);
});

test('G13 the language and length chosen are played, and remembered (CA-55, CA-56)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '8 lettres' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: '5 lettres' }).click();
  await page.getByRole('button', { name: 'Jouer' }).click();

  await expect(page).toHaveURL(/\/game$/);
  await expect(page.locator('.game__tag')).toHaveText('EN · 5');
  await expect(row(page, 0)).toHaveCount(5);

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Abandonner la partie' }).click();
  await page.getByRole('button', { name: 'Abandonner', exact: true }).click();
  await page.getByRole('dialog', { name: 'Perdu' }).getByRole('link', { name: 'Accueil' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: '5 lettres' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('G14 changing the length during a game asks first (CA-35, CA-37)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  await page.getByRole('link', { name: "Retour à l'accueil" }).click();
  await expect(page.getByRole('button', { name: 'Reprendre' })).toBeVisible();

  const six = page.getByRole('button', { name: '6 lettres' });
  const confirm = page.getByRole('dialog', { name: 'Changer de réglages ?' });
  await six.click();
  await confirm.getByRole('button', { name: 'Continuer la partie' }).click();
  await expect(confirm).toBeHidden();
  await expect(six).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Reprendre' })).toBeVisible();

  await six.click();
  await confirm.getByRole('button', { name: 'Abandonner et changer' }).click();
  await expect(six).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
});

test('G16 the player menu of a guest in a game (CA-95) @mobile', async ({ page, api }) => {
  api.user = null;
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await expect(page.getByRole('menuitem')).toHaveText([
    'Statistiques',
    'Règles',
    'Paramètres',
    'Abandonner la partie',
    'Se connecter',
  ]);

  await page.getByRole('menuitem', { name: 'Règles' }).click();
  const rules = page.getByRole('dialog', { name: 'Comment jouer' });
  await expect(rules).toBeVisible();
  await expect(page).toHaveURL(/\/game\/rules$/);
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(page).toHaveURL(/\/game$/);
});

test('G17 back and Escape close a window without leaving the screen (CA-93)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  const menu = page.getByRole('button', { name: 'Menu du joueur' });
  const abandon = page.getByRole('dialog', { name: 'Abandonner la partie ?' });

  // A confirmation, out of the URL
  await menu.click();
  await page.getByRole('menuitem', { name: 'Abandonner la partie' }).click();
  await expect(abandon).toBeVisible();
  await page.goBack();
  await expect(abandon).toBeHidden();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('outarde');
  await expect(row(page, 0).last()).toHaveText('E');

  // The end window
  await menu.click();
  await page.getByRole('menuitem', { name: 'Abandonner la partie' }).click();
  await abandon.getByRole('button', { name: 'Abandonner', exact: true }).click();
  const end = page.getByRole('dialog', { name: 'Perdu' });
  await expect(end).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(end).toBeHidden();
  await expect(page).toHaveURL(/\/game$/);

  // Back home, then a confirmation of the home page
  await page.getByRole('link', { name: "Retour à l'accueil" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: 'Jouer' }).click();
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  await page.getByRole('link', { name: "Retour à l'accueil" }).click();
  await page.getByRole('button', { name: '6 lettres' }).click();
  const change = page.getByRole('dialog', { name: 'Changer de réglages ?' });
  await expect(change).toBeVisible();
  await page.goBack();
  await expect(change).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Reprendre' })).toBeVisible();

  // The history is as it was: back leaves the home page for the game
  await page.goBack();
  await expect(page).toHaveURL(/\/game$/);
});

test('G18 back closes the end window, on the game screen (CA-93)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Abandonner la partie' }).click();
  await page.getByRole('button', { name: 'Abandonner', exact: true }).click();
  const end = page.getByRole('dialog', { name: 'Perdu' });
  await expect(end).toBeVisible();

  await page.goBack();

  await expect(end).toBeHidden();
  await expect(page).toHaveURL(/\/game$/);
});

test('G19 settings: language, keyboard and first letter (CA-100, CA-106) @mobile', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Paramètres' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.reload();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  await settings.getByRole('button', { name: 'Français' }).click();

  const fr = page.getByRole('dialog', { name: 'Paramètres' });
  await fr.getByRole('button', { name: 'QWERTY' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await expect(page.getByRole('group', { name: 'Clavier QWERTY' })).toBeVisible();

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Paramètres' }).click();
  await fr.getByRole('switch', { name: 'Première lettre donnée' }).click();
  await expect(fr.getByRole('switch', { name: 'Première lettre donnée' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/game$/);
  await expect(row(page, 0).first()).toHaveText('M');

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Abandonner la partie' }).click();
  await page.getByRole('button', { name: 'Abandonner', exact: true }).click();
  await page.getByRole('button', { name: 'Rejouer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(page, 0).first()).toHaveText('');
});

test('G20 the header sound icon is the Sounds setting, kept (CA-101) @mobile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.getByRole('button', { name: 'Couper le son' }).click();
  await expect(page.getByRole('button', { name: 'Activer le son' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Activer le son' })).toBeVisible();

  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Paramètres' }).click();
  await expect(page.getByRole('switch', { name: 'Sons' })).toHaveAttribute('aria-checked', 'false');
});

test('G21 no Vibrations setting on a device that cannot vibrate (CA-104)', async ({ page }) => {
  await page.addInitScript(() => delete (Navigator.prototype as Partial<Navigator>).vibrate);
  await page.goto('/settings');

  await expect(page.getByRole('switch', { name: 'Sons' })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Vibrations' })).toHaveCount(0);
});

test('G22 no sound before the first action, then all ready (CA-103)', async ({ page }) => {
  const sounds: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/sounds/')) {
      sounds.push(new URL(request.url()).pathname);
    }
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(sounds).toEqual([]);

  await page.getByRole('button', { name: 'Jouer' }).click();

  await expect
    .poll(() => [...sounds].sort())
    .toEqual([
      '/sounds/absent.wav',
      '/sounds/correct.wav',
      '/sounds/lost.wav',
      '/sounds/present.wav',
      '/sounds/refused.wav',
      '/sounds/won.wav',
    ]);
});

test('G23 a long press selects nothing, quick taps are not a zoom @mobile', async ({ page }) => {
  await page.goto('/');
  const style = (selector: string, property: 'userSelect' | 'touchAction') =>
    page
      .locator(selector)
      .first()
      .evaluate((element, name) => getComputedStyle(element)[name], property);

  expect(await style('html', 'touchAction')).toBe('manipulation');
  expect(await style('.home__play', 'userSelect')).toBe('none');

  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  expect(await style('.keyboard__key', 'userSelect')).toBe('none');
  expect(await style('.grid__tile', 'userSelect')).toBe('none');
});

test('G24 reduced motion: fades instead of moves, as the system or as chosen (CA-107)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.keyboard.type('zzzzzzz');
  await page.keyboard.press('Enter');
  await expect(page.locator('.grid__row--shake')).toHaveCSS('animation-name', /grid-blink/);

  for (let i = 0; i < 7; i++) {
    await page.keyboard.press('Backspace');
  }
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]').first()).toHaveCSS('animation-name', /grid-fade/);
  await expect(page.locator('[data-reveal]')).toHaveCount(0);

  // "No" wins over the system
  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Paramètres' }).click();
  await page
    .getByRole('group', { name: 'Animations réduites' })
    .getByRole('button', { name: 'Non' })
    .click();
  await page.getByRole('button', { name: 'Fermer' }).click();

  // The focus is back on the menu button, which Enter would open
  await page.keyboard.type('archand');
  await page.getByRole('button', { name: 'Valider le mot' }).click();
  await expect(page.locator('[data-reveal]').first()).toHaveCSS('animation-name', /grid-reveal/);
});

test('G25 About, from the settings: version, sources, credits; back to the settings', async ({
  page,
}) => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  await page.goto('/settings');
  await page.getByRole('link', { name: 'À propos · version, dictionnaires, crédits' }).click();

  await expect(page).toHaveURL(/\/about$/);
  const about = page.getByRole('dialog', { name: 'À propos' });
  await expect(about).toContainText(`Version ${version}`);
  await expect(about).toContainText('Lexique 4');
  await expect(about).toContainText('Kenney');
  const licenses = about.getByRole('link', { name: 'Sources et licences complètes' });
  const attribution = await page.request.get((await licenses.getAttribute('href')) ?? '');
  expect(attribution.status()).toBe(200);
  expect(await attribution.text()).toContain('Kevin Atkinson');

  await page.goBack();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('dialog', { name: 'Paramètres' })).toBeVisible();
});

test('G26 About from a game: the game stays behind', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);
  await page.keyboard.type('outarde');
  await expect(row(page, 0)).toHaveText(['M', 'O', 'U', 'T', 'A', 'R', 'D', 'E']);
  await page.getByRole('button', { name: 'Menu du joueur' }).click();
  await page.getByRole('menuitem', { name: 'Paramètres' }).click();
  await page.getByRole('link', { name: 'À propos · version, dictionnaires, crédits' }).click();

  await expect(page).toHaveURL(/\/game\/about$/);
  await page
    .getByRole('dialog', { name: 'À propos' })
    .getByRole('button', { name: 'Fermer' })
    .click();

  await expect(page).toHaveURL(/\/game$/);
  await expect(row(page, 0)).toHaveText(['M', 'O', 'U', 'T', 'A', 'R', 'D', 'E']);
});

test('G27 Enter plays the row typed after a click on a header button', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  // Sound cut with the mouse, then the word typed on the physical keyboard
  await page.getByRole('button', { name: 'Couper le son' }).click();
  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Activer le son' })).toBeVisible();

  // The virtual keys never take the focus: Enter still plays after one
  await page.locator('.keyboard').getByRole('button', { name: 'A', exact: true }).click();
  await page.keyboard.type('rchand');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-reveal]')).not.toHaveCount(0);
  await expect(row(page, 1)).toHaveText(['M', 'A', 'R', 'C', 'H', 'A', 'N', 'D']);
});

test('G28 the keyboard focus is visible everywhere, menu included (CA-109)', async ({ page }) => {
  // accent-text, 2 px
  const ring = 'solid 2px rgb(255, 123, 226)';
  const focusRing = () =>
    page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`;
    });

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Statistiques' })).toBeFocused();
  expect(await focusRing()).toBe(ring);

  await page.getByRole('button', { name: '7 lettres' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeFocused();
  expect(await focusRing()).toBe(ring);

  await page.goto('/settings');
  await expect(page.getByRole('dialog', { name: 'Paramètres' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('switch', { name: 'Première lettre donnée' })).toBeFocused();
  expect(await focusRing()).toBe(ring);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Menu du joueur' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Règles' })).toBeFocused();
  expect(await focusRing()).toBe(ring);
});

test('G29 a screen reader hears each guess, then the word at the end (CA-108)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page).toHaveURL(/\/game$/);

  await page.keyboard.type('outarde');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cdk-live-announcer-element')).toHaveText(
    'Essai 1 : M bien placée, O absente, U absente, T absente, A mal placée, R absente, ' +
      'D absente, E absente',
  );
  await expect(page.locator('[data-reveal]')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /^Essai 1 :/ })).toBeVisible();

  await page.keyboard.type('agasins');
  await page.keyboard.press('Enter');
  const end = page.getByRole('dialog', { name: 'Bravo !' });
  await expect(end).toHaveAccessibleDescription('Le mot était MAGASINS');
});

test('G2 /game without a game goes back home', async ({ page }) => {
  await page.goto('/game');

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Jouer' })).toBeVisible();
});
