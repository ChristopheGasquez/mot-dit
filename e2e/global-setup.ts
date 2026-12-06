import { existsSync, writeFileSync } from 'node:fs';

import { ADMIN_URL, API_URL } from './fake-api';

const DIST = 'dist/motdit/browser';

// Replaces the config.json copied from public/: the app calls the fake API
export default function globalSetup(): void {
  if (!existsSync(DIST)) {
    throw new Error(`${DIST} not found: run npm run build first`);
  }
  writeFileSync(`${DIST}/config.json`, JSON.stringify({ apiUrl: API_URL, adminUrl: ADMIN_URL }));
}
