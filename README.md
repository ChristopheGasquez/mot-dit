# Mot Dit

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Railway](https://img.shields.io/badge/deploy-Railway-0B0D0E?logo=railway&logoColor=white)

A word game in French and English (5 to 8 letters), playable as a guest and offline, part of the linked-me platform.
Signing in through [linked-me-admin](https://linked-me-admin.gasquez.fr) keeps scores, statistics and history across devices.

## Getting started

### Prerequisites

- Node.js 24 (`.nvmrc`; CI and Docker use Node 24)
- linked-me API 4.1.0+ on `http://localhost:3000` and linked-me-admin on `http://localhost:4200`,
  with `http://localhost:4400` declared in the API `APP_ORIGINS` and the admin `RETURN_URL_ORIGINS`

> **macOS < 14**: if the build hangs, set `NG_BUILD_SASS_EMBEDDED=false`.

### Installation

```bash
npm install
```

### Configuration

The app loads `public/config.json` at startup (`provideAppInitializer`). The file is git-ignored: create it after cloning.
Without it (or offline before the service worker has it), the app still starts, as a guest.

```json
{
  "apiUrl": "http://localhost:3000",
  "adminUrl": "http://localhost:4200"
}
```

| Key        | Description                                           |
| ---------- | ----------------------------------------------------- |
| `apiUrl`   | Base URL of the linked-me API                         |
| `adminUrl` | Base URL of linked-me-admin (sign-in redirect target) |

### Run

```bash
npm start   # http://localhost:4400
```

## Scripts

| Script                  | Description                                |
| ----------------------- | ------------------------------------------ |
| `npm start`             | Start dev server on port 4400              |
| `npm run build`         | Production build                           |
| `npm run watch`         | Build in watch mode (development)          |
| `npm test`              | Run unit tests (Vitest, watch mode in TTY) |
| `npm run test:coverage` | Run unit tests once with coverage          |
| `npm run lint`          | Run ESLint                                 |
| `npm run format`        | Format with Prettier                       |
| `npm run format:check`  | Check formatting                           |
| `npm run e2e`           | Run end-to-end tests (Playwright)          |
| `npm run e2e:ui`        | Run end-to-end tests in Playwright UI mode |

Coverage thresholds (`angular.json`): statements 95 %, branches 90 %, functions 95 %, lines 95 %.

End-to-end tests (`e2e/*.e2e.ts`) run the production build (`npm run build` first), served on port 4410.
The API is an in-memory fake (`e2e/fake-api.ts`); the service worker is blocked, since `page.route()` does not see its requests.
Session scenarios are named `S1`…, user journeys `P1`….
Projects: `desktop` (Chromium) and `mobile` (iPhone, tests tagged `@mobile`), WebKit in CI.
Locally they run in the installed Google Chrome (the phone emulated): Playwright has no browser for macOS 13.

## Deployment

Railway, Docker multi-stage build (`node:24-alpine` → `nginx:alpine`).
At startup, `docker-entrypoint.sh` sets the nginx port from `$PORT`, injects `API_URL` into the CSP `connect-src` and writes `config.json`:

| Variable    | Example                              |
| ----------- | ------------------------------------ |
| `API_URL`   | `https://linked-me-api.gasquez.fr`   |
| `ADMIN_URL` | `https://linked-me-admin.gasquez.fr` |

The CSP is enforced (`Content-Security-Policy`); every response is sent with `X-Content-Type-Options: nosniff`; text responses (JSON, JS, CSS, SVG) are gzip-compressed.
CI builds and smoke-tests the Docker image on pull requests to `master` (release) and on manual runs (`gh workflow run ci.yml --ref <branch>`).

## Git flow

`feature/*` / `fix/*` → `develop` (squash merge, CI required) → `master` (merge commit, release tag `vX.Y.Z`).
