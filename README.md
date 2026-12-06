# Mot Dit

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Railway](https://img.shields.io/badge/deploy-Railway-0B0D0E?logo=railway&logoColor=white)

A word game in French and English (5 to 8 letters), playable as a guest and offline, part of the linked-me platform.
Signing in through [linked-me-admin](https://linked-me-admin.gasquez.fr) keeps scores, statistics and history across devices.

## Getting started

### Prerequisites

- Node.js 24 (`.nvmrc`; CI and Docker use Node 24)

> **macOS < 14**: if the build hangs, set `NG_BUILD_SASS_EMBEDDED=false`.

### Installation

```bash
npm install
```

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

Coverage thresholds (`angular.json`): statements 95 %, branches 90 %, functions 95 %, lines 95 %.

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
