import { type Page, test as base } from '@playwright/test';

import type { Session } from '../src/app/core/models/motdit.model';
import { FakeApi } from './fake-api';

export { expect } from '@playwright/test';

// Every test gets its own fake API, installed before the page loads; the rules already seen,
// unless a test says otherwise
export const test = base.extend<{ api: FakeApi; onboarded: boolean }>({
  onboarded: [true, { option: true }],
  page: async ({ page, onboarded }, use) => {
    if (onboarded) {
      await seedStorage(page, { 'motdit:onboarded': true });
    }
    await use(page);
  },
  api: [
    async ({ page }, use) => {
      const api = new FakeApi();
      await api.install(page);
      await use(api);
    },
    { auto: true },
  ],
});

/** Device storage before the page loads: values are stored as JSON, like the app does. */
export async function seedStorage(page: Page, entries: Record<string, unknown>): Promise<void> {
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values)) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  }, entries);
}

export async function storedSession(page: Page): Promise<Session | null> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('motdit:session') ?? 'null'));
}

export async function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(localStorage).sort());
}
