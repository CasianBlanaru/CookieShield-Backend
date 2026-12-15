# PixelCoda Shield / CookieShield Backend

A Node.js (Express + TypeScript) REST API server for the **CookieShield / PixelCoda Shield** consent management system, compatible with [CookieShield Studio](https://cookie-shield-nine.vercel.app/) and [`CasianBlanaru/CookieShield`](https://github.com/CasianBlanaru/CookieShield).

## Features

- 100% GDPR (DSGVO) & BITV 2.0 compliant consent management API
- Dynamic configuration sync (`GET /api/prod/config.json`, `POST /api/prod/config`)
- Verifiable consent decision logging & GDPR Art. 17 erasure (`POST /api/prod/consent`, `GET/DELETE /api/prod/consent/:visitorId`)
- Geo-location jurisdiction detection (`GET /api/location`)
- Admin configuration & consent audit log endpoints (`/api/admin/configs`, `/api/admin/consents`)
- Bearer token authentication & account cookie settings (`/api/register`, `/api/login`, `/api/cookie-settings`)
- Bilingual (`EN` / `DE`) landing page with interactive live API console

## Requirements

- Node.js 20+ (Node.js 22 recommended)
- npm

## Installation & Local Development

```bash
npm install
npm run dev
```

The server starts on `http://0.0.0.0:3000`.

## Build & Production Start

```bash
npm run build
npm start
```

Optional environment variables can be configured via `.env` (see `.env.example`). If `APP_KEY` is omitted, a secure random hex key is generated at startup; for persistent token signing across restarts, set a 64-character hex string (generated via `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`):

```env
PORT=3000
APP_NAME="PixelCoda Shield Backend"
APP_ENV=production
APP_KEY=
APP_URL=
SESSION_DOMAIN=
```

## API Endpoints

### Health & Geo-Location
- `GET /up` — Health check
- `GET /api/test` — Backend connectivity check
- `GET /api/location` — Geo-location metadata (`country`, `region`)
- `GET /api/csrf-token` — CSRF token endpoint

### Configuration
- `GET /api/prod/config.json?apiKey=test-api-key&v=2.1.0` (and `GET /api/config`)
- `POST /api/prod/config` (and `POST /api/config`)

### Consent & Erasure
- `POST /api/prod/consent` (and `POST /api/consent`)
- `GET /api/prod/consent/:visitorId?apiKey=...`
- `DELETE /api/prod/consent/:visitorId?apiKey=...`

### Admin & Audit
- `GET /api/admin/configs`
- `GET /api/admin/configs/:id`
- `PUT /api/admin/configs/:id`
- `DELETE /api/admin/configs/:id`
- `GET /api/admin/consents`
- `GET /api/admin/consents/:id`
- `GET /api/admin/consents/api-key/:apiKey`

### Auth & Cookie Settings
- `POST /api/register`
- `POST /api/login`
- `GET /api/cookie-settings` (Bearer token)
- `POST /api/cookie-settings` (Bearer token)
- `ALL /api/proxy/*`

## License

MIT License. Built by Casian Blanaru · PixelCoda.
